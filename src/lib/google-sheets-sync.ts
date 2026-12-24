import { createHmac, timingSafeEqual } from "crypto";
import { BOOKING_STATUS_LABELS } from "./bookings-types";
import type { EventCampaign, EventRegistrationRecord } from "./events-types";
import { getEventCampaignBySlug, listEventRegistrations } from "./events-store";
import { formatDateTime } from "./format-date";

function tokenSecret(): string {
  return (
    process.env.GOOGLE_SHEETS_SYNC_SECRET?.trim() ||
    process.env.SUPABASE_SERVER_KEY?.trim() ||
    process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
    "alghdeer-sheet-sync"
  );
}

/** Deterministic unguessable token for a specific event slug's live CSV feed. */
export function eventSheetSyncToken(slug: string): string {
  return createHmac("sha256", tokenSecret())
    .update(`alghdeer:event-sheet:${slug}`)
    .digest("hex")
    .slice(0, 24);
}

export function verifyEventSheetToken(slug: string, provided: string | null): boolean {
  if (!provided) return false;
  const expected = eventSheetSyncToken(slug);
  const a = Buffer.from(provided.trim());
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function isAllowedGoogleSheetUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "https:" && parsed.hostname === "docs.google.com";
  } catch {
    return false;
  }
}

export function isAllowedWebhookUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === "script.google.com" ||
      host === "script.googleusercontent.com" ||
      host.endsWith(".make.com") ||
      host === "hooks.zapier.com" ||
      host.endsWith(".pipedream.net")
    );
  } catch {
    return false;
  }
}

export function buildEventSheetTable(
  event: EventCampaign,
  registrations: EventRegistrationRecord[]
): { headers: string[]; rows: string[][] } {
  const enabledFields = event.fields.filter((f) => f.enabled);
  const headers = [
    "رقم التذكرة",
    "الحالة",
    "النوع",
    "عدد الضيوف",
    "إجمالي السعر (ر.س)",
    "دخول البوابة",
    ...enabledFields.map((f) => f.labelAr),
    "تاريخ التسجيل",
  ];

  const rows = registrations.map((reg) => [
    reg.id,
    BOOKING_STATUS_LABELS[reg.status] || reg.status,
    (reg.ticketLabel || (reg.mode === "individual" ? "فردي" : "جماعي")) +
      (reg.isLead ? " (شاف السعر ولم يؤكد)" : ""),
    String(reg.groupSize),
    reg.totalPrice !== undefined
      ? reg.totalPrice > 0
        ? String(reg.totalPrice)
        : "مجاني"
      : "—",
    `${reg.checkedInCount}/${reg.groupSize}`,
    ...enabledFields.map((f) => {
      if (reg.answers[f.id]) return reg.answers[f.id];
      if (f.id === "full_name") return reg.name;
      if (f.id === "phone") return reg.phone;
      if (f.id === "email") return reg.email;
      return "";
    }),
    formatDateTime(reg.createdAt),
  ]);

  return { headers, rows };
}

function escapeCsvCell(val: string | number): string {
  const s = String(val ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

export function buildEventSheetCsv(
  event: EventCampaign,
  registrations: EventRegistrationRecord[]
): string {
  const { headers, rows } = buildEventSheetTable(event, registrations);
  return (
    "\uFEFF" +
    [
      headers.map(escapeCsvCell).join(","),
      ...rows.map((r) => r.map(escapeCsvCell).join(",")),
    ].join("\r\n")
  );
}

export function resolveEventWebhookUrl(event: EventCampaign): string {
  const perEvent = event.googleSheetWebhookUrl?.trim() || "";
  if (perEvent) return perEvent;
  if (event.slug === "alghdeer-creators-night") {
    return process.env.GOOGLE_SHEETS_WEBHOOK_URL?.trim() || "";
  }
  return "";
}

export async function pushRowsToGoogleSheet(
  webhookUrl: string,
  event: EventCampaign,
  registrations: EventRegistrationRecord[],
  mode: "upsert" | "sync_all" = "upsert"
): Promise<{ ok: boolean; status?: number; error?: string }> {
  const target = webhookUrl.trim();
  if (!target || !isAllowedWebhookUrl(target)) {
    return { ok: false, error: "رابط Webhook غير صالح أو غير مضبوط." };
  }

  const { headers, rows } = buildEventSheetTable(event, registrations);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(target, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      redirect: "follow",
      body: JSON.stringify({
        action: mode,
        eventSlug: event.slug,
        eventTitle: event.titleAr,
        headers,
        rows,
      }),
      signal: controller.signal,
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      return { ok: false, status: res.status, error: txt.slice(0, 300) || `HTTP ${res.status}` };
    }
    return { ok: true, status: res.status };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "فشل الاتصال بـ Google Sheets.",
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function syncEventRegistrationToSheet(
  event: EventCampaign,
  registration: EventRegistrationRecord
): Promise<void> {
  const webhookUrl = resolveEventWebhookUrl(event);
  if (!webhookUrl) return;
  const result = await pushRowsToGoogleSheet(webhookUrl, event, [registration], "upsert");
  if (!result.ok) {
    console.warn(`[google-sheets] sync failed for ${registration.id}:`, result.error);
  }
}

/** Syncs a single updated EVT-* booking (e.g. status change or edit) if its event has a webhook configured. */
export async function syncEventBookingById(
  bookingId: string,
  staffAccessToken?: string
): Promise<void> {
  if (!bookingId.startsWith("EVT-")) return;
  try {
    const allRegs = await listEventRegistrations(undefined, staffAccessToken);
    const reg = allRegs.find((r) => r.id === bookingId);
    if (!reg) return;
    const event = await getEventCampaignBySlug(reg.eventSlug, staffAccessToken);
    if (!event) return;
    await syncEventRegistrationToSheet(event, reg);
  } catch (err) {
    console.warn(`[google-sheets] syncEventBookingById(${bookingId}) error:`, err);
  }
}

export function buildAppsScriptCode(): string {
  return `// ALGHDEER Camp — Auto-Sync Registrations to Google Sheets
// الصق هذا الكود في: Extensions > Apps Script ثم اضغط Deploy > New deployment > Web app
// Execute as: Me | Who has access: Anyone

function doPost(e) {
  try {
    var data = JSON.parse(e.postData.contents);
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    var headers = data.headers || [];
    var rows = data.rows || [];

    // 1) تأكد من وجود العناوين في الصف الأول
    if (sheet.getLastRow() === 0 && headers.length > 0) {
      sheet.appendRow(headers);
      sheet.getRange(1, 1, 1, headers.length).setFontWeight("bold");
    }

    // 2) ابحث عن أرقام التذاكر الموجودة (العمود A) لتجنب التكرار وتحديث الحالة فقط
    var lastRow = sheet.getLastRow();
    var existingMap = {};
    if (lastRow >= 2) {
      var idValues = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (var i = 0; i < idValues.length; i++) {
        var ticketId = String(idValues[i][0] || "").trim();
        if (ticketId) existingMap[ticketId] = i + 2;
      }
    }

    // 3) حدّث الصف الموجود أو أضف المسجل الجديد في أعلى الجدول (صف 2)
    // ملاحظة: التحديث يلمس فقط الأعمدة (A..L) ويحافظ على أي أعمدة ملاحظات إضافية تكتبها على اليسار
    var inserted = 0;
    var updated = 0;
    for (var r = rows.length - 1; r >= 0; r--) {
      var row = rows[r];
      var id = String(row[0] || "").trim();
      if (!id) continue;
      if (existingMap[id]) {
        sheet.getRange(existingMap[id], 1, 1, row.length).setValues([row]);
        updated++;
      } else {
        sheet.insertRowBefore(2);
        sheet.getRange(2, 1, 1, row.length).setValues([row]);
        // أعد تحديث مواقع الصفوف بعد الإدراج
        for (var k in existingMap) existingMap[k]++;
        existingMap[id] = 2;
        inserted++;
      }
    }

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, inserted: inserted, updated: updated }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}`;
}
