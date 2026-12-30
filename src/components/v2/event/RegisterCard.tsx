"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import QRCode from "qrcode";
import {
  Calendar,
  CheckCircle2,
  Download,
  MessageCircle,
  Minus,
  Plus,
  QrCode,
  RotateCcw,
  Star,
  Tag,
  Ticket,
  UsersRound,
  X,
} from "lucide-react";
import { downloadIcsFile, type TicketDetails } from "@/lib/calendar-wallet";
import { downloadTicketImage } from "@/lib/ticket-canvas";
import { buildTicketQrPayload } from "@/lib/ticket-qr";
import { trackContactClick, trackEventPurchase, trackEventRegistration } from "@/lib/analytics";
import type { EventRegistrationRecord, PublicEventCampaign } from "@/lib/events-types";
import { Band, useL } from "../kit";
import { PolicyNote } from "../PolicyLinks";
import { WA } from "../Top";
import EventFields from "./EventFields";
import TierRegister from "./TierRegister";
import RequestReceived from "./RequestReceived";
import NightTicket from "./NightTicket";
import PayRequest from "./PayRequest";
import { requestPayment, requestStatus, type PayStart } from "./pay-client";

export function formatEventDate(iso: string, ar: boolean): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(ar ? "ar-SA-u-ca-gregory" : "en-US", {
    timeZone: "Asia/Riyadh",
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

/** Registration form that turns into the issued ticket. Shared by the simple page and the landing page. */
export default function RegisterCard({ event }: { event: PublicEventCampaign }) {
  const { ar, L, n } = useL();
  const cardRef = useRef<HTMLDivElement>(null);
  const enabledFields = useMemo(
    () => event.fields.filter((f) => f.enabled),
    [event.fields]
  );

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [groupSize, setGroupSize] = useState<number>(
    event.mode === "group" ? Math.max(1, event.minGroupSize || 2) : 1
  );
  const [honeypot, setHoneypot] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [issuedReg, setIssuedReg] = useState<EventRegistrationRecord | null>(null);
  const [quoteToken, setQuoteToken] = useState("");
  const [returned, setReturned] = useState(false);
  const [payStart, setPayStart] = useState<PayStart | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState("");
  const [downloadingPng, setDownloadingPng] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);

  const formattedDate = useMemo(() => formatEventDate(event.eventDate, ar), [event.eventDate, ar]);
  const eventTitle = ar ? event.titleAr : event.titleEn || event.titleAr;

  const ticketDetails: TicketDetails | null = useMemo(() => {
    if (!issuedReg) return null;
    return {
      id: issuedReg.id,
      name: issuedReg.name,
      phone: issuedReg.phone,
      email: issuedReg.email,
      company: eventTitle,
      groupSize: issuedReg.groupSize,
      preferredAt: formattedDate,
      rawDate: issuedReg.eventDate,
      notes: issuedReg.notes,
      status: issuedReg.status,
    };
  }, [issuedReg, eventTitle, formattedDate]);

  useEffect(() => {
    let alive = true;
    if (!ticketDetails) {
      setQrDataUrl("");
      return;
    }
    QRCode.toDataURL(
      buildTicketQrPayload({
        id: ticketDetails.id,
        name: ticketDetails.name,
        preferredAt: ticketDetails.preferredAt,
      }),
      {
        width: 340,
        margin: 1,
        color: { dark: "#1F1812", light: "#FBF5E6" },
      }
    )
      .then((url) => {
        if (alive) setQrDataUrl(url);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [ticketDetails]);

  // Guests leave for their bank app and come back: the page may have reloaded, so the request is kept on this device.
  const storeKey = `ev-request:${event.slug}`;
  /** Moyasar's answer, as recorded by the server. Reports a purchase once, however often the page is opened. */
  const settled = useCallback((reg: EventRegistrationRecord) => {
    setIssuedReg(reg);
    if (reg.payment?.status !== "paid") return;
    setReturned(false);
    try {
      // The ticket stays on this device, so a reload does not lose what was paid for.
      const kept = JSON.parse(localStorage.getItem(storeKey) ?? "null") as { reg?: { id: string }; token?: string } | null;
      localStorage.setItem(storeKey, JSON.stringify({ reg, token: kept?.reg?.id === reg.id ? kept.token : "" }));
      const seen = `ev-paid:${reg.id}`;
      if (localStorage.getItem(seen)) return;
      localStorage.setItem(seen, "1");
    } catch {
      // Private browsing: a repeat carries the same event id, so the ad platforms drop it.
    }
    trackEventPurchase({ id: reg.id, slug: event.slug, title: event.titleAr, guests: reg.groupSize }, reg.payment.amount);
  }, [storeKey, event.slug, event.titleAr]);

  // Back from the payment page. The address only says the guest returned; the server says whether they paid.
  useEffect(() => {
    if (!event.payOnline) return;
    const url = new URL(window.location.href);
    const how = url.searchParams.get("payment");
    let kept: { reg?: EventRegistrationRecord; token?: string } | null = null;
    try {
      kept = JSON.parse(localStorage.getItem(storeKey) ?? "null");
    } catch {
      // The cookie below still identifies the request.
    }
    if (!how && !kept?.reg?.id) return;
    if (how) {
      url.searchParams.delete("payment");
      window.history.replaceState(window.history.state, "", url);
      setReturned(how === "done");
    }
    // The cookie names the request that just came back; the copy on this device may be an older one.
    void (async () => {
      const fromCookie = how ? await requestStatus(event.slug) : null;
      const data = fromCookie?.registration ? fromCookie : await requestStatus(event.slug, kept?.reg?.id, kept?.token);
      if (data.registration) {
        setQuoteToken(data.registration.id === kept?.reg?.id ? kept?.token ?? "" : "");
        settled(data.registration);
        if (how) requestAnimationFrame(toCard);
      } else if (data.code === 404 && kept?.reg?.isLead) {
        // Staff deleted it, or its key expired: start clean rather than offer a payment that cannot work.
        keep(null);
      }
    })().catch(() => undefined);
    // Runs once per page load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event.payOnline, event.slug, storeKey]);

  useEffect(() => {
    try {
      const kept = JSON.parse(localStorage.getItem(storeKey) ?? "null") as { reg?: EventRegistrationRecord; token?: string } | null;
      if (!kept?.reg?.id || Date.parse(event.eventDate) + 86400000 < Date.now()) return;
      setIssuedReg(kept.reg);
      setQuoteToken(kept.token ?? "");
    } catch {
      // Private browsing or damaged data: start with an empty form.
    }
  }, [storeKey, event.eventDate]);
  function keep(reg: EventRegistrationRecord | null, token = "") {
    setIssuedReg(reg);
    setQuoteToken(token);
    try {
      if (reg?.status === "pending") localStorage.setItem(storeKey, JSON.stringify({ reg, token }));
      else localStorage.removeItem(storeKey);
    } catch {
      // Nothing is lost on this screen; it only will not survive a reload.
    }
  }

  function toCard() {
    const top = (cardRef.current?.getBoundingClientRect().top ?? 0) + window.scrollY - 90;
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  }

  function showTicket(reg: EventRegistrationRecord, token = "") {
    keep(reg, token);
    trackEventRegistration({ id: reg.id, slug: event.slug, title: event.titleAr, guests: reg.groupSize });
    requestAnimationFrame(toCard);
  }

  function startPaying(reg: EventRegistrationRecord, token: string, start: PayStart) {
    setPayStart(start);
    showTicket(reg, token);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch(`/api/events/${encodeURIComponent(event.slug)}/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          answers,
          groupSize: event.mode === "group" ? groupSize : 1,
          website: honeypot,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        registration?: EventRegistrationRecord;
        quote?: { id: string; token: string };
      };
      if (res.ok && body.quote) {
        const started = await requestPayment(event.slug, body.quote.id, body.quote.token, ar ? "ar" : "en");
        if (started.registration && started.url) {
          startPaying(started.registration, body.quote.token, started);
          if (!started.form) window.location.assign(started.url);
          return;
        }
        body.registration = started.registration;
        body.error = started.error;
      }
      if (!res.ok || !body.registration) {
        setError(body.error || L("تعذر إتمام التسجيل. حاول مرة أخرى.", "Could not complete registration."));
        return;
      }
      showTicket(body.registration);
    } catch {
      setError(L("تعذر الاتصال بالخادم. تحقق من الإنترنت وحاول مرة أخرى.", "Connection failed. Please retry."));
    } finally {
      setSubmitting(false);
    }
  }

  /** The same picture that goes out on WhatsApp; false when the server cannot give it. */
  async function saveServerPicture(id: string): Promise<boolean> {
    try {
      const { image } = await requestStatus(event.slug, id, quoteToken);
      const res = image ? await fetch(image) : null;
      if (!res?.ok) return false;
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `alghdeer-${id}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
      return true;
    } catch {
      return false;
    }
  }

  async function handleSavePng() {
    if (!ticketDetails) return;
    setDownloadingPng(true);
    try {
      await downloadTicketImage(ticketDetails);
    } finally {
      setDownloadingPng(false);
    }
  }

  const waConfirmUrl = issuedReg
    ? `${WA}?text=${encodeURIComponent(
        `مرحباً مخيم الغدير 🏕️\nسجّلت في فعالية: ${eventTitle}\n• رقم التذكرة: ${issuedReg.id}\n• الاسم: ${issuedReg.name}\n• النوع: ${issuedReg.ticketLabel ? `${issuedReg.ticketLabel} (${issuedReg.groupSize === 1 ? "شخص واحد" : issuedReg.groupSize === 2 ? "شخصان" : `${issuedReg.groupSize} أشخاص`})` : issuedReg.mode === "individual" ? "تذكرة فردية (1 شخص)" : `تذكرة جماعية (${issuedReg.groupSize} أشخاص)`}${issuedReg.totalPrice !== undefined ? `\n• السعر: ${issuedReg.totalPrice > 0 ? `${issuedReg.totalPrice} ر.س` : "مجاني"}` : ""}\n• الموعد: ${formattedDate}`
      )}`
    : WA;

  const ticketType = issuedReg?.ticketLabel
    ? event.ticketTypes.find((t) => t.labelAr === issuedReg.ticketLabel)
    : undefined;
  const soldOut = event.spotsLeft !== null && event.spotsLeft <= 0;
  const closed = !event.isOpen || soldOut;

  return (
    <div ref={cardRef}>
            {issuedReg?.status === "pending" && event.payOnline && issuedReg.totalPrice && !issuedReg.receipts?.length ? (
              <div className="ev-card relative overflow-hidden rounded-[26px] border-[1.5px] border-[rgba(140,106,28,0.32)] bg-[#FBF5E6]/95 shadow-[0_24px_60px_rgba(40,25,10,0.14)]">
                <Band className="w-full" />
                <div className="p-6 sm:p-9 md:p-11">
                  <PayRequest key={`${issuedReg.id}:${returned}`} reg={issuedReg} token={quoteToken} title={eventTitle} date={formattedDate} returned={returned} start={payStart} onChange={settled} onAgain={() => { keep(null); setPayStart(null); setReturned(false); setAnswers({}); }} />
                </div>
                <Band className="w-full" />
              </div>
            ) : issuedReg?.status === "pending" ? (
              <div className="ev-card relative overflow-hidden rounded-[26px] border-[1.5px] border-[rgba(140,106,28,0.32)] bg-[#FBF5E6]/95 shadow-[0_24px_60px_rgba(40,25,10,0.14)]">
                <Band className="w-full" />
                <div className="p-6 sm:p-9 md:p-11">
                  <RequestReceived key={issuedReg.id} reg={issuedReg} token={quoteToken} bank={event.bank} title={eventTitle} date={formattedDate} onUploaded={(reg) => keep(reg, quoteToken)} onAgain={() => { keep(null); setAnswers({}); }} />
                </div>
                <Band className="w-full" />
              </div>
            ) : issuedReg && ticketDetails && event.sections.some((s) => s.layout === "posters") ? (
              <NightTicket
                reg={issuedReg}
                title={eventTitle}
                date={formattedDate}
                qrPayload={buildTicketQrPayload({ id: ticketDetails.id, name: ticketDetails.name, preferredAt: ticketDetails.preferredAt })}
                waUrl={waConfirmUrl}
                onSave={async () => {
                  if (!(await saveServerPicture(issuedReg.id))) await handleSavePng();
                }}
                onCalendar={() => downloadIcsFile(ticketDetails)}
                onAgain={() => { keep(null); setReturned(false); setAnswers({}); }}
              />
            ) : issuedReg && ticketDetails ? (
              <div className="ev-ticket relative overflow-hidden border-2 border-[#1F1812]/25 bg-[#F4EAD2] shadow-[0_30px_70px_rgba(40,25,10,0.2)]">
                {/* Decorative corner notches */}
                <span className="pointer-events-none absolute -top-3.5 -start-3.5 h-7 w-7 rounded-full bg-[#241B13]" />
                <span className="pointer-events-none absolute -top-3.5 -end-3.5 h-7 w-7 rounded-full bg-[#241B13]" />
                <span className="pointer-events-none absolute -bottom-3.5 -start-3.5 h-7 w-7 rounded-full bg-[#241B13]" />
                <span className="pointer-events-none absolute -bottom-3.5 -end-3.5 h-7 w-7 rounded-full bg-[#241B13]" />

                <div className="grid grid-cols-1 md:grid-cols-12">
                  {/* Main Vintage Ticket Body */}
                  <div className="md:col-span-8 p-5 sm:p-7 md:p-8">
                    <div className="border-2 border-[#1F1812]/25 bg-[#FBF5E6]/70 p-4 sm:p-6">
                      {/* Ticket Top Header */}
                      <div className="flex items-center justify-between gap-2 border-b-2 border-[#1F1812]/15 pb-3.5 mb-4">
                        <div className="flex items-center gap-1 text-[#B5382A]">
                          <Star size={13} className="fill-current" />
                          <Star size={15} className="fill-[#1F1812] text-[#1F1812]" />
                          <Star size={13} className="fill-current" />
                        </div>
                        <div className="text-center">
                          <span className={`block text-[10px] font-bold tracking-[0.2em] uppercase ${issuedReg.status === "confirmed" ? "text-[#5C4A36]" : "text-[#B5382A]"}`}>
                            {issuedReg.status === "confirmed"
                              ? (issuedReg.ticketLabel
                                  ? L("تذكرة مؤكدة • CONFIRMED PASS", "CONFIRMED PASS")
                                  : issuedReg.mode === "individual"
                                  ? L("تذكرة فردية مؤكدة • INDIVIDUAL PASS", "CONFIRMED INDIVIDUAL PASS")
                                  : L("تذكرة جماعية مؤكدة • GROUP PASS", "CONFIRMED GROUP PASS"))
                              : L("PENDING CONFIRMATION • تذكرة مبدئية بانتظار التأكيد", "PENDING CONFIRMATION • NOT YET ACTIVE")}
                          </span>
                          <h2 className="text-xl sm:text-2xl font-black text-[#1F1812] mt-0.5">
                            {issuedReg.status === "confirmed"
                              ? L("تم إصدار تذكرتك بنجاح", "Your Pass Is Issued")
                              : L("تم إصدار تذكرتك المبدئية", "Provisional Pass Issued")}
                          </h2>
                        </div>
                        <span
                          dir="ltr"
                          className="font-mono text-xs sm:text-sm font-black text-[#B5382A]"
                        >
                          № {issuedReg.id}
                        </span>
                      </div>

                      {/* Confirmation / Review Status Banner */}
                      <div
                        className={`mb-4 flex flex-wrap items-center justify-between gap-2 border-2 p-3 text-xs ${
                          issuedReg.status === "confirmed"
                            ? "border-emerald-700/35 bg-emerald-700/10 text-[#1F1812]"
                            : "border-[#B5382A]/45 bg-[#B5382A]/10 text-[#1F1812]"
                        }`}
                      >
                        <div className="flex items-start gap-2 font-bold">
                          <CheckCircle2
                            size={17}
                            className={
                              issuedReg.status === "confirmed"
                                ? "text-emerald-700 shrink-0 mt-0.5"
                                : "text-[#B5382A] shrink-0 mt-0.5"
                            }
                          />
                          <div>
                            <p className={issuedReg.status === "confirmed" ? "text-emerald-800 font-black" : "text-[#B5382A] font-black"}>
                              {issuedReg.status === "confirmed" && issuedReg.payment?.status === "paid"
                                ? L("تم الدفع وتأكد حجزك. تصلك التذكرة على الواتساب.", "Paid and confirmed. Your ticket is on its way on WhatsApp.")
                                : issuedReg.status === "confirmed"
                                ? L(
                                    "تذكرتك مؤكدة ورمز QR مفعّل مباشرة عند البوابة.",
                                    "Your pass is confirmed and QR is active at the gate."
                                  )
                                : L(
                                    "تنويه هام: هذه التذكرة لا تزال بحاجة لتأكيد إدارة المخيم.",
                                    "Important: This ticket still requires confirmation."
                                  )}
                            </p>
                            {issuedReg.status !== "confirmed" ? (
                              <p className="mt-0.5 font-semibold text-[#1F1812]/80">
                                {L(
                                  "تم حفظ تسجيلك بنجاح، ولن يُفعّل رمز QR للدخول إلا بعد مراجعة وتأكيد الإدارة.",
                                  "Your registration is saved; QR entry activates only after management confirmation."
                                )}
                              </p>
                            ) : null}
                          </div>
                        </div>
                        <span className="px-2.5 py-1 text-[10px] font-mono font-bold uppercase bg-[#B5382A] text-[#F4EAD2]">
                          {issuedReg.status === "confirmed"
                            ? L("مؤكد • CONFIRMED", "CONFIRMED")
                            : L("بانتظار التأكيد • PENDING", "PENDING CONFIRMATION")}
                        </span>
                      </div>

                      {/* Details Grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs mb-5">
                        <div className="border-b border-[#1F1812]/15 pb-1.5">
                          <span className="block text-[10px] font-bold text-[#5C4A36]">
                            {L("اسم الضيف:", "Guest Name:")}
                          </span>
                          <span className="text-sm font-black text-[#1F1812]">{issuedReg.name}</span>
                        </div>

                        <div className="border-b border-[#1F1812]/15 pb-1.5">
                          <span className="block text-[10px] font-bold text-[#5C4A36]">
                            {L("الفعالية:", "Event:")}
                          </span>
                          <span className="text-sm font-black text-[#1F1812]">{eventTitle}</span>
                        </div>

                        <div className="border-b border-[#1F1812]/15 pb-1.5">
                          <span className="block text-[10px] font-bold text-[#5C4A36]">
                            {L("نوع التذكرة والعدد:", "Pass Type & Guests:")}
                          </span>
                          <span className="text-sm font-black text-[#1F1812]">
                            {ticketType
                              ? `${ar ? ticketType.labelAr : ticketType.labelEn} • ${n(issuedReg.groupSize)}`
                              : issuedReg.mode === "individual"
                              ? L("تذكرة فردية — شخص واحد (1)", "Individual — 1 Guest")
                              : L(
                                  `تذكرة جماعية — ${n(issuedReg.groupSize)} أشخاص`,
                                  `Group — ${issuedReg.groupSize} Guests`
                                )}
                          </span>
                        </div>

                        <div className="border-b border-[#1F1812]/15 pb-1.5">
                          <span className="block text-[10px] font-bold text-[#5C4A36]">
                            {L("موعد الفعالية:", "Event Date:")}
                          </span>
                          <span className="text-sm font-bold text-[#1F1812]">{formattedDate}</span>
                        </div>

                        {issuedReg.totalPrice !== undefined ? (
                          <div className="sm:col-span-2 border-b border-[#1F1812]/15 pb-1.5 flex items-center justify-between gap-2">
                            <span className="text-[10px] font-bold text-[#5C4A36]">
                              {L("سعر التذكرة:", "Ticket Price:")}
                            </span>
                            <span className="text-sm font-black text-[#B5382A]">
                              {!issuedReg.totalPrice
                                ? L("دخول مجاني", "Free Entry")
                                : issuedReg.unitPrice && issuedReg.groupSize > 1
                                  ? L(
                                      `${n(issuedReg.totalPrice)} ر.س (${n(issuedReg.unitPrice)} × ${n(issuedReg.groupSize)})`,
                                      `SAR ${issuedReg.totalPrice} (${issuedReg.unitPrice} × ${issuedReg.groupSize})`
                                    )
                                  : L(`${n(issuedReg.totalPrice)} ر.س`, `SAR ${issuedReg.totalPrice}`)}
                            </span>
                          </div>
                        ) : null}
                      </div>

                      {/* Pass Download & Calendar Actions */}
                      <div className="pt-3 border-t border-[#1F1812]/15">
                        <span className="block text-[10px] font-bold uppercase tracking-[0.18em] text-[#5C4A36] mb-2.5">
                          {L("احتفظ بتذكرتك للدخول:", "Save your pass for entry:")}
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <button
                            type="button"
                            disabled={downloadingPng}
                            onClick={() => void handleSavePng()}
                            className="flex items-center justify-center gap-2 py-2.5 px-3 bg-[#1F1812] hover:bg-black text-[#F4EAD2] text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
                          >
                            <Download size={14} className="text-[#CBA135]" />
                            <span>
                              {downloadingPng
                                ? L("جاري الحفظ...", "Saving...")
                                : L("حفظ التذكرة (PNG)", "Save Image (PNG)")}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setWalletOpen(true)}
                            className="flex items-center justify-center gap-2 py-2.5 px-3 bg-[#FBF5E6] hover:bg-white text-[#1F1812] border border-[#1F1812]/25 text-xs font-bold transition-colors cursor-pointer"
                          >
                            <QrCode size={14} className="text-[#B5382A]" />
                            <span>{L("عرض QR كبير", "Large QR Pass")}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => downloadIcsFile(ticketDetails)}
                            className="flex items-center justify-center gap-2 py-2.5 px-3 bg-[#1F1812]/10 hover:bg-[#1F1812]/15 text-[#1F1812] text-xs font-bold transition-colors cursor-pointer"
                          >
                            <Calendar size={14} />
                            <span>{L("إضافة للتقويم", "Add to Calendar")}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Perforated Red/Ember Stub */}
                  <div className="md:col-span-4 relative bg-[#B5382A] text-[#F4EAD2] p-5 sm:p-7 flex flex-col justify-between border-t-2 md:border-t-0 md:border-s-2 border-dashed border-[#241B13]/45">
                    <div className="border-2 border-[#F4EAD2]/35 p-4 flex flex-col items-center justify-between h-full text-center gap-4">
                      <div>
                        <span className="text-[10px] tracking-[0.26em] uppercase font-bold text-[#F4EAD2]/80 block mb-1.5">
                          ADMIT EVENT PASS
                        </span>
                        <img
                          src="/logo-white.png"
                          alt="ALGHDEER camp"
                          className="h-5 w-auto mx-auto mb-2"
                        />
                        <p className="font-mono text-xs font-black text-amber-200">
                          № {issuedReg.id}
                        </p>
                        {issuedReg.status !== "confirmed" ? (
                          <span className="mt-1.5 inline-block rounded bg-black/30 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
                            {L("⏳ بانتظار تأكيد الإدارة", "⏳ Needs Confirmation")}
                          </span>
                        ) : null}
                      </div>

                      {qrDataUrl ? (
                        <div className="rounded-xl bg-[#FBF5E6] p-2.5 shadow-lg">
                          <img
                            src={qrDataUrl}
                            alt={`QR ${issuedReg.id}`}
                            className="h-36 w-36 object-contain"
                          />
                        </div>
                      ) : null}

                      <div className="w-full space-y-2">
                        <a
                          href={waConfirmUrl}
                          onClick={() => trackContactClick("whatsapp")}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full py-3 px-4 bg-[#25D366] hover:bg-[#1faa53] text-black font-black text-xs flex items-center justify-center gap-2 transition-colors shadow-lg"
                        >
                          <MessageCircle size={16} className="fill-black text-transparent shrink-0" />
                          <span>{issuedReg.payment?.status === "paid" ? L("تواصل معنا على الواتساب", "Message us on WhatsApp") : L("تأكيد عبر واتساب", "Confirm via WhatsApp")}</span>
                        </a>

                        <button
                          type="button"
                          onClick={() => {
                            keep(null);
                            setReturned(false);
                            setAnswers({});
                          }}
                          className="inline-flex items-center justify-center gap-1.5 w-full py-1.5 text-[11px] text-[#F4EAD2]/85 hover:text-white underline font-bold"
                        >
                          <RotateCcw size={12} />
                          <span>{L("تسجيل ضيف آخر", "Register another guest")}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* V2 DESERT PAPER REGISTRATION FORM CARD */
              <div className="ev-card relative overflow-hidden rounded-[26px] border-[1.5px] border-[rgba(140,106,28,0.32)] bg-[#FBF5E6]/95 shadow-[0_24px_60px_rgba(40,25,10,0.14)]">
                <Band className="w-full" />

                <div className="p-6 sm:p-9 md:p-11">
                  {closed ? (
                    <div className="py-10 text-center space-y-4">
                      <Ticket size={38} className="mx-auto text-[#B5382A]" />
                      <h2 className="v2-title-sm">
                        {soldOut
                          ? L("اكتمل عدد المقاعد لهذه الفعالية", "This event has reached full capacity")
                          : L("التسجيل مغلق حاليًا لهذه الفعالية", "Registration is currently closed")}
                      </h2>
                      <p className="v2-body max-w-md mx-auto">
                        {L(
                          "تواصل معنا عبر واتساب لمعرفة مواعيد فعالياتنا القادمة في مخيم الغدير.",
                          "Reach out on WhatsApp to hear about upcoming events at ALGHDEER Camp."
                        )}
                      </p>
                      <a
                        href={WA}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="v2-btn v2-btn-ember h-12 px-7 text-sm"
                      >
                        <MessageCircle size={17} />
                        {L("تواصل عبر واتساب", "Message on WhatsApp")}
                      </a>
                    </div>
                  ) : event.ticketTypes.length > 0 ? (
                    <TierRegister event={event} onIssued={showTicket} onPaying={startPaying} />
                  ) : (
                    <form onSubmit={handleSubmit} className="space-y-6">
                      {/* Hidden Honeypot */}
                      <input
                        type="text"
                        name="website"
                        value={honeypot}
                        onChange={(e) => setHoneypot(e.target.value)}
                        tabIndex={-1}
                        autoComplete="off"
                        className="hidden"
                      />

                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(140,106,28,0.2)] pb-4">
                        <div>
                          <h2 className="v2-title-sm">
                            {L("بيانات التذكرة والتسجيل", "Registration Details")}
                          </h2>
                          <p className="v2-small mt-1">
                            {L(
                              "أدخل بياناتك بدقة لتصدر تذكرتك الرقمية فور الإرسال.",
                              "Fill in your details below to receive your digital pass instantly."
                            )}
                          </p>
                        </div>

                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#241B13] px-3.5 py-1.5 text-xs font-bold text-[#FBF5E6]">
                          <Ticket size={14} className="text-[#CBA135]" />
                          {event.mode === "individual"
                            ? L("تذكرة فردية • شخص واحد", "Individual • 1 Guest")
                            : event.minGroupSize <= 1
                              ? L("أفراد وشركات / مجموعات", "Individuals & Companies")
                              : L("تذكرة جماعية", "Group Pass")}
                        </span>
                      </div>

                      {error ? (
                        <div className="rounded-2xl border border-[#B5382A]/35 bg-[#B5382A]/10 px-4 py-3 text-sm font-bold text-[#B5382A]">
                          {error}
                        </div>
                      ) : null}

                      {/* Dynamic Configured Fields */}
                      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                        <EventFields fields={enabledFields} answers={answers} setAnswers={setAnswers} />

                        {/* Group Size Stepper (ONLY for Group events) */}
                        {event.mode === "group" ? (
                          <div className="sm:col-span-2 rounded-2xl border-[1.5px] border-[rgba(140,106,28,0.32)] bg-[#F4EAD2]/60 p-4 flex flex-wrap items-center justify-between gap-4">
                            <div>
                              <p className="text-sm font-black text-[#1F1812] flex items-center gap-2">
                                <UsersRound size={17} className="text-[#B5382A]" />
                                {L("عدد الأفراد", "Number of Guests")}
                              </p>
                              <p className="text-xs text-[#5C4A36] mt-0.5">
                                {L(
                                  `اختر العدد من ${n(event.minGroupSize)} إلى ${n(event.maxGroupSize)} شخص في التذكرة الواحدة`,
                                  `Choose from ${event.minGroupSize} to ${event.maxGroupSize} guests per ticket`
                                )}
                              </p>
                            </div>
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() =>
                                  setGroupSize((g) => Math.max(event.minGroupSize, g - 1))
                                }
                                className="h-10 w-10 rounded-full border border-[#1F1812]/25 bg-[#FBF5E6] text-[#1F1812] grid place-items-center hover:bg-[#1F1812] hover:text-[#FBF5E6] transition-colors"
                              >
                                <Minus size={16} />
                              </button>
                              <span className="min-w-[3rem] text-center text-xl font-black text-[#1F1812]">
                                {n(groupSize)}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setGroupSize((g) => Math.min(event.maxGroupSize, g + 1))
                                }
                                className="h-10 w-10 rounded-full border border-[#1F1812]/25 bg-[#FBF5E6] text-[#1F1812] grid place-items-center hover:bg-[#1F1812] hover:text-[#FBF5E6] transition-colors"
                              >
                                <Plus size={16} />
                              </button>
                            </div>
                          </div>
                        ) : null}
                      </div>

                      {/* Live Price Summary (Only when showPrice is enabled) */}
                      {event.showPrice ? (
                        <div className="rounded-2xl border-[1.5px] border-[rgba(140,106,28,0.35)] bg-[#F4EAD2]/70 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <p className="text-xs font-bold text-[#5C4A36] flex items-center gap-1.5">
                              <Tag size={14} className="text-[#B5382A]" />
                              {L("رسوم التذكرة", "Ticket Price")}
                            </p>
                            {event.priceNoteAr || event.priceNoteEn ? (
                              <p className="text-xs font-semibold text-[#8C6A1C] mt-0.5">
                                {ar
                                  ? event.priceNoteAr || event.priceNoteEn
                                  : event.priceNoteEn || event.priceNoteAr}
                              </p>
                            ) : null}
                          </div>
                          <div className="text-end">
                            <p className="text-lg font-black text-[#1F1812]">
                              {event.pricePerPerson > 0
                                ? L(
                                    `${n(Math.round(event.pricePerPerson * (event.mode === "group" ? groupSize : 1) * 100) / 100)} ر.س`,
                                    `SAR ${Math.round(event.pricePerPerson * (event.mode === "group" ? groupSize : 1) * 100) / 100}`
                                  )
                                : L("دخول مجاني", "Free Entry")}
                            </p>
                            {event.pricePerPerson > 0 && event.mode === "group" && groupSize > 1 ? (
                              <p className="text-[11px] font-bold text-[#5C4A36]">
                                {L(
                                  `${n(event.pricePerPerson)} ر.س × ${n(groupSize)} أفراد`,
                                  `SAR ${event.pricePerPerson} × ${groupSize} guests`
                                )}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      ) : null}

                      {/* Submit CTA */}
                      <div className="pt-2 space-y-3">
                        {!event.autoConfirm ? (
                          <div className="rounded-2xl border border-[#B5382A]/30 bg-[#B5382A]/[0.07] px-4 py-2.5 text-xs font-bold text-[#B5382A]">
                            {L(
                              "تنويه: التذكرة التي تصدر بعد التسجيل تكون مبدئية وتحتاج لتأكيد إدارة المخيم قبل تفعيل رمز QR والدخول.",
                              "Note: The ticket issued after registration is provisional and requires management confirmation before QR entry is activated."
                            )}
                          </div>
                        ) : null}

                        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                          <div>
                          <p className="v2-small">
                            {L(
                              "بياناتك محفوظة بسرية تامة وتُستخدم لتنظيم دخولك وإصدار التذكرة فقط.",
                              "Your details are kept private and used solely for event entry and pass issuance."
                            )}
                          </p>
                          <PolicyNote className="mt-1" />
                          </div>

                          <button
                            type="submit"
                            disabled={submitting}
                            className="v2-btn v2-btn-ember h-13 w-full sm:w-auto px-9 py-3.5 text-base shrink-0 cursor-pointer disabled:opacity-60"
                          >
                            <Ticket size={18} />
                            <span>
                              {submitting
                                ? L("جاري إصدار التذكرة...", "Issuing your pass...")
                                : L("تأكيد التسجيل وإصدار التذكرة", "Register & Issue Ticket")}
                            </span>
                          </button>
                        </div>
                      </div>
                    </form>
                  )}
                </div>

                <Band className="w-full" />
              </div>
            )}
        {walletOpen && issuedReg && qrDataUrl ? (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
            onClick={() => setWalletOpen(false)}
          >
            <div
              className="w-full max-w-sm rounded-3xl border-2 border-[#CBA135] bg-[#241B13] p-6 text-center text-[#FBF5E6] shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold tracking-[0.2em] text-[#CBA135]">
                  ALGHDEER PASS
                </span>
                <button
                  type="button"
                  onClick={() => setWalletOpen(false)}
                  className="rounded-full p-1 text-[#FBF5E6]/70 hover:text-white"
                >
                  <X size={18} />
                </button>
              </div>
              <div className="rounded-2xl bg-[#FBF5E6] p-4 inline-block">
                <img src={qrDataUrl} alt={issuedReg.id} className="h-56 w-56 object-contain" />
              </div>
              <div>
                <p className="text-lg font-black">{issuedReg.name}</p>
                <p className="text-xs text-[#FBF5E6]/75 mt-0.5">{eventTitle}</p>
                <p dir="ltr" className="font-mono text-sm font-black text-[#CBA135] mt-2">
                  № {issuedReg.id}
                </p>
                {issuedReg.status !== "confirmed" ? (
                  <p className="mt-2 rounded-lg bg-[#B5382A]/25 border border-[#B5382A]/50 px-3 py-1.5 text-[11px] font-bold text-amber-200">
                    {L("⏳ هذه التذكرة بانتظار تأكيد الإدارة لتفعيل الدخول", "⏳ Pending management confirmation before entry")}
                  </p>
                ) : null}
              </div>
            </div>
          </div>
        ) : null}
    </div>
  );
}
