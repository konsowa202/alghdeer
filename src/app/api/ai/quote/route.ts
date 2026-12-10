import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/staff-session";
import { isSameOriginRequest } from "@/lib/request-guard";
import { rateLimit } from "@/lib/rate-limit";
import { normalizeLineItems } from "@/lib/invoice-pricing";
import type { InvoiceLineItem } from "@/lib/invoices-types";
import { getPriceCatalog } from "@/lib/price-catalog-store";

function extractJson(content: string) {
  const cleaned = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("AI response did not contain JSON.");
  return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
}

type HistoryTurn = { role: "user" | "assistant"; content: string };

function sanitizeHistory(raw: unknown): HistoryTurn[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (entry): entry is HistoryTurn =>
        Boolean(entry) &&
        typeof entry === "object" &&
        ((entry as { role?: unknown }).role === "user" ||
          (entry as { role?: unknown }).role === "assistant") &&
        typeof (entry as { content?: unknown }).content === "string"
    )
    .slice(-10)
    .map((entry) => ({
      role: entry.role,
      content: entry.content.trim().slice(0, 1500),
    }))
    .filter((entry) => entry.content.length > 0);
}

export async function POST(req: Request) {
  const staff = await getStaffContext();
  if (!staff) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const limit = rateLimit(`ai-quote:${staff.userId}`, 35, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "وصلت لحد المحاولات المؤقت. حاول بعد قليل." }, { status: 429 });
  }
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      { error: "خدمة الذكاء الاصطناعي غير مضبوطة. يمكنك التسعير يدويًا." },
      { status: 503 }
    );
  }

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const prompt = String(body.prompt ?? "").trim().slice(0, 12_000);
    if (prompt.length < 2) {
      return NextResponse.json({ error: "اكتب طلب العميل أو التعديل المطلوب أولًا." }, { status: 400 });
    }

    const context = body.context && typeof body.context === "object" ? body.context : {};
    const existingItems = Array.isArray(body.existingItems)
      ? normalizeLineItems(body.existingItems)
      : [];
    const history = sanitizeHistory(body.history);
    const mode = body.mode === "replace" || existingItems.length === 0 ? "replace" : "update";
    const liveCatalog = await getPriceCatalog(staff.accessToken);

    const numberedExisting = existingItems.map((item, idx) => ({
      itemNumber: idx + 1,
      id: item.id,
      descriptionAr: item.descriptionAr,
      descriptionEn: item.descriptionEn,
      quantity: item.quantity,
      unitAr: item.unitAr,
      unitEn: item.unitEn,
      unitPrice: item.unitPrice,
      costMin: item.costMin,
      costMax: item.costMax,
      needsReview: item.needsReview,
    }));

    const baseRules = `You are a smart conversational pricing assistant for Alghdeer Camp in Saudi Arabia. Convert Arabic or English staff/customer requests into editable bilingual quote line items.
Return ONLY one JSON object with keys:
- items (array): every item MUST have id (string), descriptionAr (string), descriptionEn (string), quantity (number), unitAr (string), unitEn (string), unitPrice (number), costMin (number), costMax (number), needsReview (boolean).
- summaryAr (string): concise Arabic confirmation of exactly what was added, updated, reordered, or removed.
- warningAr (string): mention any assumptions or missing prices, otherwise empty string "".
- updates (optional object): ONLY include if the user explicitly changed them: { guestCount?: number, discount?: number, notes?: string }.

Pricing & Bilingual Rules:
- EVERY item must have BOTH natural Arabic (descriptionAr, unitAr) AND accurate English (descriptionEn, unitEn). Whenever an Arabic or English description is edited, keep the other language accurately translated and synced.
- Use the live Price Catalog below as the authoritative source of items and prices:
  * If a matching catalog item has sellingPrice > 0, use sellingPrice as unitPrice (and set costMin = min ?? 0, costMax = max ?? 0, needsReview = false), UNLESS the user explicitly specifies another price.
  * Else if the matching item has supplier min/max > 0, choose a baseline unitPrice within min..max (or average) and set needsReview = false.
  * If min/max/sellingPrice are all null/0 or the item is unknown, set unitPrice=0, costMin=0, costMax=0, needsReview=true — never invent prices.
- Always honor any explicit price the user mentions in their prompt.
- The Basic Package (basic-package) ALREADY includes Archery (الرماية بالسهام), Horseback Riding (ركوب الخيل), Wrangler & Buggy rides, table games, volleyball, pastries/cake, hot/cold beverages & mineral water, AND Dinner (mixed grills, appetizers, mixed fruits & soft drinks) — NEVER add Horses, Archery, or a separate standard Dinner Buffet when Basic Package is included unless the user explicitly asks for an extra/upgraded buffet or extra horses/archery.
- Buffet for 200 and Wrangler three laps are total service prices, not per-person prices unless specified otherwise in the catalog note.
- Do not add commission, profit, discount, or VAT as line items; the admin controls those separately.
- Live Price Catalog JSON: ${JSON.stringify(liveCatalog)}.`;

    const modeRules =
      mode === "update"
        ? `CRITICAL CONTINUITY RULES (UPDATE MODE — DO NOT RESET):
- The user already has ${existingItems.length} existing line items in their current quote draft (provided in currentItems, numbered itemNumber 1..${existingItems.length}).
- NEVER clear, reset, or drop existing items unless the user explicitly asks to delete/remove a specific item or start completely over.
- Keep all untouched existing items EXACTLY as they are (preserving their exact id, descriptionAr, descriptionEn, quantity, unitAr, unitEn, unitPrice, costMin, costMax, needsReview, and order).
- If the user asks to ADD an item (e.g. "ضيف عروض نار", "البند 12 كذا", "زوّد بوفيه"), KEEP all existing items and APPEND the new item(s) (or place at the requested itemNumber position) with a new unique id like "new-1".
- If the user asks to EDIT an item by number (e.g. "البند 2", "البند الثاني", "البند الثالث", "البند 12") or by name, modify ONLY that item, preserve its id, and keep BOTH Arabic and English synced!
- If the user asks to DELETE an item (e.g. "احذف البند 4"), remove only that item and keep all others.
- If the user asks to REORDER items, reorder them while keeping all item data intact.`
        : `FRESH DRAFT MODE:
- Generate a clean, complete initial list of line items from the request. Quantity must reflect the request; if unspecified use 1.`;

    const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
      { role: "system", content: `${baseRules}\n\n${modeRules}` },
      ...history,
      {
        role: "user",
        content: JSON.stringify({
          instruction: prompt,
          bookingContext: context,
          ...(mode === "update" ? { currentItems: numberedExisting } : {}),
        }),
      },
    ];

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45_000);
    let groqResponse: Response;
    try {
      groqResponse = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          model: process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b",
          temperature: 0.2,
          max_completion_tokens: 5500,
          response_format: { type: "json_object" },
          messages,
        }),
      });
    } finally {
      clearTimeout(timer);
    }

    if (!groqResponse.ok) {
      console.error("[ai-quote] Groq returned", groqResponse.status);
      return NextResponse.json(
        { error: "تعذر تنفيذ طلب الذكاء الاصطناعي الآن. يمكنك التعديل يدويًا." },
        { status: 502 }
      );
    }

    const payload = (await groqResponse.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) throw new Error("Empty AI response");
    const draft = extractJson(content);
    const existingIds = new Set(existingItems.map((i) => i.id));
    const rawItems = Array.isArray(draft.items) ? draft.items : [];

    // Preserve existing IDs where valid, allocate fresh UUIDs for brand-new items
    const normalized: InvoiceLineItem[] = normalizeLineItems(rawItems).map((item, idx) => {
      const rawId =
        rawItems[idx] && typeof (rawItems[idx] as { id?: unknown }).id === "string"
          ? String((rawItems[idx] as { id: string }).id)
          : "";
      return {
        ...item,
        id: rawId && existingIds.has(rawId) ? rawId : item.id,
      };
    });

    if (mode === "replace" && !normalized.length) {
      throw new Error("AI returned no line items");
    }

    const updatesRaw =
      draft.updates && typeof draft.updates === "object"
        ? (draft.updates as Record<string, unknown>)
        : null;
    const updates: { guestCount?: number; discount?: number; notes?: string } = {};
    if (updatesRaw) {
      const g = Number(updatesRaw.guestCount);
      if (Number.isFinite(g) && g >= 1 && g <= 5000) updates.guestCount = Math.trunc(g);
      const d = Number(updatesRaw.discount);
      if (Number.isFinite(d) && d >= 0 && d <= 10_000_000) updates.discount = d;
      if (typeof updatesRaw.notes === "string" && updatesRaw.notes.trim()) {
        updates.notes = updatesRaw.notes.trim().slice(0, 4000);
      }
    }

    return NextResponse.json({
      items: normalized,
      mode,
      summaryAr: String(draft.summaryAr ?? "").slice(0, 1000),
      warningAr: String(draft.warningAr ?? "").slice(0, 1000),
      updates: Object.keys(updates).length > 0 ? updates : undefined,
      saved: false,
    });
  } catch (error) {
    console.error("[ai-quote] generation error:", error);
    return NextResponse.json(
      { error: "لم نتمكن من قراءة استجابة الذكاء الاصطناعي. عدّل الطلب أو استخدم الإدخال اليدوي." },
      { status: 502 }
    );
  }
}
