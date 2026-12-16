"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { BookingRecord, BookingStatus } from "@/lib/bookings-types";
import { BOOKING_STATUS_LABELS } from "@/lib/bookings-types";
import type { InvoiceRecord } from "@/lib/invoices-types";
import { corePhoneDigits, matchesNormalizedQuery } from "@/lib/search-normalize";
import { formatDateTime, riyadhLocalToIso } from "@/lib/format-date";
import type { GuestBreakdown } from "@/lib/guests";

/* ------------------------------------------------------------------ */
/* Formatting helpers                                                  */
/* ------------------------------------------------------------------ */

/** e.g. "20-Nov-2026 · 7:30 PM" (Gregorian, Riyadh time, month names). */
export function formatWhen(iso: string) {
  return formatDateTime(iso);
}

export function formatCreated(iso: string) {
  return formatDateTime(iso);
}

export function waHref(phone: string): string | null {
  const clean = (phone || "").replace(/\D/g, "");
  if (!clean) return null;
  const intl = clean.startsWith("05") ? "966" + clean.slice(1) : clean;
  return `https://wa.me/${intl}`;
}

export function telHref(phone: string): string | null {
  const clean = (phone || "").replace(/[^\d+]/g, "");
  return clean ? `tel:${clean}` : null;
}

export function statusBadgeClass(s: BookingStatus) {
  switch (s) {
    case "confirmed":
      return "bg-sky-500/20 text-sky-300";
    case "deposit":
      return "bg-violet-500/20 text-violet-300";
    case "completed":
      return "bg-emerald-500/20 text-emerald-400";
    case "cancelled":
      return "bg-red-500/20 text-red-400";
    default:
      return "bg-amber-500/20 text-amber-400";
  }
}

export function StatusBadge({ status }: { status: BookingStatus }) {
  return (
    <span
      className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium whitespace-nowrap ${statusBadgeClass(status)}`}
    >
      {BOOKING_STATUS_LABELS[status]}
    </span>
  );
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "؟";
  if (parts.length === 1) return parts[0]!.slice(0, 2);
  return parts[0]![0]! + parts[1]![0]!;
}

/* ------------------------------------------------------------------ */
/* Data controller hook — single source of truth for both views        */
/* ------------------------------------------------------------------ */

export type BookingStats = {
  total: number;
  pending: number;
  confirmed: number;
  deposit: number;
  completed: number;
  cancelled: number;
  today: number;
};

export type ActiveEventOption = {
  slug: string;
  titleAr: string;
  isOpen: boolean;
  showOnLanding: boolean;
};

export function useBookingsController() {
  const [rows, setRows] = useState<BookingRecord[]>([]);
  const [drafts, setDrafts] = useState<BookingRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [activeEvents, setActiveEvents] = useState<ActiveEventOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [mutationError, setMutationError] = useState("");
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [unauthorized, setUnauthorized] = useState(false);
  const [newCount, setNewCount] = useState(0);
  const knownIdsRef = useRef<Set<string> | null>(null);
  const [soundOn, setSoundOn] = useState(true);

  const beep = useCallback(() => {
    try {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.001, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.2, ctx.currentTime + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.6);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.65);
      setTimeout(() => void ctx.close().catch(() => {}), 900);
    } catch {}
  }, []);

  const inFlightRef = useRef(false);
  const refresh = useCallback(async () => {
    // Never stack requests: a slow refresh must finish before the next starts.
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    setLoadError("");
    try {
      const [res, draftsRes, eventsRes, invoicesRes] = await Promise.all([
        fetch("/api/bookings", {
          credentials: "include",
          cache: "no-store",
        }),
        fetch("/api/bookings?drafts=1", {
          credentials: "include",
          cache: "no-store",
        }),
        fetch("/api/events?scope=staff", {
          credentials: "include",
          cache: "no-store",
        }),
        fetch("/api/invoices", {
          credentials: "include",
          cache: "no-store",
        }),
      ]);
      if (res.status === 401) {
        setUnauthorized(true);
        return;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = (await res.json()) as { bookings?: BookingRecord[] };
      const serverRows = Array.isArray(data.bookings) ? data.bookings : [];

      if (draftsRes.ok) {
        const draftsData = (await draftsRes.json().catch(() => ({}))) as {
          bookings?: BookingRecord[];
        };
        if (Array.isArray(draftsData.bookings)) {
          setDrafts(draftsData.bookings);
        }
      }

      if (invoicesRes.ok) {
        const invData = (await invoicesRes.json().catch(() => ({}))) as {
          invoices?: InvoiceRecord[];
        };
        if (Array.isArray(invData.invoices)) {
          setInvoices(invData.invoices);
        }
      }

      if (eventsRes.ok) {
        const eventsData = (await eventsRes.json().catch(() => ({}))) as {
          campaigns?: Array<{
            slug: string;
            titleAr: string;
            isOpen: boolean;
            showOnLanding: boolean;
          }>;
        };
        if (Array.isArray(eventsData.campaigns)) {
          setActiveEvents(
            eventsData.campaigns.map((c) => ({
              slug: c.slug,
              titleAr: c.titleAr,
              isOpen: c.isOpen,
              showOnLanding: c.showOnLanding,
            }))
          );
        }
      }

      // Detect brand-new records to notify the staff member on duty
      if (knownIdsRef.current) {
        const fresh = serverRows.filter((r) => !knownIdsRef.current!.has(r.id));
        const freshWebsite = fresh.filter((r) => r.source === "website");
        if (freshWebsite.length > 0) {
          setNewCount((c) => c + freshWebsite.length);
          if (soundOn) beep();
          try {
            navigator.vibrate?.([120, 60, 120]);
          } catch {}
        }
      }
      knownIdsRef.current = new Set(serverRows.map((r) => r.id));

      setRows(serverRows);
      setLastSyncAt(new Date().toISOString());
    } catch {
      setLoadError("تعذر تحديث الحجوزات، تأكد من الاتصال بالإنترنت.");
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, [beep, soundOn]);

  // Keep the latest refresh in a ref so toggling sound doesn't restart polling.
  const refreshRef = useRef(refresh);
  refreshRef.current = refresh;

  useEffect(() => {
    void refreshRef.current();
    const tick = () => {
      if (document.visibilityState === "visible") void refreshRef.current();
    };
    const interval = setInterval(tick, 15000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  const stats = useMemo<BookingStats>(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    return {
      total: rows.length,
      pending: rows.filter((r) => r.status === "pending").length,
      confirmed: rows.filter((r) => r.status === "confirmed").length,
      deposit: rows.filter((r) => r.status === "deposit").length,
      completed: rows.filter((r) => r.status === "completed").length,
      cancelled: rows.filter((r) => r.status === "cancelled").length,
      today: rows.filter(
        (r) => new Date(r.createdAt).getTime() >= startOfToday.getTime()
      ).length,
    };
  }, [rows]);

  const setStatus = useCallback(
    async (id: string, status: BookingStatus): Promise<boolean> => {
      setBusyId(id);
      setMutationError("");
      try {
        const res = await fetch(`/api/bookings/${encodeURIComponent(id)}`, {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          booking?: BookingRecord;
          error?: string;
        };
        if (res.status === 401) setUnauthorized(true);
        if (!res.ok || !data.booking) {
          setMutationError(data.error || "تعذر تغيير الحالة. لم يتم حفظ التعديل.");
          return false;
        }
        setRows((prev) => prev.map((row) => (row.id === id ? data.booking! : row)));
        setLastSyncAt(new Date().toISOString());
        return true;
      } catch {
        setMutationError("انقطع الاتصال أثناء تغيير الحالة. لم يتم تأكيد التعديل.");
        return false;
      } finally {
        setBusyId(null);
      }
    },
    []
  );

  const remove = useCallback(async (id: string): Promise<boolean> => {
    setBusyId(id);
    setMutationError("");
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "include",
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (res.status === 401) setUnauthorized(true);
      if (!res.ok) {
        setMutationError(data.error || "تعذر حذف السجل.");
        return false;
      }
      setRows((prev) => prev.filter((row) => row.id !== id));
      setDrafts((prev) => prev.filter((row) => row.id !== id));
      return true;
    } catch {
      setMutationError("انقطع الاتصال أثناء الحذف. حاول مرة أخرى.");
      return false;
    } finally {
      setBusyId(null);
    }
  }, []);

  const setDraft = useCallback(
    async (id: string, draft: boolean): Promise<boolean> => {
      setBusyId(id);
      setMutationError("");
      try {
        const res = await fetch(`/api/bookings/${encodeURIComponent(id)}`, {
          method: "PATCH",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ draft }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          booking?: BookingRecord;
          error?: string;
        };
        if (res.status === 401) setUnauthorized(true);
        if (!res.ok || !data.booking) {
          setMutationError(data.error || "تعذر نقل السجل. حاول مرة أخرى.");
          return false;
        }
        if (draft) {
          setRows((prev) => prev.filter((row) => row.id !== id));
          setDrafts((prev) => [data.booking!, ...prev.filter((row) => row.id !== id)]);
        } else {
          setDrafts((prev) => prev.filter((row) => row.id !== id));
          setRows((prev) => [data.booking!, ...prev.filter((row) => row.id !== id)]);
        }
        setLastSyncAt(new Date().toISOString());
        return true;
      } catch {
        setMutationError("انقطع الاتصال أثناء تحديث المسودة.");
        return false;
      } finally {
        setBusyId(null);
      }
    },
    []
  );

  const addBooking = useCallback(
    async (input: {
      name: string;
      phone: string;
      email: string;
      company: string;
      groupSize: number;
      guestBreakdown?: GuestBreakdown | null;
      preferredLocal: string;
      notes: string;
      status: BookingStatus;
    }): Promise<{ ok: boolean; error?: string }> => {
      const preferredIso = riyadhLocalToIso(input.preferredLocal);
      if (!preferredIso) {
        return { ok: false, error: "اختر تاريخاً ووقتاً صالحين." };
      }
      try {
        const res = await fetch("/api/bookings", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: input.name,
            phone: input.phone,
            email: input.email,
            company: input.company,
            groupSize: input.groupSize,
            guestBreakdown: input.guestBreakdown ?? null,
            notes: input.notes,
            preferredAt: preferredIso,
            status: input.status,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) {
          if (res.status === 401) setUnauthorized(true);
          return { ok: false, error: data.error || "فشل الحفظ." };
        }
        await refresh();
        return { ok: true };
      } catch {
        return { ok: false, error: "تعذر الاتصال بالخادم." };
      }
    },
    [refresh]
  );

  const createBookingFromInvoice = useCallback(
    async (invoice: InvoiceRecord, status: BookingStatus): Promise<boolean> => {
      setBusyId(`inv:${invoice.id}`);
      setMutationError("");
      try {
        const preferredIso =
          invoice.eventAt && Number.isFinite(Date.parse(invoice.eventAt))
            ? new Date(invoice.eventAt).toISOString()
            : new Date(Date.now() + 86400000).toISOString();
        const res = await fetch("/api/bookings", {
          method: "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: invoice.customerName,
            phone: invoice.customerPhone || "",
            email: invoice.customerEmail || "",
            company: invoice.company || "",
            groupSize: Math.max(1, invoice.guestCount || 1),
            guestBreakdown: invoice.guestBreakdown ?? {
              adults: Math.max(1, invoice.guestCount || 1),
              children: 0,
              extras: 0,
            },
            notes: invoice.notes || `تم التحويل من عرض السعر ${invoice.invoiceNumber}`,
            preferredAt: preferredIso,
            status,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          booking?: BookingRecord;
          error?: string;
        };
        if (res.status === 401) setUnauthorized(true);
        if (!res.ok || !data.booking) {
          setMutationError(data.error || "تعذر تسجيل الحجز من عرض السعر.");
          return false;
        }
        // Link the new bookingId back to the invoice so it stays synced
        try {
          await fetch(`/api/invoices/${encodeURIComponent(invoice.id)}`, {
            method: "PATCH",
            credentials: "include",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              bookingId: data.booking.id,
              customerName: invoice.customerName,
              customerPhone: invoice.customerPhone,
              customerEmail: invoice.customerEmail,
              company: invoice.company,
              eventAt: invoice.eventAt,
              guestCount: invoice.guestCount,
              guestBreakdown: invoice.guestBreakdown ?? null,
              status: invoice.status,
              items: invoice.items,
              discount: invoice.discount,
              commissionType: invoice.commissionType,
              commissionValue: invoice.commissionValue,
              showCommission: invoice.showCommission,
              taxRate: invoice.taxRate,
              notes: invoice.notes,
            }),
          });
        } catch {}
        await refresh();
        return true;
      } catch {
        setMutationError("انقطع الاتصال أثناء تحويل عرض السعر إلى حجز.");
        return false;
      } finally {
        setBusyId(null);
      }
    },
    [refresh]
  );

  const clearNewCount = useCallback(() => setNewCount(0), []);
  const clearMutationError = useCallback(() => setMutationError(""), []);

  return {
    rows,
    drafts,
    invoices,
    activeEvents,
    loading,
    loadError,
    mutationError,
    lastSyncAt,
    busyId,
    unauthorized,
    stats,
    newCount,
    clearNewCount,
    clearMutationError,
    soundOn,
    setSoundOn,
    refresh,
    setStatus,
    setDraft,
    remove,
    addBooking,
    createBookingFromInvoice,
  };
}

export type BookingsController = ReturnType<typeof useBookingsController>;

/* ------------------------------------------------------------------ */
/* Search + filter hook                                                */
/* ------------------------------------------------------------------ */

export type StatusFilter = BookingStatus | "all";
export type EventFilter = "all" | "camp" | "quoted" | "events_all" | `event:${string}`;

export function useBookingsFilter(
  rows: BookingRecord[],
  drafts: BookingRecord[] = [],
  invoices: InvoiceRecord[] = []
) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [eventFilter, setEventFilter] = useState<EventFilter>("all");

  const { bookingQuoteMap, unlinkedQuotedInvoices } = useMemo(() => {
    const map = new Map<string, InvoiceRecord>();
    const bookingById = new Map(rows.map((r) => [r.id, r]));
    const campByPhone = new Map<string, BookingRecord>();
    for (const r of rows) {
      if (r.eventSlug) continue;
      const core = corePhoneDigits(r.phone);
      if (core.length >= 7 && !campByPhone.has(core)) {
        campByPhone.set(core, r);
      }
    }

    // Prefer priced/non-empty invoices first when matching
    const sortedInvoices = [...invoices].sort((a, b) => {
      const aHas = a.total > 0 || a.items.length > 0 ? 1 : 0;
      const bHas = b.total > 0 || b.items.length > 0 ? 1 : 0;
      if (bHas !== aHas) return bHas - aHas;
      return Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    });

    const unlinked: InvoiceRecord[] = [];
    const seenUnlinkedPhones = new Set<string>();

    for (const inv of sortedInvoices) {
      let matchedBooking: BookingRecord | undefined;
      if (inv.bookingId && bookingById.has(inv.bookingId)) {
        matchedBooking = bookingById.get(inv.bookingId);
      } else {
        const core = corePhoneDigits(inv.customerPhone);
        if (core.length >= 7 && campByPhone.has(core)) {
          matchedBooking = campByPhone.get(core);
        }
      }

      if (matchedBooking) {
        if (!map.has(matchedBooking.id)) {
          map.set(matchedBooking.id, inv);
        }
      } else {
        const hasContent = inv.total > 0 || inv.items.length > 0;
        const core = corePhoneDigits(inv.customerPhone);
        // Hide accidental empty 0 SAR draft if this client already has a real priced quote
        if (!hasContent && core.length >= 7 && seenUnlinkedPhones.has(core)) {
          continue;
        }
        if (core.length >= 7 && hasContent) seenUnlinkedPhones.add(core);
        unlinked.push(inv);
      }
    }

    return { bookingQuoteMap: map, unlinkedQuotedInvoices: unlinked };
  }, [rows, invoices]);

  const quotedTotalCount = bookingQuoteMap.size + unlinkedQuotedInvoices.length;

  const filtered = useMemo(() => {
    const q = query.trim();
    return rows.filter((r) => {
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      if (eventFilter === "camp" && r.eventSlug) return false;
      if (eventFilter === "quoted" && !bookingQuoteMap.has(r.id)) return false;
      if (eventFilter === "events_all" && !r.eventSlug) return false;
      if (eventFilter.startsWith("event:")) {
        const slug = eventFilter.slice("event:".length);
        if (r.eventSlug !== slug) return false;
      }
      if (!q) return true;
      const linkedQuote = bookingQuoteMap.get(r.id);
      return matchesNormalizedQuery(
        q,
        [
          r.name,
          r.phone,
          r.email ?? "",
          r.company,
          r.notes,
          r.id,
          r.eventTitle ?? "",
          linkedQuote?.invoiceNumber ?? "",
        ],
        [r.phone]
      );
    });
  }, [rows, query, statusFilter, eventFilter, bookingQuoteMap]);

  const visibleUnlinkedQuoted = useMemo(() => {
    if (eventFilter !== "quoted") return [];
    if (statusFilter !== "all" && statusFilter !== "pending") return [];
    const q = query.trim();
    if (!q) return unlinkedQuotedInvoices;
    return unlinkedQuotedInvoices.filter((inv) =>
      matchesNormalizedQuery(
        q,
        [inv.invoiceNumber, inv.customerName, inv.customerPhone, inv.customerEmail, inv.company, inv.notes],
        [inv.customerPhone]
      )
    );
  }, [eventFilter, statusFilter, query, unlinkedQuotedInvoices]);

  const matchedUnlinkedInvoices = useMemo(() => {
    if (eventFilter === "quoted") return [];
    const q = query.trim();
    if (!q) return [];
    return unlinkedQuotedInvoices.filter((inv) =>
      matchesNormalizedQuery(
        q,
        [inv.invoiceNumber, inv.customerName, inv.customerPhone, inv.customerEmail, inv.company, inv.notes],
        [inv.customerPhone]
      )
    );
  }, [unlinkedQuotedInvoices, eventFilter, query]);

  const matchedDrafts = useMemo(() => {
    const q = query.trim();
    if (!q) return [];
    return drafts.filter((d) =>
      matchesNormalizedQuery(
        q,
        [d.name, d.phone, d.email ?? "", d.company, d.notes, d.id, d.eventTitle ?? ""],
        [d.phone]
      )
    );
  }, [drafts, query]);

  return {
    query,
    setQuery,
    statusFilter,
    setStatusFilter,
    eventFilter,
    setEventFilter,
    filtered,
    bookingQuoteMap,
    quotedTotalCount,
    visibleUnlinkedQuoted,
    matchedUnlinkedInvoices,
    matchedDrafts,
  };
}
