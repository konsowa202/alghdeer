import { revalidatePath, revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/staff-session";
import {
  deleteEventCampaign,
  getEventCampaignBySlug,
  getPublicEventBySlug,
  listEventRegistrations,
  saveEventCampaign,
  type SaveEventCampaignInput,
} from "@/lib/events-store";
import { isSameOriginRequest } from "@/lib/request-guard";

/** Dashboard changes show on the home page at once instead of after its one-minute refresh. */
function refreshHome() {
  revalidateTag("home-events");
  revalidatePath("/");
}

type RouteContext = { params: { slug: string } | Promise<{ slug: string }> };

export async function GET(req: Request, context: RouteContext) {
  const { slug } = await Promise.resolve(context.params);
  const scope = new URL(req.url).searchParams.get("scope");

  if (scope === "staff") {
    const staff = await getStaffContext();
    if (!staff) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    try {
      const [campaign, registrations] = await Promise.all([
        getEventCampaignBySlug(slug, staff.accessToken),
        listEventRegistrations(slug, staff.accessToken),
      ]);
      if (!campaign) {
        return NextResponse.json({ error: "الفعالية غير موجودة." }, { status: 404 });
      }
      return NextResponse.json({ campaign, registrations });
    } catch (error) {
      console.error("[events] staff get error:", error);
      return NextResponse.json({ error: "تعذر تحميل بيانات الفعالية." }, { status: 500 });
    }
  }

  try {
    const event = await getPublicEventBySlug(slug);
    if (!event) {
      return NextResponse.json({ error: "الفعالية غير موجودة." }, { status: 404 });
    }
    return NextResponse.json({ event });
  } catch (error) {
    console.error("[events] public get error:", error);
    return NextResponse.json({ error: "تعذر تحميل الفعالية." }, { status: 500 });
  }
}

export async function PATCH(req: Request, context: RouteContext) {
  const staff = await getStaffContext();
  if (!staff) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { slug } = await Promise.resolve(context.params);
  let body: Partial<SaveEventCampaignInput>;
  try {
    body = (await req.json()) as Partial<SaveEventCampaignInput>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const existing = await getEventCampaignBySlug(slug, staff.accessToken);
    if (!existing) {
      return NextResponse.json({ error: "الفعالية غير موجودة." }, { status: 404 });
    }
    const merged: SaveEventCampaignInput = {
      ...existing,
      ...body,
      originalSlug: existing.slug,
      titleAr: body.titleAr ?? existing.titleAr,
    };
    const campaign = await saveEventCampaign(merged, staff.accessToken);
    refreshHome();
    return NextResponse.json({ ok: true, campaign });
  } catch (error) {
    const message = error instanceof Error ? error.message : "تعذر تحديث الفعالية.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(req: Request, context: RouteContext) {
  const staff = await getStaffContext();
  if (!staff) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { slug } = await Promise.resolve(context.params);
  try {
    const deleted = await deleteEventCampaign(slug, staff.accessToken);
    if (!deleted) {
      return NextResponse.json({ error: "الفعالية غير موجودة." }, { status: 404 });
    }
    refreshHome();
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[events] delete error:", error);
    return NextResponse.json({ error: "تعذر حذف الفعالية." }, { status: 500 });
  }
}
