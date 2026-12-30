"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Calendar,
  CalendarHeart,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Globe,
  LayoutTemplate,
  Megaphone,
  Receipt,
  Lock,
  MessageCircle,
  Phone,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Settings2,
  Sparkles,
  Tag,
  Ticket,
  Trash2,
  User,
  UsersRound,
  X,
  XCircle,
} from "lucide-react";
import {
  BOOKING_STATUS_LABELS,
  isBookingQrActive,
  type BookingRecord,
  type BookingStatus,
} from "@/lib/bookings-types";
import {
  cloneDefaultFields,
  socialProfileUrl,
  type EventAttendanceMode,
  type EventCampaignSummary,
  type EventFieldConfig,
  type EventFieldType,
  type EventRegistrationRecord,
} from "@/lib/events-types";
import { matchesNormalizedQuery } from "@/lib/search-normalize";
import { isoToRiyadhLocal, riyadhLocalToIso } from "@/lib/format-date";
import { formatCreated, formatWhen, StatusBadge, telHref, waHref } from "./booking-shared";
import { DEC31_TEMPLATE } from "@/lib/event-sections";
import EventPageBuilder from "./EventPageBuilder";
import HomeAdEditor from "./HomeAdEditor";
import GoogleSheetsSyncModal from "./GoogleSheetsSyncModal";
import TicketPassModal from "./TicketPassModal";
import WhatsAppBroadcastModal from "./WhatsAppBroadcastModal";

type EditorDraft = {
  originalSlug?: string;
  slug: string;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  internalNote: string;
  eventDateLocal: string;
  locationAr: string;
  locationEn: string;
  mode: EventAttendanceMode;
  minGroupSize: number;
  maxGroupSize: number;
  capacity: number;
  showOnLanding: boolean;
  showPrice: boolean;
  pricePerPerson: number;
  priceNoteAr: string;
  priceNoteEn: string;
  isOpen: boolean;
  autoConfirm: boolean;
  fields: EventFieldConfig[];
};

const FIELD_TYPE_LABELS: Record<EventFieldType, string> = {
  text: "نص قصير",
  tel: "رقم جوال",
  email: "بريد إلكتروني",
  url: "رابط URL",
  number: "رقم",
  textarea: "نص طويل",
  select: "قائمة اختيار",
};

function makeEmptyDraft(): EditorDraft {
  const target = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  return {
    slug: "",
    titleAr: "",
    titleEn: "",
    subtitleAr: "",
    subtitleEn: "",
    descriptionAr: "",
    descriptionEn: "",
    internalNote: "",
    eventDateLocal: `${isoToRiyadhLocal(target.toISOString()).slice(0, 10)}T19:00`,
    locationAr: "مخيم الغدير — طريق بريمان، جدة",
    locationEn: "ALGHDEER Camp — Briman Road, Jeddah",
    mode: "individual",
    minGroupSize: 2,
    maxGroupSize: 15,
    capacity: 60,
    showOnLanding: false,
    showPrice: false,
    pricePerPerson: 0,
    priceNoteAr: "",
    priceNoteEn: "",
    isOpen: true,
    autoConfirm: false,
    fields: cloneDefaultFields(["full_name", "phone", "email", "tiktok", "instagram"]),
  };
}

function campaignToDraft(c: EventCampaignSummary): EditorDraft {
  return {
    originalSlug: c.slug,
    slug: c.slug,
    titleAr: c.titleAr,
    titleEn: c.titleEn,
    subtitleAr: c.subtitleAr,
    subtitleEn: c.subtitleEn,
    descriptionAr: c.descriptionAr,
    descriptionEn: c.descriptionEn,
    internalNote: c.internalNote,
    eventDateLocal: isoToRiyadhLocal(c.eventDate),
    locationAr: c.locationAr,
    locationEn: c.locationEn,
    mode: c.mode,
    minGroupSize: c.minGroupSize,
    maxGroupSize: c.maxGroupSize,
    capacity: c.capacity,
    showOnLanding: c.showOnLanding,
    showPrice: Boolean(c.showPrice),
    pricePerPerson: Number(c.pricePerPerson || 0),
    priceNoteAr: c.priceNoteAr || "",
    priceNoteEn: c.priceNoteEn || "",
    isOpen: c.isOpen,
    autoConfirm: c.autoConfirm,
    fields: c.fields.map((f) => ({ ...f, options: f.options ? [...f.options] : undefined })),
  };
}

function toBookingRecordForTicket(reg: EventRegistrationRecord): BookingRecord {
  return {
    id: reg.id,
    name: reg.name,
    phone: reg.phone,
    email: reg.email,
    company: reg.eventTitle,
    groupSize: reg.groupSize,
    notes: reg.notes,
    preferredAt: reg.eventDate,
    status: reg.status,
    source: "website",
    createdAt: reg.createdAt,
    updatedAt: reg.updatedAt,
    history: [{ status: reg.status, at: reg.createdAt }],
    checkedInCount: reg.checkedInCount,
    checkIns: [],
  };
}

export default function EventsCampaignPanel() {
  const [campaigns, setCampaigns] = useState<EventCampaignSummary[]>([]);
  const [registrations, setRegistrations] = useState<EventRegistrationRecord[]>([]);
  const [selectedSlug, setSelectedSlug] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [copiedSlug, setCopiedSlug] = useState<string>("");
  const [busyId, setBusyId] = useState<string>("");

  // Registration filters
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | BookingStatus | "checked_in" | "lead">("all");
  const [ticketModalReg, setTicketModalReg] = useState<EventRegistrationRecord | null>(null);
  const [sheetsModalOpen, setSheetsModalOpen] = useState(false);
  const [whatsappModalOpen, setWhatsappModalOpen] = useState(false);

  // Campaign Builder modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState<EditorDraft>(() => makeEmptyDraft());
  const [builderSlug, setBuilderSlug] = useState("");
  const builderCampaign = campaigns.find((c) => c.slug === builderSlug);
  const [adSlug, setAdSlug] = useState("");
  const adCampaign = campaigns.find((c) => c.slug === adSlug);
  const [creatingTemplate, setCreatingTemplate] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftError, setDraftError] = useState("");

  // Custom field adder inside modal
  const [newFieldLabelAr, setNewFieldLabelAr] = useState("");
  const [newFieldLabelEn, setNewFieldLabelEn] = useState("");
  const [newFieldType, setNewFieldType] = useState<EventFieldType>("text");
  const [newFieldRequired, setNewFieldRequired] = useState(false);
  const [newFieldOptions, setNewFieldOptions] = useState("");

  const loadData = useCallback(async () => {
    setError("");
    try {
      const res = await fetch("/api/events?scope=staff", {
        credentials: "include",
        cache: "no-store",
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(body.error || "تعذر تحميل الفعاليات.");
        return;
      }
      const data = (await res.json()) as {
        campaigns?: EventCampaignSummary[];
        registrations?: EventRegistrationRecord[];
      };
      const list = Array.isArray(data.campaigns) ? data.campaigns : [];
      const regs = Array.isArray(data.registrations) ? data.registrations : [];
      setCampaigns(list);
      setRegistrations(regs);
      setSelectedSlug((prev) =>
        prev && list.some((c) => c.slug === prev) ? prev : list[0]?.slug || ""
      );
    } catch {
      setError("انقطع الاتصال أثناء تحميل الفعاليات.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    // Re-checks unfinished payments with the gateway, in case a guest paid and never came back to the page.
    fetch("/api/events/payments", { method: "POST", credentials: "include" })
      .then((res) => (res.ok ? (res.json() as Promise<{ changed?: number }>) : null))
      .then((data) => {
        if (data?.changed) void loadData();
      })
      .catch(() => undefined);
  }, [loadData]);

  const selectedCampaign = useMemo(
    () => campaigns.find((c) => c.slug === selectedSlug) ?? campaigns[0] ?? null,
    [campaigns, selectedSlug]
  );

  const campaignRegistrations = useMemo(() => {
    if (!selectedCampaign) return [];
    return registrations.filter((r) => r.eventSlug === selectedCampaign.slug);
  }, [registrations, selectedCampaign]);

  const filteredRegistrations = useMemo(() => {
    return campaignRegistrations.filter((reg) => {
      // People who saw the price and left are not registrations: they show only under their own tab.
      if (Boolean(reg.isLead) !== (statusFilter === "lead")) return false;
      if (statusFilter === "lead") {
        // Every lead passes; the search below still applies.
      } else if (statusFilter === "checked_in") {
        if (reg.checkedInCount <= 0) return false;
      } else if (statusFilter !== "all" && reg.status !== statusFilter) {
        return false;
      }
      if (!search.trim()) return true;
      return matchesNormalizedQuery(
        search,
        [
          reg.id,
          reg.name,
          reg.email,
          reg.notes,
          ...Object.values(reg.answers),
        ],
        [reg.phone]
      );
    });
  }, [campaignRegistrations, search, statusFilter]);

  const publicUrl = (slug: string) => {
    if (typeof window === "undefined") return `/events/${slug}`;
    return `${window.location.origin}/events/${slug}`;
  };

  async function copyLink(slug: string) {
    try {
      await navigator.clipboard.writeText(publicUrl(slug));
      setCopiedSlug(slug);
      setTimeout(() => setCopiedSlug(""), 2200);
    } catch {}
  }

  async function quickPatchCampaign(
    slug: string,
    patch: Partial<{ showOnLanding: boolean; showPrice: boolean; isOpen: boolean; autoConfirm: boolean }>
  ) {
    setBusyId(`cfg:${slug}`);
    try {
      const res = await fetch(`/api/events/${encodeURIComponent(slug)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(patch),
      });
      if (res.ok) {
        await loadData();
      }
    } finally {
      setBusyId("");
    }
  }

  async function handleDeleteCampaign(campaign: EventCampaignSummary) {
    const ok = window.confirm(
      `هل تريد حذف الفعالية «${campaign.titleAr}»؟\nلن تظهر بعدها في الموقع، لكن التذاكر المسجلة سابقًا ستبقى محفوظة إن احتجتها.`
    );
    if (!ok) return;
    setBusyId(`del:${campaign.slug}`);
    try {
      const res = await fetch(`/api/events/${encodeURIComponent(campaign.slug)}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (res.ok) {
        await loadData();
      }
    } finally {
      setBusyId("");
    }
  }

  async function updateRegistrationStatus(regId: string, status: BookingStatus) {
    setBusyId(`reg:${regId}`);
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(regId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        await loadData();
      }
    } finally {
      setBusyId("");
    }
  }

  async function sendSingleWhatsApp(reg: EventRegistrationRecord) {
    if (!selectedCampaign) return;
    if (reg.whatsappSentAt) {
      const ok = window.confirm(
        `تم إرسال التذكرة مسبقًا إلى «${reg.name}». هل تريد إعادة إرسالها عبر الواتساب؟`
      );
      if (!ok) return;
    }
    setBusyId(`wa:${reg.id}`);
    setError("");
    try {
      const res = await fetch(
        `/api/events/${encodeURIComponent(selectedCampaign.slug)}/whatsapp`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            action: "send_one",
            bookingId: reg.id,
            force: Boolean(reg.whatsappSentAt),
          }),
        }
      );
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        result?: { error?: string };
      };
      if (!res.ok || !data.ok) {
        setError(data.result?.error || data.error || "تعذر إرسال التذكرة عبر الواتساب.");
        return;
      }
      await loadData();
    } catch {
      setError("انقطع الاتصال أثناء إرسال تذكرة الواتساب.");
    } finally {
      setBusyId("");
    }
  }

  async function deleteRegistration(reg: EventRegistrationRecord) {
    const ok = window.confirm(`هل تريد حذف تسجيل «${reg.name}» (${reg.id}) نهائيًا؟`);
    if (!ok) return;
    setBusyId(`reg:${reg.id}`);
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(reg.id)}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (res.ok) {
        await loadData();
      }
    } finally {
      setBusyId("");
    }
  }

  function exportCsv() {
    if (!selectedCampaign) return;
    const enabledFields = selectedCampaign.fields.filter((f) => f.enabled);
    const headers = [
      "رقم التذكرة",
      "الحالة",
      "النوع",
      "عدد الضيوف",
      "إجمالي السعر (ر.س)",
      "دخول البوابة",
      ...enabledFields.map((f) => f.labelAr),
      "تاريخ التسجيل",
      "المدفوع (ر.س)",
      "رقم التفويض",
      "رقم المرجع",
    ];
    const escapeCell = (val: string | number) => {
      const s = String(val ?? "").replace(/"/g, '""');
      return `"${s}"`;
    };
    const rows = filteredRegistrations.map((reg) => [
      reg.id,
      BOOKING_STATUS_LABELS[reg.status],
      (reg.ticketLabel || (reg.mode === "individual" ? "فردي" : "جماعي")) +
        (reg.isLead ? " (شاف السعر ولم يؤكد)" : ""),
      reg.groupSize,
      reg.totalPrice !== undefined ? (reg.totalPrice > 0 ? reg.totalPrice : "مجاني") : "—",
      `${reg.checkedInCount}/${reg.groupSize}`,
      ...enabledFields.map((f) => {
        if (reg.answers[f.id]) return reg.answers[f.id];
        if (f.id === "full_name") return reg.name;
        if (f.id === "phone") return reg.phone;
        if (f.id === "email") return reg.email;
        return "";
      }),
      formatCreated(reg.createdAt),
      ...(reg.payment?.status === "paid" ? [reg.payment.amount, reg.payment.authCode ?? "", reg.payment.reference ?? ""] : ["", "", ""]),
    ]);

    const csv =
      "\uFEFF" +
      [headers.map(escapeCell).join(","), ...rows.map((r) => r.map(escapeCell).join(","))].join(
        "\r\n"
      );
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `alghdeer-event-${selectedCampaign.slug}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  /** Opens the 31 December event in the builder, creating it from the template the first time. */
  async function openTemplateEvent() {
    const slug = DEC31_TEMPLATE.slug;
    if (!campaigns.some((c) => c.slug === slug)) {
      setCreatingTemplate(true);
      setError("");
      try {
        const fields = cloneDefaultFields(["full_name", "phone", "email"]).map((f) =>
          f.id === "email" ? { ...f, required: false } : f
        );
        const res = await fetch("/api/events", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ ...DEC31_TEMPLATE, fields }),
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          setError(body.error || "تعذر إنشاء الفعالية من القالب.");
          return;
        }
        await loadData();
      } catch {
        setError("انقطع الاتصال أثناء إنشاء الفعالية.");
        return;
      } finally {
        setCreatingTemplate(false);
      }
    }
    setSelectedSlug(slug);
    setBuilderSlug(slug);
  }

  function openNewModal() {
    setDraft(makeEmptyDraft());
    setDraftError("");
    setEditorOpen(true);
  }

  function openEditModal(campaign: EventCampaignSummary) {
    setDraft(campaignToDraft(campaign));
    setDraftError("");
    setEditorOpen(true);
  }

  function addCustomField() {
    const labelAr = newFieldLabelAr.trim();
    if (!labelAr) return;
    const id = `custom_${Date.now().toString(36)}`;
    const options =
      newFieldType === "select"
        ? newFieldOptions
            .split(/[,،\n]/)
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;
    const nextField: EventFieldConfig = {
      id,
      labelAr,
      labelEn: newFieldLabelEn.trim() || labelAr,
      placeholderAr: `أدخل ${labelAr}`,
      placeholderEn: newFieldLabelEn.trim() || labelAr,
      type: newFieldType,
      enabled: true,
      required: newFieldRequired,
      custom: true,
      ...(options && options.length > 0 ? { options } : {}),
    };
    setDraft((prev) => ({ ...prev, fields: [...prev.fields, nextField] }));
    setNewFieldLabelAr("");
    setNewFieldLabelEn("");
    setNewFieldType("text");
    setNewFieldRequired(false);
    setNewFieldOptions("");
  }

  function moveField(index: number, dir: -1 | 1) {
    setDraft((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.fields.length) return prev;
      const copy = [...prev.fields];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item!);
      return { ...prev, fields: copy };
    });
  }

  async function saveDraft(e: React.FormEvent) {
    e.preventDefault();
    setDraftError("");
    if (draft.titleAr.trim().length < 2) {
      setDraftError("يرجى كتابة عنوان الفعالية بالعربية.");
      return;
    }
    if (!draft.fields.some((f) => f.enabled)) {
      setDraftError("فعّل حقلًا واحدًا على الأقل في نموذج التسجيل.");
      return;
    }

    setSavingDraft(true);
    try {
      const payload = {
        slug: draft.slug.trim() || undefined,
        originalSlug: draft.originalSlug,
        titleAr: draft.titleAr.trim(),
        titleEn: draft.titleEn.trim() || draft.titleAr.trim(),
        subtitleAr: draft.subtitleAr.trim(),
        subtitleEn: draft.subtitleEn.trim(),
        descriptionAr: draft.descriptionAr.trim(),
        descriptionEn: draft.descriptionEn.trim(),
        internalNote: draft.internalNote.trim(),
        eventDate: riyadhLocalToIso(draft.eventDateLocal) ?? new Date().toISOString(),
        locationAr: draft.locationAr.trim() || "مخيم الغدير — طريق بريمان، جدة",
        locationEn: draft.locationEn.trim() || "ALGHDEER Camp — Briman Road, Jeddah",
        mode: draft.mode,
        minGroupSize: draft.mode === "group" ? Math.max(1, draft.minGroupSize) : 1,
        maxGroupSize: draft.mode === "group" ? Math.max(2, draft.maxGroupSize) : 1,
        capacity: Math.max(0, Number(draft.capacity) || 0),
        showOnLanding: draft.showOnLanding,
        showPrice: draft.showPrice,
        pricePerPerson: Math.max(0, Number(draft.pricePerPerson) || 0),
        priceNoteAr: draft.priceNoteAr.trim(),
        priceNoteEn: draft.priceNoteEn.trim(),
        isOpen: draft.isOpen,
        autoConfirm: draft.autoConfirm,
        fields: draft.fields,
      };

      const url = draft.originalSlug
        ? `/api/events/${encodeURIComponent(draft.originalSlug)}`
        : "/api/events";
      const method = draft.originalSlug ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => ({}))) as {
        error?: string;
        campaign?: EventCampaignSummary;
      };
      if (!res.ok) {
        setDraftError(body.error || "تعذر حفظ الفعالية.");
        return;
      }
      setEditorOpen(false);
      await loadData();
      if (body.campaign?.slug) {
        setSelectedSlug(body.campaign.slug);
      }
    } catch {
      setDraftError("تعذر الاتصال بالخادم أثناء الحفظ.");
    } finally {
      setSavingDraft(false);
    }
  }

  const publicLandingCount = campaigns.filter((c) => c.showOnLanding).length;

  return (
    <div className="space-y-6 pb-20 md:pb-8">
      {/* Header Bar */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-bold text-[#cba135] flex items-center gap-1.5">
            <CalendarHeart size={13} />
            حملات تسجيل الفعاليات والضيوف
          </p>
          <h1 className="mt-1 text-2xl font-black text-white">
            إدارة الفعاليات ونتائج التسجيل
          </h1>
          <p className="mt-1 text-xs text-white/45">
            حدّد الحقول المطلوبة لكل فعالية (أفراد أو جماعات)، وتحكم في ظهورها بقسم «فعالياتنا القريبة» في الموقع، وتابع المسجلين والتذاكر مباشرة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={creatingTemplate || loading}
            onClick={() => void openTemplateEvent()}
            className="inline-flex items-center gap-2 rounded-xl border border-[#cba135]/40 bg-[#cba135]/10 px-3.5 py-2.5 text-xs font-bold text-[#e5c979] hover:bg-[#cba135]/20 disabled:opacity-50"
          >
            <LayoutTemplate size={14} />
            {creatingTemplate ? "جاري الإنشاء..." : "فعالية 31 ديسمبر"}
          </button>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-xs font-bold text-white/75 hover:bg-white/[0.08]"
          >
            <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
            تحديث
          </button>
          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex items-center gap-2 rounded-xl bg-[#cba135] px-4 py-2.5 text-xs font-black text-black hover:bg-[#d7b24c] transition-colors"
          >
            <Plus size={15} />
            إنشاء فعالية / حملة جديدة
          </button>
        </div>
      </div>

      {/* Landing Visibility Status Banner */}
      <div
        className={`rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs ${
          publicLandingCount > 0
            ? "border-emerald-500/25 bg-emerald-500/[0.06] text-emerald-200"
            : "border-white/10 bg-white/[0.03] text-white/60"
        }`}
      >
        <div className="flex items-center gap-2.5">
          {publicLandingCount > 0 ? (
            <Globe size={16} className="text-emerald-400 shrink-0" />
          ) : (
            <EyeOff size={16} className="text-white/40 shrink-0" />
          )}
          <span>
            {publicLandingCount > 0 ? (
              <>
                قسم <strong>«فعالياتنا القريبة»</strong> ظاهر حاليًا في الصفحة الرئيسية ويعرض{" "}
                <strong>{publicLandingCount}</strong>{" "}
                {publicLandingCount === 1 ? "فعالية" : "فعاليات"}.
              </>
            ) : (
              <>
                قسم <strong>«فعالياتنا القريبة»</strong> مخفي بالكامل من الصفحة الرئيسية لعدم تفعيل ظهور أي فعالية حاليًا (روابط التسجيل المباشرة لا تزال تعمل).
              </>
            )}
          </span>
        </div>
        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 font-bold underline underline-offset-4 hover:text-white"
        >
          معاينة الموقع
          <ExternalLink size={12} />
        </a>
      </div>

      {error ? (
        <div className="rounded-xl border border-red-400/25 bg-red-500/10 p-4 text-xs text-red-200">
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* LEFT COLUMN: Campaigns List */}
        <div className="xl:col-span-4 space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-bold text-white/60">
              الحملات والفعاليات ({campaigns.length})
            </h2>
          </div>

          {loading ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-8 text-center text-xs text-white/40">
              جاري تحميل الفعاليات...
            </div>
          ) : campaigns.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-8 text-center space-y-3">
              <CalendarHeart size={28} className="mx-auto text-[#cba135]/60" />
              <p className="text-xs text-white/60">لا توجد فعاليات بعد</p>
              <button
                type="button"
                onClick={openNewModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#cba135] px-4 py-2 text-xs font-black text-black"
              >
                <Plus size={14} /> إنشاء أول فعالية
              </button>
            </div>
          ) : (
            campaigns.map((c) => {
              const active = selectedCampaign?.slug === c.slug;
              const pct =
                c.capacity > 0
                  ? Math.min(100, Math.round((c.registeredGuests / c.capacity) * 100))
                  : 0;
              return (
                <div
                  key={c.slug}
                  onClick={() => setSelectedSlug(c.slug)}
                  className={`cursor-pointer rounded-2xl border p-4 transition-all space-y-3 ${
                    active
                      ? "border-[#cba135]/60 bg-[#cba135]/[0.07] shadow-[0_0_0_1px_rgba(203,161,53,0.2)]"
                      : "border-white/[0.08] bg-[#111319] hover:border-white/20"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            c.mode === "individual"
                              ? "bg-sky-500/15 text-sky-300 border border-sky-400/25"
                              : "bg-purple-500/15 text-purple-300 border border-purple-400/25"
                          }`}
                        >
                          {c.mode === "individual" ? <User size={10} /> : <UsersRound size={10} />}
                          {c.mode === "individual"
                            ? "أفراد (1)"
                            : `جماعات (${c.minGroupSize}-${c.maxGroupSize})`}
                        </span>

                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            c.showOnLanding
                              ? "bg-emerald-500/15 text-emerald-300 border border-emerald-400/25"
                              : "bg-white/5 text-white/45 border border-white/10"
                          }`}
                        >
                          {c.showOnLanding ? <Globe size={10} /> : <Lock size={10} />}
                          {c.showOnLanding ? "ظاهر بالموقع" : "رابط خاص فقط"}
                        </span>

                        {c.ticketTypes.length > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#cba135]/15 border border-[#cba135]/30 px-2 py-0.5 text-[10px] font-bold text-[#e5c979]">
                            <Tag size={10} />
                            {c.ticketTypes.map((t) => `${t.labelAr} ${t.price}`).join(" • ")}
                          </span>
                        ) : c.showPrice ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#cba135]/15 border border-[#cba135]/30 px-2 py-0.5 text-[10px] font-bold text-[#e5c979]">
                            <Tag size={10} />
                            {c.pricePerPerson > 0 ? `${c.pricePerPerson} ر.س` : "مجاني"}
                          </span>
                        ) : null}

                        {!c.isOpen ? (
                          <span className="rounded-full bg-red-500/15 border border-red-400/25 px-2 py-0.5 text-[10px] font-bold text-red-300">
                            مغلق
                          </span>
                        ) : null}
                      </div>

                      <h3 className="text-sm font-black text-white truncate">{c.titleAr}</h3>
                      <p className="text-[11px] text-white/45 mt-0.5 flex items-center gap-1">
                        <Calendar size={11} />
                        {formatWhen(c.eventDate)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => openEditModal(c)}
                        title="تعديل الفعالية والحقول"
                        className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-white/65 hover:text-[#e5c979] hover:border-[#cba135]/40"
                      >
                        <Edit3 size={13} />
                      </button>
                      <button
                        type="button"
                        disabled={busyId === `del:${c.slug}`}
                        onClick={() => void handleDeleteCampaign(c)}
                        title="حذف الفعالية"
                        className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-white/50 hover:text-red-300 hover:border-red-400/40 disabled:opacity-40"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>

                  {/* Capacity progress */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] text-white/55">
                      <span>
                        المسجّلون: <strong className="text-white">{c.registeredCount}</strong>{" "}
                        ({c.registeredGuests} ضيف)
                      </span>
                      {c.capacity > 0 ? (
                        <span>
                          السعة: {c.registeredGuests}/{c.capacity}
                        </span>
                      ) : (
                        <span>مفتوحة</span>
                      )}
                    </div>
                    {c.capacity > 0 ? (
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <div
                          className="h-full rounded-full bg-[#cba135] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    ) : null}
                  </div>

                  {/* Quick Switches & Share Actions */}
                  <div
                    className="pt-2 border-t border-white/[0.07] flex flex-wrap items-center gap-1.5"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      disabled={busyId === `cfg:${c.slug}`}
                      onClick={() =>
                        void quickPatchCampaign(c.slug, { showOnLanding: !c.showOnLanding })
                      }
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[10px] font-bold border transition-colors ${
                        c.showOnLanding
                          ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20"
                          : "border-white/10 bg-white/[0.04] text-white/60 hover:text-white"
                      }`}
                    >
                      {c.showOnLanding ? <Eye size={11} /> : <EyeOff size={11} />}
                      {c.showOnLanding ? "إخفاء من الموقع" : "إظهار بالموقع"}
                    </button>

                    <button
                      type="button"
                      disabled={busyId === `cfg:${c.slug}`}
                      onClick={() =>
                        void quickPatchCampaign(c.slug, { showPrice: !c.showPrice })
                      }
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[10px] font-bold border transition-colors ${
                        c.showPrice
                          ? "border-[#cba135]/35 bg-[#cba135]/15 text-[#e5c979] hover:bg-[#cba135]/25"
                          : "border-white/10 bg-white/[0.04] text-white/55 hover:text-white"
                      }`}
                    >
                      <Tag size={11} />
                      {c.showPrice ? "إخفاء السعر" : "إظهار السعر"}
                    </button>

                    <button
                      type="button"
                      onClick={() => void copyLink(c.slug)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#cba135]/30 bg-[#cba135]/10 px-2.5 py-1.5 text-[10px] font-bold text-[#e5c979] hover:bg-[#cba135]/20"
                    >
                      {copiedSlug === c.slug ? <Check size={11} /> : <Copy size={11} />}
                      {copiedSlug === c.slug ? "تم النسخ" : "نسخ الرابط"}
                    </button>

                    <a
                      href={`/events/${c.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[10px] font-bold text-white/70 hover:text-white"
                    >
                      <ExternalLink size={11} />
                      فتح الصفحة
                    </a>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* RIGHT COLUMN: Selected Campaign Results & Registrations */}
        <div className="xl:col-span-8 space-y-4">
          {!selectedCampaign ? (
            <div className="rounded-2xl border border-white/10 bg-[#111319] p-10 text-center text-xs text-white/45">
              اختر فعالية من القائمة الجانبية لعرض نتائج التسجيل وإدارتها.
            </div>
          ) : (
            <>
              {/* Campaign Header Card */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#111319] p-5 space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-black text-white">{selectedCampaign.titleAr}</h2>
                      <span className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-0.5 text-[10px] font-mono text-white/60">
                        /events/{selectedCampaign.slug}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-white/50">
                      {formatWhen(selectedCampaign.eventDate)} • {selectedCampaign.locationAr}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setBuilderSlug(selectedCampaign.slug)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#cba135] px-3 py-2 text-xs font-black text-black hover:bg-[#dcb64f]"
                    >
                      <LayoutTemplate size={14} />
                      تصميم الصفحة
                    </button>
                    <button
                      type="button"
                      onClick={() => setAdSlug(selectedCampaign.slug)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#cba135]/50 bg-[#cba135]/15 px-3 py-2 text-xs font-black text-[#e5c979] hover:bg-[#cba135]/25"
                    >
                      <Megaphone size={14} />
                      إعلان الرئيسية
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(selectedCampaign)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#cba135]/35 bg-[#cba135]/10 px-3 py-2 text-xs font-bold text-[#e5c979] hover:bg-[#cba135]/20"
                    >
                      <Settings2 size={14} />
                      تعديل الحقول والإعدادات
                    </button>
                    <button
                      type="button"
                      disabled={busyId === `cfg:${selectedCampaign.slug}`}
                      onClick={() =>
                        void quickPatchCampaign(selectedCampaign.slug, {
                          isOpen: !selectedCampaign.isOpen,
                        })
                      }
                      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold ${
                        selectedCampaign.isOpen
                          ? "border-white/15 bg-white/[0.05] text-white/80 hover:bg-white/10"
                          : "border-emerald-400/35 bg-emerald-500/15 text-emerald-200"
                      }`}
                    >
                      {selectedCampaign.isOpen ? "إغلاق التسجيل" : "فتح التسجيل"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setWhatsappModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/20 px-3 py-2 text-xs font-black text-emerald-100 hover:bg-emerald-500/30"
                    >
                      <Send size={14} />
                      إرسال التذاكر واتساب
                    </button>
                    <button
                      type="button"
                      onClick={() => setSheetsModalOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
                    >
                      <FileSpreadsheet size={14} />
                      ربط Google Sheets
                    </button>
                    <button
                      type="button"
                      onClick={exportCsv}
                      disabled={filteredRegistrations.length === 0}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-bold text-white/80 hover:bg-white/[0.08] disabled:opacity-40"
                    >
                      <Download size={14} />
                      تصدير Excel
                    </button>
                  </div>
                </div>

                {/* Staff-only Internal Note */}
                {selectedCampaign.internalNote ? (
                  <div className="rounded-xl border border-amber-400/20 bg-amber-500/[0.06] px-3.5 py-2.5 text-xs text-amber-200/90 flex items-start gap-2">
                    <Sparkles size={14} className="mt-0.5 shrink-0 text-amber-300" />
                    <div>
                      <span className="font-bold">ملاحظة الحملة (داخلية للفريق فقط): </span>
                      <span>{selectedCampaign.internalNote}</span>
                    </div>
                  </div>
                ) : null}

                {/* Enabled Fields Pills */}
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-white/40 font-bold ml-1">الحقول المفعّلة في الفورم:</span>
                  {selectedCampaign.fields
                    .filter((f) => f.enabled)
                    .map((f) => (
                      <span
                        key={f.id}
                        className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-white/75"
                      >
                        {f.labelAr}
                        {f.required ? <span className="text-[#cba135] mr-1">*</span> : null}
                      </span>
                    ))}
                </div>

                {/* KPI Strip */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 pt-1">
                  <div className="rounded-xl border border-white/[0.07] bg-black/30 p-3">
                    <p className="text-[10px] font-bold text-white/45">إجمالي التسجيلات</p>
                    <p className="mt-1 text-2xl font-black text-white">
                      {selectedCampaign.registeredCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-black/30 p-3">
                    <p className="text-[10px] font-bold text-white/45">إجمالي الأشخاص</p>
                    <p className="mt-1 text-2xl font-black text-[#e5c979]">
                      {selectedCampaign.registeredGuests}
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-500/15 bg-emerald-500/[0.05] p-3">
                    <p className="text-[10px] font-bold text-emerald-300/75">مؤكّد (QR مفعّل)</p>
                    <p className="mt-1 text-2xl font-black text-emerald-300">
                      {selectedCampaign.confirmedCount}
                    </p>
                  </div>
                  <div className="rounded-xl border border-sky-500/15 bg-sky-500/[0.05] p-3">
                    <p className="text-[10px] font-bold text-sky-300/75">دخول البوابة (أساور)</p>
                    <p className="mt-1 text-2xl font-black text-sky-300">
                      {selectedCampaign.checkedInGuests}
                    </p>
                  </div>
                </div>
              </div>

              {/* Registrations Search & Filter */}
              <div className="rounded-2xl border border-white/[0.08] bg-[#111319] p-4 space-y-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="relative flex-1">
                    <Search
                      size={15}
                      className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-white/35"
                    />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="ابحث بالاسم، الجوال، الإيميل، حساب تيك توك، إنستجرام أو رقم التذكرة..."
                      className="w-full rounded-xl border border-white/10 bg-black/35 py-2.5 pr-10 pl-4 text-xs text-white placeholder:text-white/30 focus:border-[#cba135] focus:outline-none"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        ["all", "الكل"],
                        ["pending", "قيد المراجعة"],
                        ["confirmed", "مؤكد"],
                        ["checked_in", "دخل البوابة"],
                        ["cancelled", "ملغى"],
                        ["lead", `شاف السعر ولم يؤكد (${selectedCampaign.leadCount})`],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setStatusFilter(key)}
                        className={`rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
                          statusFilter === key
                            ? "bg-[#cba135] text-black"
                            : "bg-white/[0.04] text-white/55 hover:text-white"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Registrations List */}
                {filteredRegistrations.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-white/10 bg-black/20 p-10 text-center space-y-2">
                    <Ticket size={28} className="mx-auto text-white/25" />
                    <p className="text-xs font-bold text-white/55">
                      {campaignRegistrations.length === 0
                        ? "لا توجد تسجيلات لهذه الفعالية حتى الآن — شارك رابط الفورم لبدء استقبال المسجلين."
                        : "لا توجد نتائج مطابقة للبحث أو الفلتر المحدد."}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredRegistrations.map((reg) => {
                      const qrActive = isBookingQrActive(reg.status);
                      const tiktokVal = reg.answers.tiktok || "";
                      const igVal = reg.answers.instagram || "";
                      const tiktokHref = socialProfileUrl("tiktok", tiktokVal);
                      const igHref = socialProfileUrl("instagram", igVal);
                      const extraFields = selectedCampaign.fields.filter(
                        (f) =>
                          f.enabled &&
                          !["full_name", "phone", "email", "tiktok", "instagram"].includes(f.id) &&
                          reg.answers[f.id]
                      );

                      return (
                        <div
                          key={reg.id}
                          className="rounded-xl border border-white/[0.08] bg-black/30 p-4 space-y-3 hover:border-white/15 transition-colors"
                        >
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <div className="space-y-1 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-sm font-black text-white">{reg.name}</h3>
                                <span
                                  dir="ltr"
                                  className="rounded bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] font-bold text-[#e5c979]"
                                >
                                  {reg.id}
                                </span>
                                <StatusBadge status={reg.status} />
                                <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] font-bold text-white/70">
                                  {reg.ticketLabel
                                    ? `${reg.ticketLabel} • العدد ${reg.groupSize}`
                                    : reg.mode === "individual"
                                    ? "فردي • 1 شخص"
                                    : `جماعي • ${reg.groupSize} أشخاص`}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    reg.checkedInCount > 0
                                      ? "bg-sky-500/15 text-sky-300 border border-sky-400/25"
                                      : "bg-white/[0.04] text-white/40"
                                  }`}
                                >
                                  الأساور: {reg.checkedInCount}/{reg.groupSize}
                                </span>
                                {reg.totalPrice !== undefined ? (
                                  <span className="rounded-full border border-[#cba135]/30 bg-[#cba135]/10 px-2 py-0.5 text-[10px] font-bold text-[#e5c979]">
                                    {reg.totalPrice > 0 ? `${reg.totalPrice} ر.س` : "مجاني"}
                                  </span>
                                ) : null}
                                {reg.payment?.status === "paid" ? (
                                  <span className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
                                    مدفوع {reg.payment.amount} ر.س
                                  </span>
                                ) : reg.payment ? (
                                  <span title={reg.payment.message} className="rounded-full border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                                    {reg.payment.message ? "البنك رفض الدفع" : "فتح صفحة الدفع ولم يدفع"}
                                  </span>
                                ) : null}
                                {reg.payment?.status === "paid" && reg.status === "cancelled" ? (
                                  <span className="rounded-full border border-red-400/40 bg-red-500/20 px-2 py-0.5 text-[10px] font-bold text-red-200">
                                    دفع والحجز ملغى: راجعه
                                  </span>
                                ) : null}
                                {reg.isLead && !reg.payment ? (
                                  <span className="rounded-full border border-amber-400/35 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                                    شاف السعر ولم يؤكد
                                  </span>
                                ) : null}
                                {reg.whatsappSentAt ? (
                                  <span
                                    title={`أُرسلت واتساب: ${formatCreated(reg.whatsappSentAt)}`}
                                    className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200"
                                  >
                                    <Check size={10} />
                                    أُرسلت واتساب
                                  </span>
                                ) : null}
                              </div>

                              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-white/60">
                                {reg.phone && reg.phone !== "—" ? (
                                  <span dir="ltr">{reg.phone}</span>
                                ) : null}
                                {reg.email ? <span dir="ltr">{reg.email}</span> : null}
                                <span className="text-[11px] text-white/35">
                                  سجّل: {formatCreated(reg.createdAt)}
                                </span>
                              </div>
                              {reg.payment?.status === "paid" ? (
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-white/60">
                                  {reg.payment.authCode ? <span>رقم التفويض: <bdi dir="ltr" className="font-bold text-white/85">{reg.payment.authCode}</bdi></span> : null}
                                  {reg.payment.reference ? <span>المرجع: <bdi dir="ltr">{reg.payment.reference}</bdi></span> : null}
                                  <span><bdi dir="ltr">{[reg.payment.method, reg.payment.card && `•••• ${reg.payment.card}`].filter(Boolean).join(" ")}</bdi></span>
                                  {reg.payment.paidAt ? <span>دفع: {formatCreated(reg.payment.paidAt)}</span> : null}
                                </div>
                              ) : null}
                            </div>

                            {/* Quick Action Buttons */}
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                              {(reg.receipts ?? []).map((r, i, all) => (
                                <a
                                  key={r.id}
                                  href={`/api/events/receipts/${r.id}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  title={`رُفع: ${formatCreated(r.at)}`}
                                  className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/20 px-2.5 py-1.5 text-[11px] font-bold text-sky-100 hover:bg-sky-500/30"
                                >
                                  <Receipt size={13} />
                                  {all.length > 1 ? `إيصال التحويل ${i + 1}` : "إيصال التحويل"}
                                </a>
                              ))}
                              {!qrActive && reg.status !== "cancelled" ? (
                                <button
                                  type="button"
                                  disabled={busyId === `reg:${reg.id}`}
                                  onClick={() => void updateRegistrationStatus(reg.id, "confirmed")}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-400/35 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/30 disabled:opacity-40"
                                >
                                  <CheckCircle2 size={13} />
                                  تأكيد وتفعيل QR
                                </button>
                              ) : null}

                              {reg.status !== "cancelled" ? (
                                <button
                                  type="button"
                                  disabled={busyId === `reg:${reg.id}`}
                                  onClick={() => void updateRegistrationStatus(reg.id, "cancelled")}
                                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-bold text-white/60 hover:text-amber-200"
                                >
                                  <XCircle size={13} />
                                  إلغاء
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busyId === `reg:${reg.id}`}
                                  onClick={() => void updateRegistrationStatus(reg.id, "confirmed")}
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200"
                                >
                                  إعادة تأكيد
                                </button>
                              )}

                              {qrActive ? (
                                <button
                                  type="button"
                                  disabled={busyId === `wa:${reg.id}`}
                                  onClick={() => void sendSingleWhatsApp(reg)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-40"
                                >
                                  <Send size={12} />
                                  {busyId === `wa:${reg.id}`
                                    ? "جاري الإرسال..."
                                    : reg.whatsappSentAt
                                      ? "إعادة إرسال واتساب"
                                      : "إرسال التذكرة واتساب"}
                                </button>
                              ) : null}

                              <button
                                type="button"
                                onClick={() => setTicketModalReg(reg)}
                                className="inline-flex items-center gap-1 rounded-lg border border-[#cba135]/35 bg-[#cba135]/10 px-2.5 py-1.5 text-[11px] font-bold text-[#e5c979] hover:bg-[#cba135]/20"
                              >
                                <QrCode size={13} />
                                التذكرة
                              </button>

                              <button
                                type="button"
                                disabled={busyId === `reg:${reg.id}`}
                                onClick={() => void deleteRegistration(reg)}
                                title="حذف التسجيل"
                                className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-white/45 hover:text-red-300 hover:border-red-400/35"
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>

                          {/* Social Links & Collected Dynamic Answers */}
                          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/[0.06]">
                            {waHref(reg.phone) ? (
                              <a
                                href={waHref(reg.phone)!}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/20"
                              >
                                <MessageCircle size={12} />
                                واتساب
                              </a>
                            ) : null}

                            {telHref(reg.phone) ? (
                              <a
                                href={telHref(reg.phone)!}
                                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] font-bold text-white/70 hover:text-white"
                              >
                                <Phone size={12} />
                                اتصال
                              </a>
                            ) : null}

                            {tiktokHref ? (
                              <a
                                href={tiktokHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/25 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-bold text-cyan-200 hover:bg-cyan-500/20"
                              >
                                <span>TikTok:</span>
                                <span dir="ltr" className="max-w-[180px] truncate">
                                  {tiktokVal}
                                </span>
                                <ExternalLink size={11} />
                              </a>
                            ) : null}

                            {igHref ? (
                              <a
                                href={igHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-pink-400/25 bg-pink-500/10 px-2.5 py-1 text-[11px] font-bold text-pink-200 hover:bg-pink-500/20"
                              >
                                <span>Instagram:</span>
                                <span dir="ltr" className="max-w-[180px] truncate">
                                  {igVal}
                                </span>
                                <ExternalLink size={11} />
                              </a>
                            ) : null}

                            {extraFields.map((f) => (
                              <span
                                key={f.id}
                                className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[11px] text-white/75"
                              >
                                <span className="text-white/45">{f.labelAr}:</span>
                                <span>{reg.answers[f.id]}</span>
                              </span>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {builderCampaign ? (
        <EventPageBuilder
          key={builderCampaign.slug}
          campaign={builderCampaign}
          onClose={() => setBuilderSlug("")}
          onSaved={loadData}
        />
      ) : null}

      {adCampaign ? (
        <HomeAdEditor key={`ad-${adCampaign.slug}`} campaign={adCampaign} onClose={() => setAdSlug("")} onSaved={loadData} />
      ) : null}

      {/* CAMPAIGN BUILDER MODAL */}
      {editorOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={saveDraft}
            className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#cba135]/30 bg-[#101218] text-white shadow-2xl"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div>
                <h2 className="text-base font-black text-white">
                  {draft.originalSlug ? "تعديل الفعالية وحقول الفورم" : "إنشاء فعالية / حملة تسجيل جديدة"}
                </h2>
                <p className="text-[11px] text-white/45 mt-0.5">
                  حدّد تفاصيل الفعالية، نوع الحضور (أفراد أو جماعات)، والبيانات المطلوبة من المسجل.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-lg p-1.5 text-white/50 hover:bg-white/10 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              {draftError ? (
                <div className="rounded-xl border border-red-400/30 bg-red-500/10 p-3 text-xs text-red-200">
                  {draftError}
                </div>
              ) : null}

              {/* Quick Templates */}
              {!draft.originalSlug ? (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <span className="text-[11px] font-bold text-white/55">قوالب سريعة:</span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        mode: "individual",
                        minGroupSize: 1,
                        maxGroupSize: 1,
                        fields: cloneDefaultFields([
                          "full_name",
                          "phone",
                          "email",
                          "tiktok",
                          "instagram",
                        ]),
                      }))
                    }
                    className="rounded-lg border border-[#cba135]/35 bg-[#cba135]/10 px-2.5 py-1 text-[11px] font-bold text-[#e5c979]"
                  >
                    أفراد — تيك توك وإنستجرام (5 حقول)
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        mode: "group",
                        minGroupSize: 2,
                        maxGroupSize: 25,
                        fields: cloneDefaultFields([
                          "full_name",
                          "phone",
                          "email",
                          "company",
                          "notes",
                        ]),
                      }))
                    }
                    className="rounded-lg border border-purple-400/35 bg-purple-500/10 px-2.5 py-1 text-[11px] font-bold text-purple-200"
                  >
                    جماعات — شركات ومجموعات
                  </button>
                </div>
              ) : null}

              {/* 1. Basic Event Details */}
              <div className="space-y-3">
                <h3 className="text-xs font-black text-[#e5c979]">1) تفاصيل الفعالية الظاهرة للزوار</h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-bold text-white/60 mb-1">
                      عنوان الفعالية (عربي) *
                    </label>
                    <input
                      type="text"
                      required
                      value={draft.titleAr}
                      onChange={(e) => setDraft({ ...draft, titleAr: e.target.value })}
                      placeholder="مثال: أمسية الغدير الخاصة"
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-xs text-white focus:border-[#cba135] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-white/60 mb-1">
                      عنوان الفعالية (إنجليزي)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={draft.titleEn}
                      onChange={(e) => setDraft({ ...draft, titleEn: e.target.value })}
                      placeholder="ALGHDEER Private Night"
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-xs text-white focus:border-[#cba135] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-white/60 mb-1">
                      عنوان فرعي قصير (عربي)
                    </label>
                    <input
                      type="text"
                      value={draft.subtitleAr}
                      onChange={(e) => setDraft({ ...draft, subtitleAr: e.target.value })}
                      placeholder="لقاء خاص تحت نجوم الصحراء"
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-xs text-white focus:border-[#cba135] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-white/60 mb-1">
                      رابط الصفحة (Slug إنجليزي)
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      disabled={Boolean(draft.originalSlug)}
                      value={draft.slug}
                      onChange={(e) => setDraft({ ...draft, slug: e.target.value })}
                      placeholder="winter-gathering (تلقائي إن تُرك فارغًا)"
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-xs text-white disabled:opacity-50 focus:border-[#cba135] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-white/60 mb-1">
                      وصف الفعالية (عربي)
                    </label>
                    <textarea
                      rows={2}
                      value={draft.descriptionAr}
                      onChange={(e) => setDraft({ ...draft, descriptionAr: e.target.value })}
                      placeholder="نبذة جذابة تظهر في كارت الفعالية وصفحة التسجيل..."
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2 text-xs text-white focus:border-[#cba135] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-white/60 mb-1">
                      موعد الفعالية
                    </label>
                    <input
                      type="datetime-local"
                      value={draft.eventDateLocal}
                      onChange={(e) => setDraft({ ...draft, eventDateLocal: e.target.value })}
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-xs text-white focus:border-[#cba135] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-white/60 mb-1">
                      الموقع
                    </label>
                    <input
                      type="text"
                      value={draft.locationAr}
                      onChange={(e) => setDraft({ ...draft, locationAr: e.target.value })}
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3.5 py-2.5 text-xs text-white focus:border-[#cba135] focus:outline-none"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-bold text-amber-300/80 mb-1">
                      ملاحظة داخلية للحملة (تظهر في الداش بورد فقط — لا تظهر في الفورم للزوار)
                    </label>
                    <input
                      type="text"
                      value={draft.internalNote}
                      onChange={(e) => setDraft({ ...draft, internalNote: e.target.value })}
                      placeholder="مثال: حملة UGC / AGC / Micro-influencers"
                      className="w-full rounded-xl border border-amber-400/20 bg-amber-500/[0.04] px-3.5 py-2.5 text-xs text-amber-100 placeholder:text-amber-200/35 focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {/* 2. Mode, Capacity & Visibility */}
              <div className="space-y-3 border-t border-white/10 pt-4">
                <h3 className="text-xs font-black text-[#e5c979]">
                  2) نوع التذكرة (أفراد / جماعات) وإعدادات الظهور
                </h3>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({ ...draft, mode: "individual", minGroupSize: 1, maxGroupSize: 1 })
                    }
                    className={`rounded-xl border p-3.5 text-right transition-all ${
                      draft.mode === "individual"
                        ? "border-[#cba135] bg-[#cba135]/10"
                        : "border-white/10 bg-black/30 hover:border-white/20"
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-black text-white">
                      <User size={15} className="text-[#cba135]" />
                      فعالية أفراد (شخص واحد لكل تذكرة)
                    </div>
                    <p className="mt-1 text-[11px] text-white/50">
                      كل مسجّل يحصل على تذكرة فردية لشخص واحد وسوار واحد عند البوابة.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        mode: "group",
                        minGroupSize: Math.max(1, draft.minGroupSize || 2),
                        maxGroupSize: Math.max(2, draft.maxGroupSize > 1 ? draft.maxGroupSize : 15),
                      })
                    }
                    className={`rounded-xl border p-3.5 text-right transition-all ${
                      draft.mode === "group"
                        ? "border-[#cba135] bg-[#cba135]/10"
                        : "border-white/10 bg-black/30 hover:border-white/20"
                    }`}
                  >
                    <div className="flex items-center gap-2 text-xs font-black text-white">
                      <UsersRound size={15} className="text-[#cba135]" />
                      فعالية جماعات (تحديد عدد الأشخاص)
                    </div>
                    <p className="mt-1 text-[11px] text-white/50">
                      يختار المسجّل عدد ضيوف مجموعته وتصدر تذكرة جماعية بنفس العدد في الاسكانر.
                    </p>
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-bold text-white/60 mb-1">
                      السعة القصوى (0 = مفتوح)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={5000}
                      value={draft.capacity}
                      onChange={(e) => setDraft({ ...draft, capacity: Number(e.target.value) })}
                      className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white"
                    />
                  </div>
                  {draft.mode === "group" ? (
                    <>
                      <div>
                        <label className="block text-[11px] font-bold text-white/60 mb-1">
                          الحد الأدنى للمجموعة
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={200}
                          value={draft.minGroupSize}
                          onChange={(e) =>
                            setDraft({ ...draft, minGroupSize: Number(e.target.value) })
                          }
                          className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-white/60 mb-1">
                          الحد الأقصى للمجموعة
                        </label>
                        <input
                          type="number"
                          min={2}
                          max={500}
                          value={draft.maxGroupSize}
                          onChange={(e) =>
                            setDraft({ ...draft, maxGroupSize: Number(e.target.value) })
                          }
                          className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2 text-xs text-white"
                        />
                      </div>
                    </>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <label className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-black/30 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.showOnLanding}
                      onChange={(e) => setDraft({ ...draft, showOnLanding: e.target.checked })}
                      className="h-4 w-4 accent-[#cba135]"
                    />
                    <span className="text-xs font-bold text-white/85">
                      إظهار في الموقع (فعالياتنا القريبة)
                    </span>
                  </label>

                  <label className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-black/30 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.isOpen}
                      onChange={(e) => setDraft({ ...draft, isOpen: e.target.checked })}
                      className="h-4 w-4 accent-[#cba135]"
                    />
                    <span className="text-xs font-bold text-white/85">التسجيل مفتوح</span>
                  </label>

                  <label className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-black/30 p-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draft.autoConfirm}
                      onChange={(e) => setDraft({ ...draft, autoConfirm: e.target.checked })}
                      className="h-4 w-4 accent-[#cba135]"
                    />
                    <span className="text-xs font-bold text-white/85">
                      تأكيد وتفعيل QR تلقائيًا
                    </span>
                  </label>
                </div>

                {/* Optional Pricing Controls (Show / Hide Price) */}
                {campaigns.some((c) => c.slug === draft.originalSlug && c.ticketTypes.length > 0) ? (
                  <p className="rounded-xl border border-[#cba135]/25 bg-[#cba135]/[0.04] p-3.5 text-xs font-bold text-[#e5c979]">
                    هذه الفعالية لها أنواع تذاكر بأسعار مختلفة. عدّلها من «تصميم الصفحة».
                  </p>
                ) : (
                <div className="rounded-xl border border-[#cba135]/25 bg-[#cba135]/[0.04] p-3.5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={draft.showPrice}
                        onChange={(e) => setDraft({ ...draft, showPrice: e.target.checked })}
                        className="h-4 w-4 accent-[#cba135]"
                      />
                      <span className="text-xs font-black text-[#e5c979] inline-flex items-center gap-1.5">
                        <Tag size={13} />
                        إظهار سعر التذكرة في الموقع والفورم
                      </span>
                    </label>
                    <span className="text-[10px] text-white/45">
                      {draft.showPrice
                        ? "سيظهر السعر في كارت الفعالية والفورم والتذكرة"
                        : "مخفي بالكامل — لن يظهر أي سعر للزوار"}
                    </span>
                  </div>

                  {draft.showPrice ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-1">
                      <div>
                        <label className="block text-[11px] font-bold text-white/65 mb-1">
                          السعر للفرد (ر.س — 0 = مجاني)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={100000}
                          step="any"
                          value={draft.pricePerPerson}
                          onChange={(e) =>
                            setDraft({ ...draft, pricePerPerson: Number(e.target.value) })
                          }
                          placeholder="مثال: 150"
                          className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-xs text-white focus:border-[#cba135] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-white/65 mb-1">
                          ملاحظة السعر (عربي — اختياري)
                        </label>
                        <input
                          type="text"
                          value={draft.priceNoteAr}
                          onChange={(e) => setDraft({ ...draft, priceNoteAr: e.target.value })}
                          placeholder="مثال: شامل الضيافة والعروض"
                          className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-xs text-white focus:border-[#cba135] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-white/65 mb-1">
                          Price note (English — optional)
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={draft.priceNoteEn}
                          onChange={(e) => setDraft({ ...draft, priceNoteEn: e.target.value })}
                          placeholder="e.g. Includes hospitality"
                          className="w-full rounded-xl border border-white/10 bg-black/45 px-3 py-2 text-xs text-white focus:border-[#cba135] focus:outline-none"
                        />
                      </div>
                    </div>
                  ) : null}
                </div>
                )}
              </div>

              {/* 3. Dynamic Form Fields Builder */}
              <div className="space-y-3 border-t border-white/10 pt-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-black text-[#e5c979]">
                    3) العوامل والبيانات المطلوبة في نموذج التسجيل
                  </h3>
                  <span className="text-[11px] text-white/45">
                    مفعّل: {draft.fields.filter((f) => f.enabled).length} حقول
                  </span>
                </div>

                <div className="space-y-2">
                  {draft.fields.map((field, idx) => (
                    <div
                      key={field.id}
                      className={`rounded-xl border p-3 transition-colors ${
                        field.enabled
                          ? "border-[#cba135]/35 bg-[#cba135]/[0.05]"
                          : "border-white/[0.07] bg-black/25 opacity-65"
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-2.5">
                        <label className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={field.enabled}
                            onChange={(e) => {
                              const enabled = e.target.checked;
                              setDraft((prev) => ({
                                ...prev,
                                fields: prev.fields.map((f, i) =>
                                  i === idx ? { ...f, enabled, required: enabled ? f.required : false } : f
                                ),
                              }));
                            }}
                            className="h-4 w-4 accent-[#cba135]"
                          />
                          <span className="text-xs font-black text-white">{field.labelAr}</span>
                        </label>

                        <span className="rounded bg-white/10 px-2 py-0.5 text-[10px] text-white/60">
                          {FIELD_TYPE_LABELS[field.type]}
                        </span>

                        {field.enabled ? (
                          <label className="inline-flex items-center gap-1.5 text-[11px] text-white/70 cursor-pointer mr-auto">
                            <input
                              type="checkbox"
                              checked={field.required}
                              onChange={(e) => {
                                const required = e.target.checked;
                                setDraft((prev) => ({
                                  ...prev,
                                  fields: prev.fields.map((f, i) =>
                                    i === idx ? { ...f, required } : f
                                  ),
                                }));
                              }}
                              className="h-3.5 w-3.5 accent-[#cba135]"
                            />
                            إلزامي
                          </label>
                        ) : (
                          <span className="mr-auto text-[10px] text-white/35">غير مفعّل</span>
                        )}

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveField(idx, -1)}
                            disabled={idx === 0}
                            className="rounded p-1 text-white/40 hover:bg-white/10 hover:text-white disabled:opacity-20"
                          >
                            <ArrowUp size={12} />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveField(idx, 1)}
                            disabled={idx === draft.fields.length - 1}
                            className="rounded p-1 text-white/40 hover:bg-white/10 hover:text-white disabled:opacity-20"
                          >
                            <ArrowDown size={12} />
                          </button>
                          {field.custom ? (
                            <button
                              type="button"
                              onClick={() =>
                                setDraft((prev) => ({
                                  ...prev,
                                  fields: prev.fields.filter((_, i) => i !== idx),
                                }))
                              }
                              className="rounded p-1 text-red-300/70 hover:bg-red-500/15"
                            >
                              <Trash2 size={12} />
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Add Custom Field Mini-Box */}
                <div className="rounded-xl border border-dashed border-white/15 bg-black/30 p-3.5 space-y-2.5">
                  <p className="text-[11px] font-bold text-white/70">+ إضافة حقل / عامل مخصص جديد</p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      type="text"
                      value={newFieldLabelAr}
                      onChange={(e) => setNewFieldLabelAr(e.target.value)}
                      placeholder="اسم الحقل بالعربي (مثال: عدد المتابعين)"
                      className="rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-white placeholder:text-white/30"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      value={newFieldLabelEn}
                      onChange={(e) => setNewFieldLabelEn(e.target.value)}
                      placeholder="English label (optional)"
                      className="rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-white placeholder:text-white/30"
                    />
                    <select
                      value={newFieldType}
                      onChange={(e) => setNewFieldType(e.target.value as EventFieldType)}
                      style={{ colorScheme: "dark" }}
                      className="rounded-lg border border-white/10 bg-[#141720] px-3 py-2 text-xs text-white"
                    >
                      {Object.entries(FIELD_TYPE_LABELS).map(([k, label]) => (
                        <option key={k} value={k} className="bg-[#141720] text-white">
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  {newFieldType === "select" ? (
                    <input
                      type="text"
                      value={newFieldOptions}
                      onChange={(e) => setNewFieldOptions(e.target.value)}
                      placeholder="خيارات القائمة مفصولة بفاصلة (مثال: أقل من 10K، 10K-50K، أكثر من 50K)"
                      className="w-full rounded-lg border border-white/10 bg-black/50 px-3 py-2 text-xs text-white placeholder:text-white/30"
                    />
                  ) : null}
                  <div className="flex items-center justify-between">
                    <label className="inline-flex items-center gap-2 text-xs text-white/70 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newFieldRequired}
                        onChange={(e) => setNewFieldRequired(e.target.checked)}
                        className="h-3.5 w-3.5 accent-[#cba135]"
                      />
                      حقل إلزامي
                    </label>
                    <button
                      type="button"
                      onClick={addCustomField}
                      disabled={!newFieldLabelAr.trim()}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/15 disabled:opacity-40"
                    >
                      <Plus size={13} />
                      إضافة للقائمة
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-end gap-2.5 border-t border-white/10 px-5 py-3.5 bg-black/30">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-bold text-white/70 hover:text-white"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={savingDraft}
                className="inline-flex items-center gap-2 rounded-xl bg-[#cba135] px-5 py-2 text-xs font-black text-black hover:bg-[#d7b24c] disabled:opacity-50"
              >
                {savingDraft ? "جاري الحفظ..." : "حفظ الفعالية"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Ticket Pass Modal for any Event Registration */}
      <TicketPassModal
        booking={ticketModalReg ? toBookingRecordForTicket(ticketModalReg) : null}
        onClose={() => setTicketModalReg(null)}
        onBookingUpdated={() => void loadData()}
      />

      {/* Google Sheets Auto-Sync Modal */}
      {selectedCampaign ? (
        <GoogleSheetsSyncModal
          eventSlug={selectedCampaign.slug}
          eventTitle={selectedCampaign.titleAr}
          open={sheetsModalOpen}
          onClose={() => setSheetsModalOpen(false)}
        />
      ) : null}

      {/* WhatsApp QR Tickets Broadcast Modal */}
      {selectedCampaign ? (
        <WhatsAppBroadcastModal
          eventSlug={selectedCampaign.slug}
          eventTitle={selectedCampaign.titleAr}
          open={whatsappModalOpen}
          onClose={() => setWhatsappModalOpen(false)}
          onSentUpdate={() => void loadData()}
        />
      ) : null}
    </div>
  );
}
