"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CreditCard, Loader2, MessageCircle, ShieldCheck } from "lucide-react";
import type { EventRegistrationRecord } from "@/lib/events-types";
import { WA } from "../Top";
import { useL } from "../kit";
import { PolicyNote } from "../PolicyLinks";
import CardForm from "./CardForm";
import { requestPayment, requestStatus, type PayStart } from "./pay-client";

const CHECK_EVERY_MS = 3000;
const CHECKS = 15;

/** An unpaid request: pays it, or waits for the gateway's answer after the guest comes back. */
export default function PayRequest({
  reg, token, title, date, returned, start, onChange, onAgain,
}: {
  reg: EventRegistrationRecord;
  token: string;
  title: string;
  date: string;
  /** Came back from the payment page saying it was done; the server has not confirmed that yet. */
  returned: boolean;
  /** The payment opened a moment ago, so the card form shows at once. */
  start: PayStart | null;
  onChange: (reg: EventRegistrationRecord) => void;
  onAgain: () => void;
}) {
  const { ar, L, n } = useL();
  const [checks, setChecks] = useState(returned ? CHECKS : 0);
  const [late, setLate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [opened, setOpened] = useState<PayStart | null>(returned ? null : start);
  const { id, eventSlug } = reg;
  const declined = reg.payment?.status === "open" && Boolean(reg.payment.message);

  const check = useCallback(async () => {
    try {
      const data = await requestStatus(eventSlug, id, token);
      if (data.registration) onChange(data.registration);
      return data.registration;
    } catch {
      return undefined;
    }
  }, [eventSlug, id, token, onChange]);

  useEffect(() => {
    if (checks <= 0) return;
    let alive = true;
    const timer = window.setTimeout(async () => {
      const now = await check();
      if (!alive || now?.payment?.status === "paid") return;
      if (now?.payment?.message) return setChecks(0);
      if (checks === 1) setLate(true);
      setChecks(checks - 1);
    }, checks === CHECKS ? 0 : CHECK_EVERY_MS);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [checks, check]);

  // Back from the payment page with the browser's own button, or from the bank app: look again.
  useEffect(() => {
    const again = () => {
      if (document.visibilityState !== "visible") return;
      setBusy(false);
      void check();
    };
    window.addEventListener("pageshow", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.removeEventListener("pageshow", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, [check]);

  async function pay() {
    setBusy(true);
    setError("");
    try {
      const data = await requestPayment(eventSlug, id, token, ar ? "ar" : "en");
      if (data.registration) onChange(data.registration);
      if (data.url && data.form) {
        setOpened(data);
        return setBusy(false);
      }
      if (data.url) return window.location.assign(data.url);
      if (!data.registration) setError((ar && data.error) || L("تعذر فتح صفحة الدفع. حاول مرة ثانية.", "We could not open the payment page. Please try again."));
    } catch {
      setError(L("انقطع الاتصال. حاول مرة ثانية.", "Connection lost. Please try again."));
    }
    setBusy(false);
  }

  const total = L(`${n(reg.totalPrice ?? 0)} ريال`, `SAR ${reg.totalPrice ?? 0}`);
  const help = `${WA}?text=${encodeURIComponent(`مرحباً مخيم الغدير\nأحتاج مساعدة في الدفع لفعالية: ${title}\nرقم الطلب: ${id}`)}`;

  if (checks > 0) {
    return (
      <div className="ev-received" role="status">
        <Loader2 size={44} className="ev-pay-wait animate-spin" />
        <h2 className="v2-title-sm">{L("نتأكد من الدفع", "Checking your payment")}</h2>
        <p className="v2-body">{L("لحظات وتظهر تذكرتك هنا. لا تدفع مرة ثانية.", "Your ticket will appear here in a moment. Please do not pay again.")}</p>
      </div>
    );
  }

  if (opened?.form && opened.url && !late) {
    return (
      <div className="ev-checkout">
        <h2 className="v2-title-sm">{L("ادفع لتأكيد حجزك", "Pay to confirm your booking")}</h2>
        <div className="ev-checkout-sum">
          <div>
            <b>{title}</b>
            <span>{reg.ticketLabel || L(`${n(reg.groupSize)} أشخاص`, `${reg.groupSize} guests`)}</span>
            <span dir="ltr">{id}</span>
          </div>
          <strong>{total}</strong>
        </div>
        <CardForm config={opened.form} payUrl={opened.url} onFailed={() => void check()} />
        <SecureNote />
        <PolicyNote className="mt-2" />
        <div className="ev-checkout-foot">
          <a href={help} target="_blank" rel="noopener noreferrer"><MessageCircle size={17} /> {L("مساعدة على الواتساب", "Help on WhatsApp")}</a>
          <button type="button" onClick={onAgain}>{L("غيّر التذاكر", "Change tickets")}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="ev-received">
      <span className="ev-received-ic"><CreditCard size={32} strokeWidth={2.4} /></span>
      <h2 className="v2-title-sm" role="status">
        {late ? L("لم يصلنا تأكيد الدفع بعد", "We have not received the payment yet") : declined ? L("لم تكتمل عملية الدفع", "The payment did not go through") : L("أكمل الدفع لتأكيد حجزك", "Pay to confirm your booking")}
      </h2>
      <p className="v2-body">
        {late
          ? L("إذا خُصم المبلغ من حسابك فلا تدفع مرة ثانية. اضغط «تحقق من الدفع» أو راسلنا على الواتساب.", "If the amount left your account, do not pay again. Press “Check the payment” or message us on WhatsApp.")
          : declined
            ? L("لم يوافق البنك على العملية. جرّب مرة ثانية أو استخدم بطاقة أخرى.", "The bank did not approve it. Try again or use another card.")
            : L("تتأكد تذكرتك بعد الدفع مباشرة وتصلك على الواتساب.", "Your ticket is confirmed as soon as you pay and is sent to you on WhatsApp.")}
      </p>

      {reg.isLead || late ? null : (
        <p className="v2-small mt-3">{L("إذا حوّلت المبلغ من قبل فلا تدفع مرة ثانية. راسلنا على الواتساب ونؤكد حجزك.", "If you already sent a bank transfer, do not pay again. Message us on WhatsApp and we will confirm your booking.")}</p>
      )}

      <dl className="ev-review">
        <div><dt>{L("رقم الطلب", "Request no.")}</dt><dd><span dir="ltr">{id}</span></dd></div>
        <div><dt>{L("الاسم", "Name")}</dt><dd>{reg.name}</dd></div>
        <div><dt>{L("الجوال", "Mobile")}</dt><dd><span dir="ltr">{reg.phone}</span></dd></div>
        {reg.ticketLabel ? <div><dt>{L("التذاكر", "Tickets")}</dt><dd>{reg.ticketLabel}</dd></div> : null}
        <div><dt>{L("الموعد", "Date")}</dt><dd>{date}</dd></div>
        <div className="ev-price"><dt>{L("الإجمالي", "Total")}</dt><dd>{total}</dd></div>
      </dl>

      {error ? <p role="alert" className="ev-error">{error}</p> : null}
      <div className="ev-actions">
        {late ? (
          <button type="button" onClick={() => { setLate(false); setChecks(CHECKS); }} className="v2-btn v2-btn-ember px-7 py-3.5 text-base">{L("تحقق من الدفع", "Check the payment")}</button>
        ) : (
          <button type="button" disabled={busy} onClick={() => void pay()} className="v2-btn v2-btn-ember px-7 py-3.5 text-base disabled:opacity-60">
            {busy ? <Loader2 size={18} className="animate-spin" /> : <CreditCard size={18} />}
            {busy ? L("نفتح صفحة الدفع...", "Opening the payment page...") : L(`ادفع ${total}`, `Pay ${total}`)}
          </button>
        )}
        <a href={help} target="_blank" rel="noopener noreferrer" className="v2-btn v2-btn-ghost px-6 py-3.5 text-base"><MessageCircle size={18} /> {L("مساعدة على الواتساب", "Help on WhatsApp")}</a>
      </div>
      <SecureNote />
      <PolicyNote className="mt-2" />
      <button type="button" onClick={onAgain} className="ev-pay-again">{L("ابدأ حجزًا جديدًا", "Start a new booking")}</button>
    </div>
  );
}

export function SecureNote() {
  const { L } = useL();
  return (
    <p className="v2-small ev-secure">
      <ShieldCheck size={17} />
      <span>{L("الدفع آمن عن طريق ميسر، ولا نحفظ بيانات بطاقتك.", "Secure payment through Moyasar. We never store your card details.")}</span>
    </p>
  );
}
