import type { BookingStatus } from "./bookings-types";
import type { EventSection, EventTicketType } from "./event-sections";
import type { EventHomeAd } from "./home-ad";
import type { EventBank } from "./bank-account";

export type EventAttendanceMode = "individual" | "group";

export type EventFieldType =
  | "text"
  | "tel"
  | "email"
  | "url"
  | "number"
  | "textarea"
  | "select";

export type EventFieldConfig = {
  /** Stable identifier stored in registration answers (e.g. "full_name", "tiktok", "instagram", or custom id). */
  id: string;
  labelAr: string;
  labelEn: string;
  placeholderAr?: string;
  placeholderEn?: string;
  type: EventFieldType;
  enabled: boolean;
  required: boolean;
  /** Built-in system field vs custom field added by staff. */
  custom?: boolean;
  /** Optional choices when type === "select". */
  options?: string[];
};

export type EventCampaign = {
  /** Storage record id: "EVTCFG-<slug>" */
  id: string;
  slug: string;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  /** Staff-only internal note (never exposed to public landing or registration form). */
  internalNote: string;
  /** Optional Google Sheet URL linked to this event (staff-only). */
  googleSheetUrl?: string;
  /** Optional Google Apps Script Web App webhook URL for instant real-time sync (staff-only). */
  googleSheetWebhookUrl?: string;
  /** ISO 8601 date/time of the event. */
  eventDate: string;
  locationAr: string;
  locationEn: string;
  /** "individual" = 1 person per ticket, "group" = attendee selects group count. */
  mode: EventAttendanceMode;
  minGroupSize: number;
  maxGroupSize: number;
  /** Total guest capacity for the event (0 = unlimited). */
  capacity: number;
  /** Whether this event appears in the "فعالياتنا القريبة" section on the landing page. */
  showOnLanding: boolean;
  /** Whether ticket price is displayed on landing card, form, and ticket. */
  showPrice: boolean;
  /** Ticket price per person in SAR (0 = free when showPrice is true). */
  pricePerPerson: number;
  /** Optional short note displayed next to the price (e.g. "شامل الضيافة"). */
  priceNoteAr?: string;
  priceNoteEn?: string;
  /** Whether new registrations are accepted. */
  isOpen: boolean;
  /** If true, issued tickets start as "confirmed" (QR immediately active); otherwise "pending" until staff confirms. */
  autoConfirm: boolean;
  fields: EventFieldConfig[];
  /** Landing page sections in order; empty = the simple registration page. */
  sections: EventSection[];
  /** Priced categories; when present they replace pricePerPerson and the price is shown last. */
  ticketTypes: EventTicketType[];
  /** The home page ad; missing until staff change it. */
  homeAd?: EventHomeAd;
  /** Shown after a paid registration so the guest can transfer. */
  bank?: EventBank;
  createdAt: string;
  updatedAt: string;
};

/** Safe public projection (strips staff-only internalNote and Google Sheets links). */
export type PublicEventCampaign = Omit<
  EventCampaign,
  "internalNote" | "googleSheetUrl" | "googleSheetWebhookUrl" | "ticketTypes"
> & {
  /** Prices are included only when staff show them; otherwise the visitor gets one after submitting their details. */
  ticketTypes: (Omit<EventTicketType, "price"> & { price?: number })[];
  registeredCount: number;
  registeredGuests: number;
  spotsLeft: number | null;
  /** Priced tickets are paid by card and confirmed at once; otherwise by bank transfer. */
  payOnline: boolean;
};

export type EventPayment = {
  /** open: the payment page was opened but nothing was paid; closed: that page expired or was cancelled. */
  status: "open" | "paid" | "closed";
  /** SAR */
  amount: number;
  at: string;
  paidAt?: string;
  paymentId?: string;
  /** mada, visa, master, applepay... */
  method?: string;
  /** Last four digits. */
  card?: string;
  /** Bank reference (RRN) and authorization code, for matching with the bank. */
  reference?: string;
  authCode?: string;
  /** Why the last attempt was declined. */
  message?: string;
};

export type EventRegistrationRecord = {
  /** Ticket ID, e.g. "EVT-4A9B12" — compatible with Gate Scanner. */
  id: string;
  eventSlug: string;
  eventTitle: string;
  mode: EventAttendanceMode;
  name: string;
  phone: string;
  email: string;
  groupSize: number;
  status: BookingStatus;
  answers: Record<string, string>;
  notes: string;
  eventDate: string;
  checkedInCount: number;
  unitPrice?: number;
  totalPrice?: number;
  ticketLabel?: string;
  /** Saw the price but has not confirmed yet: holds no seat and gets no ticket. */
  isLead?: boolean;
  /** Transfer receipts the guest uploaded, oldest first. */
  receipts?: { id: string; at: string }[];
  /** The latest online payment, or the paid one. */
  payment?: EventPayment;
  whatsappSentAt?: string;
  createdAt: string;
  updatedAt?: string;
};

export type EventCampaignSummary = EventCampaign & {
  registeredCount: number;
  registeredGuests: number;
  /** People who saw the price and did not confirm. */
  leadCount: number;
  confirmedCount: number;
  pendingCount: number;
  checkedInGuests: number;
};

/** Built-in field library available in every campaign builder. */
export const DEFAULT_FIELD_LIBRARY: EventFieldConfig[] = [
  {
    id: "full_name",
    labelAr: "الاسم الكامل",
    labelEn: "Full Name",
    placeholderAr: "اكتب اسمك الكامل",
    placeholderEn: "Enter your full name",
    type: "text",
    enabled: true,
    required: true,
  },
  {
    id: "phone",
    labelAr: "رقم الجوال",
    labelEn: "Mobile Number",
    placeholderAr: "05XXXXXXXX",
    placeholderEn: "05XXXXXXXX",
    type: "tel",
    enabled: true,
    required: true,
  },
  {
    id: "email",
    labelAr: "البريد الإلكتروني",
    labelEn: "Email Address",
    placeholderAr: "name@example.com",
    placeholderEn: "name@example.com",
    type: "email",
    enabled: true,
    required: true,
  },
  {
    id: "tiktok",
    labelAr: "حساب تيك توك",
    labelEn: "TikTok Account",
    placeholderAr: "@username أو رابط حساب تيك توك",
    placeholderEn: "@username or TikTok profile link",
    type: "text",
    enabled: true,
    required: true,
  },
  {
    id: "instagram",
    labelAr: "رابط إنستجرام",
    labelEn: "Instagram Profile Link",
    placeholderAr: "https://instagram.com/username أو @username",
    placeholderEn: "https://instagram.com/username or @username",
    type: "url",
    enabled: true,
    required: true,
  },
  {
    id: "snapchat",
    labelAr: "حساب سناب شات",
    labelEn: "Snapchat Account",
    placeholderAr: "@username",
    placeholderEn: "@username",
    type: "text",
    enabled: false,
    required: false,
  },
  {
    id: "x_account",
    labelAr: "حساب X (تويتر)",
    labelEn: "X (Twitter) Account",
    placeholderAr: "@username",
    placeholderEn: "@username",
    type: "text",
    enabled: false,
    required: false,
  },
  {
    id: "company",
    labelAr: "الجهة / الشركة",
    labelEn: "Company / Brand",
    placeholderAr: "اسم الشركة أو الجهة",
    placeholderEn: "Company or brand name",
    type: "text",
    enabled: false,
    required: false,
  },
  {
    id: "city",
    labelAr: "المدينة",
    labelEn: "City",
    placeholderAr: "جدة، الرياض...",
    placeholderEn: "Jeddah, Riyadh...",
    type: "text",
    enabled: false,
    required: false,
  },
  {
    id: "notes",
    labelAr: "ملاحظات إضافية",
    labelEn: "Additional Notes",
    placeholderAr: "أي تفاصيل أو طلبات خاصة",
    placeholderEn: "Any special requests or notes",
    type: "textarea",
    enabled: false,
    required: false,
  },
];

export function cloneDefaultFields(enabledIds?: string[]): EventFieldConfig[] {
  return DEFAULT_FIELD_LIBRARY.map((field) => ({
    ...field,
    ...(enabledIds
      ? {
          enabled: enabledIds.includes(field.id),
          required: enabledIds.includes(field.id) ? field.required || field.id === "full_name" : false,
        }
      : {}),
  }));
}

export function slugifyEvent(input: string): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 48);
  return cleaned || `event-${Date.now().toString(36).slice(-5)}`;
}

/** Normalizes a TikTok or Instagram handle/URL into a clickable profile link. */
export function socialProfileUrl(platform: "tiktok" | "instagram" | "snapchat" | "x", raw: string): string | null {
  const v = (raw || "").trim();
  if (!v) return null;
  if (/^https?:\/\//i.test(v)) return v;
  const handle = v.replace(/^@+/, "").replace(/^\/+/, "").split(/[/?#\s]/)[0];
  if (!handle) return null;
  switch (platform) {
    case "tiktok":
      return `https://www.tiktok.com/@${encodeURIComponent(handle)}`;
    case "instagram":
      return `https://www.instagram.com/${encodeURIComponent(handle)}`;
    case "snapchat":
      return `https://www.snapchat.com/add/${encodeURIComponent(handle)}`;
    case "x":
      return `https://x.com/${encodeURIComponent(handle)}`;
  }
}
