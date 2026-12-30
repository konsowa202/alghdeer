import { NextResponse } from "next/server";
import { onlinePaymentEnabled } from "@/lib/moyasar";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { MAX_RECEIPT_BYTES, saveReceipt, sniffReceipt } from "@/lib/receipts-store";
import { isSameOriginRequest } from "@/lib/request-guard";

type RouteContext = { params: { slug: string } | Promise<{ slug: string }> };

/** The guest's transfer receipt. Only the browser that made the request holds its token. */
export async function POST(req: Request, context: RouteContext) {
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (onlinePaymentEnabled()) {
    return NextResponse.json({ error: "الدفع صار بالبطاقة من الموقع. إذا حوّلت المبلغ من قبل أرسل الإيصال على الواتساب." }, { status: 410 });
  }
  const rl = rateLimit(`events:receipt:${clientIp(req)}`, 12, 10 * 60 * 1000);
  if (!rl.ok) {
    return NextResponse.json(
      { error: "محاولات كثيرة. انتظر قليلاً، أو أرسل الإيصال على الواتساب." },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec) } }
    );
  }
  const tooBig = () => NextResponse.json({ error: "حجم الملف كبير. ارفع صورة للإيصال بدلًا منه." }, { status: 413 });
  if (Number(req.headers.get("content-length") || 0) > MAX_RECEIPT_BYTES) return tooBig();

  const { slug } = await Promise.resolve(context.params);
  const id = req.headers.get("x-booking-id") ?? "";
  const token = req.headers.get("x-booking-token") ?? "";
  try {
    const data = Buffer.from(await req.arrayBuffer());
    if (data.length > MAX_RECEIPT_BYTES) return tooBig();
    const mime = sniffReceipt(data);
    if (!mime) return NextResponse.json({ error: "ارفع الإيصال كصورة أو ملف PDF." }, { status: 400 });
    const result = await saveReceipt(slug, id, token, data, mime);
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status });
    return NextResponse.json({ receipt: result.receipt }, { status: 201 });
  } catch (error) {
    console.error("[events] receipt upload:", error);
    return NextResponse.json({ error: "تعذر رفع الإيصال. حاول مرة ثانية، أو أرسله على الواتساب." }, { status: 500 });
  }
}
