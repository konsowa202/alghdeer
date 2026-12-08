"use client";

import React, { useEffect, useState } from "react";
import { Pencil, RefreshCw, Save, Users, X } from "lucide-react";
import {
  BOOKING_STATUS_LABELS,
  type BookingRecord,
  type BookingStatus,
} from "@/lib/bookings-types";
import { guestTotal, type GuestBreakdown } from "@/lib/guests";
import { isoToRiyadhLocal, riyadhLocalToIso } from "@/lib/format-date";
import DateTimeField from "./DateTimeField";
import GuestFields from "./GuestFields";

const inputClass =
  "w-full rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-sm text-white outline-none placeholder:text-white/25 focus:border-[#cba135]/60";
const labelClass = "mb-1.5 block text-[11px] font-bold text-white/45";

function initialGuests(booking: BookingRecord): GuestBreakdown {
  if (booking.guestBreakdown && guestTotal(booking.guestBreakdown) > 0) {
    return {
      adults: booking.guestBreakdown.adults,
      children: booking.guestBreakdown.children,
      extras: booking.guestBreakdown.extras,
    };
  }
  return {
    adults: Math.max(1, booking.groupSize || 1),
    children: 0,
    extras: 0,
  };
}

export default function EditBookingModal({
  booking,
  onClose,
  onSaved,
}: {
  booking: BookingRecord | null;
  onClose: () => void;
  onSaved: (updated: BookingRecord, syncedInvoiceCount: number) => void;
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [guests, setGuests] = useState<GuestBreakdown>({ adults: 1, children: 0, extras: 0 });
  const [preferredLocal, setPreferredLocal] = useState("");
  const [status, setStatus] = useState<BookingStatus>("pending");
  const [notes, setNotes] = useState("");
  const [syncLinkedInvoices, setSyncLinkedInvoices] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!booking) return;
    setName(booking.name || "");
    setPhone(booking.phone === "—" ? "" : booking.phone || "");
    setEmail(booking.email || "");
    setCompany(booking.company === "—" ? "" : booking.company || "");
    setGuests(initialGuests(booking));
    setPreferredLocal(isoToRiyadhLocal(booking.preferredAt));
    setStatus(booking.status);
    setNotes(booking.notes || "");
    setSyncLinkedInvoices(true);
    setError("");
  }, [booking]);

  if (!booking) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!booking) return;
    setError("");

    const totalGuests = guestTotal(guests);
    if (totalGuests < 1) {
      setError("أدخل عدد الضيوف (1 شخص على الأقل).");
      return;
    }

    const preferredIso = preferredLocal ? riyadhLocalToIso(preferredLocal) : booking.preferredAt;
    if (!preferredIso) {
      setError("اختر تاريخًا ووقتًا صالحين.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`/api/bookings/${encodeURIComponent(booking.id)}`, {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          phone: phone.trim(),
          email: email.trim(),
          company: company.trim(),
          groupSize: totalGuests,
          guestBreakdown: guests,
          preferredAt: preferredIso,
          status,
          notes: notes.trim(),
          syncLinkedInvoices,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        booking?: BookingRecord;
        syncedInvoiceCount?: number;
        error?: string;
      };
      if (!res.ok || !data.booking) {
        setError(data.error || "تعذر حفظ التعديلات. حاول مرة أخرى.");
        return;
      }
      onSaved(data.booking, Number(data.syncedInvoiceCount || 0));
      onClose();
    } catch {
      setError("انقطع الاتصال أثناء حفظ التعديلات.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-h-[92dvh] overflow-y-auto rounded-t-3xl border border-white/10 bg-[#14151b] shadow-2xl sm:max-w-2xl sm:rounded-2xl"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/10 bg-[#14151b]/95 px-5 py-4 backdrop-blur">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#cba135]/15 text-[#d4b458]">
              <Pencil size={17} />
            </span>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-black text-white sm:text-base">
                تعديل بيانات الحجز
              </h3>
              <p className="font-mono text-[11px] text-[#d4b458]" dir="ltr">
                {booking.id}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/5 text-white/60 hover:bg-white/10 hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-5">
          {error ? (
            <p className="rounded-xl border border-red-400/25 bg-red-400/10 p-3 text-xs text-red-200">
              {error}
            </p>
          ) : null}

          {/* Highlighted Guest Count Block */}
          <div className="rounded-2xl border border-[#cba135]/30 bg-[#cba135]/[0.06] p-4">
            <div className="mb-3 flex items-center gap-2 text-[#e5c979]">
              <Users size={16} />
              <span className="text-xs font-black">عدد الضيوف والأشخاص</span>
            </div>
            <GuestFields
              value={guests}
              onChange={setGuests}
              inputClassName={inputClass}
              labelClassName={labelClass}
            />
            <label className="mt-3 flex cursor-pointer items-start gap-2.5 rounded-xl border border-white/10 bg-black/25 px-3 py-2.5 text-xs text-white/75">
              <input
                type="checkbox"
                checked={syncLinkedInvoices}
                onChange={(e) => setSyncLinkedInvoices(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#cba135]"
              />
              <span>
                مزامنة عدد الضيوف وبيانات العميل تلقائيًا في{" "}
                <strong className="text-[#e5c979]">عروض الأسعار (المسودة / المعتمدة)</strong>{" "}
                المرتبطة بهذا العميل
              </span>
            </label>
          </div>

          {/* Customer & Event Fields */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className={labelClass}>اسم العميل *</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className={inputClass}
                placeholder="اسم العميل الكامل"
              />
            </div>

            <div>
              <label className={labelClass}>رقم الجوال / الواتساب</label>
              <input
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="05xxxxxxxx"
                dir="ltr"
                className={`${inputClass} text-right font-mono`}
              />
            </div>

            <div>
              <label className={labelClass}>الجهة / الشركة / المناسبة</label>
              <input
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                className={inputClass}
                placeholder="اسم الشركة أو نوع المناسبة"
              />
            </div>

            <div>
              <label className={labelClass}>البريد الإلكتروني</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@email.com"
                dir="ltr"
                className={`${inputClass} text-right`}
              />
            </div>

            <div className="sm:col-span-2">
              <label className={labelClass}>موعد المناسبة (التاريخ والوقت)</label>
              <DateTimeField
                value={preferredLocal}
                onChange={setPreferredLocal}
                required
              />
            </div>

            <div>
              <label className={labelClass}>حالة الحجز</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as BookingStatus)}
                className={`${inputClass} bg-[#14151b] [color-scheme:dark]`}
              >
                {(Object.keys(BOOKING_STATUS_LABELS) as BookingStatus[]).map((key) => (
                  <option key={key} value={key} className="bg-[#14151b] text-white">
                    {BOOKING_STATUS_LABELS[key]}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className={labelClass}>ملاحظات وطلبات خاصة</label>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className={`${inputClass} resize-y`}
                placeholder="أي تفاصيل أو تعديلات إضافية..."
              />
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/10 pt-4">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="rounded-xl border border-white/15 px-4 py-2.5 text-xs font-bold text-white/70 hover:bg-white/5 disabled:opacity-40"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#cba135] px-5 py-2.5 text-xs font-black text-black hover:bg-[#d4b458] disabled:opacity-50"
            >
              {saving ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
              {saving ? "جارٍ الحفظ..." : "حفظ التعديلات"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
