"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, CreditCard, Minus, Plus, Ticket } from "lucide-react";
import { MAX_TICKETS_PER_TYPE, type EventTicketLine } from "@/lib/event-sections";
import type { EventRegistrationRecord, PublicEventCampaign } from "@/lib/events-types";
import { useL } from "../kit";
import { PolicyNote } from "../PolicyLinks";
import EventFields from "./EventFields";
import { SecureNote } from "./PayRequest";
import type { PayStart } from "./pay-client";

type Quote = { id: string; token: string; guests: number; price: number; lines: EventTicketLine[] };

/** Details, then how many tickets of each type, then the review. Unless staff show prices, the price is only fetched once the details are saved. */
export default function TierRegister({
  event,
  onIssued,
  onPaying,
}: {
  event: PublicEventCampaign;
  onIssued: (reg: EventRegistrationRecord, token: string) => void;
  /** The request is saved: the card form comes next, on this page when the server offers it. */
  onPaying: (reg: EventRegistrationRecord, token: string, start: PayStart) => void;
}) {
  const { ar, L, n } = useL();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [quote, setQuote] = useState<Quote | null>(null);
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);

  useEffect(() => {
    if (!moved.current) return;
    heading.current?.focus({ preventScroll: true });
    const top = heading.current?.getBoundingClientRect().top ?? 0;
    if (top < 80 || top > window.innerHeight * 0.6) {
      window.scrollTo({ top: window.scrollY + top - 170, behavior: "smooth" });
    }
  }, [step]);

  const go = (next: number) => {
    moved.current = true;
    setError("");
    setStep(next);
  };

  const tickets = event.ticketTypes.reduce((sum, t) => sum + (counts[t.id] ?? 0), 0);
  const guests = event.ticketTypes.reduce((sum, t) => sum + (counts[t.id] ?? 0) * t.guests, 0);
  const priced = event.ticketTypes.every((t) => t.price !== undefined);
  const total = event.ticketTypes.reduce((sum, t) => sum + (counts[t.id] ?? 0) * (t.price ?? 0), 0);
  const change = (id: string, by: number) => {
    setError("");
    setCounts((c) => ({ ...c, [id]: Math.max(0, Math.min(MAX_TICKETS_PER_TYPE, (c[id] ?? 0) + by)) }));
  };
  const money = (v: number) => (v > 0 ? L(`${n(v)} ريال`, `SAR ${v}`) : L("مجاني", "Free"));
  const guestsText = (g: number) =>
    g === 1 ? L("شخص واحد", "1 guest") : g === 2 ? L("شخصان", "2 guests") : L(`${n(g)} ${g > 10 ? "شخصًا" : "أشخاص"}`, `${g} guests`);
  const ticketsText = (c: number) =>
    c === 1 ? L("تذكرة واحدة", "1 ticket") : c === 2 ? L("تذكرتان", "2 tickets") : L(`${n(c)} ${c > 10 ? "تذكرة" : "تذاكر"}`, `${c} tickets`);
  const Next = ar ? ArrowLeft : ArrowRight;

  async function post<T>(path: string, body: unknown): Promise<T | null> {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/events/${encodeURIComponent(event.slug)}/${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as T & { error?: string };
      if (res.ok) return data;
      setError(data.error || L("تعذر الإرسال. حاول مرة أخرى.", "Could not send. Please try again."));
    } catch {
      setError(L("تعذر الاتصال. تحقق من الإنترنت وحاول مرة أخرى.", "Connection failed. Please retry."));
    } finally {
      setBusy(false);
    }
    return null;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (step === 0) return go(1);
    if (step === 1) {
      if (tickets === 0) return setError(L("أضف تذكرة واحدة على الأقل.", "Add at least one ticket."));
      const data = await post<{ quote?: Quote }>("register", {
        answers,
        tickets: counts,
        website,
        ...(quote ? { quoteId: quote.id, quoteToken: quote.token } : {}),
      });
      if (data?.quote) {
        setQuote(data.quote);
        go(2);
      }
      return;
    }
    if (!quote) return;
    if (paying) {
      const started = await post<PayStart>("register/pay", { id: quote.id, token: quote.token, lang: ar ? "ar" : "en" });
      if (!started?.registration) return;
      if (!started.url) return onIssued(started.registration, quote.token);
      onPaying(started.registration, quote.token, started);
      if (!started.form) window.location.assign(started.url);
      return;
    }
    const data = await post<{ registration?: EventRegistrationRecord }>("register/confirm", {
      id: quote.id,
      token: quote.token,
    });
    if (data?.registration) onIssued(data.registration, quote.token);
  }

  const paying = event.payOnline && (quote?.price ?? 0) > 0;
  const steps = [L("بياناتك", "Your details"), L("التذاكر", "Tickets"), event.payOnline ? L("الدفع", "Payment") : priced ? L("المراجعة", "Review") : L("السعر والتأكيد", "Price & confirm")];
  const titles = [
    L("سجّل بياناتك", "Your details"),
    L("اختر تذاكرك", "Choose your tickets"),
    L("راجع طلبك", "Review your request"),
  ];
  const note = ar ? event.priceNoteAr || event.priceNoteEn : event.priceNoteEn || event.priceNoteAr;

  return (
    <form onSubmit={submit} className="ev-form">
      <input type="text" name="website" value={website} onChange={(e) => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" className="hidden" />

      <ol className="ev-steps">
        {steps.map((s, i) => (
          <li key={s} className={i === step ? "is-on" : i < step ? "is-done" : ""} aria-current={i === step ? "step" : undefined}>
            <span className="ev-step-n">{i < step ? <Check size={15} strokeWidth={3} /> : n(i + 1)}</span>
            <span>{s}</span>
          </li>
        ))}
      </ol>

      <h3 ref={heading} tabIndex={-1} className="v2-title-sm outline-none">{titles[step]}</h3>

      {error ? <p role="alert" className="ev-error">{error}</p> : null}

      {step === 0 ? (
        <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2">
          <EventFields fields={event.fields.filter((f) => f.enabled)} answers={answers} setAnswers={setAnswers} />
        </div>
      ) : null}

      {step === 1 ? (
        <>
          <ul className="ev-types">
            {event.ticketTypes.map((t) => {
              const count = counts[t.id] ?? 0;
              const label = ar ? t.labelAr : t.labelEn;
              return (
                <li key={t.id} className={`ev-type ${count > 0 ? "is-on" : ""}`}>
                  <span>
                    <span className="ev-type-name">{label}</span>
                    <span className="v2-small">{t.price !== undefined ? <b>{money(t.price)}</b> : null}{guestsText(t.guests)}</span>
                  </span>
                  <span className="ev-count" role="group" aria-label={label}>
                    <button type="button" onClick={() => change(t.id, -1)} disabled={count === 0} aria-label={L(`إنقاص تذاكر ${label}`, `Fewer ${label} tickets`)}><Minus size={18} strokeWidth={2.5} /></button>
                    <output aria-live="polite">{n(count)}</output>
                    <button type="button" onClick={() => change(t.id, 1)} disabled={count >= MAX_TICKETS_PER_TYPE} aria-label={L(`زيادة تذاكر ${label}`, `More ${label} tickets`)}><Plus size={18} strokeWidth={2.5} /></button>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="ev-sum" aria-live="polite">
            {tickets > 0 && priced ? <b>{money(total)}</b> : null}
            {tickets > 0 ? L(`${ticketsText(tickets)}، ${guestsText(guests)}`, `${ticketsText(tickets)}, ${guestsText(guests)}`) : L("ما اخترت تذاكر بعد", "No tickets yet")}
          </p>
          <p className="v2-small mt-5">
            {event.payOnline ? L(
              "عند المتابعة نحفظ بياناتك ليتواصل معك فريق الغدير. لا يُحجز مقعدك إلا بعد الدفع.",
              "When you continue we save your details so our team can follow up. No seat is booked until you pay.",
            ) : priced ? L(
              "عند المتابعة نحفظ بياناتك ليتواصل معك فريق الغدير. لا يُحجز مقعدك إلا بعد إرسال الطلب.",
              "When you continue we save your details so our team can follow up. No seat is booked until you send the request.",
            ) : L(
              "عند عرض السعر نحفظ بياناتك ليتابع معك فريق الغدير. لا يُحجز مقعدك إلا بعد إرسال الطلب.",
              "When we show the price we save your details so our team can follow up. No seat is booked until you send the request.",
            )}
          </p>
        </>
      ) : null}

      {step === 2 && quote ? (
        <>
          <dl className="ev-review">
            <div><dt>{L("الاسم", "Name")}</dt><dd>{answers.full_name || "—"}</dd></div>
            {quote.lines.map((l) => (
              <div key={l.id}><dt>{ar ? l.labelAr : l.labelEn} × {n(l.count)}</dt><dd>{money(l.price * l.count)}</dd></div>
            ))}
            <div><dt>{L("عدد الأشخاص", "Guests")}</dt><dd>{guestsText(quote.guests)}</dd></div>
            <div className="ev-price">
              <dt>{L("الإجمالي", "Total")}{note ? <small>{note}</small> : null}</dt>
              <dd>{money(quote.price)}</dd>
            </div>
          </dl>
          {paying ? (
            <>
              <p className="v2-body" style={{ marginTop: "1.25rem" }}>{L("تتأكد تذكرتك بعد الدفع مباشرة وتصلك على الواتساب.", "Your ticket is confirmed as soon as you pay and is sent to you on WhatsApp.")}</p>
              <SecureNote />
            </>
          ) : !event.autoConfirm ? (
            <p className="v2-small mt-5">
              {L("بعد إرسال الطلب نؤكد لك على الواتساب خلال 24 ساعة.", "Once you send the request we confirm on WhatsApp within 24 hours.")}
            </p>
          ) : null}
          <PolicyNote className="mt-2" />
        </>
      ) : null}

      <div className="ev-actions">
        <button type="submit" disabled={busy} className="v2-btn v2-btn-ember h-13 px-8 py-3.5 text-base disabled:opacity-60">
          {step === 2 ? (paying ? <CreditCard size={18} /> : <Ticket size={18} />) : null}
          {busy
            ? L("لحظة...", "One moment...")
            : [L("التالي", "Next"), priced ? L("التالي", "Next") : L("اعرض السعر", "Show the price"), paying && quote ? L(`ادفع ${money(quote.price)}`, `Pay ${money(quote.price)}`) : L("أرسل الطلب", "Send request")][step]}
          {step < 2 && !busy ? <Next size={18} /> : null}
        </button>
        {step > 0 ? (
          <button type="button" disabled={busy} onClick={() => go(step - 1)} className="v2-btn v2-btn-ghost h-13 px-6 py-3.5 text-base">
            {step === 2 ? L("غيّر التذاكر", "Change tickets") : L("رجوع", "Back")}
          </button>
        ) : null}
      </div>
    </form>
  );
}
