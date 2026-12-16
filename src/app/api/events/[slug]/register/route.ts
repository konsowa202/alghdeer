import { NextResponse } from "next/server";
import { createEventRegistration } from "@/lib/events-store";
import { isSameOriginRequest } from "@/lib/request-guard";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { notifyNewBooking } from "@/lib/notify";
import { runAfterResponse } from "@/lib/after-response";
import { syncEventRegistrationToSheet } from "@/lib/google-sheets-sync";
import { isBookingQrActive } from "@/lib/bookings-types";
import { sendWhatsAppTicket } from "@/lib/whatsapp-ticket";

type RouteContext = { params: { slug: string } | Promise<{ slug: string }> };

export async function POST(req: Request, context: RouteContext) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const rl = rateLimit(`events:register:${clientIp(req)}`, 15, 10 * 60 * 1000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "تم إرسال محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  let body: {
    answers?: Record<string, unknown>;
    groupSize?: number;
    website?: string;
  };
  try {
    body = (await req.json()) as {
      answers?: Record<string, unknown>;
      groupSize?: number;
      website?: string;
    };
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  // Honeypot spam trap
  if (typeof body.website === "string" && body.website.trim().length > 0) {
    return NextResponse.json({ ok: true, id: "EVT-SPAM00" }, { status: 201 });
  }

  const { slug } = await Promise.resolve(context.params);

  try {
    const result = await createEventRegistration(slug, {
      answers: body.answers ?? {},
      groupSize: body.groupSize,
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.statusCode });
    }

    const { registration, event } = result;
    const bgTasks: Promise<unknown>[] = [
      notifyNewBooking({
        id: registration.id,
        name: registration.name,
        phone: registration.phone,
        email: registration.email,
        company: `فعالية: ${event.titleAr}`,
        groupSize: registration.groupSize,
        notes: registration.notes,
        preferredAt: registration.eventDate,
        status: registration.status,
        source: "website",
        createdAt: registration.createdAt,
        history: [{ status: registration.status, at: registration.createdAt }],
        checkedInCount: 0,
        checkIns: [],
      }),
      syncEventRegistrationToSheet(event, registration),
    ];

    if (isBookingQrActive(registration.status)) {
      const origin = process.env.SITE_URL?.trim().replace(/\/$/, "") || new URL(req.url).origin;
      bgTasks.push(
        sendWhatsAppTicket(
          {
            id: registration.id,
            name: registration.name,
            phone: registration.phone,
            eventTitle: event.titleAr,
            preferredAt: registration.eventDate,
          },
          { origin }
        )
      );
    }

    runAfterResponse(Promise.allSettled(bgTasks));

    return NextResponse.json(
      {
        ok: true,
        registration,
        event: {
          slug: event.slug,
          titleAr: event.titleAr,
          titleEn: event.titleEn,
          eventDate: event.eventDate,
          locationAr: event.locationAr,
          locationEn: event.locationEn,
          mode: event.mode,
          autoConfirm: event.autoConfirm,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("[events] register error:", error);
    return NextResponse.json(
      { error: "تعذر إتمام التسجيل حاليًا. حاول مرة أخرى." },
      { status: 500 }
    );
  }
}
