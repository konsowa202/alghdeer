import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/staff-session";
import {
  listEventCampaignSummaries,
  listEventRegistrations,
  listPublicLandingEvents,
  saveEventCampaign,
  type SaveEventCampaignInput,
} from "@/lib/events-store";
import { isSameOriginRequest } from "@/lib/request-guard";

export async function GET(req: Request) {
  const scope = new URL(req.url).searchParams.get("scope");

  if (scope === "staff") {
    const staff = await getStaffContext();
    if (!staff) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    try {
      const [campaigns, registrations] = await Promise.all([
        listEventCampaignSummaries(staff.accessToken),
        listEventRegistrations(undefined, staff.accessToken),
      ]);
      return NextResponse.json({ campaigns, registrations });
    } catch (error) {
      console.error("[events] staff list error:", error);
      return NextResponse.json(
        { error: "تعذر تحميل الفعاليات والتسجيلات." },
        { status: 500 }
      );
    }
  }

  try {
    const events = await listPublicLandingEvents();
    return NextResponse.json({ events });
  } catch (error) {
    console.error("[events] public list error:", error);
    return NextResponse.json({ events: [] });
  }
}

export async function POST(req: Request) {
  const staff = await getStaffContext();
  if (!staff) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: SaveEventCampaignInput;
  try {
    body = (await req.json()) as SaveEventCampaignInput;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    const campaign = await saveEventCampaign(body, staff.accessToken);
    return NextResponse.json({ ok: true, campaign }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "تعذر حفظ الفعالية.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
