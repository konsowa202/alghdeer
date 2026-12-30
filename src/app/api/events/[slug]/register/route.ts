import { NextResponse } from "next/server";
import { runAfterResponse } from "@/lib/after-response";
import { dropOpenPayment } from "@/lib/event-payments";
import { createEventRegistration } from "@/lib/events-store";
import { isSameOriginRequest } from "@/lib/request-guard";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { runEventRegistrationTasks } from "@/lib/event-registration-tasks";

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
    tickets?: unknown;
    /** Sent by pages opened before several tickets could be booked together. */
    ticketTypeId?: string;
    quoteId?: string;
    quoteToken?: string;
    website?: string;
  };
  try {
    body = (await req.json()) as typeof body;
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
      tickets: body.tickets ?? (typeof body.ticketTypeId === "string" ? { [body.ticketTypeId]: 1 } : undefined),
      ...(typeof body.quoteId === "string" ? { quoteId: body.quoteId } : {}),
      ...(typeof body.quoteToken === "string" ? { quoteToken: body.quoteToken } : {}),
    });
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.statusCode });
    }

    const { registration, event } = result;
    if (result.quoteToken) {
      if (typeof body.quoteId === "string" && typeof body.quoteToken === "string" && body.quoteId !== registration.id) {
        runAfterResponse(dropOpenPayment(req, event.slug, body.quoteId, body.quoteToken));
      }
      return NextResponse.json(
        {
          ok: true,
          quote: {
            id: registration.id,
            token: result.quoteToken,
            guests: registration.groupSize,
            price: registration.totalPrice ?? 0,
            lines: result.lines ?? [],
          },
        },
        { status: 201 }
      );
    }

    runEventRegistrationTasks(req, event, registration);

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
