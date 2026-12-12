import { NextResponse } from "next/server";
import { getStaffContext } from "@/lib/staff-session";
import {
  getEventCampaignBySlug,
  listEventRegistrations,
  saveEventCampaign,
} from "@/lib/events-store";
import {
  buildAppsScriptCode,
  buildEventSheetCsv,
  eventSheetSyncToken,
  isAllowedGoogleSheetUrl,
  isAllowedWebhookUrl,
  pushRowsToGoogleSheet,
  resolveEventWebhookUrl,
  verifyEventSheetToken,
} from "@/lib/google-sheets-sync";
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

/**
 * Live CSV feed for Google Sheets `=IMPORTDATA("https://www.alghder.com/api/events/<slug>/sheet?token=...")`
 * Also accessible by authenticated staff directly.
 */
export async function GET(req: Request, context: RouteContext) {
  const { slug } = await Promise.resolve(context.params);
  const url = new URL(req.url);
  const token = url.searchParams.get("token");

  const tokenOk = verifyEventSheetToken(slug, token);
  const staff = tokenOk ? null : await getStaffContext();
  if (!tokenOk && !staff) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const accessToken = staff?.accessToken;
    const [event, registrations] = await Promise.all([
      getEventCampaignBySlug(slug, accessToken),
      listEventRegistrations(slug, accessToken),
    ]);
    if (!event) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }
    const csv = buildEventSheetCsv(event, registrations);
    return new NextResponse(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Cache-Control": "no-store, max-age=0",
        "Content-Disposition": `inline; filename="alghdeer-${event.slug}.csv"`,
      },
    });
  } catch (error) {
    console.error("[events/sheet] GET error:", error);
    return NextResponse.json({ error: "Failed to build CSV feed" }, { status: 500 });
  }
}

/**
 * Staff-only management endpoint for Google Sheets sync:
 * - { action: "info" } -> returns feed URL, IMPORTDATA formula, saved URLs, and Apps Script code
 * - { action: "save", googleSheetUrl, googleSheetWebhookUrl } -> saves sheet links on event config
 * - { action: "sync" } -> immediately upserts ALL current registrations into Google Sheets via webhook
 */
export async function POST(req: Request, context: RouteContext) {
  const staff = await getStaffContext();
  if (!staff) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOriginRequest(req)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const { slug } = await Promise.resolve(context.params);
  let body: {
    action?: "info" | "save" | "sync";
    googleSheetUrl?: string;
    googleSheetWebhookUrl?: string;
  };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    body = { action: "info" };
  }

  try {
    const event = await getEventCampaignBySlug(slug, staff.accessToken);
    if (!event) {
      return NextResponse.json({ error: "الفعالية غير موجودة." }, { status: 404 });
    }

    const action = body.action || "info";
    const origin = publicOrigin(req);
    const token = eventSheetSyncToken(event.slug);
    const feedUrl = `${origin}/api/events/${encodeURIComponent(event.slug)}/sheet?token=${token}`;
    const importDataFormula = `=IMPORTDATA("${feedUrl}")`;

    if (action === "save") {
      const sheetUrl = String(body.googleSheetUrl ?? "").trim();
      const webhookUrl = String(body.googleSheetWebhookUrl ?? "").trim();
      if (!isAllowedGoogleSheetUrl(sheetUrl)) {
        return NextResponse.json(
          { error: "رابط Google Sheet غير صالح (يجب أن يبدأ بـ https://docs.google.com)." },
          { status: 400 }
        );
      }
      if (!isAllowedWebhookUrl(webhookUrl)) {
        return NextResponse.json(
          {
            error:
              "رابط Web App غير صالح (يجب أن يكون رابط Google Apps Script يبدأ بـ https://script.google.com).",
          },
          { status: 400 }
        );
      }
      const saved = await saveEventCampaign(
        {
          ...event,
          originalSlug: event.slug,
          googleSheetUrl: sheetUrl,
          googleSheetWebhookUrl: webhookUrl,
        },
        staff.accessToken
      );
      return NextResponse.json({
        ok: true,
        googleSheetUrl: saved.googleSheetUrl || "",
        googleSheetWebhookUrl: saved.googleSheetWebhookUrl || "",
        feedUrl,
        importDataFormula,
      });
    }

    const registrations = await listEventRegistrations(event.slug, staff.accessToken);

    if (action === "sync") {
      const webhookUrl =
        String(body.googleSheetWebhookUrl ?? "").trim() || resolveEventWebhookUrl(event);
      if (!webhookUrl) {
        return NextResponse.json(
          { error: "أدخل رابط Web App (Apps Script) واحفظه أولًا لتفعيل المزامنة الفورية." },
          { status: 400 }
        );
      }
      const pushResult = await pushRowsToGoogleSheet(webhookUrl, event, registrations, "sync_all");
      if (!pushResult.ok) {
        return NextResponse.json(
          { error: `فشلت المزامنة مع Google Sheets: ${pushResult.error || "خطأ غير معروف"}` },
          { status: 502 }
        );
      }
      return NextResponse.json({
        ok: true,
        syncedCount: registrations.length,
      });
    }

    return NextResponse.json({
      ok: true,
      feedUrl,
      importDataFormula,
      googleSheetUrl: event.googleSheetUrl || "",
      googleSheetWebhookUrl: resolveEventWebhookUrl(event),
      appsScriptCode: buildAppsScriptCode(),
      registrationCount: registrations.length,
    });
  } catch (error) {
    console.error("[events/sheet] POST error:", error);
    return NextResponse.json(
      { error: "تعذر تنفيذ طلب Google Sheets حاليًا." },
      { status: 500 }
    );
  }
}
