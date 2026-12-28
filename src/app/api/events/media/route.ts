import { NextResponse } from "next/server";
import { listEventImages, MAX_UPLOAD_BYTES, saveEventImage, sniffImage } from "@/lib/event-media-store";
import { isSameOriginRequest } from "@/lib/request-guard";
import { getStaffContext } from "@/lib/staff-session";

export async function GET() {
  const staff = await getStaffContext();
  if (!staff) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    return NextResponse.json({ keys: await listEventImages(staff.accessToken) });
  } catch (error) {
    console.error("[events] list images:", error);
    return NextResponse.json({ error: "تعذر تحميل الصور المرفوعة." }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const staff = await getStaffContext();
  if (!staff) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const tooBig = () => NextResponse.json({ error: "حجم الصورة كبير." }, { status: 413 });
  if (Number(req.headers.get("content-length") || 0) > MAX_UPLOAD_BYTES) return tooBig();
  try {
    const data = Buffer.from(await req.arrayBuffer());
    if (data.length > MAX_UPLOAD_BYTES) return tooBig();
    const mime = sniffImage(data);
    if (!mime) return NextResponse.json({ error: "الملف ليس صورة JPG أو PNG أو WebP." }, { status: 400 });
    return NextResponse.json({ key: await saveEventImage(data, mime, staff.accessToken) }, { status: 201 });
  } catch (error) {
    console.error("[events] upload image:", error);
    return NextResponse.json({ error: "تعذر رفع الصورة." }, { status: 500 });
  }
}
