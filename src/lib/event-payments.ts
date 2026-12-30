import { runEventRegistrationTasks } from "./event-registration-tasks";
import { isBookingQrActive } from "./bookings-types";
import {
  capacityError,
  dbRequest,
  findQuote,
  getEventCampaignBySlug,
  parseRegistrationRow,
  type DatabaseRow,
  type StoredPayment,
  type StoredRegEntry,
} from "./events-store";
import type { EventRegistrationRecord } from "./events-types";
import { cancelInvoice, createInvoice, fetchInvoice, publishableKey, type MoyasarInvoice } from "./moyasar";
import { sendWhatsAppTicket } from "./whatsapp-ticket";

const INVOICE_HOURS = 24;

const paymentsOf = (row: DatabaseRow): StoredPayment[] =>
  (Array.isArray(row.history) ? row.history : []).filter(
    (e): e is StoredPayment => Boolean(e) && typeof e === "object" && (e as { type?: unknown }).type === "payment"
  );

async function readRow(id: string): Promise<DatabaseRow | null> {
  const res = await dbRequest(`?id=eq.${encodeURIComponent(id)}&select=*`);
  return ((await res.json()) as DatabaseRow[])[0] ?? null;
}

/** Writes only over the version that was read; null means someone else changed the row first. */
async function writeRow(row: DatabaseRow, patch: Partial<DatabaseRow>): Promise<DatabaseRow | null> {
  const lock = row.updated_at ? `eq.${encodeURIComponent(row.updated_at)}` : "is.null";
  const res = await dbRequest(`?id=eq.${encodeURIComponent(row.id)}&updated_at=${lock}&select=*`, {
    method: "PATCH",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({ ...patch, updated_at: new Date().toISOString() }),
  });
  return ((await res.json()) as DatabaseRow[])[0] ?? null;
}

/** What the card form on our own page needs. It pays the invoice, so amount and booking are checked the same way. */
export type CardFormConfig = {
  key: string;
  invoiceId: string;
  /** Halalas */
  amount: number;
  description: string;
  callbackUrl: string;
};

export type StartPaymentResult =
  | { ok: true; url: string; form?: CardFormConfig; registration: EventRegistrationRecord }
  | { ok: true; url?: undefined; form?: undefined; registration: EventRegistrationRecord }
  | { ok: false; error: string; status: number };

/** Opens the hosted payment page for a saved request, reusing the open invoice so nobody can pay twice. */
export async function startEventPayment(
  req: Request, slug: string, id: string, token: string, lang: "ar" | "en"
): Promise<StartPaymentResult> {
  const event = await getEventCampaignBySlug(slug);
  if (!event) return { ok: false, error: "الفعالية غير موجودة.", status: 404 };
  const origin = new URL(req.url).origin;
  const back = `${origin}/api/events/${encodeURIComponent(slug)}/register/return?b=${id}&k=${encodeURIComponent(token)}`;
  const description = `${event.titleAr} — ${id}`.slice(0, 200);
  const form = (invoiceId: string, amount: number): CardFormConfig | undefined => {
    const key = publishableKey();
    return key ? { key, invoiceId, amount, description, callbackUrl: `${back}&r=done` } : undefined;
  };
  const page = (url: string) => {
    const u = new URL(url);
    u.searchParams.set("lang", lang);
    return u.toString();
  };

  for (let attempt = 0; attempt < 4; attempt++) {
    // Anything paid since the last look is settled first, so a paid guest is never sent to pay again.
    const settled = await settleEventPayment(req, id, { slug, token });
    if (!settled) return { ok: false, error: "انتهت صلاحية هذا الطلب. سجّل بياناتك من جديد.", status: 404 };
    const { row, registration } = settled;
    if (registration.payment?.status === "paid" || isBookingQrActive(row.status)) return { ok: true, registration };
    if (row.status !== "pending") {
      return { ok: false, error: "هذا الطلب ملغى. سجّل بياناتك من جديد أو تواصل معنا على الواتساب.", status: 409 };
    }
    if (registration.receipts?.length) {
      return { ok: false, error: "وصلنا إيصال تحويلك لهذا الطلب، فلا تدفع مرة ثانية. سيتواصل معك الفريق.", status: 409 };
    }
    const amount = Math.round((registration.totalPrice ?? 0) * 100);
    if (amount < 100) return { ok: false, error: "هذا الطلب لا يحتاج دفعًا.", status: 400 };
    if (Date.parse(event.eventDate) < Date.now()) return { ok: false, error: "انتهى موعد هذه الفعالية.", status: 409 };
    if (registration.isLead) {
      if (!event.isOpen) return { ok: false, error: "التسجيل في هذه الفعالية مغلق حاليًا.", status: 409 };
      const full = await capacityError(event, row.group_size);
      if (full) return { ok: false, error: full, status: 409 };
    }

    // Two minutes of margin so the page does not expire while the card is being typed.
    const open = paymentsOf(row).find((p) => p.status === "open" && Date.parse(p.expiresAt) > Date.now() + 120_000);
    if (open && open.amount === amount) return { ok: true, url: page(open.url), form: form(open.invoiceId, amount), registration };

    const expiresAt = new Date(Math.min(Date.now() + INVOICE_HOURS * 3_600_000, Math.max(Date.parse(event.eventDate), Date.now() + 900_000))).toISOString();
    const invoice = await createInvoice({
      amount,
      description,
      callbackUrl: `${origin}/api/payments/moyasar?b=${id}`,
      successUrl: `${back}&r=done`,
      backUrl: `${back}&r=back`,
      expiresAt,
      metadata: { booking: id, event: slug },
    });
    const entry: StoredPayment = {
      type: "payment", provider: "moyasar", invoiceId: invoice.id, url: invoice.url, amount,
      status: "open", at: new Date().toISOString(), expiresAt,
    };
    const saved = await writeRow(row, { history: [...(row.history as unknown[]), entry] });
    if (saved) return { ok: true, url: page(invoice.url), form: form(invoice.id, amount), registration: parseRegistrationRow(saved)! };
    // A second tap or a staff edit won the race: drop this invoice and look again.
    await cancelInvoice(invoice.id).catch(() => undefined);
  }
  return { ok: false, error: "تعذر فتح صفحة الدفع. حاول مرة أخرى.", status: 409 };
}

/** What the gateway says about one invoice, or null when nothing changed. */
function readInvoice(stored: StoredPayment, invoice: MoyasarInvoice, bookingId: string): StoredPayment | null {
  const attempts = invoice.payments ?? [];
  const paid = attempts.find((p) => p.status === "paid" || p.status === "captured");
  if (invoice.status === "paid" && paid) {
    const genuine =
      invoice.id === stored.invoiceId && invoice.metadata?.booking === bookingId &&
      invoice.amount === stored.amount && paid.amount === stored.amount &&
      invoice.currency === "SAR" && paid.currency === "SAR";
    if (!genuine) {
      console.error(`[payments] invoice ${stored.invoiceId} does not match booking ${bookingId}`);
      return null;
    }
    const s = paid.source ?? {};
    return {
      ...stored, status: "paid", paymentId: paid.id, paidAt: new Date().toISOString(), message: undefined,
      method: s.company || s.type, card: s.number ? s.number.slice(-4) : undefined,
      reference: s.reference_number || undefined, authCode: s.authorization_code || undefined,
    };
  }
  if (["canceled", "expired", "voided", "refunded"].includes(invoice.status)) return { ...stored, status: "closed" };
  const failed = attempts.filter((p) => p.status === "failed").sort((a, b) => (b.created_at ?? "").localeCompare(a.created_at ?? ""))[0];
  const message = failed?.source?.message?.slice(0, 160) || (failed ? "failed" : undefined);
  return message && message !== stored.message ? { ...stored, message } : null;
}

/**
 * Asks Moyasar what happened and records it. The only place a payment confirms a ticket:
 * the browser, the return address and the callback merely ask for this check.
 */
export async function settleEventPayment(
  req: Request, id: string, owner?: { slug: string; token: string }
): Promise<{ row: DatabaseRow; registration: EventRegistrationRecord; justPaid: boolean } | null> {
  if (!/^EVT-[A-Z0-9]{6}$/.test(id)) return null;
  for (let attempt = 0; attempt < 5; attempt++) {
    const row = owner ? (await findQuote(owner.slug, id, owner.token))?.row ?? null : await readRow(id);
    const registration = row ? parseRegistrationRow(row) : null;
    if (!row || !registration) return null;

    const open = paymentsOf(row).filter((p) => p.status === "open");
    const changes = new Map<string, StoredPayment>();
    for (const p of open) {
      const next = readInvoice(p, await fetchInvoice(p.invoiceId), id);
      if (next) changes.set(p.invoiceId, next);
    }
    if (changes.size === 0) return { row, registration, justPaid: false };

    const paid = Array.from(changes.values()).some((p) => p.status === "paid");
    // Staff may have cancelled meanwhile: the money is recorded, the decision stays theirs.
    const confirm = paid && row.status === "pending";
    const history = (row.history as unknown[]).map((e) => {
      const entry = e as Partial<StoredPayment> & Partial<StoredRegEntry>;
      if (e && entry.type === ("payment" as string)) return changes.get((e as StoredPayment).invoiceId) ?? e;
      if (e && entry.type === ("event_reg" as string) && confirm) return { ...entry, priceStage: "accepted" };
      return e;
    });
    if (confirm) history.push({ status: "confirmed", at: new Date().toISOString() });
    const saved = await writeRow(row, { history, ...(confirm ? { status: "confirmed" as const } : {}) });
    if (!saved) continue;

    const updated = parseRegistrationRow(saved)!;
    if (paid) {
      const event = await getEventCampaignBySlug(updated.eventSlug);
      // Only the request that wrote the payment gets here, so the ticket is sent once.
      if (event) runEventRegistrationTasks(req, event, updated);
    }
    return { row: saved, registration: updated, justPaid: paid };
  }
  throw new Error(`Could not record the payment of ${id}: the booking kept changing.`);
}

/** The visitor changed their tickets after opening the payment page: the old amount must not stay payable. */
export async function dropOpenPayment(req: Request, slug: string, id: string, token: string): Promise<void> {
  const settled = await settleEventPayment(req, id, { slug, token });
  if (!settled) return;
  const open = paymentsOf(settled.row).filter((p) => p.status === "open");
  if (open.length === 0) return;
  await Promise.all(open.map((p) => cancelInvoice(p.invoiceId)));
  await settleEventPayment(req, id, { slug, token });
}

/** Catches payments whose return and callback both got lost, and tickets WhatsApp did not take the first time. */
export async function reconcileEventPayments(req: Request, regs: EventRegistrationRecord[]): Promise<number> {
  const open = regs.filter((r) => r.payment?.status === "open").slice(0, 60);
  const unsent = regs
    .filter((r) => {
      const age = r.payment?.paidAt ? Date.now() - Date.parse(r.payment.paidAt) : 0;
      return r.payment?.status === "paid" && isBookingQrActive(r.status) && !r.whatsappSentAt && age > 180_000 && age < 3 * 86_400_000;
    })
    .slice(0, 10);
  let changed = 0;
  for (let i = 0; i < open.length; i += 6) {
    const results = await Promise.allSettled(open.slice(i, i + 6).map((r) => settleEventPayment(req, r.id)));
    for (const r of results) {
      if (r.status === "rejected") console.error("[payments] reconcile:", r.reason);
      else if (r.value?.justPaid) changed++;
    }
  }
  for (const r of unsent) {
    const sent = await sendWhatsAppTicket(
      { id: r.id, name: r.name, phone: r.phone, eventTitle: r.eventTitle, preferredAt: r.eventDate },
      { origin: process.env.SITE_URL?.trim().replace(/\/$/, "") || new URL(req.url).origin }
    );
    if (sent.ok) changed++;
  }
  return changed;
}
