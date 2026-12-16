import { createHmac, timingSafeEqual } from "crypto";
import { markBookingWhatsAppSent } from "./bookings-store";
import { formatDateTime } from "./format-date";

const DEFAULT_WHATSAPP_WORKER_URL =
  "https://alghadeer-whatsapp-bot.whatsapp-ai-bot-worker.workers.dev/ticket";

function imageSignSecret(): string {
  return (
    process.env.TICKET_IMAGE_SIGN_SECRET?.trim() ||
    process.env.SUPABASE_SERVER_KEY?.trim() ||
    process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
    "alghdeer-ticket-image"
  );
}

/** Deterministic HMAC-SHA256 signature for public ticket PNG URLs. */
export function signTicketImage(bookingId: string): string {
  return createHmac("sha256", imageSignSecret())
    .update(`alghdeer:ticket-img:${bookingId.trim()}`)
    .digest("hex")
    .slice(0, 24);
}

export function verifyTicketImageSig(bookingId: string, provided: string | null): boolean {
  if (!provided) return false;
  const expected = signTicketImage(bookingId);
  const a = Buffer.from(provided.trim());
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function buildTicketImageUrl(bookingId: string, origin?: string): string {
  const base = (
    origin ||
    process.env.SITE_URL?.trim() ||
    "https://www.alghder.com"
  ).replace(/\/$/, "");
  const sig = signTicketImage(bookingId);
  return `${base}/api/tickets/${encodeURIComponent(bookingId)}/image?sig=${sig}`;
}

/** Normalizes Saudi phone numbers into international digits (`9665XXXXXXXX`). */
export function normalizeWhatsAppPhone(raw: string): string | null {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length < 9) return null;
  if (digits.startsWith("00966") && digits.length >= 14) return digits.slice(2);
  if (digits.startsWith("966") && digits.length >= 12) return digits;
  if (digits.startsWith("05") && digits.length === 10) return `966${digits.slice(1)}`;
  if (digits.startsWith("5") && digits.length === 9) return `966${digits}`;
  return digits;
}

export function isWhatsAppTicketConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_TICKET_KEY?.trim());
}

export type WhatsAppTicketTarget = {
  id: string;
  name: string;
  phone: string;
  eventTitle?: string;
  company?: string;
  preferredAt: string;
  whatsappSentAt?: string;
};

export type WhatsAppSendResult = {
  ok: boolean;
  skipped?: boolean;
  reason?: string;
  status?: number;
  phone?: string;
  imageUrl?: string;
  workerResponse?: unknown;
  error?: string;
};

/**
 * Sends a WhatsApp ticket message via the configured Cloudflare Worker.
 * Strictly server-side: `WHATSAPP_TICKET_KEY` never leaves the server.
 */
export async function sendWhatsAppTicket(
  target: WhatsAppTicketTarget,
  options: {
    dryRun?: boolean;
    force?: boolean;
    origin?: string;
    staffAccessToken?: string;
  } = {}
): Promise<WhatsAppSendResult> {
  const key = process.env.WHATSAPP_TICKET_KEY?.trim();
  const endpoint =
    process.env.WHATSAPP_TICKET_URL?.trim() || DEFAULT_WHATSAPP_WORKER_URL;
  const imageUrl = buildTicketImageUrl(target.id, options.origin);

  if (!key) {
    return {
      ok: false,
      reason: "not_configured",
      imageUrl,
      error: "المفتاح WHATSAPP_TICKET_KEY غير مضاف بعد في إعدادات السيرفر (Vercel Environment Variables).",
    };
  }

  if (!options.dryRun && !options.force && target.whatsappSentAt) {
    return {
      ok: true,
      skipped: true,
      reason: "already_sent",
      imageUrl,
    };
  }

  const phone = normalizeWhatsAppPhone(target.phone);
  if (!phone) {
    return {
      ok: false,
      reason: "invalid_phone",
      imageUrl,
      error: `رقم الجوال غير صالح للتذكرة ${target.id}.`,
    };
  }

  const rawCompany =
    target.company && target.company !== "—"
      ? target.company.replace(/^فعالية:\s*/i, "").trim()
      : "";
  const eventName =
    (target.eventTitle || "").replace(/^فعالية:\s*/i, "").trim() ||
    rawCompany ||
    "مخيمات الغدير";
  const when = formatDateTime(target.preferredAt);

  const payload: Record<string, unknown> = {
    phone,
    code: target.id,
    image: imageUrl,
    event: eventName,
    when,
  };
  if (options.dryRun) {
    payload.dry_run = true;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12_000);
  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-ticket-key": key,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    const rawText = await res.text().catch(() => "");
    let parsed: unknown = rawText;
    try {
      parsed = rawText ? JSON.parse(rawText) : null;
    } catch {}

    if (!res.ok) {
      return {
        ok: false,
        status: res.status,
        phone,
        imageUrl,
        workerResponse: parsed,
        error: `رد الخادم برمز ${res.status}: ${rawText.slice(0, 220)}`,
      };
    }

    // Guard: if this was a LIVE send (not dryRun), never mark as sent if the worker
    // stayed in dry_run / template_pending mode!
    const parsedObj =
      parsed && typeof parsed === "object" && !Array.isArray(parsed)
        ? (parsed as Record<string, unknown>)
        : null;
    const workerStatus = typeof parsedObj?.status === "string" ? parsedObj.status : "";
    const workerWhy = typeof parsedObj?.why === "string" ? parsedObj.why : "";
    if (!options.dryRun && (workerStatus === "dry_run" || workerWhy === "template_pending")) {
      return {
        ok: false,
        status: res.status,
        reason: workerWhy || workerStatus,
        phone,
        imageUrl,
        workerResponse: parsed,
        error:
          workerWhy === "template_pending"
            ? "بوت الواتساب ما زال في وضع انتظار موافقة القالب (template_pending) — لم تُرسل الرسالة فعليًا ولن تُعلَّم كمُرسلة."
            : `رد البوت بحالة ${workerStatus} بدل الإرسال الفعلي — لم تُعلَّم كمُرسلة.`,
      };
    }

    if (!options.dryRun) {
      try {
        await markBookingWhatsAppSent(target.id, phone, options.staffAccessToken);
      } catch (err) {
        console.warn(`[whatsapp-ticket] sent ${target.id} but failed to log history:`, err);
      }
    }

    return {
      ok: true,
      status: res.status,
      phone,
      imageUrl,
      workerResponse: parsed,
    };
  } catch (err) {
    return {
      ok: false,
      phone,
      imageUrl,
      error: err instanceof Error ? err.message : "فشل الاتصال بخادم الواتساب.",
    };
  } finally {
    clearTimeout(timer);
  }
}
