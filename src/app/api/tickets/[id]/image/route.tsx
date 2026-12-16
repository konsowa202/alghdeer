import fs from "fs";
import path from "path";
import { NextResponse } from "next/server";
import { ImageResponse } from "next/og";
import QRCode from "qrcode";
import { getBooking } from "@/lib/bookings-store";
import { isBookingQrActive } from "@/lib/bookings-types";
import { getStaffContext } from "@/lib/staff-session";
import { verifyTicketImageSig } from "@/lib/whatsapp-ticket";
import { buildTicketQrPayload } from "@/lib/ticket-qr";
import { formatDateTime } from "@/lib/format-date";
import { shapeArabicForOg } from "@/lib/arabic-reshape";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = { params: { id: string } | Promise<{ id: string }> };

let cachedBoldFont: ArrayBuffer | null = null;
let cachedRegularFont: ArrayBuffer | null = null;
let cachedLogoDataUrl: string | null = null;

function loadFontBuffer(relPath: string): ArrayBuffer | null {
  try {
    const abs = path.join(process.cwd(), relPath);
    const buf = fs.readFileSync(abs);
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  } catch {
    return null;
  }
}

function getAssets() {
  if (!cachedBoldFont) {
    cachedBoldFont = loadFontBuffer(
      "public/fonts/thmanyah typeface/thmanyahsans/otf/thmanyahsans-Bold.otf"
    );
  }
  if (!cachedRegularFont) {
    cachedRegularFont = loadFontBuffer(
      "public/fonts/thmanyah typeface/thmanyahsans/otf/thmanyahsans-Regular.otf"
    );
  }
  if (!cachedLogoDataUrl) {
    try {
      const logoBuf = fs.readFileSync(path.join(process.cwd(), "public/logo-dark-bg.png"));
      cachedLogoDataUrl = `data:image/png;base64,${logoBuf.toString("base64")}`;
    } catch {
      cachedLogoDataUrl = "";
    }
  }
  return {
    boldFont: cachedBoldFont,
    regularFont: cachedRegularFont,
    logoDataUrl: cachedLogoDataUrl,
  };
}

export async function GET(req: Request, context: RouteContext) {
  const { id } = await Promise.resolve(context.params);
  const url = new URL(req.url);
  const sig = url.searchParams.get("sig");

  const sigOk = verifyTicketImageSig(id, sig);
  const staff = sigOk ? null : await getStaffContext();
  if (!sigOk && !staff) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const booking = await getBooking(id, staff?.accessToken);
  if (!booking) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }

  const when = formatDateTime(booking.preferredAt);
  const qrPayload = buildTicketQrPayload({
    id: booking.id,
    name: booking.name,
    preferredAt: when,
  });
  const qrDataUrl = await QRCode.toDataURL(qrPayload, {
    width: 460,
    margin: 2,
    errorCorrectionLevel: "M",
    color: { dark: "#111319", light: "#FAF4E4" },
  });

  const { boldFont, regularFont, logoDataUrl } = getAssets();
  const qrActive = isBookingQrActive(booking.status);

  const eventTitleRaw =
    booking.eventTitle ||
    (booking.company && booking.company !== "—" ? booking.company : "مخيمات الغدير");
  const eventTitle = shapeArabicForOg(eventTitleRaw);
  const guestName = shapeArabicForOg(booking.name || "ضيف الغدير");
  const statusBadgeAr = shapeArabicForOg(qrActive ? "تذكرة مفعّلة للدخول" : "قيد المراجعة");
  const locationAr = shapeArabicForOg("جدة — طريق بريمان");
  const guestLabelAr = shapeArabicForOg("اسم الضيف");
  const guestsCountLabelAr = shapeArabicForOg("عدد الضيوف");
  const dateLabelAr = shapeArabicForOg("الموعد");
  const scanHintAr = shapeArabicForOg("أبرز رمز QR عند البوابة للدخول");

  const fonts: Array<{ name: string; data: ArrayBuffer; weight: 400 | 700; style: "normal" }> = [];
  if (regularFont) {
    fonts.push({ name: "Alghdeer", data: regularFont, weight: 400, style: "normal" });
  }
  if (boldFont) {
    fonts.push({ name: "Alghdeer", data: boldFont, weight: 700, style: "normal" });
  }

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "space-between",
          background: "linear-gradient(160deg, #0D0F14 0%, #171A23 55%, #0B0D12 100%)",
          color: "#FFFFFF",
          padding: "54px 56px",
          fontFamily: "Alghdeer, sans-serif",
          position: "relative",
        }}
      >
        {/* Outer luxury gold frame */}
        <div
          style={{
            position: "absolute",
            top: 24,
            left: 24,
            right: 24,
            bottom: 24,
            border: "2px solid rgba(203,161,53,0.45)",
            borderRadius: 34,
            display: "flex",
          }}
        />

        {/* Top Header: Logo + Status Pill */}
        <div
          style={{
            width: "100%",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 18,
            zIndex: 1,
          }}
        >
          {logoDataUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logoDataUrl}
              alt="ALGHDEER camp"
              width={320}
              height={50}
              style={{ objectFit: "contain" }}
            />
          ) : (
            <div style={{ fontSize: 38, fontWeight: 700, color: "#E5C979", letterSpacing: 4 }}>
              ALGHDEER CAMP
            </div>
          )}

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "10px 28px",
              borderRadius: 999,
              border: qrActive
                ? "2px solid rgba(52,211,153,0.55)"
                : "2px solid rgba(251,191,36,0.5)",
              background: qrActive ? "rgba(16,185,129,0.16)" : "rgba(245,158,11,0.16)",
              color: qrActive ? "#6EE7B7" : "#FDE68A",
              fontSize: 22,
              fontWeight: 700,
            }}
          >
            {qrActive ? `ACTIVE PASS  •  ${statusBadgeAr}` : `PENDING  •  ${statusBadgeAr}`}
          </div>

          <div
            style={{
              fontSize: 42,
              fontWeight: 700,
              color: "#F3D786",
              textAlign: "center",
              marginTop: 4,
              maxWidth: 920,
            }}
          >
            {eventTitle}
          </div>
        </div>

        {/* Center QR Pass Card */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            background: "#FAF4E4",
            borderRadius: 34,
            padding: "28px 34px 24px",
            border: "4px solid #CBA135",
            boxShadow: "0 24px 60px rgba(0,0,0,0.55)",
            zIndex: 1,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qrDataUrl} alt={booking.id} width={390} height={390} />
          <div
            style={{
              marginTop: 14,
              fontSize: 34,
              fontWeight: 700,
              color: "#111319",
              letterSpacing: 4,
            }}
          >
            {booking.id}
          </div>
          <div
            style={{
              marginTop: 6,
              fontSize: 19,
              fontWeight: 400,
              color: "#6B5720",
            }}
          >
            {scanHintAr}
          </div>
        </div>

        {/* Bottom Details Grid */}
        <div
          style={{
            width: "100%",
            display: "flex",
            flexDirection: "column",
            gap: 16,
            zIndex: 1,
          }}
        >
          {/* Guest Name Card */}
          <div
            style={{
              width: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              background: "rgba(255,255,255,0.04)",
              border: "1px solid rgba(203,161,53,0.28)",
              borderRadius: 22,
              padding: "16px 24px",
            }}
          >
            <div style={{ fontSize: 18, color: "rgba(255,255,255,0.55)" }}>
              {guestLabelAr}
            </div>
            <div style={{ fontSize: 36, fontWeight: 700, color: "#FFFFFF", marginTop: 4 }}>
              {guestName}
            </div>
          </div>

          {/* Date + Guests Row */}
          <div style={{ width: "100%", display: "flex", gap: 16 }}>
            <div
              style={{
                flex: 2,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                background: "rgba(255,255,255,0.04)",
                border: "1px solid rgba(255,255,255,0.12)",
                borderRadius: 20,
                padding: "14px 20px",
              }}
            >
              <div style={{ fontSize: 17, color: "rgba(255,255,255,0.5)" }}>{dateLabelAr}</div>
              <div style={{ fontSize: 25, fontWeight: 700, color: "#E5C979", marginTop: 4 }}>
                {when}
              </div>
            </div>
            <div
              style={{
                flex: 1,
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                background: "rgba(255,255,255,0.04)",
                border: "1px solid rgba(255,255,255,0.12)",
                borderRadius: 20,
                padding: "14px 20px",
              }}
            >
              <div style={{ fontSize: 17, color: "rgba(255,255,255,0.5)" }}>
                {guestsCountLabelAr}
              </div>
              <div style={{ fontSize: 28, fontWeight: 700, color: "#FFFFFF", marginTop: 4 }}>
                {booking.groupSize}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div
            style={{
              width: "100%",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              paddingTop: 6,
              fontSize: 19,
              color: "rgba(255,255,255,0.48)",
            }}
          >
            <div>www.alghder.com  •  @alghdeer_sa</div>
            <div>{locationAr}</div>
          </div>
        </div>
      </div>
    ),
    {
      width: 1080,
      height: 1350,
      fonts,
      headers: {
        "Cache-Control": "public, max-age=1800, s-maxage=1800",
      },
    }
  );
}
