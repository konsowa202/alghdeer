"use client";

import React from "react";
import Link from "next/link";
import { Archive, Banknote, CheckCircle, FileText, RefreshCw } from "lucide-react";
import type { BookingRecord, BookingStatus } from "@/lib/bookings-types";
import { INVOICE_STATUS_LABELS, type InvoiceRecord } from "@/lib/invoices-types";
import { formatSar } from "@/lib/invoice-pricing";
import { formatWhen } from "./booking-shared";

export default function SearchExtrasBanner({
  query,
  matchedUnlinkedInvoices,
  matchedDrafts,
  busyId,
  onConvertInvoice,
  onRestoreDraft,
}: {
  query: string;
  matchedUnlinkedInvoices: InvoiceRecord[];
  matchedDrafts: BookingRecord[];
  busyId: string | null;
  onConvertInvoice: (invoice: InvoiceRecord, status: BookingStatus) => void;
  onRestoreDraft: (bookingId: string) => void;
}) {
  if (!query.trim()) return null;
  if (matchedUnlinkedInvoices.length === 0 && matchedDrafts.length === 0) return null;

  return (
    <div className="space-y-3" dir="rtl">
      {matchedUnlinkedInvoices.length > 0 ? (
        <div className="rounded-2xl border border-[#cba135]/35 bg-[#cba135]/[0.06] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[#e5c979]">
              <FileText size={16} />
              <h3 className="text-xs font-black sm:text-sm">
                عروض أسعار مطابقة لبحثك بدون سجل حجز بعد ({matchedUnlinkedInvoices.length})
              </h3>
            </div>
            <span className="text-[11px] text-white/50">
              اضغط لتحويل العميل إلى سجل حجز مباشر وتعيين حالته
            </span>
          </div>

          <div className="space-y-2">
            {matchedUnlinkedInvoices.map((inv) => {
              const isBusy = busyId === `inv:${inv.id}`;
              return (
                <div
                  key={inv.id}
                  className="flex flex-col gap-3 rounded-xl border border-white/10 bg-black/35 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-black text-white">{inv.customerName}</span>
                      {inv.company ? (
                        <span className="text-xs text-white/55">• {inv.company}</span>
                      ) : null}
                      <span
                        className="rounded-md bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-[#e5c979]"
                        dir="ltr"
                      >
                        {inv.invoiceNumber}
                      </span>
                      <span className="rounded-full border border-white/10 px-2 py-0.5 text-[10px] text-white/55">
                        {INVOICE_STATUS_LABELS[inv.status]}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-white/55">
                      {inv.customerPhone ? (
                        <span className="font-mono text-emerald-300" dir="ltr">
                          {inv.customerPhone}
                        </span>
                      ) : null}
                      <span>{inv.guestCount} شخص</span>
                      {inv.eventAt ? <span>{formatWhen(inv.eventAt)}</span> : null}
                      <span className="font-bold text-[#e5c979]">
                        {formatSar(inv.total)} ر.س
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onConvertInvoice(inv, "deposit")}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#cba135] px-3.5 py-2 text-xs font-black text-black hover:bg-[#d7b24c] disabled:opacity-40"
                    >
                      {isBusy ? (
                        <RefreshCw size={13} className="animate-spin" />
                      ) : (
                        <Banknote size={14} />
                      )}
                      تسجيل حجز: دفع الديبوزيت
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onConvertInvoice(inv, "confirmed")}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-500/15 px-3 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-40"
                    >
                      <CheckCircle size={13} />
                      حجز مؤكد
                    </button>
                    <Link
                      href={`/dashboard/invoices?invoice=${inv.id}`}
                      className="inline-flex items-center gap-1 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-bold text-white/75 hover:bg-white/10"
                    >
                      فتح العرض
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {matchedDrafts.length > 0 ? (
        <div className="rounded-2xl border border-amber-400/30 bg-amber-500/[0.06] p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-amber-200">
            <Archive size={15} />
            <h3 className="text-xs font-black">
              حجوزات مطابقة موجودة في المسودات المؤرشفة ({matchedDrafts.length})
            </h3>
          </div>
          <div className="space-y-2">
            {matchedDrafts.map((d) => {
              const isBusy = busyId === d.id;
              return (
                <div
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-bold text-white">{d.name}</span>
                    <span className="mr-2 font-mono text-white/50" dir="ltr">
                      {d.phone}
                    </span>
                    <span className="mr-2 text-white/45">
                      • {d.groupSize} شخص • {formatWhen(d.preferredAt)}
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => onRestoreDraft(d.id)}
                    className="rounded-lg border border-amber-400/35 bg-amber-500/15 px-3 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40"
                  >
                    استرجاع لقائمة الحجوزات
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
