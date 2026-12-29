"use client";

import React, { useRef, useState } from "react";
import { Check, Copy, Loader2, MessageCircle, Upload } from "lucide-react";
import { trackEventPurchase } from "@/lib/analytics";
import type { EventBank } from "@/lib/bank-account";
import type { EventRegistrationRecord } from "@/lib/events-types";
import { toWebJpeg } from "@/lib/web-image";
import { WA } from "../Top";
import { useL } from "../kit";

const MAX_PDF_BYTES = 3_000_000;

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // In-app browsers (Instagram, TikTok) often block the clipboard API.
    const box = document.createElement("textarea");
    box.value = text;
    box.readOnly = true;
    box.style.cssText = "position:fixed;top:0;opacity:0";
    document.body.appendChild(box);
    box.select();
    box.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    box.remove();
    return ok;
  }
}

/** Shown after a registration that staff still has to confirm; the ticket itself arrives on WhatsApp. */
export default function RequestReceived({
  reg, token, bank, title, date, onUploaded, onAgain,
}: {
  reg: EventRegistrationRecord;
  /** Proves this browser made the request; without it the receipt goes by WhatsApp only. */
  token: string;
  bank?: EventBank;
  title: string;
  date: string;
  onUploaded: (reg: EventRegistrationRecord) => void;
  onAgain: () => void;
}) {
  const { ar, L, n } = useL();
  const input = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState<"" | "ok" | "no">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pay = bank && reg.totalPrice ? bank : undefined;
  const sent = Boolean(reg.receipts?.length);
  const total = reg.totalPrice ? L(`${n(reg.totalPrice)} ريال`, `SAR ${reg.totalPrice}`) : L("مجاني", "Free");

  const rows: [string, React.ReactNode][] = [
    [L("رقم الطلب", "Request no."), <span key="id" dir="ltr">{reg.id}</span>],
    [L("الاسم", "Name"), reg.name],
    [L("الجوال", "Mobile"), <span key="p" dir="ltr">{reg.phone}</span>],
    ...(reg.ticketLabel ? [[L("التذاكر", "Tickets"), reg.ticketLabel] as [string, string]] : []),
    [L("عدد الأشخاص", "Guests"), n(reg.groupSize)],
    ...(reg.totalPrice !== undefined && !pay ? [[L("الإجمالي", "Total"), total] as [string, string]] : []),
    [L("الموعد", "Date"), date],
  ];

  const waLink = (receiptId?: string) => {
    const lines = pay
      ? [
          "مرحباً مخيم الغدير",
          `هذا إيصال تحويل حجزي في: ${title}`,
          `رقم الطلب: ${reg.id}`,
          `الاسم: ${reg.name}`,
          `المبلغ: ${reg.totalPrice} ريال`,
          ...(receiptId ? [`الإيصال في النظام (للفريق): ${window.location.origin}/api/events/receipts/${receiptId}`] : []),
        ]
      : ["مرحباً مخيم الغدير", `أرسلت طلب حجز في: ${title}`, `رقم الطلب: ${reg.id}`];
    return `${WA}?text=${encodeURIComponent(lines.join("\n"))}`;
  };

  async function upload(file?: File) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const pdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
      if (pdf && file.size > MAX_PDF_BYTES) {
        throw new Error(L("ملف PDF كبير. ارفع صورة للإيصال بدلًا منه.", "This PDF is too large. Upload a picture of the receipt instead."));
      }
      const body = pdf ? file : await toWebJpeg(file).catch(() => {
        throw new Error(L("تعذر فتح الصورة. جرّب صورة ثانية أو لقطة شاشة.", "We could not open this picture. Try another one or a screenshot."));
      });
      const res = await fetch(`/api/events/${encodeURIComponent(reg.eventSlug)}/register/receipt`, {
        method: "POST",
        headers: { "Content-Type": pdf ? "application/pdf" : "image/jpeg", "x-booking-id": reg.id, "x-booking-token": token },
        body,
      });
      const data = (await res.json().catch(() => ({}))) as { receipt?: { id: string; at: string }; error?: string };
      if (!res.ok || !data.receipt) {
        throw new Error((ar && data.error) || L("تعذر رفع الإيصال. حاول مرة ثانية، أو أرسله على الواتساب.", "The upload failed. Try again, or send it on WhatsApp."));
      }
      const receipt = data.receipt;
      if (!sent && reg.totalPrice) {
        trackEventPurchase({ id: reg.id, slug: reg.eventSlug, title: reg.eventTitle, guests: reg.groupSize }, reg.totalPrice);
      }
      onUploaded({ ...reg, receipts: [...(reg.receipts ?? []), receipt] });
      // Long enough to read that it was uploaded, then on to the chat.
      window.setTimeout(() => window.location.assign(waLink(receipt.id)), 1200);
    } catch (e) {
      setError(e instanceof TypeError ? L("انقطع الاتصال. حاول مرة ثانية.", "Connection lost. Please try again.") : (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ev-received">
      <span className="ev-received-ic"><Check size={34} strokeWidth={3} /></span>
      <h2 className="v2-title-sm" role="status">{L("تم استلام طلبك", "We received your request")}</h2>
      {pay ? null : <p className="v2-body">{L("سيتم التأكيد على الواتساب خلال 24 ساعة.", "We will confirm on WhatsApp within 24 hours.")}</p>}

      {pay ? (
        <section className="ev-pay" aria-label={L("بيانات التحويل", "Transfer details")}>
          <dl>
            <div className="ev-pay-total"><dt>{L("المبلغ", "Amount")}</dt><dd>{total}</dd></div>
            <div><dt>{L("اسم الحساب", "Account name")}</dt><dd>{ar ? pay.holderAr : pay.holderEn || pay.holderAr}</dd></div>
            <div><dt>{L("البنك", "Bank")}</dt><dd>{ar ? pay.bankAr : pay.bankEn || pay.bankAr}</dd></div>
          </dl>
          <div className="ev-iban">
            <code aria-label={`IBAN ${pay.iban}`}>{pay.iban.match(/.{1,4}/g)!.map((g, i) => <span key={i}>{g}</span>)}</code>
            <button
              type="button"
              className="v2-btn v2-btn-ember"
              onClick={async () => {
                setCopied((await copyText(pay.iban)) ? "ok" : "no");
                window.setTimeout(() => setCopied(""), 2500);
              }}
            >
              {copied === "ok" ? <Check size={17} strokeWidth={3} /> : <Copy size={17} />}
              <span aria-live="polite">{copied === "ok" ? L("تم النسخ", "Copied") : copied === "no" ? L("انسخه يدويًا", "Copy it by hand") : L("نسخ", "Copy")}</span>
            </button>
          </div>
          <p className="ev-pay-how">{L("حوّل المبلغ وأرسل صورة الإيصال على الواتساب عشان يتأكد حجزك", "Transfer the amount and send a picture of the receipt on WhatsApp to confirm your booking")}</p>
          {sent ? <p className="ev-pay-done" role="status"><Check size={19} strokeWidth={3} /> {L("وصلنا إيصالك. أكمل بإرساله على الواتساب.", "We have your receipt. Finish by sending it on WhatsApp.")}</p> : null}
          {error ? <p role="alert" className="ev-error">{error}</p> : null}
          <input
            ref={input}
            type="file"
            accept="image/*,application/pdf"
            aria-label={L("ارفع الإيصال", "Upload the receipt")}
            className="hidden"
            onChange={(e) => {
              void upload(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <div className="ev-actions">
            {sent || !token ? (
              <a href={typeof window === "undefined" ? WA : waLink(reg.receipts?.at(-1)?.id)} className="v2-btn v2-btn-ember px-6 py-3.5 text-base">
                <MessageCircle size={18} /> {L("أرسل الإيصال على الواتساب", "Send the receipt on WhatsApp")}
              </a>
            ) : null}
            {token ? (
              <button type="button" disabled={busy} onClick={() => input.current?.click()} className={`v2-btn ${sent ? "v2-btn-ghost" : "v2-btn-ember"} px-6 py-3.5 text-base disabled:opacity-60`}>
                {busy ? <Loader2 size={18} className="animate-spin" /> : <Upload size={18} />}
                {busy ? L("جاري الرفع...", "Uploading...") : sent ? L("ارفع إيصالًا آخر", "Upload another receipt") : L("ارفع الإيصال وأرسله واتساب", "Upload the receipt and send it on WhatsApp")}
              </button>
            ) : null}
          </div>
          {token ? <p className="v2-small">{L("بعد الرفع نفتح لك الواتساب. أرفق صورة الإيصال في المحادثة واضغط إرسال.", "After the upload we open WhatsApp for you. Attach the receipt in the chat and press send.")}</p> : null}
        </section>
      ) : null}

      <dl className="ev-review">
        {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      <div className="ev-actions">
        {pay ? null : (
          <a href={typeof window === "undefined" ? WA : waLink()} target="_blank" rel="noopener noreferrer" className="v2-btn v2-btn-ember px-7 py-3.5 text-base">
            <MessageCircle size={18} /> {L("تواصل معنا على الواتساب", "Message us on WhatsApp")}
          </a>
        )}
        <button type="button" onClick={onAgain} className="v2-btn v2-btn-ghost px-6 py-3.5 text-base">{L("طلب جديد", "New request")}</button>
      </div>
    </div>
  );
}
