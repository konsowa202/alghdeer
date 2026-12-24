import { NextResponse } from "next/server";
import { acceptEventQuote } from "@/lib/events-store";
import { runEventRegistrationTasks } from "@/lib/event-registration-tasks";
import { isSameOriginRequest } from "@/lib/request-guard";
import { clientIp, rateLimit } from "@/lib/rate-limit";

type RouteContext = { params: { slug: string } | Promise<{ slug: string }> };

/** The visitor has seen the price and confirms: the saved details become a ticket. */
export async function POST(req: Request, context: RouteContext) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const rl = rateLimit(`events:confirm:${clientIp(req)}`, 20, 10 * 60 * 1000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "تم إرسال محاولات كثيرة. انتظر قليلاً ثم أعد المحاولة." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }

  const body = (await req.json().catch(() => null)) as { id?: unknown; token?: unknown } | null;
  if (typeof body?.id !== "string" || typeof body.token !== "string") {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const { slug } = await Promise.resolve(context.params);
  try {
    const result = await acceptEventQuote(slug, body.id, body.token);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.statusCode });
    }
    if (!result.alreadyAccepted) runEventRegistrationTasks(req, result.event, result.registration);
    return NextResponse.json({ ok: true, registration: result.registration });
  } catch (error) {
    console.error("[events] confirm error:", error);
    return NextResponse.json({ error: "تعذر تأكيد الحجز حاليًا. حاول مرة أخرى." }, { status: 500 });
  }
}
