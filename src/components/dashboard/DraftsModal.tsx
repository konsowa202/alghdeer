"use client";

import React, { useMemo, useState } from "react";
import {
  Archive,
  Download,
  MessageCircle,
  RotateCcw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { BOOKING_STATUS_LABELS, type BookingRecord } from "@/lib/bookings-types";
import { matchesNormalizedQuery } from "@/lib/search-normalize";
import {
  formatCreated,
  formatWhen,
  StatusBadge,
  waHref,
  type BookingsController,
} from "./booking-shared";

export default function DraftsModal({
  open,
  onClose,
  controller,
}: {
  open: boolean;
  onClose: () => void;
  controller: BookingsController;
}) {
  const [query, setQuery] = useState("");
  const drafts = controller.drafts;

  const filtered = useMemo(() => {
    const q = query.trim();
    if (!q) return drafts;
    return drafts.filter((r) =>
      matchesNormalizedQuery(
        q,
        [r.name, r.phone, r.email ?? "", r.company, r.notes, r.id, r.eventTitle ?? ""],
        [r.phone]
      )
    );
  }, [drafts, query]);

  if (!open) return null;

  function exportCsv() {
    const headers = [
      "رقم التذكرة",
      "الاسم",
      "الجوال",
      "الإيميل",
      "الجهة / الفعالية",
      "العدد",
      "الحالة",
      "الموعد",
      "تاريخ التسجيل",
      "ملاحظات",
    ];
    const esc = (v: string | number) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [
      headers.map(esc).join(","),
      ...filtered.map((r) =>
        [
          r.id,
          r.name,
          r.phone,
          r.email ?? "",
          r.eventTitle ? `فعالية: ${r.eventTitle}` : r.company,
          r.groupSize,
          BOOKING_STATUS_LABELS[r.status],
          formatWhen(r.preferredAt),
          formatCreated(r.createdAt),
          r.notes,
        ]
          .map(esc)
          .join(",")
      ),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "alghdeer-drafts.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-[#cba135]/30 bg-[#101218] text-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
              <Archive size={18} />
            </span>
            <div>
              <h2 className="text-base font-black text-white">
                المسودات المؤرشفة ({drafts.length})
              </h2>
              <p className="text-[11px] text-white/45">
                سجلات محفوظة خارج القائمة النشطة — يمكنك استرجاع أي سجل أو التواصل معه أو تصديره في أي وقت.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={exportCsv}
              disabled={filtered.length === 0}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-3 py-2 text-xs font-bold text-white/80 hover:bg-white/10 disabled:opacity-40"
            >
              <Download size={14} />
              تصدير Excel
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-white/50 hover:bg-white/10 hover:text-white"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Search */}
        <div className="border-b border-white/10 px-5 py-3">
          <div className="relative">
            <Search
              size={15}
              className="pointer-events-none absolute start-3.5 top-1/2 -translate-y-1/2 text-white/35"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="بحث في المسودات بالاسم أو الجوال أو الجهة أو الرقم…"
              className="w-full rounded-xl border border-white/10 bg-black/40 py-2.5 ps-10 pe-4 text-xs text-white placeholder:text-white/30 focus:border-[#cba135] focus:outline-none"
            />
          </div>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto p-5 space-y-2.5">
          {filtered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/10 bg-black/20 p-10 text-center text-xs text-white/45">
              {drafts.length === 0
                ? "لا توجد سجلات في المسودات حاليًا."
                : "لا توجد نتائج مطابقة للبحث."}
            </div>
          ) : (
            filtered.map((row: BookingRecord) => {
              const wa = waHref(row.phone);
              const busy = controller.busyId === row.id;
              return (
                <div
                  key={row.id}
                  className="rounded-xl border border-white/[0.08] bg-black/30 p-3.5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-white">{row.name}</span>
                      <span
                        dir="ltr"
                        className="rounded bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] font-bold text-[#e5c979]"
                      >
                        {row.id}
                      </span>
                      <StatusBadge status={row.status} />
                      {row.eventTitle ? (
                        <span className="rounded-full border border-purple-400/30 bg-purple-500/15 px-2 py-0.5 text-[10px] font-bold text-purple-200">
                          فعالية: {row.eventTitle}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-white/55">
                      {row.phone && row.phone !== "—" ? (
                        <span dir="ltr" className="font-mono">
                          {row.phone}
                        </span>
                      ) : null}
                      <span>{row.company}</span>
                      <span>• {row.groupSize} شخص</span>
                      <span>• سجل: {formatCreated(row.createdAt)}</span>
                    </div>
                    {row.notes ? (
                      <p className="text-[11px] text-amber-200/70 line-clamp-2">{row.notes}</p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {wa ? (
                      <a
                        href={wa}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/20"
                      >
                        <MessageCircle size={12} />
                        واتساب
                      </a>
                    ) : null}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void controller.setDraft(row.id, false)}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#cba135]/35 bg-[#cba135]/15 px-2.5 py-1.5 text-[11px] font-bold text-[#e5c979] hover:bg-[#cba135]/25 disabled:opacity-40"
                    >
                      <RotateCcw size={12} />
                      استرجاع للقائمة
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        if (window.confirm(`حذف سجل «${row.name}» نهائيًا؟`)) {
                          void controller.remove(row.id);
                        }
                      }}
                      title="حذف نهائي"
                      className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-white/45 hover:text-red-300 hover:border-red-400/35 disabled:opacity-40"
                    >
                      <Trash2 size={13} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
