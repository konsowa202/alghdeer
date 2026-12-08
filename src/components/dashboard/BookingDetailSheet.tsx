"use client";

import { breakdownLabel } from "@/lib/guests";
import React, { useState } from "react";
import Link from "next/link";
import {
  Archive,
  CalendarHeart,
  X,
  MessageCircle,
  Phone,
  Mail,
  Copy,
  Trash2,
  Globe,
  UserRound,
  History,
  Check,
  CircleDot,
  FileText,
  Pencil,
  Ticket,
  UsersRound,
} from "lucide-react";
import { isBookingQrActive, type BookingRecord, type BookingStatus, BOOKING_STATUS_LABELS } from "@/lib/bookings-types";
import EditBookingModal from "./EditBookingModal";
import TicketPassModal from "./TicketPassModal";
import {
  formatWhen,
  formatCreated,
  waHref,
  telHref,
  StatusBadge,
  type BookingsController,
} from "./booking-shared";

const STATUS_ORDER: BookingStatus[] = [
  "pending",
  "confirmed",
  "deposit",
  "completed",
  "cancelled",
];

/**
 * Full booking detail + actions. Rendered as a centered dialog on desktop
 * and as a bottom sheet on mobile (`sheet` prop).
 */
export default function BookingDetailSheet({
  booking,
  controller,
  onClose,
  sheet,
}: {
  booking: BookingRecord;
  controller: BookingsController;
  onClose: () => void;
  sheet?: boolean;
}) {
  const [showTicket, setShowTicket] = useState(false);
  const [showEdit, setShowEdit] = useState(false);
  const isBusy = controller.busyId === booking.id;
  const wa = waHref(booking.phone);
  const tel = telHref(booking.phone);
  const qrActive = isBookingQrActive(booking.status);

  async function copyId() {
    try {
      await navigator.clipboard.writeText(booking.id);
    } catch {}
  }

  async function handleDelete() {
    if (!window.confirm("حذف هذا السجل نهائياً؟")) return;
    const removed = await controller.remove(booking.id);
    if (removed) onClose();
  }

  const detailRow = (label: string, value: React.ReactNode) => (
    <div className="flex items-start justify-between gap-4 py-2.5 border-b border-white/5 last:border-0">
      <span className="text-white/45 text-xs shrink-0 pt-0.5">{label}</span>
      <span className="text-white text-sm font-medium text-left">{value}</span>
    </div>
  );

  return (
    <>
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/70 backdrop-blur-sm md:p-4"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className={`w-full bg-[#14151b] border border-white/10 overflow-hidden shadow-2xl ${
          sheet
            ? "rounded-t-3xl max-h-[92dvh] overflow-y-auto"
            : "rounded-2xl max-w-lg max-h-[90vh] overflow-y-auto"
        }`}
      >
        {/* Grab handle (mobile sheet) */}
        {sheet ? (
          <div className="pt-2 pb-0 flex justify-center">
            <span className="w-10 h-1 rounded-full bg-white/20" />
          </div>
        ) : null}

        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-full bg-[#cba135]/15 text-[#d4b458] flex items-center justify-center shrink-0">
              <UserRound size={20} />
            </span>
            <div className="min-w-0">
              <h3 className="text-white font-bold truncate">{booking.name}</h3>
              <button
                type="button"
                onClick={copyId}
                className="inline-flex items-center gap-1 text-[11px] font-mono text-[#d4b458] hover:text-[#e5c979]"
                dir="ltr"
              >
                {booking.id}
                <Copy size={11} />
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <StatusBadge status={booking.status} />
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-white/60 hover:text-white"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* Quick contact actions */}
          <div className="grid grid-cols-3 gap-2">
            {wa ? (
              <a
                href={wa}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center gap-1.5 py-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-xs font-bold"
              >
                <MessageCircle size={18} />
                واتساب
              </a>
            ) : (
              <span className="flex flex-col items-center gap-1.5 py-3 rounded-xl bg-white/[0.03] border border-white/5 text-white/25 text-xs">
                <MessageCircle size={18} />
                واتساب
              </span>
            )}
            {tel ? (
              <a
                href={tel}
                className="flex flex-col items-center gap-1.5 py-3 rounded-xl bg-sky-500/10 border border-sky-500/25 text-sky-400 text-xs font-bold"
              >
                <Phone size={18} />
                اتصال
              </a>
            ) : (
              <span className="flex flex-col items-center gap-1.5 py-3 rounded-xl bg-white/[0.03] border border-white/5 text-white/25 text-xs">
                <Phone size={18} />
                اتصال
              </span>
            )}
            {booking.email ? (
              <a
                href={`mailto:${booking.email}`}
                className="flex flex-col items-center gap-1.5 py-3 rounded-xl bg-[#cba135]/10 border border-[#cba135]/25 text-[#d4b458] text-xs font-bold"
              >
                <Mail size={18} />
                إيميل
              </a>
            ) : (
              <span className="flex flex-col items-center gap-1.5 py-3 rounded-xl bg-white/[0.03] border border-white/5 text-white/25 text-xs">
                <Mail size={18} />
                إيميل
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setShowEdit(true)}
              className="col-span-2 flex items-center justify-center gap-2 rounded-xl border border-[#cba135]/40 bg-[#cba135]/15 px-4 py-3 text-xs font-black text-[#e5c979] hover:bg-[#cba135]/25"
            >
              <Pencil size={15} /> تعديل بيانات الحجز وعدد الضيوف
            </button>
            <Link href={`/dashboard/invoices?booking=${encodeURIComponent(booking.id)}`} className="flex items-center justify-center gap-2 rounded-xl border border-[#cba135]/25 bg-[#cba135]/[0.07] px-3 py-3 text-xs font-bold text-[#d4b458] hover:bg-[#cba135]/10">
              <FileText size={16} /> إنشاء عرض سعر
            </Link>
            <Link href={`/dashboard/customers?phone=${encodeURIComponent(booking.phone)}`} className="flex items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-3 text-xs font-bold text-white/65 hover:bg-white/[0.06]">
              <UsersRound size={16} /> ملف العميل
            </Link>
            <button
              type="button"
              onClick={() => setShowTicket(true)}
              className="col-span-2 flex items-center justify-center gap-2 rounded-xl bg-[#cba135] px-4 py-3 text-xs font-black text-black hover:bg-[#d4b458]"
            >
              <Ticket size={16} /> إصدار / عرض تذكرة الدخول (QR)
            </button>
          </div>

          {/* Details */}
          <div className="rounded-xl bg-white/[0.03] border border-white/5 px-4 py-1">
            {detailRow(
              "الجوال",
              <span dir="ltr" className="font-mono">
                {booking.phone}
              </span>
            )}
            {detailRow(
              "البريد",
              booking.email ? (
                <span dir="ltr">{booking.email}</span>
              ) : (
                <span className="text-white/30">—</span>
              )
            )}
            {booking.eventTitle
              ? detailRow(
                  "الفعالية المسجّل بها",
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#cba135]/35 bg-[#cba135]/15 px-2.5 py-0.5 text-xs font-bold text-[#e5c979]">
                    <CalendarHeart size={12} />
                    {booking.eventTitle}
                  </span>
                )
              : null}
            {detailRow("الجهة / المناسبة", booking.company)}
            {detailRow("عدد الضيوف", `${booking.groupSize} شخص${booking.guestBreakdown ? ` (${breakdownLabel(booking.guestBreakdown)})` : ""}`)}
            {detailRow(
              "حالة QR والأساور",
              <span className={qrActive ? "text-emerald-300 font-bold" : "text-amber-300 font-bold"}>
                {qrActive ? "QR مفعل" : "QR غير مفعل"} • {booking.checkedInCount} / {booking.groupSize} إسورة
              </span>
            )}
            {detailRow("موعد المناسبة", formatWhen(booking.preferredAt))}
            {detailRow("تاريخ التسجيل", formatCreated(booking.createdAt))}
            {detailRow(
              "المصدر",
              <span className="inline-flex items-center gap-1">
                <Globe size={12} className="text-white/40" />
                {booking.source === "website" ? "الموقع" : "الفريق"}
              </span>
            )}
          </div>

          {/* Notes */}
          {booking.notes ? (
            <div className="rounded-xl bg-amber-500/[0.07] border border-amber-500/20 p-4">
              <p className="text-amber-300/80 text-[11px] font-bold mb-1">
                ملاحظات وطلبات خاصة
              </p>
              <p className="text-white/85 text-sm whitespace-pre-wrap leading-relaxed">
                {booking.notes}
              </p>
            </div>
          ) : null}

          {/* Auditable status timeline */}
          <div className="rounded-xl bg-white/[0.025] border border-white/[0.07] p-4">
            <div className="flex items-center gap-2 mb-4">
              <History size={16} className="text-[#d4b458]" />
              <div>
                <h4 className="text-white text-sm font-bold">سجل رحلة الحجز</h4>
                <p className="text-white/30 text-[10px] mt-0.5">الوقت المسجل على الخادم لكل انتقال</p>
              </div>
            </div>
            <ol className="relative space-y-0 before:absolute before:right-[11px] before:top-3 before:bottom-3 before:w-px before:bg-white/10">
              {[...booking.history].reverse().map((entry, index) => (
                <li key={`${entry.at}-${entry.status}-${index}`} className="relative flex gap-3 pb-4 last:pb-0">
                  <span className={`relative z-10 w-[23px] h-[23px] rounded-full border flex items-center justify-center shrink-0 ${index === 0 ? "bg-[#cba135]/15 border-[#cba135]/40 text-[#d4b458]" : "bg-[#17181e] border-white/10 text-white/35"}`}>
                    {index === 0 ? <CircleDot size={11} /> : <Check size={11} />}
                  </span>
                  <div className="flex-1 min-w-0 pt-0.5">
                    <p className={`text-xs font-bold ${index === 0 ? "text-white" : "text-white/55"}`}>{BOOKING_STATUS_LABELS[entry.status]}</p>
                    <p className="text-[10px] text-white/30 mt-1">{formatCreated(entry.at)}</p>
                  </div>
                </li>
              ))}
              {booking.history.length === 0 ? (
                <li className="relative flex gap-3 pb-4">
                  <span className="relative z-10 w-[23px] h-[23px] rounded-full bg-[#17181e] border border-white/10 text-white/35 flex items-center justify-center shrink-0"><CircleDot size={11} /></span>
                  <div className="flex-1 pt-0.5">
                    <p className="text-xs font-bold text-white/60">الحالة الحالية: {BOOKING_STATUS_LABELS[booking.status]}</p>
                    <p className="text-[10px] text-amber-400/50 mt-1">سجل قديم؛ وقت هذا الانتقال غير متاح.</p>
                  </div>
                </li>
              ) : null}
              <li className="relative flex gap-3">
                <span className="relative z-10 w-[23px] h-[23px] rounded-full bg-[#17181e] border border-white/10 text-white/35 flex items-center justify-center shrink-0"><Check size={11} /></span>
                <div className="flex-1 pt-0.5">
                  <p className="text-xs font-bold text-white/55">تم تسجيل الطلب من {booking.source === "website" ? "الموقع" : "الفريق"}</p>
                  <p className="text-[10px] text-white/30 mt-1">{formatCreated(booking.createdAt)}</p>
                </div>
              </li>
            </ol>
          </div>

          {controller.mutationError ? (
            <p className="rounded-lg bg-red-500/10 border border-red-500/20 text-red-300 text-xs p-3">{controller.mutationError}</p>
          ) : null}

          {/* Status actions */}
          <div>
            <p className="text-white/40 text-xs mb-2">تغيير الحالة</p>
            <div className="flex flex-wrap gap-2">
              {STATUS_ORDER.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={isBusy || booking.status === s}
                  onClick={() => controller.setStatus(booking.id, s)}
                  className={`px-3 py-2 rounded-lg text-xs font-bold border transition-colors disabled:opacity-40 ${
                    booking.status === s
                      ? "bg-[#cba135] text-black border-[#cba135]"
                      : "border-white/15 text-white/75 hover:bg-white/10"
                  }`}
                >
                  {BOOKING_STATUS_LABELS[s]}
                </button>
              ))}
            </div>
          </div>

          {/* Move to Draft / Delete */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              disabled={isBusy}
              onClick={async () => {
                const ok = await controller.setDraft(booking.id, !booking.isDraft);
                if (ok) onClose();
              }}
              className="w-full py-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20 text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40"
            >
              <Archive size={16} />
              {booking.isDraft ? "استرجاع من المسودة" : "نقل للمسودة (Draft)"}
            </button>
            <button
              type="button"
              disabled={isBusy}
              onClick={handleDelete}
              className="w-full py-3 rounded-xl border border-red-500/25 text-red-400 hover:bg-red-500/10 text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-40"
            >
              <Trash2 size={16} />
              حذف السجل نهائياً
            </button>
          </div>
        </div>
      </div>
    </div>
    <TicketPassModal
      booking={showTicket ? booking : null}
      onClose={() => setShowTicket(false)}
      onBookingUpdated={() => void controller.refresh()}
    />
    <EditBookingModal
      booking={showEdit ? booking : null}
      onClose={() => setShowEdit(false)}
      onSaved={() => void controller.refresh()}
    />
    </>
  );
}
