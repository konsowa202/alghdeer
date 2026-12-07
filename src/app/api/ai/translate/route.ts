import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/staff-session";
import { isSameOriginRequest } from "@/lib/request-guard";
import { rateLimit } from "@/lib/rate-limit";

const UNIT_AR_TO_EN: Record<string, string> = {
  "خدمة": "service",
  "شخص": "person",
  "أشخاص": "persons",
  "ضيف": "guest",
  "ضيوف": "guests",
  "ساعة": "hour",
  "ساعات": "hours",
  "يوم": "day",
  "أيام": "days",
  "ليلة": "night",
  "ليالي": "nights",
  "عرض": "show",
  "عروض": "shows",
  "جولة": "lap",
  "جولات": "laps",
  "بوفيه": "buffet",
  "باقة": "package",
  "جلسة": "session",
  "قطعة": "piece",
  "طاولة": "table",
  "سيارة": "vehicle",
  "مجموعة": "group",
  "وحدة": "unit",
  "مناسبة": "event",
};

const UNIT_EN_TO_AR: Record<string, string> = Object.fromEntries(
  Object.entries(UNIT_AR_TO_EN).map(([ar, en]) => [en.toLowerCase(), ar])
);

function extractTranslation(raw: string): string {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(cleaned.slice(start, end + 1)) as { translation?: unknown };
      if (typeof parsed.translation === "string") {
        return parsed.translation.trim();
      }
    } catch {
      // fall through to plain text fallback
    }
  }
  return cleaned.replace(/^["']|["']$/g, "").trim();
}

export async function POST(req: Request) {
  const staff = await getStaffContext();
  if (!staff) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const limit = rateLimit(`ai-translate:${staff.userId}`, 180, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json({ error: "طلبات ترجمة كثيرة مؤقتًا." }, { status: 429 });
  }

  let body: { text?: string; from?: string; kind?: string };
  try {
    body = (await req.json()) as { text?: string; from?: string; kind?: string };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const text = String(body.text ?? "").trim().slice(0, 300);
  const from = body.from === "en" ? "en" : "ar";
  const kind = body.kind === "unit" ? "unit" : "item";

  if (!text) {
    return NextResponse.json({ translation: "" });
  }

  // Instant zero-latency lookup for common quotation units
  if (kind === "unit") {
    const quick =
      from === "ar" ? UNIT_AR_TO_EN[text] : UNIT_EN_TO_AR[text.toLowerCase()];
    if (quick) {
      return NextResponse.json({ translation: quick });
    }
  }

  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json({ error: "AI translation is not configured." }, { status: 503 });
  }

  const targetLang = from === "ar" ? "English" : "Arabic";
  const sourceLang = from === "ar" ? "Arabic" : "English";

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: process.env.GROQ_TRANSLATE_MODEL?.trim() || process.env.GROQ_MODEL?.trim() || "openai/gpt-oss-120b",
        temperature: 0.1,
        max_completion_tokens: 180,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              kind === "unit"
                ? `Translate this event-quotation unit of measure from ${sourceLang} to concise ${targetLang} (1-2 words, lowercase if English, e.g. "service", "person", "hour", "buffet"). Return ONLY JSON: {"translation": "..."}.`
                : `You translate luxury desert-camp & event-hospitality quotation line items for Alghdeer Camp in Saudi Arabia from ${sourceLang} to natural, professional ${targetLang}. Keep it concise and invoice-ready (e.g. "السناكات المالحة والحلوة" -> "Savory & Sweet Snacks", "عروض النار" -> "Fire Show", "تيم بلدينق" -> "Team Building Activity"). Preserve numbers and meaning accurately. Return ONLY JSON: {"translation": "..."}.`,
          },
          {
            role: "user",
            content: text,
          },
        ],
      }),
    });

    if (!res.ok) {
      return NextResponse.json({ error: "Translation service unavailable." }, { status: 502 });
    }

    const payload = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) {
      return NextResponse.json({ error: "Empty translation response." }, { status: 502 });
    }

    const translation = extractTranslation(content).slice(0, 300);
    return NextResponse.json({ translation });
  } catch {
    return NextResponse.json({ error: "Translation timed out." }, { status: 504 });
  } finally {
    clearTimeout(timer);
  }
}
