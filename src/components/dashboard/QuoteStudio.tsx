"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  Copy,
  FileCheck2,
  FileText,
  GripVertical,
  Languages,
  Plus,
  Presentation,
  Printer,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Tags,
  Trash2,
  UserRound,
  UsersRound,
  Wand2,
  X,
} from "lucide-react";
import type { BookingRecord } from "@/lib/bookings-types";
import { BOOKING_STATUS_LABELS } from "@/lib/bookings-types";
import type {
  CommissionType,
  InvoiceInput,
  InvoiceLineItem,
  InvoiceRecord,
  InvoiceStatus,
} from "@/lib/invoices-types";
import { INVOICE_STATUS_LABELS } from "@/lib/invoices-types";
import { formatSar, invoiceTotals } from "@/lib/invoice-pricing";
import { buildCustomerProfiles, normalizePhone, type CustomerProfile } from "@/lib/customers";
import { matchesNormalizedQuery } from "@/lib/search-normalize";
import { SUPPLIER_COSTS_NOTE } from "@/data/supplier-costs";
import { defaultPriceCatalog, type PriceCatalogItem } from "@/lib/price-catalog-store";
import { guestTotal, type GuestBreakdown } from "@/lib/guests";
import { formatDateTime, isoToRiyadhLocal, riyadhLocalToIso } from "@/lib/format-date";
import DateTimeField from "./DateTimeField";
import GuestFields from "./GuestFields";

const emptyDraft = (): InvoiceInput => ({
  bookingId: null,
  customerName: "",
  customerPhone: "",
  customerEmail: "",
  company: "",
  eventAt: null,
  guestCount: 1,
  guestBreakdown: null,
  status: "draft",
  items: [],
  discount: 0,
  commissionType: "none",
  commissionValue: 0,
  showCommission: true,
  taxRate: 0,
  notes: "",
});

const inputClass =
  "w-full rounded-xl border border-white/10 bg-black/25 px-3.5 py-3 text-sm text-white outline-none transition-colors placeholder:text-white/20 focus:border-[#cba135]/60";
const labelClass = "mb-1.5 block text-[11px] font-bold text-white/45";

function fromInvoice(invoice: InvoiceRecord): InvoiceInput {
  return {
    bookingId: invoice.bookingId,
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
  };
}

function catalogBaselinePrice(cost: PriceCatalogItem): number {
  if (cost.sellingPrice !== null && cost.sellingPrice > 0) return cost.sellingPrice;
  if (cost.min !== null && cost.max !== null && (cost.min > 0 || cost.max > 0)) {
    return Math.round(((cost.min + cost.max) / 2) * 100) / 100;
  }
  if (cost.min !== null && cost.min > 0) return cost.min;
  if (cost.max !== null && cost.max > 0) return cost.max;
  return 0;
}

function costItem(cost: PriceCatalogItem): InvoiceLineItem {
  const baseline = catalogBaselinePrice(cost);
  return {
    id: crypto.randomUUID(),
    descriptionAr: cost.nameAr,
    descriptionEn: cost.nameEn,
    quantity: cost.quantity,
    unitAr: cost.unitAr,
    unitEn: cost.unitEn,
    unitPrice: baseline,
    costMin: cost.min ?? 0,
    costMax: cost.max ?? 0,
    needsReview: baseline <= 0,
  };
}

type AiHistoryTurn = { role: "user" | "assistant"; content: string };

const QUICK_UNIT_AR_TO_EN: Record<string, string> = {
  "خدمة": "service",
  "شخص": "person",
  "أشخاص": "persons",
  "ضيف": "guest",
  "ضيوف": "guests",
  "ساعة": "hour",
  "ساعات": "hours",
  "يوم": "day",
  "أيام": "days",
  "ليلة": "night",
  "ليالي": "nights",
  "عرض": "show",
  "عروض": "shows",
  "جولة": "lap",
  "جولات": "laps",
  "بوفيه": "buffet",
  "باقة": "package",
  "جلسة": "session",
  "قطعة": "piece",
  "طاولة": "table",
  "سيارة": "vehicle",
  "مجموعة": "group",
  "وحدة": "unit",
  "مناسبة": "event",
};

const QUICK_UNIT_EN_TO_AR: Record<string, string> = Object.fromEntries(
  Object.entries(QUICK_UNIT_AR_TO_EN).map(([ar, en]) => [en.toLowerCase(), ar])
);

function roundMoneyLocal(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

const AUTOSAVE_STORAGE_KEY = "alghdeer_quote_autosave_v1";

function formFingerprint(f: InvoiceInput): string {
  return JSON.stringify({
    bookingId: f.bookingId ?? null,
    customerName: f.customerName,
    customerPhone: f.customerPhone,
    customerEmail: f.customerEmail,
    company: f.company,
    eventAt: f.eventAt ?? null,
    guestCount: f.guestCount,
    guestBreakdown: f.guestBreakdown ?? null,
    items: f.items,
    discount: f.discount,
    commissionType: f.commissionType,
    commissionValue: f.commissionValue,
    showCommission: f.showCommission,
    taxRate: f.taxRate,
    notes: f.notes,
  });
}

function hasMeaningfulDraftContent(f: InvoiceInput): boolean {
  return (
    f.customerName.trim().length > 0 ||
    f.company.trim().length > 0 ||
    f.customerPhone.trim().length > 0 ||
    f.customerEmail.trim().length > 0 ||
    f.notes.trim().length > 0 ||
    f.items.length > 0 ||
    Boolean(f.bookingId)
  );
}

function formatAutoSaveTime(date: Date): string {
  try {
    return date.toLocaleTimeString("en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return "";
  }
}

function detectDiscountState(discount: number, subtotal: number): { mode: "percent" | "fixed"; percent: number } {
  if (!discount || discount <= 0 || !subtotal || subtotal <= 0) {
    return { mode: "percent", percent: 0 };
  }
  const pct = roundMoneyLocal((discount / subtotal) * 100);
  const recomputed = roundMoneyLocal((subtotal * pct) / 100);
  const isCleanHalfStep = Math.abs(pct * 2 - Math.round(pct * 2)) < 0.01;
  if (isCleanHalfStep && Math.abs(recomputed - discount) <= 0.05) {
    return { mode: "percent", percent: pct };
  }
  return { mode: "fixed", percent: 0 };
}

export default function QuoteStudio({
  initialBookingId = "",
  initialPhone = "",
  initialInvoiceId = "",
}: {
  initialBookingId?: string;
  initialPhone?: string;
  initialInvoiceId?: string;
}) {
  const [form, setForm] = useState<InvoiceInput>(emptyDraft);
  const [discountMode, setDiscountMode] = useState<"percent" | "fixed">("percent");
  const [discountPercent, setDiscountPercent] = useState<number>(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [prompt, setPrompt] = useState("");
  const [aiMessage, setAiMessage] = useState("");
  const [aiHistory, setAiHistory] = useState<AiHistoryTurn[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState<InvoiceStatus | null>(null);
  const [deletingInvoiceId, setDeletingInvoiceId] = useState<string | null>(null);
  const [invoiceSearch, setInvoiceSearch] = useState("");
  const [clientSearch, setClientSearch] = useState("");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [supplierId, setSupplierId] = useState("");
  const [priceCatalog, setPriceCatalog] = useState<PriceCatalogItem[]>(defaultPriceCatalog);
  const [openCatalogItemId, setOpenCatalogItemId] = useState<string | null>(null);
  const [translatingKeys, setTranslatingKeys] = useState<Record<string, boolean>>({});
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [autoSaveState, setAutoSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [lastAutoSavedAt, setLastAutoSavedAt] = useState<string>("");
  const pickerRef = useRef<HTMLDivElement>(null);
  const dragAllowedIdRef = useRef<string | null>(null);
  const translateTimersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const translateControllersRef = useRef<Record<string, AbortController>>({});
  const selectedIdRef = useRef<string | null>(null);
  const lastSavedFingerprintRef = useRef<string>(formFingerprint(emptyDraft()));
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoSaveInFlightRef = useRef<boolean>(false);
  const pendingAutoSaveRef = useRef<boolean>(false);
  const manualSavingRef = useRef<boolean>(false);
  const loadingRef = useRef<boolean>(true);
  const latestEffectiveFormRef = useRef<InvoiceInput>(emptyDraft());

  const rawSubtotal = useMemo(
    () =>
      roundMoneyLocal(
        form.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
      ),
    [form.items]
  );

  const effectiveDiscount = useMemo(() => {
    if (discountMode === "percent") {
      const pct = Math.min(100, Math.max(0, Number(discountPercent) || 0));
      return roundMoneyLocal((rawSubtotal * pct) / 100);
    }
    return form.discount;
  }, [discountMode, discountPercent, rawSubtotal, form.discount]);

  const effectiveForm = useMemo<InvoiceInput>(
    () => ({ ...form, discount: effectiveDiscount }),
    [form, effectiveDiscount]
  );

  selectedIdRef.current = selectedId;
  manualSavingRef.current = saving !== null;
  loadingRef.current = loading;
  latestEffectiveFormRef.current = effectiveForm;

  const totals = useMemo(() => invoiceTotals(effectiveForm), [effectiveForm]);
  const customers = useMemo(
    () => buildCustomerProfiles(bookings, invoices),
    [bookings, invoices]
  );

  function clearLocalDraftBackup() {
    try {
      window.localStorage.removeItem(AUTOSAVE_STORAGE_KEY);
    } catch {}
  }

  function buildAutoSavePayload(currentForm: InvoiceInput) {
    const existingId = selectedIdRef.current;
    const targetStatus: InvoiceStatus = existingId ? currentForm.status : "draft";
    if (
      targetStatus !== "draft" &&
      (currentForm.customerName.trim().length < 2 ||
        currentForm.items.length === 0 ||
        currentForm.items.some(
          (item) =>
            item.unitPrice <= 0 || item.needsReview || (!item.descriptionAr && !item.descriptionEn)
        ))
    ) {
      return null;
    }
    const safeName =
      currentForm.customerName.trim().length >= 2
        ? currentForm.customerName.trim()
        : currentForm.company.trim().length >= 2
          ? currentForm.company.trim()
          : currentForm.customerPhone.trim().length >= 2
            ? currentForm.customerPhone.trim()
            : "مسودة عرض سعر";
    return {
      ...currentForm,
      customerName: safeName,
      status: targetStatus,
      eventAt: currentForm.eventAt ? new Date(currentForm.eventAt).toISOString() : null,
    };
  }

  async function runAutoSave(keepalive = false) {
    if (loadingRef.current || manualSavingRef.current) return;
    const currentForm = latestEffectiveFormRef.current;
    const fp = formFingerprint(currentForm);
    if (fp === lastSavedFingerprintRef.current) return;
    if (!hasMeaningfulDraftContent(currentForm)) return;

    const payload = buildAutoSavePayload(currentForm);
    if (!payload) return;

    if (autoSaveInFlightRef.current) {
      pendingAutoSaveRef.current = true;
      return;
    }

    autoSaveInFlightRef.current = true;
    pendingAutoSaveRef.current = false;
    if (!keepalive) setAutoSaveState("saving");

    const targetId = selectedIdRef.current;
    try {
      const response = await fetch(targetId ? `/api/invoices/${targetId}` : "/api/invoices", {
        method: targetId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        keepalive,
      });
      if (!response.ok) {
        if (!keepalive) setAutoSaveState("error");
        return;
      }
      const data = (await response.json()) as { invoice?: InvoiceRecord };
      if (data.invoice) {
        const saved = data.invoice;
        selectedIdRef.current = saved.id;
        lastSavedFingerprintRef.current = fp;
        clearLocalDraftBackup();
        if (!keepalive) {
          setSelectedId(saved.id);
          setInvoiceNumber(saved.invoiceNumber);
          setInvoices((current) => [saved, ...current.filter((row) => row.id !== saved.id)]);
          setAutoSaveState("saved");
          setLastAutoSavedAt(formatAutoSaveTime(new Date()));
        }
      }
    } catch {
      if (!keepalive) setAutoSaveState("error");
    } finally {
      autoSaveInFlightRef.current = false;
      if (pendingAutoSaveRef.current && !keepalive) {
        pendingAutoSaveRef.current = false;
        void runAutoSave(false);
      }
    }
  }

  const runAutoSaveRef = useRef(runAutoSave);
  runAutoSaveRef.current = runAutoSave;

  // Debounced Auto-Save + instant local backup on every edit
  useEffect(() => {
    if (loading) return;
    const fp = formFingerprint(effectiveForm);
    if (fp === lastSavedFingerprintRef.current) return;
    if (!hasMeaningfulDraftContent(effectiveForm)) return;

    try {
      window.localStorage.setItem(
        AUTOSAVE_STORAGE_KEY,
        JSON.stringify({
          form: effectiveForm,
          selectedId,
          invoiceNumber,
          discountMode,
          discountPercent,
          ts: Date.now(),
        })
      );
    } catch {}

    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      void runAutoSaveRef.current(false);
    }, 900);

    return () => {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    };
  }, [effectiveForm, loading, selectedId, invoiceNumber, discountMode, discountPercent]);

  // Flush pending changes immediately when navigating away or closing tab
  useEffect(() => {
    const flushNow = () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
      void runAutoSaveRef.current(true);
    };
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") flushNow();
    };
    window.addEventListener("pagehide", flushNow);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("pagehide", flushNow);
      document.removeEventListener("visibilitychange", handleVisibility);
      flushNow();
    };
  }, []);

  useEffect(() => {
    if (discountMode === "percent" && form.discount !== effectiveDiscount) {
      setForm((current) => ({ ...current, discount: effectiveDiscount }));
    }
  }, [discountMode, effectiveDiscount, form.discount]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as HTMLElement | null;
      if (pickerRef.current && target && !pickerRef.current.contains(target)) {
        setPickerOpen(false);
      }
      if (!target?.closest("[data-catalog-combo]")) {
        setOpenCatalogItemId(null);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/invoices", { cache: "no-store" }).then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "تعذر تحميل الفواتير");
        return data.invoices as InvoiceRecord[];
      }),
      fetch("/api/bookings", { cache: "no-store" }).then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "تعذر تحميل الحجوزات");
        return data.bookings as BookingRecord[];
      }),
      fetch("/api/prices", { cache: "no-store" })
        .then(async (res) => {
          if (!res.ok) return null;
          const data = (await res.json()) as { items?: PriceCatalogItem[] };
          return Array.isArray(data.items) && data.items.length > 0 ? data.items : null;
        })
        .catch(() => null),
    ])
      .then(([invoiceRows, bookingRows, catalogRows]) => {
        if (!active) return;
        setInvoices(invoiceRows);
        setBookings(bookingRows);
        if (catalogRows) setPriceCatalog(catalogRows);
        const booking = bookingRows.find((row) => row.id === initialBookingId);
        const existingInvoice = invoiceRows.find((row) => row.id === initialInvoiceId);
        if (existingInvoice) {
          const loadedForm = fromInvoice(existingInvoice);
          selectedIdRef.current = existingInvoice.id;
          lastSavedFingerprintRef.current = formFingerprint(loadedForm);
          setSelectedId(existingInvoice.id);
          setInvoiceNumber(existingInvoice.invoiceNumber);
          setForm(loadedForm);
          const detected = detectDiscountState(existingInvoice.discount, existingInvoice.subtotal);
          setDiscountMode(detected.mode);
          setDiscountPercent(detected.percent);
          setPrompt(existingInvoice.notes);
          setAutoSaveState("saved");
          setLastAutoSavedAt(formatAutoSaveTime(new Date(existingInvoice.updatedAt)));
        } else if (booking) {
          const bookedForm: InvoiceInput = {
            ...emptyDraft(),
            bookingId: booking.id,
            customerName: booking.name,
            customerPhone: booking.phone === "—" ? "" : booking.phone,
            customerEmail: booking.email || "",
            company: booking.company === "—" ? "" : booking.company,
            eventAt: booking.preferredAt,
            guestCount: booking.groupSize,
            guestBreakdown: booking.guestBreakdown ?? null,
            notes: booking.notes,
            items: [],
          };
          lastSavedFingerprintRef.current = "";
          setForm(bookedForm);
          setPrompt(
            booking.notes || `حجز لعدد ${booking.groupSize} شخص بتاريخ ${formatDateTime(booking.preferredAt)}`
          );
        } else if (initialPhone) {
          const profiles = buildCustomerProfiles(bookingRows, invoiceRows);
          const phoneKey = normalizePhone(initialPhone);
          const matchedProfile = profiles.find((p) => p.phone === phoneKey);
          lastSavedFingerprintRef.current = "";
          setForm({
            ...emptyDraft(),
            customerName: matchedProfile?.name || "",
            customerPhone: matchedProfile?.phone || initialPhone,
            customerEmail: matchedProfile?.email || "",
            company: matchedProfile?.company || "",
          });
        } else {
          // Recover any unsaved local draft (e.g. accidental tab close before server response)
          try {
            const raw = window.localStorage.getItem(AUTOSAVE_STORAGE_KEY);
            if (raw) {
              const cached = JSON.parse(raw) as {
                form?: InvoiceInput;
                selectedId?: string | null;
                invoiceNumber?: string;
                discountMode?: "percent" | "fixed";
                discountPercent?: number;
                ts?: number;
              };
              const fresh = cached?.ts && Date.now() - cached.ts < 24 * 60 * 60 * 1000;
              if (fresh && cached.form && !cached.selectedId && hasMeaningfulDraftContent(cached.form)) {
                lastSavedFingerprintRef.current = "";
                setForm(cached.form);
                if (cached.discountMode) setDiscountMode(cached.discountMode);
                if (typeof cached.discountPercent === "number") setDiscountPercent(cached.discountPercent);
                setNotice("تم استرجاع آخر مسودة غير محفوظة تلقائيًا.");
              }
            }
          } catch {}
        }
      })
      .catch((reason: Error) => {
        if (active) setError(reason.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialBookingId, initialPhone, initialInvoiceId]);

  useEffect(() => {
    const timers = translateTimersRef.current;
    const controllers = translateControllersRef.current;
    return () => {
      Object.values(timers).forEach((t) => clearTimeout(t));
      Object.values(controllers).forEach((c) => c.abort());
    };
  }, []);

  function clearPendingTranslation(key: string) {
    if (translateTimersRef.current[key]) {
      clearTimeout(translateTimersRef.current[key]);
      delete translateTimersRef.current[key];
    }
    if (translateControllersRef.current[key]) {
      translateControllersRef.current[key].abort();
      delete translateControllersRef.current[key];
    }
    setTranslatingKeys((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
  }

  function scheduleAutoTranslate(
    itemId: string,
    sourceKey: "descriptionAr" | "descriptionEn" | "unitAr" | "unitEn",
    rawText: string
  ) {
    const targetKey: "descriptionAr" | "descriptionEn" | "unitAr" | "unitEn" =
      sourceKey === "descriptionAr"
        ? "descriptionEn"
        : sourceKey === "descriptionEn"
          ? "descriptionAr"
          : sourceKey === "unitAr"
            ? "unitEn"
            : "unitAr";
    const from: "ar" | "en" =
      sourceKey === "descriptionAr" || sourceKey === "unitAr" ? "ar" : "en";
    const kind: "item" | "unit" =
      sourceKey === "unitAr" || sourceKey === "unitEn" ? "unit" : "item";

    const myTimerKey = `${itemId}:${targetKey}`;
    const oppositeTimerKey = `${itemId}:${sourceKey}`;
    // Cancel any pending reverse translation so fields never fight each other
    clearPendingTranslation(oppositeTimerKey);
    clearPendingTranslation(myTimerKey);

    const trimmed = rawText.trim();
    if (!trimmed) {
      setForm((current) => ({
        ...current,
        items: current.items.map((item) =>
          item.id === itemId ? { ...item, [targetKey]: "" } : item
        ),
      }));
      return;
    }

    // Zero-latency local translation for common units
    if (kind === "unit") {
      const quick =
        from === "ar"
          ? QUICK_UNIT_AR_TO_EN[trimmed]
          : QUICK_UNIT_EN_TO_AR[trimmed.toLowerCase()];
      if (quick) {
        setForm((current) => ({
          ...current,
          items: current.items.map((item) =>
            item.id === itemId ? { ...item, [targetKey]: quick } : item
          ),
        }));
        return;
      }
    }

    const delayMs = kind === "unit" ? 450 : 650;
    translateTimersRef.current[myTimerKey] = setTimeout(async () => {
      delete translateTimersRef.current[myTimerKey];
      const controller = new AbortController();
      translateControllersRef.current[myTimerKey] = controller;
      setTranslatingKeys((prev) => ({ ...prev, [myTimerKey]: true }));
      try {
        const res = await fetch("/api/ai/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({ text: trimmed, from, kind }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { translation?: string };
        const translated = typeof data.translation === "string" ? data.translation.trim() : "";
        if (!translated) return;
        setForm((current) => ({
          ...current,
          items: current.items.map((item) =>
            item.id === itemId ? { ...item, [targetKey]: translated } : item
          ),
        }));
      } catch {
        // Ignore aborted or transient errors silently while typing
      } finally {
        if (translateControllersRef.current[myTimerKey] === controller) {
          delete translateControllersRef.current[myTimerKey];
        }
        setTranslatingKeys((prev) => {
          if (!prev[myTimerKey]) return prev;
          const copy = { ...prev };
          delete copy[myTimerKey];
          return copy;
        });
      }
    }, delayMs);
  }

  function update<K extends keyof InvoiceInput>(key: K, value: InvoiceInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setNotice("");
  }

  function updateItem<K extends keyof InvoiceLineItem>(
    id: string,
    key: K,
    value: InvoiceLineItem[K]
  ) {
    setForm((current) => ({
      ...current,
      items: current.items.map((item) => {
        if (item.id !== id) return item;
        const next = { ...item, [key]: value };
        if (key === "unitPrice") next.needsReview = Number(value) <= 0;
        return next;
      }),
    }));
    setNotice("");
    if (
      key === "descriptionAr" ||
      key === "descriptionEn" ||
      key === "unitAr" ||
      key === "unitEn"
    ) {
      scheduleAutoTranslate(id, key, String(value ?? ""));
    }
  }

  function moveItem(fromIndex: number, toIndex: number) {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= form.items.length ||
      toIndex >= form.items.length
    ) {
      return;
    }
    setForm((current) => {
      const next = [...current.items];
      const [moved] = next.splice(fromIndex, 1);
      if (!moved) return current;
      next.splice(toIndex, 0, moved);
      return { ...current, items: next };
    });
    setNotice("");
  }

  function selectInvoice(invoice: InvoiceRecord) {
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    const loadedForm = fromInvoice(invoice);
    selectedIdRef.current = invoice.id;
    lastSavedFingerprintRef.current = formFingerprint(loadedForm);
    clearLocalDraftBackup();
    setSelectedId(invoice.id);
    setInvoiceNumber(invoice.invoiceNumber);
    setForm(loadedForm);
    const detected = detectDiscountState(invoice.discount, invoice.subtotal);
    setDiscountMode(detected.mode);
    setDiscountPercent(detected.percent);
    setAutoSaveState("saved");
    setLastAutoSavedAt(formatAutoSaveTime(new Date(invoice.updatedAt)));
    setPrompt("");
    setAiHistory([]);
    setAiMessage("");
    setClientSearch("");
    setPickerOpen(false);
    setError("");
    setNotice(`تم فتح ${invoice.invoiceNumber} للتعديل.`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function newQuote() {
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    const fresh = emptyDraft();
    selectedIdRef.current = null;
    lastSavedFingerprintRef.current = formFingerprint(fresh);
    clearLocalDraftBackup();
    setSelectedId(null);
    setInvoiceNumber("");
    setForm(fresh);
    setDiscountMode("percent");
    setDiscountPercent(0);
    setAutoSaveState("idle");
    setLastAutoSavedAt("");
    setPrompt("");
    setAiHistory([]);
    setClientSearch("");
    setPickerOpen(false);
    setError("");
    setNotice("");
    setAiMessage("");
  }

  function duplicateAsNewQuote() {
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    const prevNumber = invoiceNumber;
    selectedIdRef.current = null;
    lastSavedFingerprintRef.current = "";
    setSelectedId(null);
    setInvoiceNumber("");
    setAutoSaveState("idle");
    setForm((current) => ({
      ...current,
      status: "draft",
      bookingId: null,
    }));
    setNotice(
      prevNumber
        ? `تم إنشاء نسخة جديدة من ${prevNumber} — سيصدر لها رقم فاتورة جديد مستقل تلقائيًا بدون تعديل الفاتورة الأصلية.`
        : "تم فتح نسخة جديدة مستقلة."
    );
  }

  function isDifferentClientFromOpenInvoice(nextName: string, nextPhone: string): boolean {
    if (!selectedId) return false;
    const saved = invoices.find((inv) => inv.id === selectedId);
    const currentPhone = normalizePhone(saved?.customerPhone || form.customerPhone || "");
    const incomingPhone = normalizePhone(nextPhone || "");
    if (currentPhone && incomingPhone) {
      return currentPhone !== incomingPhone;
    }
    const currentName = (saved?.customerName || form.customerName || "").trim();
    const incomingName = (nextName || "").trim();
    if (currentName && incomingName) {
      return currentName !== incomingName;
    }
    return false;
  }

  function linkBooking(booking: BookingRecord) {
    const incomingPhone = booking.phone === "—" ? "" : booking.phone;
    const switchedClient = isDifferentClientFromOpenInvoice(booking.name, incomingPhone);
    const prevNumber = invoiceNumber;
    if (switchedClient) {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
      selectedIdRef.current = null;
      lastSavedFingerprintRef.current = "";
      setSelectedId(null);
      setInvoiceNumber("");
      setAutoSaveState("idle");
    }
    setForm((current) => ({
      ...current,
      status: switchedClient ? "draft" : current.status,
      bookingId: booking.id,
      customerName: booking.name,
      customerPhone: incomingPhone,
      customerEmail: booking.email || "",
      company: booking.company === "—" ? "" : booking.company,
      eventAt: booking.preferredAt,
      guestCount: booking.groupSize,
      guestBreakdown: booking.guestBreakdown ?? null,
      notes: switchedClient ? booking.notes : current.notes || booking.notes,
    }));
    setClientSearch("");
    setPickerOpen(false);
    setNotice(
      switchedClient
        ? `تم فتح مسودة جديدة برقم فاتورة مستقل للعميل "${booking.name}" (${booking.id}) حفاظًا على الفاتورة المحفوظة ${prevNumber} من الكتابة فوقها.`
        : `تم ربط بيانات الحجز ${booking.id} (${booking.name}).`
    );
  }

  function selectCustomer(customer: CustomerProfile) {
    const latestBooking = customer.bookings[0] || null;
    const incomingName = customer.name === "عميل بدون اسم" ? "" : customer.name;
    const switchedClient = isDifferentClientFromOpenInvoice(incomingName, customer.phone);
    const prevNumber = invoiceNumber;
    if (switchedClient) {
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
      selectedIdRef.current = null;
      lastSavedFingerprintRef.current = "";
      setSelectedId(null);
      setInvoiceNumber("");
      setAutoSaveState("idle");
    }
    setForm((current) => ({
      ...current,
      status: switchedClient ? "draft" : current.status,
      bookingId: latestBooking ? latestBooking.id : null,
      customerName: incomingName || current.customerName,
      customerPhone: customer.phone,
      customerEmail: customer.email || (switchedClient ? "" : current.customerEmail),
      company: customer.company || (switchedClient ? "" : current.company),
      eventAt: latestBooking?.preferredAt || (switchedClient ? null : current.eventAt),
      guestCount: latestBooking?.groupSize || (switchedClient ? 1 : current.guestCount),
      guestBreakdown:
        latestBooking?.guestBreakdown ?? (switchedClient ? null : current.guestBreakdown),
      notes: switchedClient
        ? latestBooking?.notes || ""
        : current.notes || latestBooking?.notes || "",
    }));
    setClientSearch("");
    setPickerOpen(false);
    setNotice(
      switchedClient
        ? `تم فتح مسودة جديدة برقم فاتورة مستقل للعميل "${customer.name}" حفاظًا على الفاتورة المحفوظة ${prevNumber} من الكتابة فوقها.`
        : latestBooking
          ? `تم اختيار العميل ${customer.name} وربطه بأحدث حجز (${latestBooking.id}).`
          : `تم تعبئة بيانات العميل ${customer.name} (${customer.phone}).`
    );
  }

  async function generateDraft(forceMode?: "update" | "replace") {
    const cleanPrompt = prompt.trim();
    if (cleanPrompt.length < 2) {
      setError("اكتب طلب العميل أو التعديل المطلوب أولًا.");
      return;
    }
    const mode: "update" | "replace" =
      forceMode ?? (form.items.length > 0 ? "update" : "replace");

    if (
      mode === "replace" &&
      form.items.length > 0 &&
      !window.confirm("سيتم استبدال البنود الحالية بمسودة جديدة من الصفر. هل تريد المتابعة؟")
    ) {
      return;
    }

    setGenerating(true);
    setError("");
    setAiMessage("");
    try {
      const response = await fetch("/api/ai/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: cleanPrompt,
          mode,
          existingItems: mode === "update" ? form.items : [],
          history: mode === "update" ? aiHistory.slice(-8) : [],
          context: {
            customerName: form.customerName,
            guestCount: form.guestCount,
            eventAt: form.eventAt,
            company: form.company,
            notes: form.notes,
          },
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر تنفيذ طلب الذكاء الاصطناعي");

      const nextItems = (data.items as InvoiceLineItem[]).map((item) => ({
        ...item,
        id: item.id || crypto.randomUUID(),
      }));

      setForm((current) => ({
        ...current,
        items: nextItems,
        ...(data.updates?.guestCount ? { guestCount: data.updates.guestCount } : {}),
        ...(typeof data.updates?.discount === "number" ? { discount: data.updates.discount } : {}),
        ...(typeof data.updates?.notes === "string" ? { notes: data.updates.notes } : {}),
      }));

      const replyText = [data.summaryAr, data.warningAr].filter(Boolean).join("\n");
      setAiMessage(replyText);
      setAiHistory((prev) => [
        ...(mode === "replace" ? [] : prev.slice(-8)),
        { role: "user", content: cleanPrompt },
        {
          role: "assistant",
          content: data.summaryAr || `تم تحديث الجدول (${nextItems.length} بنود).`,
        },
      ]);
      // Clear input box after applying an incremental update so user can immediately type the next edit
      setPrompt("");
      setNotice(
        mode === "update"
          ? "تم تطبيق التعديل على المسودة الحالية بدون تصفير البنود — يمكنك إرسال تعديل آخر مباشرة."
          : "المسودة جاهزة للمراجعة — يمكنك الآن متابعة التعديل والإضافة في نفس الخانة بدون تصفير."
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر توليد المسودة");
    } finally {
      setGenerating(false);
    }
  }

  function addSupplierItem() {
    const cost = priceCatalog.find((item) => item.id === supplierId);
    if (!cost) return;
    update("items", [...form.items, costItem(cost)]);
    setSupplierId("");
  }

  function applyCatalogOption(itemId: string, option: PriceCatalogItem) {
    // Cancel any pending auto-translation because both Arabic and English come straight from the catalog
    clearPendingTranslation(`${itemId}:descriptionAr`);
    clearPendingTranslation(`${itemId}:descriptionEn`);
    clearPendingTranslation(`${itemId}:unitAr`);
    clearPendingTranslation(`${itemId}:unitEn`);

    const baseline = catalogBaselinePrice(option);
    setForm((current) => ({
      ...current,
      items: current.items.map((row) => {
        if (row.id !== itemId) return row;
        return {
          ...row,
          descriptionAr: option.nameAr,
          descriptionEn: option.nameEn,
          unitAr: option.unitAr,
          unitEn: option.unitEn,
          costMin: option.min ?? 0,
          costMax: option.max ?? 0,
          unitPrice: baseline,
          needsReview: baseline <= 0,
        };
      }),
    }));
    setOpenCatalogItemId(null);
    setNotice("");
  }

  function addManualItem() {
    const newId = crypto.randomUUID();
    update("items", [
      ...form.items,
      {
        id: newId,
        descriptionAr: "",
        descriptionEn: "",
        quantity: 1,
        unitAr: "خدمة",
        unitEn: "service",
        unitPrice: 0,
        costMin: 0,
        costMax: 0,
        needsReview: true,
      },
    ]);
    setOpenCatalogItemId(newId);
  }

  async function save(status: InvoiceStatus) {
    if (form.customerName.trim().length < 2) return setError("أدخل اسم العميل قبل الحفظ.");
    if (!form.items.length) return setError("أضف بندًا واحدًا على الأقل قبل الحفظ.");
    if (
      status !== "draft" &&
      form.items.some(
        (item) =>
          item.unitPrice <= 0 || item.needsReview || (!item.descriptionAr && !item.descriptionEn)
      )
    ) {
      return setError("راجع أسماء البنود والأسعار والبنود المعلّمة قبل الاعتماد أو الإصدار.");
    }
    setSaving(status);
    setError("");
    setNotice("");
    try {
      const payload = {
        ...form,
        discount: effectiveDiscount,
        status,
        eventAt: form.eventAt ? new Date(form.eventAt).toISOString() : null,
      };
      const response = await fetch(selectedId ? `/api/invoices/${selectedId}` : "/api/invoices", {
        method: selectedId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "تعذر حفظ الفاتورة");
      const invoice = data.invoice as InvoiceRecord;
      const savedForm = fromInvoice(invoice);
      if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
      selectedIdRef.current = invoice.id;
      lastSavedFingerprintRef.current = formFingerprint(savedForm);
      clearLocalDraftBackup();
      setInvoices((current) => [invoice, ...current.filter((row) => row.id !== invoice.id)]);
      setSelectedId(invoice.id);
      setInvoiceNumber(invoice.invoiceNumber);
      setForm(savedForm);
      setAutoSaveState("saved");
      setLastAutoSavedAt(formatAutoSaveTime(new Date()));
      setNotice(
        status === "draft"
          ? "تم حفظ المسودة."
          : status === "approved"
            ? "تم اعتماد عرض السعر."
            : "تم إصدار الفاتورة بنجاح."
      );
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر حفظ الفاتورة");
    } finally {
      setSaving(null);
    }
  }

  async function handleDeleteInvoice(id: string, numberLabel: string) {
    if (!window.confirm(`هل أنت متأكد من حذف الفاتورة ${numberLabel} نهائيًا؟`)) return;
    setDeletingInvoiceId(id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/invoices/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "تعذر حذف الفاتورة.");
      setInvoices((current) => current.filter((row) => row.id !== id));
      if (selectedId === id) {
        newQuote();
      }
      setNotice(`تم حذف الفاتورة ${numberLabel} نهائيًا.`);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "تعذر حذف الفاتورة.");
    } finally {
      setDeletingInvoiceId(null);
    }
  }

  const matchedCustomers = useMemo(() => {
    const query = clientSearch.trim();
    if (!query) return customers.slice(0, 12);
    return customers.filter((customer) =>
      matchesNormalizedQuery(
        query,
        [customer.name, customer.company, customer.email, customer.phone],
        [customer.phone]
      )
    );
  }, [customers, clientSearch]);

  const matchedBookings = useMemo(() => {
    const query = clientSearch.trim();
    if (!query) return bookings.slice(0, 12);
    return bookings.filter((booking) =>
      matchesNormalizedQuery(
        query,
        [booking.id, booking.name, booking.company, booking.email, booking.notes, booking.phone],
        [booking.phone]
      )
    );
  }, [bookings, clientSearch]);

  const matchedTopInvoices = useMemo(() => {
    const query = clientSearch.trim();
    if (!query) return [];
    return invoices
      .filter((invoice) =>
        matchesNormalizedQuery(
          query,
          [invoice.invoiceNumber, invoice.customerName, invoice.company, invoice.customerPhone],
          [invoice.customerPhone]
        )
      )
      .slice(0, 8);
  }, [invoices, clientSearch]);

  const filteredInvoices = useMemo(() => {
    const query = invoiceSearch.trim();
    if (!query) return invoices;
    return invoices.filter((invoice) =>
      matchesNormalizedQuery(
        query,
        [invoice.invoiceNumber, invoice.customerName, invoice.company, invoice.customerPhone],
        [invoice.customerPhone]
      )
    );
  }, [invoices, invoiceSearch]);

  return (
    <div className="mx-auto max-w-[1600px] pb-24 md:pb-8" dir="rtl">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-[#d4b458]">
            <Wand2 size={18} />
            <span className="text-xs font-bold">مساعد التسعير والفوترة</span>
          </div>
          <h1 className="text-2xl font-black text-white md:text-3xl">
            من رسالة العميل إلى فاتورة معتمدة
          </h1>
          <p className="mt-2 text-xs leading-6 text-white/40">
            مسودة ذكية، مراجعة يدوية كاملة، ثم اعتماد وإصدار وطباعة عربي/إنجليزي.
          </p>
        </div>
        <button
          type="button"
          onClick={newQuote}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#cba135]/35 bg-[#cba135]/10 px-5 py-3 text-sm font-bold text-[#e5c979] hover:bg-[#cba135]/15"
        >
          <Plus size={17} /> عرض سعر جديد
        </button>
      </div>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          <section className="rounded-2xl border border-[#cba135]/20 bg-[linear-gradient(135deg,rgba(203,161,53,0.09),rgba(255,255,255,0.025))] p-4 md:p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles size={18} className="text-[#d4b458]" />
                <h2 className="text-sm font-bold text-white">
                  {form.items.length > 0
                    ? "مساعد التسعير الذكي — متابعة وتعديل مباشر"
                    : "حلّل رسالة العميل"}
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {autoSaveState === "saving" ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#cba135]/35 bg-[#cba135]/10 px-2.5 py-1 text-[10px] font-bold text-[#e5c979]">
                    <RefreshCw size={11} className="animate-spin" />
                    جاري الحفظ التلقائي…
                  </span>
                ) : autoSaveState === "saved" ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
                    <CheckCircle2 size={11} />
                    تم الحفظ تلقائيًا {lastAutoSavedAt ? `(${lastAutoSavedAt})` : ""}
                  </span>
                ) : autoSaveState === "error" ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/30 bg-amber-500/10 px-2.5 py-1 text-[10px] font-bold text-amber-200">
                    <AlertTriangle size={11} />
                    محفوظ محليًا (سيُعاد الحفظ تلقائيًا)
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/20 bg-emerald-500/[0.06] px-2.5 py-1 text-[10px] font-bold text-emerald-300/80">
                    <CheckCircle2 size={11} />
                    الحفظ التلقائي مفعّل
                  </span>
                )}
                {form.items.length > 0 ? (
                  <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] font-bold text-white/60">
                    {form.items.length} بنود
                  </span>
                ) : null}
              </div>
            </div>
            <textarea
              value={prompt}
              onChange={(event) => setPrompt(event.target.value)}
              onKeyDown={(event) => {
                if ((event.ctrlKey || event.metaKey) && event.key === "Enter" && !generating) {
                  event.preventDefault();
                  void generateDraft();
                }
              }}
              rows={3}
              maxLength={12000}
              placeholder={
                form.items.length > 0
                  ? 'اكتب أي إضافة أو تعديل وسيطبّقه مباشرة بدون تصفير… مثال: "ضيف البند 12 عروض نار بـ 3000" أو "عدّل البند 3 خليه السناكات المالحة والحلوة" أو "احذف البند 5"'
                  : "مثال: عميل عايز حجز لـ 200 شخص، بوفيه عشاء ودي جي وسماعات وإضاءات… أو الصق رسالة واتساب هنا"
              }
              className={`${inputClass} resize-y leading-7`}
            />
            <div className="mt-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-[10px] leading-5 text-white/35">
                {form.items.length > 0
                  ? "الذكاء الاصطناعي يحتفظ بجميع البنود الحالية ويطبّق تعديلاتك أو إضافاتك عليها مباشرة (Ctrl+Enter للإرسال)."
                  : SUPPLIER_COSTS_NOTE}
              </p>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {form.items.length > 0 ? (
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => void generateDraft("replace")}
                    title="مسح البنود الحالية وتوليد مسودة جديدة من الرسالة"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-3 text-[11px] font-bold text-white/65 hover:bg-white/10 hover:text-white disabled:opacity-40"
                  >
                    <RotateCcw size={13} />
                    من الصفر
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={generating}
                  onClick={() => void generateDraft()}
                  className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#cba135] px-5 py-3 text-xs font-black text-black hover:bg-[#d4b458] disabled:opacity-50"
                >
                  {generating ? (
                    <RefreshCw size={16} className="animate-spin" />
                  ) : (
                    <Sparkles size={16} />
                  )}
                  {generating
                    ? "جاري التطبيق…"
                    : form.items.length > 0
                      ? "تطبيق على المسودة الحالية"
                      : "توليد جدول مسودة"}
                </button>
              </div>
            </div>
            {aiMessage ? (
              <p className="mt-3 whitespace-pre-wrap rounded-xl border border-sky-400/15 bg-sky-400/[0.06] p-3 text-xs leading-6 text-sky-100/80">
                {aiMessage}
              </p>
            ) : null}
            {aiHistory.length > 0 ? (
              <div className="mt-3 space-y-1.5 rounded-xl border border-white/[0.06] bg-black/25 p-3">
                <div className="flex items-center justify-between text-[10px] text-white/40">
                  <span className="font-bold">سجل التعديلات الذكية في هذه الجلسة</span>
                  <button
                    type="button"
                    onClick={() => setAiHistory([])}
                    className="hover:text-white/75"
                  >
                    مسح السجل
                  </button>
                </div>
                <div className="max-h-28 space-y-1 overflow-y-auto text-[11px]">
                  {aiHistory.slice(-6).map((turn, idx) => (
                    <p
                      key={idx}
                      className={
                        turn.role === "user"
                          ? "text-[#e5c979]/90"
                          : "text-white/60 pr-2 border-r-2 border-sky-400/30"
                      }
                    >
                      <span className="font-bold">
                        {turn.role === "user" ? "طلبك: " : "تم: "}
                      </span>
                      {turn.content}
                    </p>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          {error || notice ? (
            <div
              className={`flex items-start gap-2 rounded-xl border p-3 text-xs leading-6 ${
                error
                  ? "border-red-400/20 bg-red-400/[0.07] text-red-200"
                  : "border-emerald-400/20 bg-emerald-400/[0.07] text-emerald-200"
              }`}
            >
              {error ? (
                <AlertTriangle size={17} className="mt-0.5 shrink-0" />
              ) : (
                <CheckCircle2 size={17} className="mt-0.5 shrink-0" />
              )}
              {error || notice}
            </div>
          ) : null}

          <section className="rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 md:p-5">
            <div className="mb-5 flex flex-wrap items-center gap-2">
              <UserRound size={18} className="text-[#d4b458]" />
              <h2 className="text-sm font-bold text-white">بيانات العميل والحجز</h2>
              {form.bookingId ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#cba135]/30 bg-[#cba135]/10 px-2.5 py-1 text-[10px] font-bold text-[#e5c979]">
                  <span dir="ltr">{form.bookingId}</span>
                  <button
                    type="button"
                    onClick={() => update("bookingId", null)}
                    title="فك الربط بالحجز"
                    className="rounded-full p-0.5 hover:bg-white/10"
                  >
                    <X size={11} />
                  </button>
                </span>
              ) : null}
              {invoiceNumber ? (
                <div className="mr-auto flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs text-[#d4b458]" dir="ltr">
                    {invoiceNumber}
                  </span>
                  <button
                    type="button"
                    onClick={duplicateAsNewQuote}
                    title="إنشاء نسخة جديدة برقم فاتورة مستقل بدون تعديل هذه الفاتورة"
                    className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[10px] font-bold text-white/75 hover:border-[#cba135]/40 hover:text-[#e5c979]"
                  >
                    <Copy size={11} /> نسخ كفاتورة جديدة
                  </button>
                </div>
              ) : null}
            </div>

            {selectedId && invoiceNumber ? (
              <div className="mb-4 flex items-center gap-2 rounded-xl border border-amber-400/20 bg-amber-400/[0.06] px-3 py-2 text-[11px] text-amber-200/90">
                <AlertTriangle size={14} className="shrink-0 text-amber-300" />
                <span>
                  أنت تعدّل الفاتورة المحفوظة <strong dir="ltr">{invoiceNumber}</strong> — لو اخترت
                  عميلاً مختلفاً من البحث أدناه سيتم فتح <strong>فاتورة جديدة برقم مستقل</strong>{" "}
                  تلقائيًا حفاظًا على هذه الفاتورة.
                </span>
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {/* Searchable Customer & Booking Combobox */}
              <div ref={pickerRef} className="relative lg:col-span-3">
                <span className={labelClass}>
                  بحث واختيار عميل أو حجز موجود (بالاسم أو رقم الجوال أو رقم التذكرة)
                </span>
                <div className="relative">
                  <Search
                    size={16}
                    className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#d4b458]/70"
                  />
                  <input
                    value={clientSearch}
                    onFocus={() => setPickerOpen(true)}
                    onChange={(event) => {
                      setClientSearch(event.target.value);
                      setPickerOpen(true);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") setPickerOpen(false);
                    }}
                    className={`${inputClass} pl-10 pr-10`}
                    placeholder="اكتب اسم العميل أو رقم الجوال (مثل: ابو ناصر، 055، ALG)…"
                  />
                  {clientSearch || pickerOpen ? (
                    <button
                      type="button"
                      onClick={() => {
                        if (clientSearch) {
                          setClientSearch("");
                        } else {
                          setPickerOpen(false);
                        }
                      }}
                      className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-white/40 hover:bg-white/10 hover:text-white"
                    >
                      <X size={14} />
                    </button>
                  ) : null}
                </div>

                {pickerOpen ? (
                  <div className="absolute left-0 right-0 top-full z-30 mt-2 max-h-80 overflow-y-auto rounded-2xl border border-[#cba135]/40 bg-[#14151b] p-2 shadow-2xl">
                    {matchedTopInvoices.length === 0 &&
                    matchedCustomers.length === 0 &&
                    matchedBookings.length === 0 ? (
                      <p className="p-4 text-center text-xs text-white/60">
                        لا توجد نتائج مطابقة في العملاء أو الحجوزات أو الفواتير — يمكنك إدخال البيانات
                        يدويًا بالأسفل.
                      </p>
                    ) : (
                      <div className="space-y-3">
                        {matchedTopInvoices.length > 0 ? (
                          <div>
                            <div className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300">
                              <FileText size={12} />
                              <span>عروض الأسعار والفواتير المحفوظة ({matchedTopInvoices.length}) — اضغط للفتح</span>
                            </div>
                            <div className="space-y-1">
                              {matchedTopInvoices.map((inv) => (
                                <button
                                  key={`inv-${inv.id}`}
                                  type="button"
                                  onClick={() => selectInvoice(inv)}
                                  className="flex w-full items-center justify-between gap-3 rounded-xl border border-emerald-400/15 bg-emerald-500/[0.05] px-3 py-2.5 text-right transition-colors hover:bg-emerald-500/15"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate text-xs font-bold text-white">
                                      {inv.customerName}
                                      {inv.company ? (
                                        <span className="mr-2 font-normal text-white/65">
                                          • {inv.company}
                                        </span>
                                      ) : null}
                                    </p>
                                    <p className="mt-0.5 text-[10px] text-white/60">
                                      <span className="font-mono text-[#e5c979]" dir="ltr">
                                        {inv.invoiceNumber}
                                      </span>{" "}
                                      • {INVOICE_STATUS_LABELS[inv.status]} • {inv.guestCount} شخص
                                    </p>
                                  </div>
                                  <span className="shrink-0 text-xs font-black text-emerald-300">
                                    {formatSar(inv.total)} ر.س
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : null}
                        {matchedCustomers.length > 0 ? (
                          <div>
                            <div className="flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-bold text-[#e5c979]">
                              <UsersRound size={12} />
                              <span>العملاء ({matchedCustomers.length})</span>
                            </div>
                            <div className="space-y-1">
                              {matchedCustomers.map((customer) => (
                                <button
                                  key={`c-${customer.phone}`}
                                  type="button"
                                  onClick={() => selectCustomer(customer)}
                                  className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-right transition-colors hover:bg-[#cba135]/15"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate text-xs font-bold text-white">
                                      {customer.name}
                                      {customer.company ? (
                                        <span className="mr-2 font-normal text-white/65">
                                          • {customer.company}
                                        </span>
                                      ) : null}
                                    </p>
                                    <p className="mt-0.5 text-[10px] text-white/60">
                                      {customer.bookingCount} حجوزات • {customer.invoiceCount} فواتير
                                    </p>
                                  </div>
                                  <span
                                    className="shrink-0 font-mono text-xs text-[#e5c979]"
                                    dir="ltr"
                                  >
                                    {customer.phone}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : null}

                        {matchedBookings.length > 0 ? (
                          <div>
                            <div className="flex items-center gap-1.5 border-t border-white/[0.08] px-2.5 pb-1.5 pt-2 text-[11px] font-bold text-sky-300">
                              <CalendarDays size={12} />
                              <span>الحجوزات الحالية ({matchedBookings.length})</span>
                            </div>
                            <div className="space-y-1">
                              {matchedBookings.map((booking) => (
                                <button
                                  key={`b-${booking.id}`}
                                  type="button"
                                  onClick={() => linkBooking(booking)}
                                  className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-right transition-colors hover:bg-sky-400/15"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate text-xs font-bold text-white">
                                      <span
                                        className="ml-2 font-mono text-[11px] text-sky-300"
                                        dir="ltr"
                                      >
                                        {booking.id}
                                      </span>
                                      {booking.name}
                                    </p>
                                    <p className="mt-0.5 text-[10px] text-white/60">
                                      {BOOKING_STATUS_LABELS[booking.status]} • {booking.groupSize}{" "}
                                      شخص
                                      {booking.company && booking.company !== "—"
                                        ? ` • ${booking.company}`
                                        : ""}
                                    </p>
                                  </div>
                                  <span
                                    className="shrink-0 font-mono text-xs text-white/80"
                                    dir="ltr"
                                  >
                                    {booking.phone}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </div>
                        ) : null}
                      </div>
                    )}
                  </div>
                ) : null}
              </div>

              <label>
                <span className={labelClass}>اسم العميل *</span>
                <input
                  value={form.customerName}
                  onChange={(event) => update("customerName", event.target.value)}
                  className={inputClass}
                  placeholder="الاسم الكامل"
                />
              </label>
              <label>
                <span className={labelClass}>رقم الجوال</span>
                <input
                  dir="ltr"
                  value={form.customerPhone}
                  onChange={(event) => update("customerPhone", event.target.value)}
                  className={`${inputClass} text-right`}
                  placeholder="05xxxxxxxx"
                />
              </label>
              <label>
                <span className={labelClass}>البريد الإلكتروني</span>
                <input
                  dir="ltr"
                  type="email"
                  value={form.customerEmail}
                  onChange={(event) => update("customerEmail", event.target.value)}
                  className={`${inputClass} text-right`}
                  placeholder="client@example.com"
                />
              </label>
              <label>
                <span className={labelClass}>الشركة / المناسبة</span>
                <input
                  value={form.company}
                  onChange={(event) => update("company", event.target.value)}
                  className={inputClass}
                />
              </label>
              <div className="sm:col-span-2">
                <span className={labelClass}>عدد الضيوف</span>
                <GuestFields
                  value={form.guestBreakdown ?? { adults: form.guestCount, children: 0, extras: 0 }}
                  onChange={(b: GuestBreakdown) =>
                    setForm((current) => ({ ...current, guestBreakdown: b, guestCount: Math.max(1, guestTotal(b)) }))
                  }
                  inputClassName={inputClass}
                  labelClassName={labelClass}
                />
              </div>
              <div className="sm:col-span-2">
                <span className={labelClass}>تاريخ المناسبة</span>
                <DateTimeField
                  value={isoToRiyadhLocal(form.eventAt)}
                  onChange={(v) => update("eventAt", riyadhLocalToIso(v))}
                />
              </div>
            </div>
          </section>

          <section className="overflow-visible rounded-2xl border border-white/[0.08] bg-white/[0.025]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] p-4 md:p-5">
              <div>
                <h2 className="text-sm font-bold text-white">بنود عرض السعر</h2>
                <p className="mt-1 text-[10px] text-white/35">
                  اضغط خانة «البند بالعربية» لاختيار بند من قائمة الأسعار تلقائيًا (مثل الإكسل) أو اكتب أي بند ليُترجم تلقائيًا — واسحب البنود لترتيبها
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/dashboard/prices"
                  className="inline-flex items-center gap-1 rounded-full border border-[#cba135]/30 bg-[#cba135]/10 px-3 py-1 text-[10px] font-bold text-[#e5c979] hover:bg-[#cba135]/20"
                >
                  <Tags size={11} />
                  قائمة الأسعار ({priceCatalog.length})
                </Link>
                <span className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] font-bold text-white/60">
                  {form.items.length} {form.items.length === 1 ? "بند" : "بنود"}
                </span>
              </div>
            </div>

            <div className="space-y-3 p-3 md:p-5">
              {form.items.length === 0 ? (
                <div className="rounded-xl border border-dashed border-white/10 px-4 py-12 text-center">
                  <FileText size={28} className="mx-auto mb-3 text-white/15" />
                  <p className="text-sm text-white/35">
                    ولّد مسودة بالذكاء الاصطناعي أو أضف بندًا يدويًا من الأسفل
                  </p>
                </div>
              ) : (
                form.items.map((item, index) => {
                  const isDragging = dragIndex === index;
                  const isDropTarget =
                    dragOverIndex === index && dragIndex !== null && dragIndex !== index;
                  const trAr = Boolean(translatingKeys[`${item.id}:descriptionAr`]);
                  const trEn = Boolean(translatingKeys[`${item.id}:descriptionEn`]);
                  const trUnitAr = Boolean(translatingKeys[`${item.id}:unitAr`]);
                  const trUnitEn = Boolean(translatingKeys[`${item.id}:unitEn`]);

                  return (
                    <div
                      key={item.id}
                      onDragOver={(event) => {
                        if (dragIndex === null) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = "move";
                        if (dragOverIndex !== index) setDragOverIndex(index);
                      }}
                      onDrop={(event) => {
                        event.preventDefault();
                        if (dragIndex !== null && dragIndex !== index) {
                          moveItem(dragIndex, index);
                        }
                        setDragIndex(null);
                        setDragOverIndex(null);
                        dragAllowedIdRef.current = null;
                      }}
                      className={`rounded-xl border p-3 transition-all ${
                        isDropTarget
                          ? "border-[#cba135] bg-[#cba135]/[0.1] ring-2 ring-[#cba135]/30"
                          : isDragging
                            ? "opacity-50 border-[#cba135]/50 bg-black/30"
                            : item.needsReview
                              ? "border-amber-400/25 bg-amber-400/[0.035]"
                              : "border-white/[0.07] bg-black/15"
                      }`}
                    >
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            draggable
                            title="اسحب من هنا لتحريك البند وترتيبه"
                            onDragStart={(event) => {
                              setDragIndex(index);
                              event.dataTransfer.effectAllowed = "move";
                              event.dataTransfer.setData("text/plain", String(index));
                              const card = (event.currentTarget as HTMLElement).closest(
                                ".rounded-xl"
                              );
                              if (card && event.dataTransfer.setDragImage) {
                                event.dataTransfer.setDragImage(card, 30, 20);
                              }
                            }}
                            onDragEnd={() => {
                              setDragIndex(null);
                              setDragOverIndex(null);
                              dragAllowedIdRef.current = null;
                            }}
                            className="inline-flex cursor-grab items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-white/45 hover:border-[#cba135]/40 hover:text-[#e5c979] active:cursor-grabbing select-none"
                          >
                            <GripVertical size={14} />
                          </span>

                          <div className="inline-flex items-center gap-0.5 rounded-lg border border-white/10 bg-white/[0.03] p-0.5">
                            <button
                              type="button"
                              aria-label="رفع البند للأعلى"
                              title="رفع للأعلى"
                              disabled={index === 0}
                              onClick={() => moveItem(index, index - 1)}
                              className="rounded p-1 text-white/50 hover:bg-white/10 hover:text-[#e5c979] disabled:opacity-20"
                            >
                              <ArrowUp size={13} />
                            </button>
                            <button
                              type="button"
                              aria-label="تنزيل البند للأسفل"
                              title="تنزيل للأسفل"
                              disabled={index === form.items.length - 1}
                              onClick={() => moveItem(index, index + 1)}
                              className="rounded p-1 text-white/50 hover:bg-white/10 hover:text-[#e5c979] disabled:opacity-20"
                            >
                              <ArrowDown size={13} />
                            </button>
                          </div>

                          <span className="mr-1 text-[11px] font-bold text-white/55">
                            بند {index + 1}
                            {item.needsReview ? (
                              <span className="mr-2 text-amber-300">• يحتاج مراجعة السعر</span>
                            ) : null}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            title="ترجمة فورية للغة الأخرى"
                            onClick={() => {
                              if (item.descriptionAr.trim()) {
                                scheduleAutoTranslate(item.id, "descriptionAr", item.descriptionAr);
                              } else if (item.descriptionEn.trim()) {
                                scheduleAutoTranslate(item.id, "descriptionEn", item.descriptionEn);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2 py-1 text-[10px] font-bold text-white/55 hover:border-[#cba135]/40 hover:text-[#e5c979]"
                          >
                            <Languages size={12} />
                            ترجمة
                          </button>
                          <button
                            type="button"
                            aria-label="حذف البند"
                            onClick={() =>
                              update(
                                "items",
                                form.items.filter((row) => row.id !== item.id)
                              )
                            }
                            className="rounded-lg p-1 text-white/30 hover:bg-red-500/10 hover:text-red-300"
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-12">
                        <div className="relative xl:col-span-3" data-catalog-combo>
                          <div className={`${labelClass} flex items-center justify-between gap-2`}>
                            <span>البند بالعربية</span>
                            <div className="flex items-center gap-1.5">
                              {trAr ? (
                                <span className="inline-flex items-center gap-1 text-[10px] text-[#e5c979]">
                                  <RefreshCw size={10} className="animate-spin" /> يترجم…
                                </span>
                              ) : null}
                              <button
                                type="button"
                                onClick={() =>
                                  setOpenCatalogItemId((prev) =>
                                    prev === item.id ? null : item.id
                                  )
                                }
                                className="inline-flex items-center gap-1 rounded-md border border-[#cba135]/30 bg-[#cba135]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#e5c979] hover:bg-[#cba135]/20"
                              >
                                القائمة
                                <ChevronDown
                                  size={11}
                                  className={`transition-transform ${
                                    openCatalogItemId === item.id ? "rotate-180" : ""
                                  }`}
                                />
                              </button>
                            </div>
                          </div>
                          <textarea
                            rows={item.descriptionAr.length > 55 ? 3 : 2}
                            value={item.descriptionAr}
                            onFocus={() => {
                              if (!item.descriptionAr.trim()) {
                                setOpenCatalogItemId(item.id);
                              }
                            }}
                            onChange={(event) => {
                              const nextVal = event.target.value;
                              updateItem(item.id, "descriptionAr", nextVal);
                              if (!nextVal.trim()) {
                                setOpenCatalogItemId(item.id);
                              } else {
                                const hasMatch = priceCatalog.some((opt) =>
                                  matchesNormalizedQuery(nextVal, [
                                    opt.nameAr,
                                    opt.nameEn,
                                    opt.category,
                                  ])
                                );
                                if (!hasMatch && openCatalogItemId === item.id) {
                                  setOpenCatalogItemId(null);
                                }
                              }
                            }}
                            placeholder="اضغط لاختيار بند من القائمة أو اكتب هنا…"
                            className={`${inputClass} resize-y py-2 leading-6`}
                          />

                          {openCatalogItemId === item.id ? (
                            <div className="absolute right-0 left-0 top-full z-40 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-[#cba135]/35 bg-[#12141b] shadow-2xl">
                              <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/10 bg-[#12141b] px-3 py-2 text-[10px]">
                                <span className="font-bold text-[#e5c979]">
                                  اختر من قائمة الأسعار (يعبّي الترجمة والوحدة تلقائيًا)
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setOpenCatalogItemId(null)}
                                  className="text-white/45 hover:text-white"
                                >
                                  <X size={12} />
                                </button>
                              </div>
                              {(() => {
                                const q = item.descriptionAr.trim();
                                const exactMatch = priceCatalog.some(
                                  (opt) => opt.nameAr.trim() === q
                                );
                                const matches =
                                  !q || exactMatch
                                    ? priceCatalog
                                    : priceCatalog.filter((opt) =>
                                        matchesNormalizedQuery(q, [
                                          opt.nameAr,
                                          opt.nameEn,
                                          opt.category,
                                          opt.unitAr,
                                        ])
                                      );
                                const listToShow = matches.length > 0 ? matches : priceCatalog;
                                return (
                                  <div className="divide-y divide-white/[0.06]">
                                    {listToShow.map((opt) => {
                                      const base = catalogBaselinePrice(opt);
                                      return (
                                        <button
                                          key={opt.id}
                                          type="button"
                                          onMouseDown={(e) => {
                                            e.preventDefault();
                                            applyCatalogOption(item.id, opt);
                                          }}
                                          className="flex w-full items-start justify-between gap-2 px-3 py-2.5 text-right hover:bg-[#cba135]/15 transition-colors"
                                        >
                                          <div className="min-w-0">
                                            <p className="line-clamp-2 text-xs font-bold text-white leading-5">
                                              {opt.nameAr}
                                            </p>
                                            <p className="mt-0.5 truncate text-[10px] text-white/45">
                                              {opt.nameEn} • {opt.unitAr}
                                            </p>
                                          </div>
                                          <div className="shrink-0 text-left">
                                            <span className="block rounded bg-white/[0.06] px-1.5 py-0.5 text-[9px] text-white/55">
                                              {opt.category}
                                            </span>
                                            <span className="mt-1 block text-[10px] font-bold text-[#e5c979]">
                                              {base > 0 ? `${formatSar(base)} ر.س` : "يدوي"}
                                            </span>
                                          </div>
                                        </button>
                                      );
                                    })}
                                  </div>
                                );
                              })()}
                            </div>
                          ) : null}
                        </div>
                        <label className="xl:col-span-3">
                          <span className={`${labelClass} flex items-center justify-between gap-2`}>
                            <span>Item in English</span>
                            {trEn ? (
                              <span className="inline-flex items-center gap-1 text-[10px] text-[#e5c979]">
                                <RefreshCw size={10} className="animate-spin" /> Translating…
                              </span>
                            ) : null}
                          </span>
                          <textarea
                            dir="ltr"
                            rows={item.descriptionEn.length > 60 ? 3 : 2}
                            value={item.descriptionEn}
                            onChange={(event) =>
                              updateItem(item.id, "descriptionEn", event.target.value)
                            }
                            placeholder="Auto-translated or type in English…"
                            className={`${inputClass} resize-y py-2 leading-6`}
                          />
                        </label>
                        <label className="xl:col-span-1">
                          <span className={labelClass}>العدد</span>
                          <input
                            type="number"
                            min={0.01}
                            step={0.01}
                            value={item.quantity === 0 ? "" : item.quantity}
                            placeholder="1"
                            onWheel={(event) => event.currentTarget.blur()}
                            onChange={(event) =>
                              updateItem(item.id, "quantity", Number(event.target.value) || 0)
                            }
                            className={`${inputClass} py-2.5`}
                          />
                        </label>
                        <label className="xl:col-span-2">
                          <span className={`${labelClass} flex items-center justify-between gap-1`}>
                            <span>الوحدة</span>
                            {trUnitAr ? (
                              <RefreshCw size={10} className="animate-spin text-[#e5c979]" />
                            ) : null}
                          </span>
                          <input
                            value={item.unitAr}
                            onChange={(event) => updateItem(item.id, "unitAr", event.target.value)}
                            className={`${inputClass} py-2.5`}
                          />
                        </label>
                        <label className="xl:col-span-1">
                          <span className={`${labelClass} flex items-center justify-between gap-1`}>
                            <span>Unit</span>
                            {trUnitEn ? (
                              <RefreshCw size={10} className="animate-spin text-[#e5c979]" />
                            ) : null}
                          </span>
                          <input
                            dir="ltr"
                            value={item.unitEn}
                            onChange={(event) => updateItem(item.id, "unitEn", event.target.value)}
                            className={`${inputClass} py-2.5`}
                          />
                        </label>
                        <label className="xl:col-span-2">
                          <span className={labelClass}>سعر الوحدة (ر.س)</span>
                          <input
                            type="number"
                            min={0}
                            step={0.01}
                            value={item.unitPrice === 0 ? "" : item.unitPrice}
                            placeholder="0"
                            onWheel={(event) => event.currentTarget.blur()}
                            onChange={(event) =>
                              updateItem(item.id, "unitPrice", Number(event.target.value) || 0)
                            }
                            className={`${inputClass} py-2.5 font-bold text-[#e5c979]`}
                          />
                        </label>
                      </div>
                      <div className="mt-2 flex items-center justify-between text-[10px] text-white/30">
                        <span>
                          تكلفة المورد:{" "}
                          {item.costMin || item.costMax
                            ? `${item.costMin ?? 0} — ${item.costMax ?? 0} ر.س`
                            : "غير مسجلة"}
                        </span>
                        <span className="font-bold text-white/55">
                          الإجمالي: {formatSar(item.quantity * item.unitPrice)} ر.س
                        </span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex flex-col gap-2.5 border-t border-white/[0.07] bg-black/20 p-4 sm:flex-row sm:items-center sm:justify-between md:p-5">
              <button
                type="button"
                onClick={addManualItem}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#cba135]/40 bg-[#cba135]/15 px-4 py-2.5 text-xs font-black text-[#e5c979] hover:bg-[#cba135]/25 transition-colors"
              >
                <Plus size={15} /> إضافة بند يدوي
              </button>

              <div className="flex min-w-0 flex-1 flex-col gap-2 sm:max-w-md sm:flex-row sm:items-center sm:justify-end">
                <select
                  value={supplierId}
                  onChange={(event) => setSupplierId(event.target.value)}
                  className="min-w-0 w-full flex-1 truncate rounded-xl border border-white/15 bg-[#14151b] px-3 py-2.5 text-xs text-white [color-scheme:dark] outline-none focus:border-[#cba135]/60"
                >
                  <option value="" className="bg-[#14151b] text-white/75">
                    إضافة سريعة من قائمة الأسعار…
                  </option>
                  {priceCatalog.map((cost) => {
                    const base = catalogBaselinePrice(cost);
                    const shortName =
                      cost.nameAr.length > 48 ? `${cost.nameAr.slice(0, 48)}…` : cost.nameAr;
                    return (
                      <option key={cost.id} value={cost.id} className="bg-[#14151b] text-white">
                        {shortName}
                        {base > 0 ? ` — ${formatSar(base)} ر.س` : " — سعر يدوي"}
                      </option>
                    );
                  })}
                </select>
                <button
                  type="button"
                  onClick={addSupplierItem}
                  disabled={!supplierId}
                  className="shrink-0 whitespace-nowrap rounded-xl border border-[#cba135]/30 px-3.5 py-2.5 text-xs font-bold text-[#d4b458] hover:bg-[#cba135]/10 disabled:opacity-30"
                >
                  إضافة
                </button>
              </div>
            </div>
          </section>

          <section className="grid gap-5 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-4 md:p-5 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="grid content-start gap-4 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="block text-[11px] font-bold text-white/45">
                    الخصم {discountMode === "percent" ? "(%)" : "(ر.س)"}
                  </span>
                  <div className="inline-flex rounded-lg border border-white/10 bg-black/40 p-0.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() => {
                        if (discountMode === "percent") return;
                        const nextPct =
                          rawSubtotal > 0
                            ? roundMoneyLocal((form.discount / rawSubtotal) * 100)
                            : 0;
                        setDiscountPercent(Math.min(100, Math.max(0, nextPct)));
                        setDiscountMode("percent");
                      }}
                      className={`rounded-md px-2 py-0.5 font-bold transition-colors ${
                        discountMode === "percent"
                          ? "bg-[#cba135] text-black"
                          : "text-white/55 hover:text-white"
                      }`}
                    >
                      نسبة %
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (discountMode === "fixed") return;
                        update("discount", effectiveDiscount);
                        setDiscountMode("fixed");
                      }}
                      className={`rounded-md px-2 py-0.5 font-bold transition-colors ${
                        discountMode === "fixed"
                          ? "bg-[#cba135] text-black"
                          : "text-white/55 hover:text-white"
                      }`}
                    >
                      ريال ر.س
                    </button>
                  </div>
                </div>
                {discountMode === "percent" ? (
                  <>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step={0.5}
                      value={discountPercent === 0 ? "" : discountPercent}
                      onWheel={(event) => event.currentTarget.blur()}
                      onChange={(event) => {
                        const pct = Math.min(100, Math.max(0, Number(event.target.value) || 0));
                        setDiscountPercent(pct);
                        setNotice("");
                      }}
                      className={inputClass}
                      placeholder="0 (مثال: 10)"
                    />
                    {discountPercent > 0 ? (
                      <p className="mt-1.5 text-[11px] font-bold text-[#e5c979]">
                        قيمة الخصم: {formatSar(effectiveDiscount)} ر.س ({discountPercent}% من الإجمالي الفرعي)
                      </p>
                    ) : null}
                  </>
                ) : (
                  <input
                    type="number"
                    min={0}
                    step={0.01}
                    value={form.discount === 0 ? "" : form.discount}
                    placeholder="0"
                    onWheel={(event) => event.currentTarget.blur()}
                    onChange={(event) => update("discount", Number(event.target.value) || 0)}
                    className={inputClass}
                  />
                )}
              </div>
              <label>
                <span className={labelClass}>نوع عمولة المنصة</span>
                <select
                  value={form.commissionType}
                  onChange={(event) =>
                    update("commissionType", event.target.value as CommissionType)
                  }
                  className={`${inputClass} bg-[#14151b] [color-scheme:dark]`}
                >
                  <option value="none" className="bg-[#14151b] text-white">
                    بدون عمولة
                  </option>
                  <option value="percent" className="bg-[#14151b] text-white">
                    نسبة مئوية
                  </option>
                  <option value="fixed" className="bg-[#14151b] text-white">
                    مبلغ ثابت
                  </option>
                </select>
              </label>
              <label>
                <span className={labelClass}>
                  قيمة العمولة {form.commissionType === "percent" ? "(%)" : "(ر.س)"}
                </span>
                <input
                  type="number"
                  min={0}
                  disabled={form.commissionType === "none"}
                  value={form.commissionValue === 0 ? "" : form.commissionValue}
                  placeholder="0"
                  onWheel={(event) => event.currentTarget.blur()}
                  onChange={(event) => update("commissionValue", Number(event.target.value) || 0)}
                  className={`${inputClass} disabled:opacity-35`}
                />
              </label>
              <label>
                <span className={labelClass}>الضريبة (%)</span>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={0.01}
                  value={form.taxRate === 0 ? "" : form.taxRate}
                  placeholder="0"
                  onWheel={(event) => event.currentTarget.blur()}
                  onChange={(event) => update("taxRate", Number(event.target.value) || 0)}
                  className={inputClass}
                />
              </label>
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 px-3 py-3 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={form.showCommission}
                  onChange={(event) => update("showCommission", event.target.checked)}
                  className="accent-[#cba135]"
                />
                <span className="text-xs text-white/55">
                  إظهار العمولة كسطر مستقل في النسخة المطبوعة
                </span>
              </label>
              <label className="sm:col-span-2">
                <span className={labelClass}>ملاحظات وشروط الفاتورة</span>
                <textarea
                  rows={3}
                  value={form.notes}
                  onChange={(event) => update("notes", event.target.value)}
                  className={`${inputClass} resize-y`}
                />
              </label>
            </div>
            <div className="rounded-xl border border-[#cba135]/20 bg-black/25 p-4">
              <h3 className="mb-4 text-xs font-bold text-[#d4b458]">ملخص الحساب</h3>
              <div className="space-y-3 text-xs">
                <div className="flex justify-between text-white/50">
                  <span>الإجمالي الفرعي</span>
                  <span>{formatSar(totals.subtotal)} ر.س</span>
                </div>
                <div className="flex justify-between text-white/50">
                  <span>
                    الخصم
                    {discountMode === "percent" && discountPercent > 0
                      ? ` (${discountPercent}%)`
                      : ""}
                  </span>
                  <span>- {formatSar(totals.discount)} ر.س</span>
                </div>
                <div className="flex justify-between text-white/50">
                  <span>العمولة</span>
                  <span>{formatSar(totals.commissionAmount)} ر.س</span>
                </div>
                <div className="flex justify-between text-white/50">
                  <span>الضريبة</span>
                  <span>{formatSar(totals.taxAmount)} ر.س</span>
                </div>
                <div className="border-t border-[#cba135]/20 pt-4">
                  <div className="flex items-end justify-between">
                    <span className="font-bold text-white">الإجمالي النهائي</span>
                    <span className="text-xl font-black text-[#e5c979]">
                      {formatSar(totals.total)} <small className="text-[10px]">ر.س</small>
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <div className="flex flex-col gap-2 rounded-2xl border border-white/[0.08] bg-[#101115] p-4 sm:flex-row sm:flex-wrap">
            <button
              type="button"
              disabled={saving !== null}
              onClick={() => save("draft")}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-xs font-bold text-white/75 hover:bg-white/5 disabled:opacity-40"
            >
              {saving === "draft" ? (
                <RefreshCw size={16} className="animate-spin" />
              ) : (
                <Save size={16} />
              )}{" "}
              حفظ مسودة
            </button>
            <button
              type="button"
              disabled={saving !== null}
              onClick={() => save("approved")}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-[#cba135]/35 bg-[#cba135]/10 px-4 py-3 text-xs font-bold text-[#e5c979] hover:bg-[#cba135]/15 disabled:opacity-40"
            >
              {saving === "approved" ? (
                <RefreshCw size={16} className="animate-spin" />
              ) : (
                <CheckCircle2 size={16} />
              )}{" "}
              اعتماد عرض السعر
            </button>
            <button
              type="button"
              disabled={saving !== null}
              onClick={() => save("issued")}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#cba135] px-4 py-3 text-xs font-black text-black hover:bg-[#d4b458] disabled:opacity-40"
            >
              {saving === "issued" ? (
                <RefreshCw size={16} className="animate-spin" />
              ) : (
                <FileCheck2 size={16} />
              )}{" "}
              إصدار الفاتورة
            </button>
            {selectedId ? (
              <>
                <Link
                  href={`/dashboard/invoices/${selectedId}/proposal`}
                  target="_blank"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#cba135]/40 bg-gradient-to-l from-[#cba135]/20 to-[#cba135]/5 px-4 py-3 text-xs font-bold text-[#f1d17c] hover:from-[#cba135]/30"
                >
                  <Presentation size={16} /> البروبوزل
                </Link>
                <Link
                  href={`/dashboard/invoices/${selectedId}/print`}
                  target="_blank"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-sky-400/25 bg-sky-400/[0.07] px-4 py-3 text-xs font-bold text-sky-200 hover:bg-sky-400/15"
                >
                  <Printer size={16} /> طباعة / PDF
                </Link>
                <Link
                  href={`/dashboard/invoices/${selectedId}/print?lang=en`}
                  target="_blank"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.07] px-4 py-3 text-xs font-bold text-emerald-200 hover:bg-emerald-400/15"
                >
                  <Printer size={16} /> PDF (English)
                </Link>
                <button
                  type="button"
                  disabled={deletingInvoiceId === selectedId}
                  onClick={() => void handleDeleteInvoice(selectedId, invoiceNumber || selectedId)}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-400/25 bg-red-400/[0.07] px-4 py-3 text-xs font-bold text-red-300 hover:bg-red-400/15 disabled:opacity-40"
                >
                  {deletingInvoiceId === selectedId ? (
                    <RefreshCw size={16} className="animate-spin" />
                  ) : (
                    <Trash2 size={16} />
                  )}
                  حذف الفاتورة
                </button>
              </>
            ) : null}
          </div>
        </div>

        <aside className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 xl:sticky xl:top-24">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-white">الفواتير المحفوظة</h2>
            <span className="rounded-full bg-white/5 px-2 py-1 text-[10px] text-white/40">
              {invoices.length}
            </span>
          </div>
          <input
            value={invoiceSearch}
            onChange={(event) => setInvoiceSearch(event.target.value)}
            className={`${inputClass} mb-4 py-2.5 text-xs`}
            placeholder="بحث بالاسم أو رقم الجوال أو الفاتورة…"
          />
          <div className="max-h-[70vh] space-y-2 overflow-y-auto pl-1">
            {loading ? (
              <div className="py-10 text-center">
                <RefreshCw size={20} className="mx-auto animate-spin text-[#cba135]" />
              </div>
            ) : null}
            {!loading && filteredInvoices.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 p-5 text-center text-xs leading-6 text-white/30">
                {invoiceSearch.trim() ? "لا توجد فواتير مطابقة للبحث." : "لا توجد فواتير محفوظة بعد."}
              </p>
            ) : null}
            {filteredInvoices.map((invoice) => (
              <div
                key={invoice.id}
                className={`group relative rounded-xl border transition-colors ${
                  selectedId === invoice.id
                    ? "border-[#cba135]/40 bg-[#cba135]/[0.08]"
                    : "border-white/[0.07] bg-black/15 hover:bg-white/[0.035]"
                }`}
              >
                <button
                  type="button"
                  onClick={() => selectInvoice(invoice)}
                  className="w-full p-3 text-right"
                >
                  <div className="flex items-center justify-between gap-2 pl-6">
                    <span className="font-mono text-[10px] text-[#d4b458]" dir="ltr">
                      {invoice.invoiceNumber}
                    </span>
                    <span className="text-[10px] text-white/35">
                      {INVOICE_STATUS_LABELS[invoice.status]}
                    </span>
                  </div>
                  <p className="mt-2 truncate text-xs font-bold text-white/80">
                    {invoice.customerName}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-[10px] text-white/35">
                    <span dir="ltr">{invoice.customerPhone || "—"}</span>
                    <span className="font-bold text-white/65">{formatSar(invoice.total)} ر.س</span>
                  </div>
                </button>
                <button
                  type="button"
                  title="حذف الفاتورة"
                  disabled={deletingInvoiceId === invoice.id}
                  onClick={(event) => {
                    event.stopPropagation();
                    void handleDeleteInvoice(invoice.id, invoice.invoiceNumber);
                  }}
                  className="absolute left-2.5 top-2.5 rounded-lg p-1 text-white/25 transition-colors hover:bg-red-400/15 hover:text-red-300 disabled:opacity-40"
                >
                  {deletingInvoiceId === invoice.id ? (
                    <RefreshCw size={13} className="animate-spin" />
                  ) : (
                    <Trash2 size={13} />
                  )}
                </button>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
