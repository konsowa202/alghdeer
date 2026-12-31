import { NextResponse } from "next/server";
import { getBooking, recordBookingCheckIn } from "@/lib/bookings-store";
import { isBookingQrActive, type BookingRecord } from "@/lib/bookings-types";
import { isGateSession } from "@/lib/gate-session";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { isSameOriginRequest } from "@/lib/request-guard";
import { parseTicketBookingId, qrBlockReasonAr } from "@/lib/ticket-qr";

const WINDOW_MS = 10 * 60 * 1000;

/** The only booking details an organizer may see: no phone, email, price or notes. */
function gateTicket(booking: BookingRecord) {
  return {
    id: booking.id,
    name: booking.name,
    event: booking.company === "—" ? "" : booking.company,
    preferredAt: booking.preferredAt,
    guests: booking.groupSize,
    given: booking.checkedInCount,
    active: isBookingQrActive(booking.status),
    reason: qrBlockReasonAr(booking.status),
  };
}

function ticketId(raw: unknown): string | null {
  const text = String(raw ?? "").trim().slice(0, 600);
  const id = /^[a-f0-9]{6}$/i.test(text) ? `EVT-${text}` : parseTicketBookingId(text);
  return id && /^(EVT|ALG)-[A-Z0-9-]{2,40}$/i.test(id) ? id.toUpperCase() : null;
}

const deny = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function GET(req: Request) {
  if (!(await isGateSession())) return deny("انتهت الجلسة. سجّل الدخول مرة أخرى.", 401);
  if (!rateLimit(`gate:scan:${clientIp(req)}`, 900, WINDOW_MS).ok) {
    return deny("طلبات كثيرة جداً. انتظر قليلاً.", 429);
  }
  const id = ticketId(new URL(req.url).searchParams.get("code"));
  if (!id) return deny("هذا الرمز ليس تذكرة من الغدير.", 400);
  try {
    const booking = await getBooking(id);
    if (!booking) return deny(`لا توجد تذكرة برقم ${id}.`, 404);
    return NextResponse.json({ ticket: gateTicket(booking) });
  } catch (error) {
    console.error("[gate] scan:", error);
    return deny("تعذر التحقق من التذكرة. حاول مرة أخرى.", 500);
  }
}

export async function POST(req: Request) {
  if (!isSameOriginRequest(req)) return deny("Forbidden", 403);
  if (!(await isGateSession())) return deny("انتهت الجلسة. سجّل الدخول مرة أخرى.", 401);
  if (!rateLimit(`gate:checkin:${clientIp(req)}`, 900, WINDOW_MS).ok) {
    return deny("طلبات كثيرة جداً. انتظر قليلاً.", 429);
  }
  const body = (await req.json().catch(() => null)) as { id?: string; delta?: number } | null;
  const id = ticketId(body?.id);
  if (!id) return deny("رقم التذكرة غير صالح.", 400);
  try {
    const result = await recordBookingCheckIn(id, Number(body?.delta), undefined, "gate");
    return NextResponse.json(
      {
        ...(result.ok ? {} : { error: result.error }),
        ...(result.booking ? { ticket: gateTicket(result.booking) } : {}),
      },
      { status: result.ok ? 200 : result.statusCode }
    );
  } catch (error) {
    console.error("[gate] checkin:", error);
    return deny("تعذر تسجيل الأساور. امسح التذكرة مرة أخرى وتأكد من العدد.", 500);
  }
}
