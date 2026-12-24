"use client";

import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, Ticket } from "lucide-react";
import type { EventRegistrationRecord, PublicEventCampaign } from "@/lib/events-types";
import { useL } from "../kit";
import EventFields from "./EventFields";

type Quote = { id: string; token: string; guests: number; price: number };

/** Details, then ticket type, then the price: the price is only fetched once the details are saved. */
export default function TierRegister({
  event,
  onIssued,
}: {
  event: PublicEventCampaign;
  onIssued: (reg: EventRegistrationRecord) => void;
}) {
  const { ar, L, n } = useL();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [typeId, setTypeId] = useState("");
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

  const type = event.ticketTypes.find((t) => t.id === typeId);
  const typeLabel = type ? (ar ? type.labelAr : type.labelEn) : "";
  const guestsText = (g: number) =>
    g === 1 ? L("شخص واحد", "1 guest") : g === 2 ? L("شخصان", "2 guests") : L(`${n(g)} أشخاص`, `${g} guests`);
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
      if (!type) return setError(L("اختر نوع التذكرة أولًا.", "Choose a ticket type first."));
      const data = await post<{ quote?: Quote }>("register", {
        answers,
        ticketTypeId: typeId,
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
    const data = await post<{ registration?: EventRegistrationRecord }>("register/confirm", {
      id: quote.id,
      token: quote.token,
    });
    if (data?.registration) onIssued(data.registration);
  }

  const steps = [L("بياناتك", "Your details"), L("نوع التذكرة", "Ticket type"), L("السعر والتأكيد", "Price & confirm")];
  const titles = [
    L("سجّل بياناتك", "Your details"),
    L("اختر نوع التذكرة", "Choose your ticket"),
    L("راجع وأكّد حجزك", "Review and confirm"),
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
          <div className="ev-types" role="radiogroup" aria-label={titles[1]}>
            {event.ticketTypes.map((t) => (
              <label key={t.id} className={`ev-type ${typeId === t.id ? "is-on" : ""}`}>
                <input type="radio" name="ticket-type" value={t.id} checked={typeId === t.id} onChange={() => { setTypeId(t.id); setError(""); }} />
                <span className="ev-type-name">{ar ? t.labelAr : t.labelEn}</span>
                <span className="v2-small">{guestsText(t.guests)}</span>
              </label>
            ))}
          </div>
          <p className="v2-small mt-5">
            {L(
              "عند عرض السعر نحفظ بياناتك ليتابع معك فريق الغدير. لا يُحجز مقعدك إلا بعد تأكيدك.",
              "When we show the price we save your details so our team can follow up. No seat is booked until you confirm.",
            )}
          </p>
        </>
      ) : null}

      {step === 2 && quote ? (
        <>
          <dl className="ev-review">
            <div><dt>{L("الاسم", "Name")}</dt><dd>{answers.full_name || "—"}</dd></div>
            <div><dt>{L("نوع التذكرة", "Ticket")}</dt><dd>{typeLabel}، {guestsText(quote.guests)}</dd></div>
            <div className="ev-price">
              <dt>{L("السعر", "Price")}{note ? <small>{note}</small> : null}</dt>
              <dd>{quote.price > 0 ? L(`${n(quote.price)} ريال`, `SAR ${quote.price}`) : L("مجاني", "Free")}</dd>
            </div>
          </dl>
          {!event.autoConfirm ? (
            <p className="v2-small mt-5">
              {L("تصلك تذكرة مبدئية الآن، ويُفعَّل رمز الدخول بعد تأكيد إدارة المخيم.", "You get a provisional ticket now; the entry code activates once our team confirms it.")}
            </p>
          ) : null}
        </>
      ) : null}

      <div className="ev-actions">
        <button type="submit" disabled={busy} className="v2-btn v2-btn-ember h-13 px-8 py-3.5 text-base disabled:opacity-60">
          {step === 2 ? <Ticket size={18} /> : null}
          {busy
            ? L("لحظة...", "One moment...")
            : [L("التالي", "Next"), L("اعرض السعر", "Show the price"), L("أكّد الحجز", "Confirm booking")][step]}
          {step < 2 && !busy ? <Next size={18} /> : null}
        </button>
        {step > 0 ? (
          <button type="button" disabled={busy} onClick={() => go(step - 1)} className="v2-btn v2-btn-ghost h-13 px-6 py-3.5 text-base">
            {step === 2 ? L("غيّر نوع التذكرة", "Change ticket") : L("رجوع", "Back")}
          </button>
        ) : null}
      </div>
    </form>
  );
}
