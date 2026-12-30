import { randomUUID } from "crypto";
import type { BookingCheckInEntry, BookingStatus } from "./bookings-types";
import { isBookingStatus } from "./bookings-types";
import {
  MAX_TICKETS_PER_TYPE,
  sanitizeSections,
  sanitizeTicketTypes,
  type EventSection,
  type EventTicketLine,
  type EventTicketType,
} from "./event-sections";
import {
  cloneDefaultFields,
  slugifyEvent,
  type EventAttendanceMode,
  type EventCampaign,
  type EventCampaignSummary,
  type EventFieldConfig,
  type EventFieldType,
  type EventRegistrationRecord,
  type PublicEventCampaign,
} from "./events-types";

import { sanitizeBank, type EventBank } from "./bank-account";
import { onlinePaymentEnabled } from "./moyasar";
import { sanitizeHomeAd, type EventHomeAd } from "./home-ad";

const CONFIG_PREFIX = "EVTCFG-";
const SEED_SENTINEL_ID = "EVTCFG-__SEEDED__";
const REG_PREFIX = "EVT-";

export type DatabaseRow = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  company: string;
  group_size: number;
  notes: string;
  preferred_at: string;
  status: BookingStatus;
  source: "website" | "staff";
  created_at: string;
  updated_at: string | null;
  history: unknown;
};

type StoredConfigEntry = {
  type: "event_config";
  config: Partial<EventCampaign>;
};

/** One hosted invoice opened for a registration. */
export type StoredPayment = {
  type: "payment";
  provider: "moyasar";
  invoiceId: string;
  url: string;
  /** Halalas */
  amount: number;
  status: "open" | "paid" | "closed";
  at: string;
  expiresAt: string;
  paymentId?: string;
  paidAt?: string;
  method?: string;
  card?: string;
  reference?: string;
  authCode?: string;
  message?: string;
};

export type StoredRegEntry = {
  type: "event_reg";
  eventSlug: string;
  eventTitle?: string;
  mode?: EventAttendanceMode;
  answers?: Record<string, string>;
  unitPrice?: number;
  totalPrice?: number;
  tickets?: { id: string; count: number }[];
  ticketLabel?: string;
  priceStage?: "quoted" | "accepted";
  /** Lets only the visitor who received the price confirm or change it. */
  quoteToken?: string;
};

function dbConfig(staffAccessToken?: string) {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
  const apiKey = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  const serverKey = process.env.SUPABASE_SERVER_KEY?.trim();
  if (!url || !apiKey || (!staffAccessToken && !serverKey)) {
    throw new Error("Supabase server environment is not configured.");
  }
  return {
    endpoint: `${url}/rest/v1/bookings`,
    headers: {
      apikey: apiKey,
      Authorization: `Bearer ${staffAccessToken || apiKey}`,
      ...(staffAccessToken ? {} : { "x-alghdeer-key": serverKey as string }),
      "Content-Type": "application/json",
    },
  };
}

export async function dbRequest(
  path: string,
  init: RequestInit = {},
  staffAccessToken?: string
): Promise<Response> {
  const { endpoint, headers } = dbConfig(staffAccessToken);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(`${endpoint}${path}`, {
      ...init,
      headers: { ...headers, ...init.headers },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      const details = await response.text();
      throw new Error(`Events DB request failed (${response.status}): ${details.slice(0, 500)}`);
    }
    return response;
  } finally {
    clearTimeout(timer);
  }
}

const VALID_FIELD_TYPES: EventFieldType[] = [
  "text",
  "tel",
  "email",
  "url",
  "number",
  "textarea",
  "select",
];

function stripCtrl(v: unknown): string {
  // eslint-disable-next-line no-control-regex
  return String(v ?? "").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "").trim();
}

export function sanitizeFieldConfigs(input: unknown): EventFieldConfig[] {
  if (!Array.isArray(input) || input.length === 0) {
    return cloneDefaultFields(["full_name", "phone", "email", "tiktok", "instagram"]);
  }
  const seen = new Set<string>();
  const out: EventFieldConfig[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const obj = raw as Record<string, unknown>;
    const rawId = stripCtrl(obj.id).toLowerCase().replace(/[^a-z0-9_]/g, "_").slice(0, 40);
    if (!rawId || seen.has(rawId)) continue;
    seen.add(rawId);
    const type = VALID_FIELD_TYPES.includes(obj.type as EventFieldType)
      ? (obj.type as EventFieldType)
      : "text";
    const labelAr = stripCtrl(obj.labelAr).slice(0, 80) || rawId;
    const labelEn = stripCtrl(obj.labelEn).slice(0, 80) || labelAr;
    const placeholderAr = stripCtrl(obj.placeholderAr).slice(0, 120);
    const placeholderEn = stripCtrl(obj.placeholderEn).slice(0, 120);
    const options =
      type === "select" && Array.isArray(obj.options)
        ? obj.options.map((o) => stripCtrl(o).slice(0, 80)).filter(Boolean).slice(0, 30)
        : undefined;
    out.push({
      id: rawId,
      labelAr,
      labelEn,
      ...(placeholderAr ? { placeholderAr } : {}),
      ...(placeholderEn ? { placeholderEn } : {}),
      type,
      enabled: Boolean(obj.enabled),
      required: Boolean(obj.enabled && obj.required),
      ...(obj.custom ? { custom: true } : {}),
      ...(options && options.length > 0 ? { options } : {}),
    });
  }
  return out.length > 0
    ? out
    : cloneDefaultFields(["full_name", "phone", "email", "tiktok", "instagram"]);
}

function parseConfigRow(row: DatabaseRow): EventCampaign | null {
  if (!row.id.startsWith(CONFIG_PREFIX) || row.id === SEED_SENTINEL_ID) return null;
  const arr = Array.isArray(row.history) ? row.history : [];
  const meta = arr.find(
    (entry): entry is StoredConfigEntry =>
      Boolean(entry) &&
      typeof entry === "object" &&
      (entry as { type?: unknown }).type === "event_config"
  );
  const cfg = meta?.config ?? {};
  const slug =
    stripCtrl(cfg.slug) || row.id.slice(CONFIG_PREFIX.length);
  const mode: EventAttendanceMode = cfg.mode === "group" ? "group" : "individual";
  const maxGroupSize =
    mode === "group"
      ? Math.max(2, Math.min(500, Math.trunc(Number(cfg.maxGroupSize) || 15)))
      : 1;
  const minGroupSize =
    mode === "group"
      ? Math.max(1, Math.min(maxGroupSize, Math.trunc(Number(cfg.minGroupSize) || 2)))
      : 1;
  const capacity = Math.max(0, Math.min(5000, Math.trunc(Number(cfg.capacity ?? row.group_size) || 0)));
  const rawPrice = Number(cfg.pricePerPerson);
  const pricePerPerson = Number.isFinite(rawPrice) && rawPrice > 0 ? Math.min(100000, Math.round(rawPrice * 100) / 100) : 0;

  return {
    id: row.id,
    slug,
    titleAr: stripCtrl(cfg.titleAr) || row.name,
    titleEn: stripCtrl(cfg.titleEn) || row.company || row.name,
    subtitleAr: stripCtrl(cfg.subtitleAr),
    subtitleEn: stripCtrl(cfg.subtitleEn),
    descriptionAr: stripCtrl(cfg.descriptionAr),
    descriptionEn: stripCtrl(cfg.descriptionEn),
    internalNote: stripCtrl(cfg.internalNote),
    ...(stripCtrl(cfg.googleSheetUrl) ? { googleSheetUrl: stripCtrl(cfg.googleSheetUrl).slice(0, 500) } : {}),
    ...(stripCtrl(cfg.googleSheetWebhookUrl)
      ? { googleSheetWebhookUrl: stripCtrl(cfg.googleSheetWebhookUrl).slice(0, 500) }
      : {}),
    eventDate: new Date(cfg.eventDate || row.preferred_at).toISOString(),
    locationAr: stripCtrl(cfg.locationAr) || "مخيم الغدير — طريق بريمان، جدة",
    locationEn: stripCtrl(cfg.locationEn) || "ALGHDEER Camp — Briman Road, Jeddah",
    mode,
    minGroupSize,
    maxGroupSize,
    capacity,
    showOnLanding: Boolean(cfg.showOnLanding),
    showPrice: Boolean(cfg.showPrice),
    pricePerPerson,
    ...(stripCtrl(cfg.priceNoteAr) ? { priceNoteAr: stripCtrl(cfg.priceNoteAr).slice(0, 120) } : {}),
    ...(stripCtrl(cfg.priceNoteEn) ? { priceNoteEn: stripCtrl(cfg.priceNoteEn).slice(0, 120) } : {}),
    isOpen: cfg.isOpen !== false,
    autoConfirm: Boolean(cfg.autoConfirm),
    fields: sanitizeFieldConfigs(cfg.fields),
    sections: sanitizeSections(cfg.sections),
    ticketTypes: sanitizeTicketTypes(cfg.ticketTypes),
    ...(sanitizeBank(cfg.bank) ? { bank: sanitizeBank(cfg.bank) } : {}),
    ...(cfg.homeAd ? { homeAd: sanitizeHomeAd(cfg.homeAd) } : {}),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at || row.created_at).toISOString(),
  };
}

function computeCheckedInCount(history: unknown, maxGuests: number): number {
  if (!Array.isArray(history)) return 0;
  let sum = 0;
  for (const entry of history) {
    if (
      entry &&
      typeof entry === "object" &&
      (entry as { type?: unknown }).type === "checkin" &&
      typeof (entry as BookingCheckInEntry).delta === "number"
    ) {
      sum += Math.trunc((entry as BookingCheckInEntry).delta);
    }
  }
  return Math.max(0, Math.min(maxGuests, sum));
}

export function parseRegistrationRow(row: DatabaseRow): EventRegistrationRecord | null {
  if (!row.id.startsWith(REG_PREFIX)) return null;
  const arr = Array.isArray(row.history) ? row.history : [];
  const meta = arr.find(
    (entry): entry is StoredRegEntry =>
      Boolean(entry) &&
      typeof entry === "object" &&
      (entry as { type?: unknown }).type === "event_reg"
  );
  const answers: Record<string, string> = {};
  if (meta?.answers && typeof meta.answers === "object") {
    for (const [k, v] of Object.entries(meta.answers)) {
      answers[k] = stripCtrl(v);
    }
  }
  const waSentEntry = arr.find(
    (entry): entry is { type: "whatsapp_sent"; at?: unknown } =>
      Boolean(entry) &&
      typeof entry === "object" &&
      (entry as { type?: unknown }).type === "whatsapp_sent"
  );
  const whatsappSentAt =
    typeof waSentEntry?.at === "string" && Number.isFinite(Date.parse(waSentEntry.at))
      ? new Date(waSentEntry.at).toISOString()
      : undefined;
  const receipts = arr.flatMap((e) => {
    const r = e as { type?: unknown; id?: unknown; at?: unknown } | null;
    return r?.type === "receipt" && typeof r.id === "string" && typeof r.at === "string" ? [{ id: r.id, at: r.at }] : [];
  });
  const payments = arr.filter((e): e is StoredPayment => (e as { type?: unknown } | null)?.type === "payment");
  const pay = payments.find((p) => p.status === "paid") ?? payments.at(-1);
  return {
    id: row.id,
    eventSlug: stripCtrl(meta?.eventSlug) || "general",
    eventTitle: stripCtrl(meta?.eventTitle) || row.company || "فعالية الغدير",
    mode: meta?.mode === "group" ? "group" : "individual",
    name: row.name,
    phone: row.phone,
    email: row.email || "",
    groupSize: row.group_size,
    status: isBookingStatus(row.status) ? row.status : "pending",
    answers,
    notes: row.notes || "",
    eventDate: new Date(row.preferred_at).toISOString(),
    checkedInCount: computeCheckedInCount(row.history, row.group_size),
    ...(typeof meta?.unitPrice === "number" && Number.isFinite(meta.unitPrice)
      ? { unitPrice: meta.unitPrice }
      : {}),
    ...(typeof meta?.totalPrice === "number" && Number.isFinite(meta.totalPrice)
      ? { totalPrice: meta.totalPrice }
      : {}),
    ...(stripCtrl(meta?.ticketLabel) ? { ticketLabel: stripCtrl(meta?.ticketLabel) } : {}),
    ...(meta?.priceStage === "quoted" && row.status === "pending" ? { isLead: true } : {}),
    ...(receipts.length ? { receipts } : {}),
    ...(pay
      ? {
          payment: {
            status: pay.status, amount: pay.amount / 100, at: pay.at, paidAt: pay.paidAt, paymentId: pay.paymentId,
            method: pay.method, card: pay.card, reference: pay.reference, authCode: pay.authCode, message: pay.message,
          },
        }
      : {}),
    ...(whatsappSentAt ? { whatsappSentAt } : {}),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
  };
}

function buildDefaultTestEvent(): EventCampaign {
  const now = new Date();
  // Thursday, 10 December 2026 at 19:00 KSA (16:00 UTC)
  const target = new Date("2026-12-10T16:00:00.000Z");
  const iso = now.toISOString();
  const slug = "alghdeer-creators-night";
  return {
    id: `${CONFIG_PREFIX}${slug}`,
    slug,
    titleAr: "أمسية الغدير الخاصة",
    titleEn: "ALGHDEER Private Night",
    subtitleAr: "لقاء خاص تحت نجوم الصحراء — تسجيل فردي",
    subtitleEn: "An intimate desert gathering under the stars — individual pass",
    descriptionAr:
      "ليلة شتوية استثنائية في مخيم الغدير بطريق بريمان — جدة، تجمع الضيافة السعودية الأصيلة بالأجواء الحية وتجربة تصوير فريدة. سجّل بياناتك لتصدر تذكرتك الرقمية فورًا.",
    descriptionEn:
      "An exceptional winter evening at ALGHDEER Camp on Briman Road, Jeddah — blending authentic Saudi hospitality, live desert ambiance, and unforgettable moments. Register below to issue your digital pass.",
    internalNote:
      "الفورم التجريبي (حملة UGC / AGC / Micro-influencers) — ملاحظة داخلية للفريق فقط ولا تظهر للزوار في الصفحة.",
    eventDate: target.toISOString(),
    locationAr: "مخيم الغدير — طريق بريمان، جدة",
    locationEn: "ALGHDEER Camp — Briman Road, Jeddah",
    mode: "individual",
    minGroupSize: 1,
    maxGroupSize: 1,
    capacity: 60,
    showOnLanding: true,
    showPrice: false,
    pricePerPerson: 0,
    isOpen: true,
    autoConfirm: false,
    fields: cloneDefaultFields(["full_name", "phone", "email", "tiktok", "instagram"]),
    sections: [],
    ticketTypes: [],
    createdAt: iso,
    updatedAt: iso,
  };
}

function buildDefaultOpenEvent(): EventCampaign {
  const now = new Date();
  // Same day: Thursday, 10 December 2026 at 19:00 KSA (16:00 UTC)
  const target = new Date("2026-12-10T16:00:00.000Z");
  const iso = now.toISOString();
  const slug = "alghdeer-open-night-dec10";
  const fields = cloneDefaultFields(["full_name", "phone", "email", "company", "notes"]).map((f) =>
    f.id === "email" || f.id === "company" || f.id === "notes"
      ? { ...f, required: false }
      : f
  );
  return {
    id: `${CONFIG_PREFIX}${slug}`,
    slug,
    titleAr: "أمسية الغدير — للأفراد والشركات",
    titleEn: "ALGHDEER Evening — Individuals & Companies",
    subtitleAr: "تسجيل مفتوح للأفراد والعائلات والشركات تحت سماء جدة",
    subtitleEn: "Open registration for individuals, families & companies under Jeddah's stars",
    descriptionAr:
      "استمتعوا بسهرة شتوية متكاملة في مخيم الغدير بطريق بريمان — جدة، تجمع الضيافة السعودية الأصيلة والعروض الحية والجلسات المفتوحة. سجّل لنفسك أو لمجموعتك وشركتك لتصدر تذكرتك المبدئية فورًا.",
    descriptionEn:
      "Enjoy a full winter desert evening at ALGHDEER Camp on Briman Road, Jeddah — authentic Saudi hospitality, live shows, and open-air lounges. Register solo or for your group/company to receive your provisional pass immediately.",
    internalNote:
      "فعالية الخميس 10 ديسمبر المفتوحة للأفراد والشركات (البيانات العادية + عدد الأفراد من 1 إلى 50) — يمكنك إظهارها أو إخفاؤها وتعديلها من الداش بورد في أي وقت.",
    eventDate: target.toISOString(),
    locationAr: "مخيم الغدير — طريق بريمان، جدة",
    locationEn: "ALGHDEER Camp — Briman Road, Jeddah",
    mode: "group",
    minGroupSize: 1,
    maxGroupSize: 50,
    capacity: 200,
    showOnLanding: true,
    showPrice: false,
    pricePerPerson: 0,
    isOpen: true,
    autoConfirm: false,
    fields,
    sections: [],
    ticketTypes: [],
    createdAt: iso,
    updatedAt: iso,
  };
}

function campaignToDatabaseRow(campaign: EventCampaign): DatabaseRow {
  return {
    id: `${CONFIG_PREFIX}${campaign.slug}`,
    name: campaign.titleAr.slice(0, 120) || "فعالية الغدير",
    phone: "—",
    email: "",
    company: (campaign.titleEn || campaign.titleAr).slice(0, 120),
    group_size: Math.max(1, Math.min(5000, campaign.capacity || 100)),
    notes: campaign.internalNote.slice(0, 3800),
    preferred_at: campaign.eventDate,
    status: campaign.isOpen ? "confirmed" : "completed",
    source: "staff",
    created_at: campaign.createdAt,
    updated_at: campaign.updatedAt,
    history: [
      {
        type: "event_config",
        config: campaign,
      },
    ],
  };
}

async function ensureSeeded(rows: DatabaseRow[], staffAccessToken?: string): Promise<DatabaseRow[]> {
  if (rows.length > 0) return rows;
  const now = new Date().toISOString();
  const sentinel: DatabaseRow = {
    id: SEED_SENTINEL_ID,
    name: "Events Seed Sentinel",
    phone: "—",
    email: "",
    company: "System",
    group_size: 1,
    notes: "Marks initial default event campaign seeded",
    preferred_at: now,
    status: "completed",
    source: "staff",
    created_at: now,
    updated_at: now,
    history: [{ type: "event_seed_sentinel", at: now }],
  };
  const defaultEvent = buildDefaultTestEvent();
  const openEvent = buildDefaultOpenEvent();
  const eventRow = campaignToDatabaseRow(defaultEvent);
  const openEventRow = campaignToDatabaseRow(openEvent);
  try {
    await dbRequest(
      "?on_conflict=id",
      {
        method: "POST",
        headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
        body: JSON.stringify([sentinel, eventRow, openEventRow]),
      },
      staffAccessToken
    );
    return [sentinel, eventRow, openEventRow];
  } catch (err) {
    console.warn("[events] seed skipped/failed:", err);
    return rows;
  }
}

async function fetchConfigRows(staffAccessToken?: string): Promise<DatabaseRow[]> {
  const res = await dbRequest(
    `?id=like.${encodeURIComponent(`${CONFIG_PREFIX}*`)}&select=*&order=created_at.desc`,
    {},
    staffAccessToken
  );
  const rows = (await res.json()) as DatabaseRow[];
  return ensureSeeded(rows, staffAccessToken);
}

async function fetchRegistrationRows(staffAccessToken?: string): Promise<DatabaseRow[]> {
  const res = await dbRequest(
    `?id=like.${encodeURIComponent(`${REG_PREFIX}*`)}&select=*&order=created_at.desc`,
    {},
    staffAccessToken
  );
  const rows = (await res.json()) as DatabaseRow[];
  return rows.filter(
    (row) =>
      !Array.isArray(row.history) ||
      !row.history.some(
        (e) => Boolean(e) && typeof e === "object" && (e as { type?: unknown }).type === "draft_archive"
      )
  );
}

export async function listEventCampaigns(staffAccessToken?: string): Promise<EventCampaign[]> {
  const rows = await fetchConfigRows(staffAccessToken);
  return rows
    .map(parseConfigRow)
    .filter((c): c is EventCampaign => c !== null)
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export async function listEventRegistrations(
  slug?: string,
  staffAccessToken?: string
): Promise<EventRegistrationRecord[]> {
  const rows = await fetchRegistrationRows(staffAccessToken);
  const all = rows
    .map(parseRegistrationRow)
    .filter((r): r is EventRegistrationRecord => r !== null);
  return slug ? all.filter((r) => r.eventSlug === slug) : all;
}

export async function listEventCampaignSummaries(
  staffAccessToken?: string
): Promise<EventCampaignSummary[]> {
  const [campaigns, regs] = await Promise.all([
    listEventCampaigns(staffAccessToken),
    listEventRegistrations(undefined, staffAccessToken),
  ]);
  return campaigns.map((campaign) => {
    const mine = regs.filter((r) => r.eventSlug === campaign.slug);
    const active = mine.filter((r) => r.status !== "cancelled" && !r.isLead);
    return {
      ...campaign,
      registeredCount: active.length,
      registeredGuests: active.reduce((acc, r) => acc + r.groupSize, 0),
      leadCount: mine.filter((r) => r.isLead).length,
      confirmedCount: active.filter((r) => r.status === "confirmed" || r.status === "deposit").length,
      pendingCount: active.filter((r) => r.status === "pending").length,
      checkedInGuests: active.reduce((acc, r) => acc + r.checkedInCount, 0),
    };
  });
}

function toPublicEvent(
  campaign: EventCampaign,
  regs: EventRegistrationRecord[]
): PublicEventCampaign {
  const active = regs.filter(
    (r) => r.eventSlug === campaign.slug && r.status !== "cancelled" && !r.isLead
  );
  const registeredGuests = active.reduce((acc, r) => acc + r.groupSize, 0);
  const spotsLeft =
    campaign.capacity > 0 ? Math.max(0, campaign.capacity - registeredGuests) : null;
  const {
    internalNote: _hidden,
    googleSheetUrl: _sheetUrl,
    googleSheetWebhookUrl: _webhookUrl,
    ticketTypes,
    ...publicFields
  } = campaign;
  void _hidden;
  void _sheetUrl;
  void _webhookUrl;
  return {
    ...publicFields,
    // With ticket categories the prices belong to the types, and reach the browser only when staff show them.
    ...(ticketTypes.length > 0 ? { showPrice: false, pricePerPerson: 0 } : {}),
    ticketTypes: ticketTypes.map(({ price, ...t }) => (campaign.showPrice ? { ...t, price } : t)),
    registeredCount: active.length,
    registeredGuests,
    spotsLeft,
    payOnline: onlinePaymentEnabled(),
    // The old transfer details must not compete with paying online.
    ...(onlinePaymentEnabled() ? { bank: undefined } : {}),
  };
}

export async function listPublicLandingEvents(): Promise<PublicEventCampaign[]> {
  const [campaigns, regs] = await Promise.all([
    listEventCampaigns(),
    listEventRegistrations(),
  ]);
  return campaigns
    .filter((c) => c.showOnLanding)
    .sort((a, b) => Date.parse(a.eventDate) - Date.parse(b.eventDate))
    .map((c) => toPublicEvent(c, regs));
}

export async function getEventCampaignBySlug(
  slug: string,
  staffAccessToken?: string
): Promise<EventCampaign | null> {
  const cleanSlug = slugifyEvent(slug);
  const rows = await fetchConfigRows(staffAccessToken);
  const match = rows.find((r) => r.id === `${CONFIG_PREFIX}${cleanSlug}`);
  return match ? parseConfigRow(match) : null;
}

export async function getPublicEventBySlug(slug: string): Promise<PublicEventCampaign | null> {
  const [campaign, regs] = await Promise.all([
    getEventCampaignBySlug(slug),
    listEventRegistrations(slugifyEvent(slug)),
  ]);
  if (!campaign) return null;
  return toPublicEvent(campaign, regs);
}

export type SaveEventCampaignInput = {
  slug?: string;
  originalSlug?: string;
  titleAr: string;
  titleEn?: string;
  subtitleAr?: string;
  subtitleEn?: string;
  descriptionAr?: string;
  descriptionEn?: string;
  internalNote?: string;
  googleSheetUrl?: string;
  googleSheetWebhookUrl?: string;
  eventDate?: string;
  locationAr?: string;
  locationEn?: string;
  mode?: EventAttendanceMode;
  minGroupSize?: number;
  maxGroupSize?: number;
  capacity?: number;
  showOnLanding?: boolean;
  showPrice?: boolean;
  pricePerPerson?: number;
  priceNoteAr?: string;
  priceNoteEn?: string;
  isOpen?: boolean;
  autoConfirm?: boolean;
  fields?: EventFieldConfig[];
  sections?: EventSection[];
  ticketTypes?: EventTicketType[];
  homeAd?: EventHomeAd;
  /** An empty IBAN removes the account. */
  bank?: EventBank;
};

export async function saveEventCampaign(
  input: SaveEventCampaignInput,
  staffAccessToken: string
): Promise<EventCampaign> {
  const titleAr = stripCtrl(input.titleAr).slice(0, 120);
  if (titleAr.length < 2) {
    throw new Error("يرجى إدخال عنوان الفعالية (حرفان على الأقل).");
  }
  if (input.bank?.iban && !sanitizeBank(input.bank)) {
    throw new Error("رقم الآيبان غير صحيح. راجعه وأعد الحفظ.");
  }
  const slug = slugifyEvent(input.originalSlug || input.slug || input.titleEn || titleAr);
  const existing = await getEventCampaignBySlug(slug, staffAccessToken);
  const now = new Date().toISOString();

  const mode: EventAttendanceMode = input.mode === "group" ? "group" : "individual";
  const maxGroupSize =
    mode === "group"
      ? Math.max(2, Math.min(500, Math.trunc(Number(input.maxGroupSize) || 15)))
      : 1;
  const minGroupSize =
    mode === "group"
      ? Math.max(1, Math.min(maxGroupSize, Math.trunc(Number(input.minGroupSize) || 2)))
      : 1;
  const capacity = Math.max(0, Math.min(5000, Math.trunc(Number(input.capacity ?? existing?.capacity ?? 60))));
  const parsedDate = input.eventDate ? Date.parse(input.eventDate) : NaN;
  const eventDate = Number.isFinite(parsedDate)
    ? new Date(parsedDate).toISOString()
    : existing?.eventDate || new Date(Date.now() + 7 * 86400000).toISOString();

  const rawPrice = Number(input.pricePerPerson ?? existing?.pricePerPerson ?? 0);
  const pricePerPerson = Number.isFinite(rawPrice) && rawPrice > 0 ? Math.min(100000, Math.round(rawPrice * 100) / 100) : 0;
  const priceNoteAr = stripCtrl(input.priceNoteAr ?? existing?.priceNoteAr ?? "").slice(0, 120);
  const priceNoteEn = stripCtrl(input.priceNoteEn ?? existing?.priceNoteEn ?? "").slice(0, 120);
  const googleSheetUrl = stripCtrl(
    input.googleSheetUrl !== undefined ? input.googleSheetUrl : existing?.googleSheetUrl ?? ""
  ).slice(0, 500);
  const googleSheetWebhookUrl = stripCtrl(
    input.googleSheetWebhookUrl !== undefined
      ? input.googleSheetWebhookUrl
      : existing?.googleSheetWebhookUrl ?? ""
  ).slice(0, 500);

  const campaign: EventCampaign = {
    id: `${CONFIG_PREFIX}${slug}`,
    slug,
    titleAr,
    titleEn: stripCtrl(input.titleEn ?? existing?.titleEn ?? titleAr).slice(0, 120),
    subtitleAr: stripCtrl(input.subtitleAr ?? existing?.subtitleAr ?? "").slice(0, 200),
    subtitleEn: stripCtrl(input.subtitleEn ?? existing?.subtitleEn ?? "").slice(0, 200),
    descriptionAr: stripCtrl(input.descriptionAr ?? existing?.descriptionAr ?? "").slice(0, 1500),
    descriptionEn: stripCtrl(input.descriptionEn ?? existing?.descriptionEn ?? "").slice(0, 1500),
    internalNote: stripCtrl(input.internalNote ?? existing?.internalNote ?? "").slice(0, 1500),
    ...(googleSheetUrl ? { googleSheetUrl } : {}),
    ...(googleSheetWebhookUrl ? { googleSheetWebhookUrl } : {}),
    eventDate,
    locationAr: stripCtrl(input.locationAr ?? existing?.locationAr ?? "مخيم الغدير — طريق بريمان، جدة").slice(0, 160),
    locationEn: stripCtrl(input.locationEn ?? existing?.locationEn ?? "ALGHDEER Camp — Briman Road, Jeddah").slice(0, 160),
    mode,
    minGroupSize,
    maxGroupSize,
    capacity,
    showOnLanding: input.showOnLanding ?? existing?.showOnLanding ?? false,
    showPrice: input.showPrice ?? existing?.showPrice ?? false,
    pricePerPerson,
    ...(priceNoteAr ? { priceNoteAr } : {}),
    ...(priceNoteEn ? { priceNoteEn } : {}),
    isOpen: input.isOpen ?? existing?.isOpen ?? true,
    autoConfirm: input.autoConfirm ?? existing?.autoConfirm ?? false,
    fields: input.fields ? sanitizeFieldConfigs(input.fields) : existing?.fields || cloneDefaultFields(),
    sections: sanitizeSections(input.sections ?? existing?.sections),
    ticketTypes: sanitizeTicketTypes(input.ticketTypes ?? existing?.ticketTypes),
    ...(sanitizeBank(input.bank ?? existing?.bank) ? { bank: sanitizeBank(input.bank ?? existing?.bank) } : {}),
    ...(input.homeAd ?? existing?.homeAd ? { homeAd: sanitizeHomeAd(input.homeAd ?? existing?.homeAd) } : {}),
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };

  const row = campaignToDatabaseRow(campaign);
  const res = await dbRequest(
    "?on_conflict=id&select=*",
    {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify(row),
    },
    staffAccessToken
  );
  const saved = (await res.json()) as DatabaseRow[];
  const parsed = saved[0] ? parseConfigRow(saved[0]) : null;
  if (!parsed) throw new Error("تعذر حفظ الفعالية في قاعدة البيانات.");

  // If the campaign's eventDate changed, sync preferred_at across all existing registrations
  if (existing && existing.eventDate !== parsed.eventDate) {
    try {
      const regs = await listEventRegistrations(parsed.slug, staffAccessToken);
      const staleIds = regs
        .filter((r) => r.eventDate !== parsed.eventDate)
        .map((r) => r.id);
      if (staleIds.length > 0) {
        const idList = staleIds.map((id) => `"${id}"`).join(",");
        await dbRequest(
          `?id=in.(${encodeURIComponent(idList)})`,
          {
            method: "PATCH",
            headers: { Prefer: "return=minimal" },
            body: JSON.stringify({
              preferred_at: parsed.eventDate,
              updated_at: new Date().toISOString(),
            }),
          },
          staffAccessToken
        );
      }
    } catch (err) {
      console.warn("[events] failed to propagate eventDate change to registrations:", err);
    }
  }

  return parsed;
}

export async function deleteEventCampaign(
  slug: string,
  staffAccessToken: string
): Promise<boolean> {
  const id = `${CONFIG_PREFIX}${slugifyEvent(slug)}`;
  const res = await dbRequest(
    `?id=eq.${encodeURIComponent(id)}&select=id`,
    {
      method: "DELETE",
      headers: { Prefer: "return=representation" },
    },
    staffAccessToken
  );
  return ((await res.json()) as { id: string }[]).length > 0;
}

/** Null when the seats fit, otherwise the message to show. Unconfirmed price views hold no seat. */
export async function capacityError(event: EventCampaign, guests: number): Promise<string | null> {
  if (event.capacity <= 0) return null;
  const used = (await listEventRegistrations(event.slug))
    .filter((r) => r.status !== "cancelled" && !r.isLead)
    .reduce((acc, r) => acc + r.groupSize, 0);
  if (used + guests <= event.capacity) return null;
  const left = Math.max(0, event.capacity - used);
  return left === 0
    ? "اكتمل العدد المسموح به في هذه الفعالية."
    : `المتبقي فقط ${left} مقعد في هذه الفعالية.`;
}

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;

export type CreateEventRegResult =
  | { ok: true; registration: EventRegistrationRecord; event: EventCampaign; quoteToken?: string; lines?: EventTicketLine[] }
  | { ok: false; error: string; statusCode: number };

/** Turns the requested counts into priced lines; null when a type or count is not valid. */
function ticketLines(types: EventTicketType[], input: unknown): EventTicketLine[] | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return [];
  const counts = input as Record<string, unknown>;
  if (Object.keys(counts).some((id) => !types.some((t) => t.id === id))) return null;
  const lines: EventTicketLine[] = [];
  for (const t of types) {
    const count = Object.prototype.hasOwnProperty.call(counts, t.id) ? counts[t.id] : 0;
    if (typeof count !== "number" || !Number.isInteger(count) || count < 0 || count > MAX_TICKETS_PER_TYPE) return null;
    if (count > 0) lines.push({ ...t, count });
  }
  return lines;
}

export async function createEventRegistration(
  slug: string,
  payload: {
    answers: Record<string, unknown>;
    groupSize?: number;
    /** Ticket type id to number of tickets. */
    tickets?: unknown;
    /** Set when the visitor goes back from the price and changes something. */
    quoteId?: string;
    quoteToken?: string;
  }
): Promise<CreateEventRegResult> {
  const event = await getEventCampaignBySlug(slug);
  if (!event) {
    return { ok: false, error: "الفعالية غير موجودة أو تم إغلاق رابطها.", statusCode: 404 };
  }
  if (!event.isOpen) {
    return { ok: false, error: "التسجيل في هذه الفعالية مغلق حاليًا.", statusCode: 409 };
  }

  const enabledFields = event.fields.filter((f) => f.enabled);
  const answers: Record<string, string> = {};
  for (const field of enabledFields) {
    let val = stripCtrl(payload.answers?.[field.id]).slice(0, 400);
    // Arabic keyboards type ٠٥… or ۰۵…; WhatsApp and the dashboard need plain digits.
    if (field.type === "tel" || field.id === "phone") val = val.replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) & 15));
    if (field.required && !val) {
      return {
        ok: false,
        error: `يرجى تعبئة الحقل المطلوب: ${field.labelAr}`,
        statusCode: 400,
      };
    }
    if (val && field.type === "email" && !EMAIL_RE.test(val)) {
      return { ok: false, error: "يرجى إدخال بريد إلكتروني صحيح.", statusCode: 400 };
    }
    if (val && field.type === "tel") {
      const digits = val.replace(/\D/g, "");
      if (digits.length < 8) {
        return { ok: false, error: "يرجى إدخال رقم جوال صحيح.", statusCode: 400 };
      }
    }
    if (val) answers[field.id] = val;
  }

  const tiered = event.ticketTypes.length > 0;
  const lines = tiered ? ticketLines(event.ticketTypes, payload.tickets) : [];
  if (!lines || (tiered && lines.length === 0)) {
    return { ok: false, error: "يرجى اختيار تذكرة واحدة على الأقل.", statusCode: 400 };
  }
  const ticketLabel = lines.map((l) => (l.count > 1 || lines.length > 1 ? `${l.labelAr} × ${l.count}` : l.labelAr)).join("، ");

  const groupSize = tiered
    ? lines.reduce((sum, l) => sum + l.guests * l.count, 0)
    : event.mode === "individual"
      ? 1
      : Math.max(
          event.minGroupSize,
          Math.min(event.maxGroupSize, Math.trunc(Number(payload.groupSize) || event.minGroupSize))
        );

  const full = await capacityError(event, groupSize);
  if (full) return { ok: false, error: full, statusCode: 409 };

  const name = (answers.full_name || Object.values(answers)[0] || "ضيف الغدير").slice(0, 120);
  const safeName = name.length >= 2 ? name : `${name} ضيف`.slice(0, 120);
  const phone = (answers.phone || "—").slice(0, 40);
  const email = (answers.email || "").slice(0, 160);

  const summaryParts = enabledFields
    .filter((f) => f.id !== "full_name" && f.id !== "phone" && f.id !== "email" && answers[f.id])
    .map((f) => `${f.labelAr}: ${answers[f.id]}`);
  const unitPrice = tiered ? undefined : event.showPrice ? event.pricePerPerson : undefined;
  const totalPrice = tiered
    ? Math.round(lines.reduce((sum, l) => sum + l.price * l.count, 0) * 100) / 100
    : event.showPrice && event.pricePerPerson > 0
      ? Math.round(event.pricePerPerson * groupSize * 100) / 100
      : event.showPrice
        ? 0
        : undefined;
  const priceSummary = tiered
    ? `السعر: ${totalPrice} ر.س`
    : event.showPrice
      ? event.pricePerPerson > 0
        ? `السعر: ${event.pricePerPerson} ر.س × ${groupSize} = ${totalPrice} ر.س`
        : "السعر: مجاني"
      : "";
  const modeNote = tiered
    ? `التذاكر: ${ticketLabel} (عدد الأشخاص: ${groupSize})`
    : event.mode === "individual" ? "تسجيل فردي (1 شخص)" : `تسجيل جماعي (${groupSize} أشخاص)`;
  const notes = [modeNote, priceSummary, ...summaryParts].filter(Boolean).join(" | ").slice(0, 3900);

  // With ticket categories the details are saved first, then the visitor sees the price and confirms.
  // So does any other priced ticket when it is paid online.
  const quoted = tiered || (onlinePaymentEnabled() && (totalPrice ?? 0) > 0);
  const initialStatus: BookingStatus = event.autoConfirm && !quoted ? "confirmed" : "pending";
  const createdAt = new Date().toISOString();
  const quoteToken = quoted ? randomUUID() : undefined;
  const history = [
    {
      type: "event_reg" as const,
      eventSlug: event.slug,
      eventTitle: event.titleAr,
      mode: event.mode,
      answers,
      ...(unitPrice !== undefined ? { unitPrice } : {}),
      ...(totalPrice !== undefined ? { totalPrice } : {}),
      ...(tiered
        ? {
            tickets: lines.map(({ id, count }) => ({ id, count })),
            ticketLabel,
          }
        : {}),
      ...(quoted ? { priceStage: "quoted" as const, quoteToken } : {}),
    },
    { status: initialStatus, at: createdAt },
  ];

  if (quoted && payload.quoteId && payload.quoteToken) {
    const current = await findQuote(event.slug, payload.quoteId, payload.quoteToken);
    // Once a payment page was opened for a request its amount is fixed; changed tickets become a new request.
    const paying = (current?.row.history as { type?: unknown }[] | undefined)?.some((e) => e?.type === "payment");
    if (current?.meta.priceStage === "quoted" && current.row.status === "pending" && !paying) {
      const res = await dbRequest(
        `?id=eq.${encodeURIComponent(current.row.id)}&status=eq.pending&select=*`,
        {
          method: "PATCH",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify({
            name: safeName, phone, email, group_size: groupSize, notes, history, updated_at: createdAt,
          }),
        }
      );
      const rows = (await res.json()) as DatabaseRow[];
      const reg = rows[0] ? parseRegistrationRow(rows[0]) : null;
      if (reg) return { ok: true, registration: reg, event, quoteToken, lines };
    }
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    const id = `${REG_PREFIX}${randomUUID().substring(0, 6).toUpperCase()}`;
    const row: DatabaseRow = {
      id,
      name: safeName,
      phone,
      email,
      company: event.titleAr.slice(0, 120),
      group_size: groupSize,
      notes,
      preferred_at: event.eventDate,
      status: initialStatus,
      source: "website",
      created_at: createdAt,
      updated_at: createdAt,
      history,
    };

    try {
      const res = await dbRequest("?select=*", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(row),
      });
      const inserted = (await res.json()) as DatabaseRow[];
      const reg = inserted[0] ? parseRegistrationRow(inserted[0]) : null;
      if (!reg) throw new Error("Failed to parse inserted registration");
      return { ok: true, registration: reg, event, quoteToken, lines };
    } catch (error) {
      if (attempt < 4 && error instanceof Error && error.message.includes("(409)")) continue;
      throw error;
    }
  }

  return { ok: false, error: "تعذر إصدار رقم التذكرة، حاول مرة أخرى.", statusCode: 500 };
}

export async function findQuote(
  slug: string,
  id: string,
  token: string
): Promise<{ row: DatabaseRow; meta: StoredRegEntry } | null> {
  if (!/^EVT-[A-Z0-9]{6}$/.test(id) || token.length < 30) return null;
  const res = await dbRequest(`?id=eq.${encodeURIComponent(id)}&select=*`);
  const row = ((await res.json()) as DatabaseRow[])[0];
  const meta = (Array.isArray(row?.history) ? row.history : []).find(
    (e): e is StoredRegEntry =>
      Boolean(e) && typeof e === "object" && (e as { type?: unknown }).type === "event_reg"
  );
  return row && meta && meta.eventSlug === slug && meta.quoteToken === token ? { row, meta } : null;
}

/** Last step: the visitor accepts the price they were shown, which turns the saved details into a ticket. */
export async function acceptEventQuote(
  slug: string,
  id: string,
  token: string
): Promise<(CreateEventRegResult & { ok: true; alreadyAccepted: boolean }) | (CreateEventRegResult & { ok: false })> {
  const event = await getEventCampaignBySlug(slug);
  const found = event ? await findQuote(event.slug, id, token) : null;
  if (!event || !found || found.row.status === "cancelled") {
    return { ok: false, error: "انتهت صلاحية هذا السعر. أعد إرسال بياناتك.", statusCode: 404 };
  }
  const { row, meta } = found;
  const before = parseRegistrationRow(row)!;
  if (meta.priceStage === "accepted") {
    return { ok: true, registration: before, event, alreadyAccepted: true };
  }
  if (onlinePaymentEnabled() && (before.totalPrice ?? 0) > 0) {
    // Priced tickets are confirmed by the payment itself, never by asking.
    return { ok: false, error: "تذكرتك تتأكد بعد الدفع. حدّث الصفحة وأكمل الدفع.", statusCode: 402 };
  }
  if (!event.isOpen) {
    return { ok: false, error: "التسجيل في هذه الفعالية مغلق حاليًا.", statusCode: 409 };
  }
  if (before.isLead) {
    const full = await capacityError(event, row.group_size);
    if (full) return { ok: false, error: full, statusCode: 409 };
  }

  const at = new Date().toISOString();
  const status: BookingStatus = row.status === "pending" && event.autoConfirm ? "confirmed" : row.status;
  const history = (row.history as unknown[]).map((e) =>
    e === meta ? { ...meta, priceStage: "accepted" } : e
  );
  if (status !== row.status) history.push({ status, at });
  const res = await dbRequest(
    `?id=eq.${encodeURIComponent(id)}&status=eq.${encodeURIComponent(row.status)}&select=*`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ status, history, updated_at: at }),
    }
  );
  const saved = ((await res.json()) as DatabaseRow[])[0];
  const registration = saved ? parseRegistrationRow(saved) : null;
  if (!registration) {
    return { ok: false, error: "تعذر تأكيد الحجز، حاول مرة أخرى.", statusCode: 409 };
  }
  return { ok: true, registration, event, alreadyAccepted: false };
}
