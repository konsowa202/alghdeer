import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/staff-session";
import {
  appendBooking,
  listBookings,
  sanitizeBookingFields,
  isPreferredAtValidForPublic,
  isEmailValid,
} from "@/lib/bookings-store";
import { MIN_LEAD_MS, type BookingStatus } from "@/lib/bookings-types";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { isSameOriginRequest } from "@/lib/request-guard";
import { notifyNewBooking } from "@/lib/notify";
import { runAfterResponse } from "@/lib/after-response";

const ALLOWED_STAFF_POST_STATUS: BookingStatus[] = [
  "pending",
  "confirmed",
  "deposit",
  "completed",
  "cancelled",
];

function normalizeStaffStatus(raw: unknown): BookingStatus | null {
  const s = String(raw ?? "");
  return ALLOWED_STAFF_POST_STATUS.includes(s as BookingStatus)
    ? (s as BookingStatus)
    : null;
}

export async function GET(req: Request) {
  const staff = await getStaffContext();
  if (!staff) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const params = new URL(req.url).searchParams;
    const draftsOnly = params.get("drafts") === "1";
    const includeEvents = params.get("includeEvents") !== "0";
    const rows = await listBookings(staff.accessToken, { includeEvents, draftsOnly });
    return NextResponse.json({ bookings: rows });
  } catch (err) {
    console.error("[bookings] list error:", err);
    return NextResponse.json(
      { error: "تعذر تحميل الحجوزات." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    if (!isSameOriginRequest(req)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
    }

    const staff = await getStaffContext();
    const ip = clientIp(req);

    // Public submissions: 5 per 10 minutes per IP. Staff entries: 60/10min.
    const rl = staff
      ? rateLimit(`bookings:staff:${ip}`, 60, 10 * 60 * 1000)
      : rateLimit(`bookings:public:${ip}`, 5, 10 * 60 * 1000);
    if (!rl.ok) {
      return NextResponse.json(
        { error: "طلبات كثيرة خلال وقت قصير. حاول مرة أخرى بعد قليل أو تواصل واتساب." },
        { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
      );
    }

    const {
      id,
      name,
      phone,
      email,
      company,
      notes,
      preferredAtRaw,
      groupSizeClean,
      guestBreakdown,
      honeypot,
    } = sanitizeBookingFields(body);

    // Honeypot: bots fill the invisible "website" field — silently accept
    // without storing so spammers cannot tell they were filtered.
    if (honeypot) {
      console.warn(`[bookings] honeypot triggered from ${ip}`);
      return NextResponse.json({ ok: true, id: "ALG-OK", status: "pending" });
    }

    if (!name || name.length < 2) {
      return NextResponse.json(
        { error: "يرجى إدخال اسم الضيف أو العميل." },
        { status: 400 }
      );
    }

    if (email && !isEmailValid(email)) {
      return NextResponse.json(
        { error: "صيغة البريد الإلكتروني غير صحيحة." },
        { status: 400 }
      );
    }

    let preferredAtIso = preferredAtRaw;
    if (!preferredAtIso || !Number.isFinite(Date.parse(preferredAtIso))) {
      preferredAtIso = new Date(Date.now() + MIN_LEAD_MS).toISOString();
    } else if (!staff && !isPreferredAtValidForPublic(preferredAtIso)) {
      return NextResponse.json(
        { error: "الحجز من الموقع يتطلب موعداً بعد 24 ساعة على الأقل." },
        { status: 400 }
      );
    }

    if (!staff && groupSizeClean < 20) {
      return NextResponse.json(
        { error: "الحد الأدنى لحجز الشركات والمجموعات هو 20 فردًا. للأفراد يرجى التسجيل في الفعاليات المنشورة." },
        { status: 400 }
      );
    }

    let status: BookingStatus = "pending";
    if (staff) {
      const st = normalizeStaffStatus(body.status);
      if (st) status = st;
    }

    const booking = await appendBooking({
      id,
      name,
      phone: phone || "—",
      email: email || "",
      company: company || "—",
      notes: notes || "",
      groupSize: groupSizeClean || 10,
      guestBreakdown: staff ? guestBreakdown : null,
      preferredAt: preferredAtIso,
      status,
      source: staff ? "staff" : "website",
    }, staff?.accessToken);

    // Email the team in the background — the guest gets the ticket as soon as
    // the booking is saved instead of waiting for the email provider.
    if (!staff) runAfterResponse(notifyNewBooking(booking));

    // Output whitelist — return only what the ticket UI needs
    return NextResponse.json({
      ok: true,
      id: booking.id,
      name: booking.name,
      phone: booking.phone,
      company: booking.company,
      groupSize: booking.groupSize,
      preferredAt: booking.preferredAt,
      status: booking.status,
    });
  } catch (error) {
    // Detailed errors stay in server logs. Never issue a fake ticket when the
    // booking was not persisted — the guest must be able to retry safely.
    console.error("[bookings] submission error:", error);
    return NextResponse.json(
      { error: "تعذر حفظ الحجز الآن. لم يتم إصدار تذكرة؛ حاول مرة أخرى أو تواصل معنا واتساب." },
      { status: 500 }
    );
  }
}
