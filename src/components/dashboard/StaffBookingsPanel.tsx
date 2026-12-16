"use client";

import React, { useState, type ComponentType } from "react";
import Link from "next/link";
import {
  Archive,
  CalendarHeart,
  CheckCircle,
  Clock,
  Banknote,
  BadgeCheck,
  Ban,
  FileText,
  MessageCircle,
  Search,
  RefreshCw,
  BellRing,
  Volume2,
  VolumeX,
  Eye,
  CalendarPlus,
  Pencil,
  Ticket,
} from "lucide-react";
import type { BookingRecord, BookingStatus } from "@/lib/bookings-types";
import { BOOKING_STATUS_LABELS } from "@/lib/bookings-types";
import { INVOICE_STATUS_LABELS, type InvoiceRecord } from "@/lib/invoices-types";
import { formatSar } from "@/lib/invoice-pricing";
import {
  useBookingsController,
  useBookingsFilter,
  formatWhen,
  waHref,
  StatusBadge,
  type StatusFilter,
} from "./booking-shared";
import BookingDetailSheet from "./BookingDetailSheet";
import AddBookingForm from "./AddBookingForm";
import EditBookingModal from "./EditBookingModal";
import SearchExtrasBanner from "./SearchExtrasBanner";
import TicketPassModal from "./TicketPassModal";
import DraftsModal from "./DraftsModal";

const FILTER_TABS: { key: StatusFilter; label: string }[] = [
  { key: "all", label: "الكل" },
  { key: "pending", label: "قيد المراجعة" },
  { key: "confirmed", label: "مؤكد" },
  { key: "deposit", label: "الديبوزيت" },
  { key: "completed", label: "مكتمل" },
  { key: "cancelled", label: "ملغى" },
];

export default function StaffBookingsPanel() {
  const controller = useBookingsController();
  const {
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
  } = useBookingsFilter(controller.rows, controller.drafts, controller.invoices);
  const [selected, setSelected] = useState<BookingRecord | null>(null);
  const [ticketBooking, setTicketBooking] = useState<BookingRecord | null>(null);
  const [editingBooking, setEditingBooking] = useState<BookingRecord | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [showDrafts, setShowDrafts] = useState(false);

  const {
    rows,
    drafts,
    activeEvents,
    loading,
    loadError,
    busyId,
    unauthorized,
    stats,
    newCount,
    clearNewCount,
    soundOn,
    setSoundOn,
    refresh,
    setStatus,
  } = controller;

  const runningEvents = activeEvents.filter(
    (ev) => ev.isOpen || rows.some((r) => r.eventSlug === ev.slug)
  );
  const eventsTotalCount = rows.filter((r) => Boolean(r.eventSlug)).length;
  const campOnlyCount = rows.length - eventsTotalCount;

  // Keep the open detail sheet in sync with live data
  const selectedLive = selected
    ? rows.find((r) => r.id === selected.id) ?? selected
    : null;

  if (unauthorized) {
    return (
      <div className="bg-red-500/10 border border-red-500/25 rounded-2xl p-8 text-center">
        <p className="text-red-300 font-bold mb-2">انتهت الجلسة</p>
        <p className="text-white/50 text-sm mb-4">
          سجل الدخول مرة أخرى لمتابعة إدارة الحجوزات.
        </p>
        <a
          href="/dashboard/login"
          className="inline-block px-6 py-2.5 bg-[#cba135] text-black font-bold rounded-lg"
        >
          تسجيل الدخول
        </a>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {newCount > 0 ? (
        <button
          type="button"
          onClick={clearNewCount}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 font-bold text-sm animate-pulse"
        >
          <BellRing size={18} />
          {newCount === 1 ? "وصل حجز جديد من الموقع" : `وصل ${newCount} حجوزات جديدة من الموقع`}
        </button>
      ) : null}

      {loadError ? <p className="text-red-400 text-sm">{loadError}</p> : null}
      {controller.mutationError ? (
        <div className="rounded-xl border border-red-500/25 bg-red-500/10 text-red-300 text-xs p-3.5 flex items-center justify-between gap-3">
          <span>{controller.mutationError}</span>
          <button type="button" onClick={controller.clearMutationError} className="text-white/60 hover:text-white">إغلاق</button>
        </div>
      ) : null}

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <StatChip label="إجمالي الطلبات" value={stats.total} icon={Clock} tone="neutral" />
        <StatChip label="اليوم" value={stats.today} icon={CalendarPlus} tone="gold" />
        <StatChip label="قيد المراجعة" value={stats.pending} icon={Clock} tone="amber" />
        <StatChip label="مؤكد" value={stats.confirmed} icon={CheckCircle} tone="sky" />
        <StatChip label="الديبوزيت" value={stats.deposit} icon={Banknote} tone="violet" />
        <StatChip label="مكتمل / ملغى" value={`${stats.completed} / ${stats.cancelled}`} icon={BadgeCheck} tone="emerald" />
      </div>

      {/* Manual entry (collapsible) */}
      <div className="bg-white/5 rounded-2xl border border-white/10 p-6 sm:p-8">
        <div className="flex items-center justify-between gap-4 mb-1">
          <div>
            <h3 className="text-lg font-bold text-white">
              تسجيل حجز أو استفسار (يدوي)
            </h3>
            <p className="text-white/45 text-sm mt-1">
              إدخال من الفريق بعد التواصل؛ يُخزَّن مع طلبات الموقع في نفس القائمة.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="px-4 py-2 text-xs font-bold bg-white/10 hover:bg-white/15 text-white rounded-lg transition-colors shrink-0"
          >
            {showAddForm ? "إخفاء النموذج" : "إظهار النموذج"}
          </button>
        </div>
        {showAddForm ? (
          <div className="mt-6">
            <AddBookingForm controller={controller} />
          </div>
        ) : null}
      </div>

      {/* Bookings table */}
      <div className="bg-white/5 rounded-2xl border border-white/10 overflow-hidden">
        <div className="p-5 border-b border-white/10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-bold text-white">قائمة الحجوزات</h3>
              <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                تحديث كل 10 ثوانٍ
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowDrafts(true)}
                className="h-9 px-3.5 text-xs font-bold bg-amber-500/15 border border-amber-500/30 hover:bg-amber-500/25 text-amber-200 rounded-lg transition-colors inline-flex items-center gap-1.5"
              >
                <Archive size={14} />
                <span>المسودات</span>
                <span className="rounded-full bg-amber-500/25 px-1.5 py-0.5 text-[10px] tabular-nums">
                  {drafts.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setSoundOn(!soundOn)}
                title={soundOn ? "كتم صوت التنبيه" : "تفعيل صوت التنبيه"}
                className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/15 text-white/70 flex items-center justify-center transition-colors"
              >
                {soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
              </button>
              <button
                type="button"
                onClick={() => void refresh()}
                className="h-9 px-4 text-xs font-bold bg-white/10 hover:bg-white/15 text-white rounded-lg transition-colors inline-flex items-center gap-2"
              >
                <RefreshCw size={14} />
                تحديث
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search
                size={16}
                className="absolute start-3 top-1/2 -translate-y-1/2 text-white/30"
              />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="بحث بالاسم أو الجوال أو رقم التذكرة أو الملاحظات…"
                className="w-full ps-9 pe-4 py-2.5 bg-white/5 border border-white/10 rounded-lg text-white text-sm placeholder:text-white/25 focus:outline-none focus:ring-2 focus:ring-[#cba135]"
              />
            </div>
            <div className="flex gap-1.5 overflow-x-auto">
              {FILTER_TABS.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setStatusFilter(t.key)}
                  className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                    statusFilter === t.key
                      ? "bg-[#cba135] text-black"
                      : "bg-white/5 text-white/60 hover:bg-white/10"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {/* Active Events Filter Bar */}
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/[0.07]">
            <span className="text-[11px] font-bold text-white/45 inline-flex items-center gap-1 ml-1">
              <CalendarHeart size={13} className="text-[#cba135]" />
              تصفية بالفعاليات:
            </span>
            <button
              type="button"
              onClick={() => setEventFilter("all")}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                eventFilter === "all"
                  ? "bg-white/15 text-white border border-white/25"
                  : "bg-white/[0.04] text-white/55 hover:text-white"
              }`}
            >
              الكل ({rows.length})
            </button>
            <button
              type="button"
              onClick={() => setEventFilter("camp")}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                eventFilter === "camp"
                  ? "bg-white/15 text-white border border-white/25"
                  : "bg-white/[0.04] text-white/55 hover:text-white"
              }`}
            >
              حجوزات المخيم ({campOnlyCount})
            </button>
            <button
              type="button"
              onClick={() => {
                setEventFilter("quoted");
                setStatusFilter("all");
              }}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                eventFilter === "quoted"
                  ? "bg-emerald-500 text-black"
                  : "bg-emerald-500/10 border border-emerald-400/30 text-emerald-200 hover:bg-emerald-500/20"
              }`}
            >
              <FileText size={12} />
              <span>عروض الأسعار Quotation ({quotedTotalCount})</span>
            </button>
            <button
              type="button"
              onClick={() => setEventFilter("events_all")}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                eventFilter === "events_all"
                  ? "bg-purple-500/25 text-purple-200 border border-purple-400/40"
                  : "bg-white/[0.04] text-white/55 hover:text-white"
              }`}
            >
              كل الفعاليات ({eventsTotalCount})
            </button>
            {runningEvents.map((ev) => {
              const count = rows.filter((r) => r.eventSlug === ev.slug).length;
              const key = `event:${ev.slug}` as const;
              const active = eventFilter === key;
              return (
                <button
                  key={ev.slug}
                  type="button"
                  onClick={() => setEventFilter(key)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors ${
                    active
                      ? "bg-[#cba135] text-black"
                      : "bg-[#cba135]/10 border border-[#cba135]/25 text-[#e5c979] hover:bg-[#cba135]/20"
                  }`}
                >
                  <span>{ev.titleAr}</span>
                  <span className={`text-[10px] ${active ? "opacity-80" : "opacity-70"}`}>
                    ({count})
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {matchedUnlinkedInvoices.length > 0 || matchedDrafts.length > 0 ? (
          <div className="px-4 pt-4">
            <SearchExtrasBanner
              query={query}
              matchedUnlinkedInvoices={matchedUnlinkedInvoices}
              matchedDrafts={matchedDrafts}
              busyId={busyId}
              onConvertInvoice={(inv, st) => void controller.createBookingFromInvoice(inv, st)}
              onRestoreDraft={(id) => void controller.setDraft(id, false)}
            />
          </div>
        ) : null}

        <div className="overflow-x-auto">
          <table className="w-full text-right min-w-[900px]" dir="rtl">
            <thead className="bg-white/5 text-white/60 text-sm font-medium">
              <tr>
                <th className="px-3 py-3">المصدر</th>
                <th className="px-3 py-3">العميل</th>
                <th className="px-3 py-3">الجوال / واتساب</th>
                <th className="px-3 py-3">الموعد</th>
                <th className="px-3 py-3">العدد</th>
                <th className="px-3 py-3">الحالة</th>
                <th className="px-3 py-3">إجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {loading && rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-white/35 text-sm">
                    جاري التحميل…
                  </td>
                </tr>
              ) : filtered.length === 0 && visibleUnlinkedQuoted.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-white/35 text-sm">
                    {rows.length === 0
                      ? "لا توجد طلبات بعد."
                      : "لا توجد نتائج مطابقة للبحث أو الفلتر."}
                  </td>
                </tr>
              ) : (
                <>
                  {filtered.map((order) => (
                    <DesktopRow
                      key={order.id}
                      order={order}
                      linkedQuote={bookingQuoteMap.get(order.id)}
                      isBusy={busyId === order.id}
                      onStatus={(s) => setStatus(order.id, s)}
                      onOpen={() => setSelected(order)}
                      onEdit={() => setEditingBooking(order)}
                      onTicket={() => setTicketBooking(order)}
                    />
                  ))}
                  {visibleUnlinkedQuoted.map((inv) => (
                    <QuoteDesktopRow
                      key={`q-${inv.id}`}
                      invoice={inv}
                      isBusy={busyId === `inv:${inv.id}`}
                      onConvert={(s) => void controller.createBookingFromInvoice(inv, s)}
                    />
                  ))}
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedLive ? (
        <BookingDetailSheet
          booking={selectedLive}
          controller={controller}
          onClose={() => setSelected(null)}
        />
      ) : null}

      <TicketPassModal
        booking={ticketBooking ? rows.find((r) => r.id === ticketBooking.id) ?? ticketBooking : null}
        onClose={() => setTicketBooking(null)}
        onBookingUpdated={() => void refresh()}
      />

      <EditBookingModal
        booking={editingBooking ? rows.find((r) => r.id === editingBooking.id) ?? editingBooking : null}
        onClose={() => setEditingBooking(null)}
        onSaved={() => void refresh()}
      />

      <DraftsModal
        open={showDrafts}
        onClose={() => setShowDrafts(false)}
        controller={controller}
      />
    </div>
  );
}

function DesktopRow({
  order,
  linkedQuote,
  isBusy,
  onStatus,
  onOpen,
  onEdit,
  onTicket,
}: {
  order: BookingRecord;
  linkedQuote?: InvoiceRecord;
  isBusy: boolean;
  onStatus: (s: BookingStatus) => void;
  onOpen: () => void;
  onEdit: () => void;
  onTicket: () => void;
}) {
  const wa = waHref(order.phone);
  return (
    <tr className="hover:bg-white/[0.03] transition-colors align-middle">
      <td className="px-3 py-3 text-white/70 text-xs whitespace-nowrap">
        {order.eventSlug ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-purple-400/30 bg-purple-500/15 px-2 py-0.5 text-[10px] font-bold text-purple-200">
            <CalendarHeart size={10} />
            فعالية
          </span>
        ) : order.source === "website" ? (
          "موقع"
        ) : (
          "فريق"
        )}
      </td>
      <td className="px-3 py-3">
        <button
          type="button"
          onClick={onOpen}
          className="font-medium text-white hover:text-[#d4b458] transition-colors text-right"
        >
          {order.name}
        </button>
        {order.eventTitle ? (
          <span className="mt-1 inline-flex items-center gap-1 rounded-md border border-[#cba135]/30 bg-[#cba135]/10 px-2 py-0.5 text-[10px] font-bold text-[#e5c979] mr-2">
            <CalendarHeart size={10} />
            {order.eventTitle}
          </span>
        ) : null}
        {linkedQuote ? (
          <Link
            href={`/dashboard/invoices?invoice=${linkedQuote.id}`}
            className="mt-1 inline-flex items-center gap-1 rounded-md border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-200 hover:bg-emerald-500/20 mr-2"
          >
            <FileText size={10} />
            <span dir="ltr">{linkedQuote.invoiceNumber}</span>
            <span>• {formatSar(linkedQuote.total)} ر.س</span>
          </Link>
        ) : null}
        {order.notes ? (
          <span className="block text-[10px] text-amber-400/70">📝 يوجد ملاحظات</span>
        ) : null}
      </td>
      <td className="px-3 py-3 text-xs whitespace-nowrap">
        {wa ? (
          <a
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 font-mono font-bold"
          >
            <MessageCircle size={14} />
            <span>{order.phone}</span>
          </a>
        ) : (
          <span className="text-white/40">—</span>
        )}
      </td>
      <td className="px-3 py-3 text-white/85 text-xs whitespace-nowrap">
        {formatWhen(order.preferredAt)}
      </td>
      <td className="px-3 py-3 text-white/85 whitespace-nowrap">
        {order.groupSize} شخص
      </td>
      <td className="px-3 py-3">
        <StatusBadge status={order.status} />
      </td>
      <td className="px-3 py-3">
        <div className="flex items-center gap-2">
          <select
            disabled={isBusy}
            value={order.status}
            onChange={(e) => onStatus(e.target.value as BookingStatus)}
            className="bg-[#14151b] border border-white/15 text-white text-xs rounded-lg px-2 py-1.5 [color-scheme:dark] focus:outline-none focus:ring-1 focus:ring-[#cba135] disabled:opacity-40"
          >
            {(Object.keys(BOOKING_STATUS_LABELS) as BookingStatus[]).map((k) => (
              <option key={k} value={k} className="bg-[#14151b] text-white">
                {BOOKING_STATUS_LABELS[k]}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={onEdit}
            title="تعديل بيانات الحجز وعدد الأشخاص"
            className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border border-[#cba135]/35 bg-[#cba135]/10 text-[#e5c979] hover:bg-[#cba135]/20"
          >
            <Pencil size={13} />
            تعديل
          </button>
          <button
            type="button"
            onClick={onTicket}
            title="إصدار / عرض التذكرة (QR)"
            className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border border-emerald-400/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
          >
            <Ticket size={13} />
            تذكرة
          </button>
          <button
            type="button"
            onClick={onOpen}
            className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border border-white/15 text-white/80 hover:bg-white/10"
          >
            <Eye size={13} />
            تفاصيل
          </button>
        </div>
      </td>
    </tr>
  );
}

function QuoteDesktopRow({
  invoice,
  isBusy,
  onConvert,
}: {
  invoice: InvoiceRecord;
  isBusy: boolean;
  onConvert: (status: BookingStatus) => void;
}) {
  const wa = waHref(invoice.customerPhone);
  return (
    <tr className="bg-emerald-500/[0.03] hover:bg-emerald-500/[0.07] transition-colors align-middle">
      <td className="px-3 py-3 text-xs whitespace-nowrap">
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-200">
          <FileText size={10} />
          Quotation
        </span>
      </td>
      <td className="px-3 py-3">
        <Link
          href={`/dashboard/invoices?invoice=${invoice.id}`}
          className="font-bold text-white hover:text-[#d4b458] transition-colors"
        >
          {invoice.customerName}
        </Link>
        {invoice.company ? (
          <span className="mr-2 text-[11px] text-white/50">• {invoice.company}</span>
        ) : null}
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
          <span className="font-mono text-[#e5c979]" dir="ltr">
            {invoice.invoiceNumber}
          </span>
          <span className="text-white/40">•</span>
          <span className="font-bold text-emerald-300">{formatSar(invoice.total)} ر.س</span>
        </div>
      </td>
      <td className="px-3 py-3 text-xs whitespace-nowrap">
        {wa ? (
          <a
            href={wa}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-emerald-400 hover:text-emerald-300 font-mono font-bold"
          >
            <MessageCircle size={14} />
            <span>{invoice.customerPhone}</span>
          </a>
        ) : (
          <span className="text-white/40">—</span>
        )}
      </td>
      <td className="px-3 py-3 text-white/85 text-xs whitespace-nowrap">
        {invoice.eventAt ? formatWhen(invoice.eventAt) : "—"}
      </td>
      <td className="px-3 py-3 text-white/85 whitespace-nowrap">{invoice.guestCount} شخص</td>
      <td className="px-3 py-3">
        <span className="inline-flex items-center rounded-full border border-[#cba135]/35 bg-[#cba135]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#e5c979]">
          عرض سعر ({INVOICE_STATUS_LABELS[invoice.status]})
        </span>
      </td>
      <td className="px-3 py-3">
        <div className="flex items-center gap-2">
          <select
            disabled={isBusy}
            defaultValue=""
            onChange={(e) => {
              const next = e.target.value as BookingStatus;
              if (next) onConvert(next);
            }}
            className="bg-[#14151b] border border-[#cba135]/40 text-[#e5c979] text-xs font-bold rounded-lg px-2 py-1.5 [color-scheme:dark] focus:outline-none focus:ring-1 focus:ring-[#cba135] disabled:opacity-40"
          >
            <option value="" disabled className="bg-[#14151b] text-white/60">
              اختر حالة لتسجيله كحجز…
            </option>
            {(Object.keys(BOOKING_STATUS_LABELS) as BookingStatus[]).map((k) => (
              <option key={k} value={k} className="bg-[#14151b] text-white">
                {BOOKING_STATUS_LABELS[k]}
              </option>
            ))}
          </select>
          <Link
            href={`/dashboard/invoices?invoice=${invoice.id}`}
            className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg border border-white/15 text-white/80 hover:bg-white/10"
          >
            <FileText size={13} />
            العرض
          </Link>
        </div>
      </td>
    </tr>
  );
}

function StatChip({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number | string;
  icon: ComponentType<{ size?: number | string }>;
  tone: "neutral" | "amber" | "sky" | "violet" | "emerald" | "red" | "gold";
}) {
  const ring =
    tone === "amber"
      ? "bg-amber-500/20 text-amber-400"
      : tone === "sky"
        ? "bg-sky-500/20 text-sky-400"
        : tone === "violet"
          ? "bg-violet-500/20 text-violet-400"
          : tone === "emerald"
            ? "bg-emerald-500/20 text-emerald-400"
            : tone === "red"
              ? "bg-red-500/20 text-red-400"
              : tone === "gold"
                ? "bg-[#cba135]/20 text-[#d4b458]"
                : "bg-white/10 text-white/50";

  return (
    <div className="bg-white/5 p-4 rounded-xl border border-white/10 flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-white/55 text-[10px] sm:text-xs font-medium leading-tight">
          {label}
        </p>
        <div
          className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${ring}`}
        >
          <Icon size={18} />
        </div>
      </div>
      <p className="text-2xl font-bold text-white tabular-nums">{value}</p>
    </div>
  );
}
