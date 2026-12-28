"use client";

import React from "react";
import { Check, MessageCircle } from "lucide-react";
import type { EventRegistrationRecord } from "@/lib/events-types";
import { WA } from "../Top";
import { useL } from "../kit";

/** Shown after a registration that staff still has to confirm; the ticket itself arrives on WhatsApp. */
export default function RequestReceived({ reg, title, date, onAgain }: { reg: EventRegistrationRecord; title: string; date: string; onAgain: () => void }) {
  const { L, n } = useL();
  const rows: [string, React.ReactNode][] = [
    [L("رقم الطلب", "Request no."), <span key="id" dir="ltr">{reg.id}</span>],
    [L("الاسم", "Name"), reg.name],
    [L("الجوال", "Mobile"), <span key="p" dir="ltr">{reg.phone}</span>],
    ...(reg.ticketLabel ? [[L("التذاكر", "Tickets"), reg.ticketLabel] as [string, string]] : []),
    [L("عدد الأشخاص", "Guests"), n(reg.groupSize)],
    ...(reg.totalPrice !== undefined
      ? [[L("الإجمالي", "Total"), reg.totalPrice > 0 ? L(`${n(reg.totalPrice)} ريال`, `SAR ${reg.totalPrice}`) : L("مجاني", "Free")] as [string, string]]
      : []),
    [L("الموعد", "Date"), date],
  ];
  const message = `مرحباً مخيم الغدير\nأرسلت طلب حجز في: ${title}\nرقم الطلب: ${reg.id}`;
  return (
    <div className="ev-received" role="status">
      <span className="ev-received-ic"><Check size={34} strokeWidth={3} /></span>
      <h2 className="v2-title-sm">{L("تم استلام طلبك", "We received your request")}</h2>
      <p className="v2-body">{L("سيتم التأكيد على الواتساب خلال 24 ساعة.", "We will confirm on WhatsApp within 24 hours.")}</p>
      <dl className="ev-review">
        {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      <div className="ev-actions">
        <a href={`${WA}?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer" className="v2-btn v2-btn-ember px-7 py-3.5 text-base">
          <MessageCircle size={18} /> {L("تواصل معنا على الواتساب", "Message us on WhatsApp")}
        </a>
        <button type="button" onClick={onAgain} className="v2-btn v2-btn-ghost px-6 py-3.5 text-base">{L("طلب جديد", "New request")}</button>
      </div>
    </div>
  );
}
