import { NextResponse } from "next/server";
import { ImageResponse } from "next/og";
import QRCode from "qrcode";
import { isBookingQrActive, type BookingStatus } from "@/lib/bookings-types";
import { buildTicketQrPayload } from "@/lib/ticket-qr";
import { formatDateTime } from "@/lib/format-date";
import { ArabicOgText } from "@/lib/arabic-og-text";

export const runtime = "edge";
export const dynamic = "force-dynamic";

type RouteContext = { params: { id: string } | Promise<{ id: string }> };

type MinimalBooking = {
  id: string;
  name: string;
  company: string;
  group_size: number;
  preferred_at: string;
  status: BookingStatus;
  history?: unknown;
};

let cachedBoldFont: ArrayBuffer | null = null;
let cachedRegularFont: ArrayBuffer | null = null;
const cachedLogos: Record<string, string> = {};

function imageSignSecret(): string {
  return (
    process.env.TICKET_IMAGE_SIGN_SECRET?.trim() ||
    process.env.SUPABASE_SERVER_KEY?.trim() ||
    process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ||
    "alghdeer-ticket-image"
  );
}

async function computeHmacHex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sigBuf = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sigBuf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function verifyTicketSigEdge(bookingId: string, provided: string | null): Promise<boolean> {
  if (!provided) return false;
  const expected = (await computeHmacHex(imageSignSecret(), `alghdeer:ticket-img:${bookingId.trim()}`)).slice(
    0,
    24
  );
  const a = provided.trim();
  if (a.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0;
}

/** Event pages with their own ad artwork are navy and blue; their tickets match them. */
const NIGHT = {
  logoFile: "logo-white.png",
  background: "linear-gradient(165deg, #050818 0%, #0B1138 55%, #16206A 100%)",
  frame: "rgba(143,176,255,0.45)", logo: "#FFFFFF", title: "#FFFFFF",
  card: "#FFFFFF", cardBorder: "#3B6CF0", ink: "#0B1236", hint: "#4B557C",
  box: "rgba(143,176,255,0.10)", boxBorder: "rgba(143,176,255,0.30)", date: "#A9C2FF",
};
const CAMP: typeof NIGHT = {
  logoFile: "logo-dark-bg.png",
  background: "linear-gradient(160deg, #0D0F14 0%, #171A23 55%, #0B0D12 100%)",
  frame: "rgba(203,161,53,0.45)", logo: "#E5C979", title: "#F3D786",
  card: "#FAF4E4", cardBorder: "#CBA135", ink: "#111319", hint: "#6B5720",
  box: "rgba(255,255,255,0.04)", boxBorder: "rgba(203,161,53,0.28)", date: "#E5C979",
};

async function ticketLook(booking: MinimalBooking): Promise<typeof NIGHT> {
  const entries = Array.isArray(booking.history) ? (booking.history as { type?: string; eventSlug?: string }[]) : [];
  const slug = entries.find((e) => e?.type === "event_reg")?.eventSlug;
  if (!slug) return CAMP;
  try {
    const event = await fetchBookingRowEdge(`EVTCFG-${slug}`);
    const config = Array.isArray(event?.history) ? (event.history[0] as { config?: { sections?: { layout?: string }[] } }).config : undefined;
    return config?.sections?.some((s) => s?.layout === "posters") ? NIGHT : CAMP;
  } catch {
    return CAMP;
  }
}

async function fetchBookingRowEdge(id: string): Promise<MinimalBooking | null> {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
  const apiKey = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  const serverKey = process.env.SUPABASE_SERVER_KEY?.trim();
  if (!url || !apiKey || !serverKey) return null;

  const res = await fetch(
    `${url}/rest/v1/bookings?id=eq.${encodeURIComponent(id)}&select=id,name,company,group_size,preferred_at,status,history&limit=1`,
    {
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${apiKey}`,
        "x-alghdeer-key": serverKey,
      },
      cache: "no-store",
    }
  );
  if (!res.ok) return null;
  const rows = (await res.json()) as MinimalBooking[];
  return Array.isArray(rows) && rows[0] ? rows[0] : null;
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]!);
  }
  return btoa(binary);
}

async function loadAssets(origin: string, logoFile: string) {
  if (!cachedBoldFont) {
    try {
      const r = await fetch(
        `${origin}/fonts/thmanyah%20typeface/thmanyahsans/otf/thmanyahsans-Bold.otf`
      );
      if (r.ok) cachedBoldFont = await r.arrayBuffer();
    } catch {}
  }
  if (!cachedRegularFont) {
    try {
      const r = await fetch(
        `${origin}/fonts/thmanyah%20typeface/thmanyahsans/otf/thmanyahsans-Regular.otf`
      );
      if (r.ok) cachedRegularFont = await r.arrayBuffer();
    } catch {}
  }
  if (!cachedLogos[logoFile]) {
    try {
      const r = await fetch(`${origin}/${logoFile}`);
      if (r.ok) cachedLogos[logoFile] = `data:image/png;base64,${arrayBufferToBase64(await r.arrayBuffer())}`;
    } catch {}
  }
  return {
    boldFont: cachedBoldFont,
    regularFont: cachedRegularFont,
    logoDataUrl: cachedLogos[logoFile] || "",
  };
}

function buildQrSvgDataUrl(payload: string, light: string, dark: string): string {
  const qr = QRCode.create(payload, { errorCorrectionLevel: "M" });
  const size = qr.modules.size;
  const margin = 2;
  const total = size + margin * 2;
  const parts: string[] = [];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (qr.modules.get(r, c)) {
        parts.push(`M${c + margin},${r + margin}h1v1h-1z`);
      }
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="${light}"/><path d="${parts.join("")}" fill="${dark}"/></svg>`;
  return `data:image/svg+xml;base64,${btoa(svg)}`;
}

export async function GET(req: Request, context: RouteContext) {
  const { id } = await Promise.resolve(context.params);
  const url = new URL(req.url);
  const sig = url.searchParams.get("sig");

  const sigOk = await verifyTicketSigEdge(id, sig);
  if (!sigOk) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const booking = await fetchBookingRowEdge(id);
  if (!booking) {
    return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
  }

  const when = formatDateTime(booking.preferred_at);
  const qrPayload = buildTicketQrPayload({
    id: booking.id,
    name: booking.name,
    preferredAt: when,
  });
  const look = await ticketLook(booking);
  const { boldFont, regularFont, logoDataUrl } = await loadAssets(url.origin, look.logoFile);
  const qrDataUrl = buildQrSvgDataUrl(qrPayload, look.card, look.ink);
  const qrActive = isBookingQrActive(booking.status);

  const rawCompany =
    booking.company && booking.company !== "—"
      ? booking.company.replace(/^فعالية:\s*/i, "").trim()
      : "";
  const eventTitle = rawCompany || "مخيمات الغدير";
  const guestName = booking.name || "ضيف الغدير";
  const statusBadgeAr = qrActive ? "تذكرة مفعّلة للدخول" : "قيد المراجعة";
  const locationAr = "جدة — طريق بريمان";
  const guestLabelAr = "اسم الضيف";
  const guestsCountLabelAr = "عدد الضيوف";
  const dateLabelAr = "الموعد";
  const scanHintAr = "اعرض رمز QR عند البوابة للدخول";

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
          background: look.background,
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
            border: `2px solid ${look.frame}`,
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
            <div style={{ display: "flex", fontSize: 38, fontWeight: 700, color: look.logo, letterSpacing: 4 }}>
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
            {qrActive ? "ACTIVE PASS" : "PENDING"}
            <div style={{ display: "flex", margin: "0 12px" }}>•</div>
            <ArabicOgText text={statusBadgeAr} size={22} weight={700} />
          </div>

          <div
            style={{
              display: "flex",
              fontSize: 42,
              fontWeight: 700,
              color: look.title,
              textAlign: "center",
              marginTop: 4,
              width: 920,
            }}
          >
            <ArabicOgText text={eventTitle} size={42} weight={700} />
          </div>
        </div>

        {/* Center QR Pass Card */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            background: look.card,
            borderRadius: 34,
            padding: "28px 34px 24px",
            border: `4px solid ${look.cardBorder}`,
            boxShadow: "0 24px 60px rgba(0,0,0,0.55)",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qrDataUrl} alt={booking.id} width={470} height={470} />
          <div
            style={{
              display: "flex",
              marginTop: 14,
              fontSize: 34,
              fontWeight: 700,
              color: look.ink,
              letterSpacing: 4,
            }}
          >
            {booking.id}
          </div>
          <div
            style={{
              display: "flex",
              width: 470,
              marginTop: 6,
              fontSize: 19,
              fontWeight: 400,
              color: look.hint,
            }}
          >
            <ArabicOgText text={scanHintAr} size={19} />
          </div>
        </div>

        {/* Bottom Details Grid */}
        <div
          style={{
            width: "100%",
            display: "flex",
            flexDirection: "column",
            gap: 16,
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
              background: look.box,
              border: `1px solid ${look.boxBorder}`,
              borderRadius: 22,
              padding: "16px 24px",
            }}
          >
            <div style={{ display: "flex", fontSize: 18, color: "rgba(255,255,255,0.55)" }}>
              <ArabicOgText text={guestLabelAr} size={18} />
            </div>
            <div style={{ display: "flex", width: "100%", fontSize: 36, fontWeight: 700, color: "#FFFFFF", marginTop: 4 }}>
              <ArabicOgText text={guestName} size={36} weight={700} />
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
                background: look.box,
                border: `1px solid ${look.boxBorder}`,
                borderRadius: 20,
                padding: "14px 20px",
              }}
            >
              <div style={{ display: "flex", fontSize: 17, color: "rgba(255,255,255,0.5)" }}><ArabicOgText text={dateLabelAr} size={17} /></div>
              <div style={{ display: "flex", fontSize: 25, fontWeight: 700, color: look.date, marginTop: 4 }}>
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
                background: look.box,
                border: `1px solid ${look.boxBorder}`,
                borderRadius: 20,
                padding: "14px 20px",
              }}
            >
              <div style={{ display: "flex", fontSize: 17, color: "rgba(255,255,255,0.5)" }}>
                <ArabicOgText text={guestsCountLabelAr} size={17} />
              </div>
              <div style={{ display: "flex", fontSize: 28, fontWeight: 700, color: "#FFFFFF", marginTop: 4 }}>
                {String(booking.group_size || 1)}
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
            <div style={{ display: "flex" }}>www.alghder.com  •  @alghdeer_sa</div>
            <div style={{ display: "flex" }}><ArabicOgText text={locationAr} size={19} /></div>
          </div>
        </div>
      </div>
    ),
    {
      width: 1080,
      height: 1350,
      fonts,
      headers: {
        "Cache-Control": "public, max-age=60, s-maxage=60",
      },
    }
  );
}
