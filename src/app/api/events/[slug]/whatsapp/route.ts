import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/staff-session";
import { getEventCampaignBySlug, listEventRegistrations } from "@/lib/events-store";
import { isBookingQrActive } from "@/lib/bookings-types";
import {
  buildTicketImageUrl,
  isWhatsAppTicketConfigured,
  sendWhatsAppTicket,
} from "@/lib/whatsapp-ticket";
import { isSameOriginRequest } from "@/lib/request-guard";

type RouteContext = { params: { slug: string } | Promise<{ slug: string }> };

function publicOrigin(req: Request): string {
  const configured = process.env.SITE_URL?.trim().replace(/\/$/, "");
  if (configured) return configured;
  try {
    return new URL(req.url).origin;
  } catch {
    return "https://www.alghder.com";
  }
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function POST(req: Request, context: RouteContext) {
  const staff = await getStaffContext();
  if (!staff) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { slug } = await Promise.resolve(context.params);
  let body: {
    action?: "status" | "dry_run" | "send_batch" | "send_one";
    bookingId?: string;
    limit?: number;
    force?: boolean;
    excludeIds?: string[];
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = { action: "status" };
  }

  try {
    const [event, regs] = await Promise.all([
      getEventCampaignBySlug(slug, staff.accessToken),
      listEventRegistrations(slug, staff.accessToken),
    ]);
    if (!event) {
      return NextResponse.json({ error: "الفعالية غير موجودة." }, { status: 404 });
    }

    const origin = publicOrigin(req);
    const configured = isWhatsAppTicketConfigured();
    const activeRegs = regs.filter((r) => isBookingQrActive(r.status));
    const sentRegs = activeRegs.filter((r) => Boolean(r.whatsappSentAt));
    const unsentRegs = activeRegs.filter((r) => !r.whatsappSentAt);
    const sampleReg = activeRegs[0] || regs[0] || null;

    const action = body.action || "status";

    if (action === "status") {
      return NextResponse.json({
        ok: true,
        configured,
        totalRegistrations: regs.length,
        confirmedTotal: activeRegs.length,
        sentCount: sentRegs.length,
        unsentCount: unsentRegs.length,
        sampleBookingId: sampleReg?.id || null,
        sampleImageUrl: sampleReg ? buildTicketImageUrl(sampleReg.id, origin) : null,
      });
    }

    if (action === "dry_run") {
      const target =
        (body.bookingId ? regs.find((r) => r.id === body.bookingId) : null) ||
        unsentRegs[0] ||
        activeRegs[0];
      if (!target) {
        return NextResponse.json(
          { error: "لا يوجد مسجلون مؤكدون لاختبار الإرسال." },
          { status: 400 }
        );
      }
      const res = await sendWhatsAppTicket(
        {
          id: target.id,
          name: target.name,
          phone: target.phone,
          eventTitle: event.titleAr,
          preferredAt: target.eventDate,
          whatsappSentAt: target.whatsappSentAt,
        },
        { dryRun: true, origin, staffAccessToken: staff.accessToken }
      );
      return NextResponse.json({
        ok: res.ok,
        bookingId: target.id,
        name: target.name,
        result: res,
      }, { status: res.ok ? 200 : 400 });
    }

    if (action === "send_one") {
      const target = regs.find((r) => r.id === body.bookingId);
      if (!target) {
        return NextResponse.json({ error: "التذكرة غير موجودة." }, { status: 404 });
      }
      if (!isBookingQrActive(target.status)) {
        return NextResponse.json(
          { error: "يجب تأكيد التذكرة (تفعيل QR) أولًا قبل الإرسال." },
          { status: 400 }
        );
      }
      const res = await sendWhatsAppTicket(
        {
          id: target.id,
          name: target.name,
          phone: target.phone,
          eventTitle: event.titleAr,
          preferredAt: target.eventDate,
          whatsappSentAt: target.whatsappSentAt,
        },
        {
          dryRun: false,
          force: Boolean(body.force),
          origin,
          staffAccessToken: staff.accessToken,
        }
      );
      return NextResponse.json(
        { ok: res.ok, bookingId: target.id, result: res },
        { status: res.ok ? 200 : 400 }
      );
    }

    // action === "send_batch": send up to `limit` (max 12 per request to avoid timeouts)
    if (!configured) {
      return NextResponse.json(
        {
          error:
            "المفتاح WHATSAPP_TICKET_KEY غير مضاف بعد في إعدادات السيرفر (Vercel Environment Variables).",
        },
        { status: 400 }
      );
    }

    const excludeSet = new Set(
      Array.isArray(body.excludeIds)
        ? body.excludeIds.map((x) => String(x || "").trim()).filter(Boolean)
        : []
    );
    const eligibleUnsent = unsentRegs.filter((r) => !excludeSet.has(r.id));
    const batchLimit = Math.max(1, Math.min(12, Math.trunc(Number(body.limit) || 10)));
    const batch = eligibleUnsent.slice(0, batchLimit);
    let sent = 0;
    let failed = 0;
    const errors: Array<{ id: string; name: string; error: string }> = [];

    for (let i = 0; i < batch.length; i++) {
      const target = batch[i]!;
      const res = await sendWhatsAppTicket(
        {
          id: target.id,
          name: target.name,
          phone: target.phone,
          eventTitle: event.titleAr,
          preferredAt: target.eventDate,
          whatsappSentAt: target.whatsappSentAt,
        },
        { dryRun: false, origin, staffAccessToken: staff.accessToken }
      );
      if (res.ok) {
        sent += 1;
      } else {
        failed += 1;
        errors.push({ id: target.id, name: target.name, error: res.error || "فشل الإرسال" });
        if (res.reason === "template_pending") {
          return NextResponse.json(
            {
              ok: false,
              error:
                res.error ||
                "بوت الواتساب ما زال في وضع انتظار موافقة القالب (template_pending) — أوقفنا الدفعة حتى يتم تفعيل القالب.",
            },
            { status: 400 }
          );
        }
      }
      // Small pacing delay between messages
      if (i < batch.length - 1) await sleep(250);
    }

    return NextResponse.json({
      ok: true,
      processed: batch.length,
      sent,
      failed,
      remaining: Math.max(0, eligibleUnsent.length - batch.length),
      errors,
    });
  } catch (error) {
    console.error("[events/whatsapp] error:", error);
    return NextResponse.json(
      { error: "تعذر تنفيذ إرسال الواتساب حاليًا." },
      { status: 500 }
    );
  }
}
