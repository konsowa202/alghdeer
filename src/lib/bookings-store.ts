import { randomUUID } from "crypto";
import type {
  BookingCheckInEntry,
  BookingHistoryEntry,
  BookingRecord,
  BookingStatus,
  BookingSource,
} from "./bookings-types";
import { isBookingQrActive, isBookingStatus, MIN_LEAD_MS } from "./bookings-types";
import { qrBlockReasonAr } from "./ticket-qr";
import { cleanBreakdown, guestTotal, isMissingBreakdownColumn, type GuestBreakdown } from "./guests";

type DatabaseBooking = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  company: string;
  group_size: number;
  adults?: number | null;
  children?: number | null;
  extra_guests?: number | null;
  notes: string;
  preferred_at: string;
  status: BookingStatus;
  source: BookingSource;
  created_at: string;
  updated_at: string | null;
  history: unknown;
};

function databaseConfig(staffAccessToken?: string) {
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

async function databaseRequest(path: string, init: RequestInit = {}, staffAccessToken?: string): Promise<Response> {
  const { endpoint, headers } = databaseConfig(staffAccessToken);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${endpoint}${path}`, {
      ...init,
      headers: { ...headers, ...init.headers },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      const details = await response.text();
      throw new Error(`Booking database request failed (${response.status}): ${details.slice(0, 500)}`);
    }
    return response;
  } finally {
    clearTimeout(timer);
  }
}

function normalizeHistory(value: unknown): BookingHistoryEntry[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (entry): entry is { status: BookingStatus; at: string } =>
        Boolean(entry) &&
        !(entry as { type?: unknown }).type &&
        isBookingStatus((entry as { status?: unknown }).status) &&
        typeof (entry as { at?: unknown }).at === "string" &&
        Number.isFinite(Date.parse((entry as { at: string }).at))
    )
    .map((entry) => ({ status: entry.status, at: new Date(entry.at).toISOString() }))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .slice(-100);
}

function normalizeCheckIns(value: unknown): BookingCheckInEntry[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (entry): entry is BookingCheckInEntry =>
        Boolean(entry) &&
        (entry as { type?: unknown }).type === "checkin" &&
        typeof (entry as { delta?: unknown }).delta === "number" &&
        Number.isFinite((entry as { delta: number }).delta) &&
        typeof (entry as { at?: unknown }).at === "string" &&
        Number.isFinite(Date.parse((entry as { at: string }).at))
    )
    .map((entry) => ({
      type: "checkin" as const,
      delta: Math.trunc(entry.delta),
      countAfter: typeof entry.countAfter === "number" && Number.isFinite(entry.countAfter)
        ? Math.max(0, Math.trunc(entry.countAfter))
        : 0,
      at: new Date(entry.at).toISOString(),
      ...(typeof entry.by === "string" && entry.by ? { by: entry.by } : {}),
    }))
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

function computeCheckedInCount(checkIns: BookingCheckInEntry[], maxGuests: number): number {
  const sum = checkIns.reduce((acc, entry) => acc + entry.delta, 0);
  return Math.max(0, Math.min(maxGuests, sum));
}

function normalizeExtraHistory(value: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (entry): entry is Record<string, unknown> =>
      Boolean(entry) &&
      typeof entry === "object" &&
      typeof (entry as { type?: unknown }).type === "string" &&
      (entry as { type?: unknown }).type !== "checkin"
  );
}

function mergeHistoryForStorage(
  statuses: BookingHistoryEntry[],
  checkIns: BookingCheckInEntry[],
  extras: Array<Record<string, unknown>> = []
): Array<BookingHistoryEntry | BookingCheckInEntry | Record<string, unknown>> {
  const chronological = [...statuses.slice(-100), ...checkIns.slice(-400)].sort(
    (a, b) => Date.parse(a.at) - Date.parse(b.at)
  );
  return [...extras, ...chronological];
}

function isDraftArchived(history: unknown): boolean {
  if (!Array.isArray(history)) return false;
  return history.some(
    (entry) =>
      Boolean(entry) &&
      typeof entry === "object" &&
      (entry as { type?: unknown }).type === "draft_archive"
  );
}

function extractEventMeta(history: unknown): {
  eventSlug?: string;
  eventTitle?: string;
  eventMode?: "individual" | "group";
} {
  if (!Array.isArray(history)) return {};
  const entry = history.find(
    (e): e is Record<string, unknown> =>
      Boolean(e) &&
      typeof e === "object" &&
      (e as { type?: unknown }).type === "event_reg"
  );
  if (!entry) return {};
  const eventSlug = typeof entry.eventSlug === "string" && entry.eventSlug.trim() ? entry.eventSlug.trim() : undefined;
  const eventTitle = typeof entry.eventTitle === "string" && entry.eventTitle.trim() ? entry.eventTitle.trim() : undefined;
  const eventMode = entry.mode === "group" ? "group" : entry.mode === "individual" ? "individual" : undefined;
  return { eventSlug, eventTitle, eventMode };
}

function extractWhatsAppSentAt(history: unknown): string | undefined {
  if (!Array.isArray(history)) return undefined;
  const entry = history.find(
    (e): e is { type: "whatsapp_sent"; at?: unknown } =>
      Boolean(e) &&
      typeof e === "object" &&
      (e as { type?: unknown }).type === "whatsapp_sent"
  );
  return typeof entry?.at === "string" && Number.isFinite(Date.parse(entry.at))
    ? new Date(entry.at).toISOString()
    : undefined;
}

function normalizeRecord(row: DatabaseBooking): BookingRecord {
  const checkIns = normalizeCheckIns(row.history);
  const checkedInCount = computeCheckedInCount(checkIns, row.group_size);
  const eventMeta = extractEventMeta(row.history);
  const isDraft = isDraftArchived(row.history);
  const whatsappSentAt = extractWhatsAppSentAt(row.history);
  return {
    id: row.id,
    name: row.name,
    phone: row.phone,
    email: row.email || "",
    company: row.company,
    groupSize: row.group_size,
    guestBreakdown: cleanBreakdown({ adults: row.adults, children: row.children, extras: row.extra_guests }),
    notes: row.notes,
    preferredAt: new Date(row.preferred_at).toISOString(),
    status: row.status,
    source: row.source,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: row.updated_at ? new Date(row.updated_at).toISOString() : undefined,
    history: normalizeHistory(row.history),
    checkedInCount,
    checkIns,
    ...(eventMeta.eventSlug ? { eventSlug: eventMeta.eventSlug } : {}),
    ...(eventMeta.eventTitle ? { eventTitle: eventMeta.eventTitle } : {}),
    ...(eventMeta.eventMode ? { eventMode: eventMeta.eventMode } : {}),
    ...(isDraft ? { isDraft: true } : {}),
    ...(whatsappSentAt ? { whatsappSentAt } : {}),
  };
}

export async function listBookings(
  staffAccessToken: string,
  options?: { includeEvents?: boolean; draftsOnly?: boolean }
): Promise<BookingRecord[]> {
  const includeEvents = options?.includeEvents !== false;
  const response = await databaseRequest("?select=*&id=not.like.EVTIMG-*&id=not.like.EVTRCP-*&order=created_at.desc", {}, staffAccessToken);
  const rows = (await response.json()) as DatabaseBooking[];
  return rows
    .filter((row) => {
      if (row.id.startsWith("EVTCFG-") || row.id.startsWith("PRICECFG-") || row.id.startsWith("EVTIMG-") || row.id.startsWith("EVTRCP-")) return false;
      const draft = isDraftArchived(row.history);
      if (options?.draftsOnly) return draft;
      if (draft) return false;
      if (!includeEvents && row.id.startsWith("EVT-")) return false;
      return true;
    })
    .map(normalizeRecord);
}

export async function getBooking(id: string, staffAccessToken?: string): Promise<BookingRecord | null> {
  const safeId = encodeURIComponent(id.trim());
  const response = await databaseRequest(`?id=eq.${safeId}&select=*&limit=1`, {}, staffAccessToken);
  const rows = (await response.json()) as DatabaseBooking[];
  return rows[0] ? normalizeRecord(rows[0]) : null;
}

export async function markBookingWhatsAppSent(
  id: string,
  phone: string,
  staffAccessToken?: string
): Promise<boolean> {
  const safeId = encodeURIComponent(id.trim());
  const response = await databaseRequest(`?id=eq.${safeId}&select=id,history&limit=1`, {}, staffAccessToken);
  const rows = (await response.json()) as Array<{ id: string; history: unknown }>;
  const current = rows[0];
  if (!current) return false;
  const at = new Date().toISOString();
  const statuses = normalizeHistory(current.history);
  const checkIns = normalizeCheckIns(current.history);
  const extras = normalizeExtraHistory(current.history).filter(
    (e) => e.type !== "whatsapp_sent"
  );
  extras.unshift({ type: "whatsapp_sent", at, phone });
  const history = mergeHistoryForStorage(statuses, checkIns, extras);
  await databaseRequest(
    `?id=eq.${safeId}`,
    {
      method: "PATCH",
      body: JSON.stringify({ updated_at: at, history }),
    },
    staffAccessToken
  );
  return true;
}

export type NewBookingInput = {
  id?: string;
  name: string;
  phone?: string;
  email?: string;
  company?: string;
  groupSize?: number;
  guestBreakdown?: GuestBreakdown | null;
  notes?: string;
  preferredAt?: string;
  status: BookingStatus;
  source: BookingSource;
};

export async function appendBooking(input: NewBookingInput, staffAccessToken?: string): Promise<BookingRecord> {
  const createdAt = new Date().toISOString();
  for (let attempt = 0; attempt < 5; attempt++) {
    const id = attempt === 0 && input.id?.trim()
      ? input.id.trim()
      : `ALG-${randomUUID().substring(0, 6).toUpperCase()}`;
    const row: DatabaseBooking = {
      id,
      name: input.name || "ضيف",
      phone: input.phone || "—",
      email: input.email || "",
      company: input.company || "—",
      group_size: input.guestBreakdown
        ? guestTotal(input.guestBreakdown)
        : Number.isFinite(input.groupSize) && Number(input.groupSize) >= 1 ? Number(input.groupSize) : 10,
      ...(input.guestBreakdown
        ? { adults: input.guestBreakdown.adults, children: input.guestBreakdown.children, extra_guests: input.guestBreakdown.extras }
        : {}),
      notes: input.notes || "",
      preferred_at: input.preferredAt || new Date(Date.now() + 86400000).toISOString(),
      status: input.status || "pending",
      source: input.source || "website",
      created_at: createdAt,
      updated_at: createdAt,
      history: [{ status: input.status || "pending", at: createdAt }],
    };
    try {
      const response = await databaseRequest("?select=*", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(row),
      }, staffAccessToken);
      const inserted = (await response.json()) as DatabaseBooking[];
      if (!inserted[0]) throw new Error("Booking database returned no inserted record.");
      return normalizeRecord(inserted[0]);
    } catch (error) {
      if (attempt < 4 && error instanceof Error && error.message.includes("(409)")) continue;
      if (isMissingBreakdownColumn(error) && "adults" in row) {
        // Database not migrated yet: save without the breakdown columns.
        const { adults: _a, children: _c, extra_guests: _e, ...plain } = row;
        void _a; void _c; void _e;
        const response = await databaseRequest("?select=*", {
          method: "POST",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify(plain),
        }, staffAccessToken);
        const inserted = (await response.json()) as DatabaseBooking[];
        if (!inserted[0]) throw new Error("Booking database returned no inserted record.");
        return normalizeRecord(inserted[0]);
      }
      throw error;
    }
  }
  throw new Error("Could not allocate a unique booking ID.");
}

export type UpdateBookingInput = {
  name?: string;
  phone?: string;
  email?: string;
  company?: string;
  groupSize?: number;
  guestBreakdown?: GuestBreakdown | null;
  notes?: string;
  preferredAt?: string;
  status?: BookingStatus;
};

export async function updateBookingDetails(
  id: string,
  input: UpdateBookingInput,
  staffAccessToken: string
): Promise<BookingRecord | null> {
  const safeId = encodeURIComponent(id);
  const response = await databaseRequest(`?id=eq.${safeId}&select=*`, {}, staffAccessToken);
  const rows = (await response.json()) as DatabaseBooking[];
  const current = rows[0];
  if (!current) return null;

  const at = new Date().toISOString();
  const patch: Record<string, unknown> = { updated_at: at };

  if (input.name !== undefined) patch.name = input.name.trim() || current.name;
  if (input.phone !== undefined) patch.phone = input.phone.trim() || "—";
  if (input.email !== undefined) patch.email = input.email.trim();
  if (input.company !== undefined) patch.company = input.company.trim() || "—";
  if (input.notes !== undefined) patch.notes = input.notes.trim();
  if (input.preferredAt !== undefined && Number.isFinite(Date.parse(input.preferredAt))) {
    patch.preferred_at = new Date(input.preferredAt).toISOString();
  }

  if (input.guestBreakdown) {
    const total = guestTotal(input.guestBreakdown);
    if (total >= 1) {
      patch.group_size = total;
      patch.adults = input.guestBreakdown.adults;
      patch.children = input.guestBreakdown.children;
      patch.extra_guests = input.guestBreakdown.extras;
    }
  } else if (
    input.groupSize !== undefined &&
    Number.isFinite(input.groupSize) &&
    input.groupSize >= 1
  ) {
    const cleanTotal = Math.min(Math.floor(input.groupSize), 5000);
    patch.group_size = cleanTotal;
    patch.adults = cleanTotal;
    patch.children = 0;
    patch.extra_guests = 0;
  }

  if (input.status !== undefined && input.status !== current.status) {
    patch.status = input.status;
    const statuses = [...normalizeHistory(current.history), { status: input.status, at }].slice(-100);
    const checkIns = normalizeCheckIns(current.history);
    const extras = normalizeExtraHistory(current.history);
    patch.history = mergeHistoryForStorage(statuses, checkIns, extras);
  }

  try {
    const updated = await databaseRequest(
      `?id=eq.${safeId}&select=*`,
      {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(patch),
      },
      staffAccessToken
    );
    const result = (await updated.json()) as DatabaseBooking[];
    return result[0] ? normalizeRecord(result[0]) : null;
  } catch (error) {
    if (isMissingBreakdownColumn(error) && "adults" in patch) {
      delete patch.adults;
      delete patch.children;
      delete patch.extra_guests;
      const updated = await databaseRequest(
        `?id=eq.${safeId}&select=*`,
        {
          method: "PATCH",
          headers: { Prefer: "return=representation" },
          body: JSON.stringify(patch),
        },
        staffAccessToken
      );
      const result = (await updated.json()) as DatabaseBooking[];
      return result[0] ? normalizeRecord(result[0]) : null;
    }
    throw error;
  }
}

export async function updateBookingStatus(id: string, status: BookingStatus, staffAccessToken: string): Promise<BookingRecord | null> {
  const safeId = encodeURIComponent(id);
  const response = await databaseRequest(`?id=eq.${safeId}&select=*`, {}, staffAccessToken);
  const rows = (await response.json()) as DatabaseBooking[];
  const current = rows[0];
  if (!current) return null;
  if (current.status === status) return normalizeRecord(current);
  const at = new Date().toISOString();
  const statuses = [...normalizeHistory(current.history), { status, at }].slice(-100);
  const checkIns = normalizeCheckIns(current.history);
  const extras = normalizeExtraHistory(current.history);
  const history = mergeHistoryForStorage(statuses, checkIns, extras);
  // The old history is the optimistic lock: a concurrent status/check-in change fails
  // instead of silently erasing another staff member's audit entry.
  const updated = await databaseRequest(
    `?id=eq.${safeId}&status=eq.${encodeURIComponent(current.status)}&history=eq.${encodeURIComponent(JSON.stringify(current.history))}&select=*`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ status, updated_at: at, history }),
    },
    staffAccessToken
  );
  const result = (await updated.json()) as DatabaseBooking[];
  if (!result[0]) throw new Error("Booking changed concurrently. Refresh and retry the status update.");
  return normalizeRecord(result[0]);
}

export type CheckInResult =
  | { ok: true; booking: BookingRecord }
  | {
      ok: false;
      reason: "not_found" | "not_confirmed" | "capacity_exceeded" | "below_zero" | "invalid_delta" | "concurrent";
      error: string;
      statusCode: number;
      booking?: BookingRecord;
    };

export async function recordBookingCheckIn(
  id: string,
  deltaInput: number,
  staffAccessToken: string | undefined,
  staffUserId?: string
): Promise<CheckInResult> {
  const delta = Math.trunc(deltaInput);
  if (!Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 5000) {
    return {
      ok: false,
      reason: "invalid_delta",
      error: "عدد الأساور المطلوب غير صالح.",
      statusCode: 400,
    };
  }

  const safeId = encodeURIComponent(id.trim());
  const response = await databaseRequest(`?id=eq.${safeId}&select=*`, {}, staffAccessToken);
  const rows = (await response.json()) as DatabaseBooking[];
  const current = rows[0];
  if (!current) {
    return {
      ok: false,
      reason: "not_found",
      error: "لم يتم العثور على تذكرة بهذا الرقم.",
      statusCode: 404,
    };
  }

  const normalized = normalizeRecord(current);
  if (delta > 0 && !isBookingQrActive(current.status)) {
    return {
      ok: false,
      reason: "not_confirmed",
      error: qrBlockReasonAr(current.status) || "الحجز غير مؤكد — رمز QR غير مفعل للدخول.",
      statusCode: 409,
      booking: normalized,
    };
  }

  const currentChecked = normalized.checkedInCount;
  const remaining = Math.max(0, current.group_size - currentChecked);

  if (delta > 0 && currentChecked + delta > current.group_size) {
    return {
      ok: false,
      reason: "capacity_exceeded",
      error:
        remaining === 0
          ? `اكتمل عدد التذكرة بالكامل (${currentChecked}/${current.group_size}) — لا توجد أساور متبقية.`
          : `العدد المطلوب (${delta}) يتجاوز المتبقي على التذكرة (${remaining} فقط من أصل ${current.group_size}).`,
      statusCode: 409,
      booking: normalized,
    };
  }

  if (delta < 0 && currentChecked + delta < 0) {
    return {
      ok: false,
      reason: "below_zero",
      error: "العدد المسجل بالفعل 0 — لا يمكن التراجع أكثر.",
      statusCode: 409,
      booking: normalized,
    };
  }

  const nextCount = currentChecked + delta;
  const at = new Date().toISOString();
  const statuses = normalizeHistory(current.history);
  const checkIns: BookingCheckInEntry[] = [
    ...normalizeCheckIns(current.history),
    {
      type: "checkin",
      delta,
      countAfter: nextCount,
      at,
      ...(staffUserId ? { by: staffUserId } : {}),
    },
  ];
  const extras = normalizeExtraHistory(current.history);
  const history = mergeHistoryForStorage(statuses, checkIns, extras);

  const updated = await databaseRequest(
    `?id=eq.${safeId}&history=eq.${encodeURIComponent(JSON.stringify(current.history))}&select=*`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ updated_at: at, history }),
    },
    staffAccessToken
  );
  const result = (await updated.json()) as DatabaseBooking[];
  if (!result[0]) {
    return {
      ok: false,
      reason: "concurrent",
      error: "تم مسح التذكرة وتحديث العدد للتو من جهاز آخر — أعد الفحص لرؤية العدد الحالي.",
      statusCode: 409,
    };
  }

  return { ok: true, booking: normalizeRecord(result[0]) };
}

export async function setBookingDraft(
  id: string,
  draft: boolean,
  staffAccessToken: string
): Promise<BookingRecord | null> {
  const safeId = encodeURIComponent(id);
  const response = await databaseRequest(`?id=eq.${safeId}&select=*`, {}, staffAccessToken);
  const rows = (await response.json()) as DatabaseBooking[];
  const current = rows[0];
  if (!current) return null;
  const at = new Date().toISOString();
  const statuses = normalizeHistory(current.history);
  const checkIns = normalizeCheckIns(current.history);
  const extras = normalizeExtraHistory(current.history).filter(
    (e) => e.type !== "draft_archive"
  );
  if (draft) {
    extras.unshift({ type: "draft_archive", archivedAt: at });
  }
  const history = mergeHistoryForStorage(statuses, checkIns, extras);
  const updated = await databaseRequest(
    `?id=eq.${safeId}&select=*`,
    {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ updated_at: at, history }),
    },
    staffAccessToken
  );
  const result = (await updated.json()) as DatabaseBooking[];
  return result[0] ? normalizeRecord(result[0]) : null;
}

export async function deleteBooking(id: string, staffAccessToken: string): Promise<boolean> {
  const response = await databaseRequest(`?id=eq.${encodeURIComponent(id)}&select=id`, {
    method: "DELETE",
    headers: { Prefer: "return=representation" },
  }, staffAccessToken);
  const deleted = ((await response.json()) as { id: string }[]).length > 0;
  // A deleted registration takes its transfer receipts with it.
  if (deleted && /^EVT-[A-Z0-9]{6}$/.test(id)) {
    await databaseRequest(`?id=like.EVTRCP-${id}-*`, { method: "DELETE" }, staffAccessToken).catch((e) =>
      console.error("[bookings] receipts of a deleted registration were kept:", e)
    );
  }
  return deleted;
}

export function isPreferredAtValidForPublic(preferredAtIso: string): boolean {
  const time = Date.parse(preferredAtIso);
  return Number.isFinite(time) && time >= Date.now() + MIN_LEAD_MS;
}

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/;
export function isEmailValid(email: string): boolean {
  return EMAIL_RE.test(email);
}

function stripControlChars(value: string): string {
  // eslint-disable-next-line no-control-regex
  return value.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "");
}

export function sanitizeBookingFields(body: Record<string, unknown>) {
  const id = body.id ? String(body.id).trim().slice(0, 40) : undefined;
  const name = stripControlChars(String(body.name ?? "")).trim().slice(0, 120);
  const phone = String(body.phone ?? "").trim().slice(0, 40);
  const email = String(body.email ?? "").trim().slice(0, 160);
  const company = stripControlChars(String(body.company ?? "")).trim().slice(0, 120);
  const notes = stripControlChars(String(body.notes ?? "")).trim().slice(0, 4000);
  const preferredAtRaw = String(body.preferredAt ?? "").trim();
  const honeypot = String(body.website ?? "").trim();
  const rawSize = Number(body.groupSize);
  const groupSizeClean = Number.isFinite(rawSize) && rawSize >= 1 ? Math.min(Math.floor(rawSize), 5000) : 10;
  const guestBreakdown = cleanBreakdown(body.guestBreakdown);
  return { id, name, phone, email, company, notes, preferredAtRaw, groupSizeClean, guestBreakdown, honeypot };
}
