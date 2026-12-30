"use client";

import React, { useEffect, useState } from "react";
import QRCode from "qrcode";
import { CalendarPlus, Check, Download, Loader2, MessageCircle } from "lucide-react";
import { isBookingQrActive } from "@/lib/bookings-types";
import type { EventRegistrationRecord } from "@/lib/events-types";
import { useL } from "../kit";

/** The issued ticket on event pages that carry their own ad artwork; same look as the WhatsApp picture. */
export default function NightTicket({
  reg, title, date, qrPayload, waUrl, onSave, onCalendar, onAgain,
}: {
  reg: EventRegistrationRecord;
  title: string;
  date: string;
  qrPayload: string;
  waUrl: string;
  onSave: () => Promise<void>;
  onCalendar: () => void;
  onAgain: () => void;
}) {
  const { L, n } = useL();
  const [qr, setQr] = useState("");
  const [saving, setSaving] = useState(false);
  const active = isBookingQrActive(reg.status);
  const paid = reg.payment?.status === "paid";

  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(qrPayload, { width: 520, margin: 1, color: { dark: "#0b1236", light: "#ffffff" } })
      .then((url) => alive && setQr(url))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [qrPayload]);

  const rows: [string, React.ReactNode][] = [
    [L("الاسم", "Name"), reg.name],
    ...(reg.ticketLabel ? [[L("التذاكر", "Tickets"), reg.ticketLabel] as [string, string]] : []),
    [L("عدد الأشخاص", "Guests"), n(reg.groupSize)],
    [L("الموعد", "Date"), date],
    ...(reg.totalPrice ? [[paid ? L("المدفوع", "Paid") : L("الإجمالي", "Total"), L(`${n(reg.totalPrice)} ريال`, `SAR ${reg.totalPrice}`)] as [string, string]] : []),
  ];

  return (
    <div className="ev-ticket nt">
      <div className="nt-body">
        <p className={`nt-state ${active ? "" : "is-off"}`} role="status">
          {active ? <Check size={18} strokeWidth={3} /> : null}
          {active ? (paid ? L("تم الدفع وتأكد حجزك", "Paid and confirmed") : L("تأكد حجزك", "Your booking is confirmed")) : L("هذا الحجز غير مفعّل. تواصل معنا على الواتساب.", "This booking is not active. Message us on WhatsApp.")}
        </p>
        <h2>{title}</h2>
        {active ? <p className="nt-note">{L("تصلك التذكرة أيضًا على الواتساب", "We also send the ticket on WhatsApp to")} <bdi dir="ltr">{reg.phone}</bdi></p> : null}
        <dl>
          {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
        <div className="nt-actions">
          {active ? (
            <button
              type="button"
              className="is-main"
              disabled={saving}
              onClick={async () => {
                setSaving(true);
                await onSave().catch(() => undefined);
                setSaving(false);
              }}
            >
              {saving ? <Loader2 size={18} className="animate-spin" /> : <Download size={18} />} {saving ? L("نجهّز الصورة...", "Preparing...") : L("احفظ التذكرة", "Save the ticket")}
            </button>
          ) : null}
          {active ? <button type="button" onClick={onCalendar}><CalendarPlus size={18} /> {L("أضفها للتقويم", "Add to calendar")}</button> : null}
          <a href={waUrl} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} /> {L("راسلنا على الواتساب", "Message us on WhatsApp")}</a>
        </div>
        <button type="button" className="nt-again" onClick={onAgain}>{L("احجز تذكرة أخرى", "Book another ticket")}</button>
      </div>
      <div className="nt-stub">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo-white.png" alt="ALGHDEER camp" className="nt-logo" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {active && qr ? <img src={qr} alt={`QR ${reg.id}`} className="nt-qr" /> : null}
        <b dir="ltr">{reg.id}</b>
        {active ? <p>{L("اعرض الرمز عند البوابة للدخول", "Show this code at the gate")}</p> : null}
      </div>
    </div>
  );
}
