"use client";

import React, { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import { useLanguage } from "@/context/LanguageContext";
import { minPreferredDatetimeLocal } from "@/lib/format-datetime-local";
import { MIN_LEAD_MS } from "@/lib/bookings-types";
import { downloadIcsFile } from "@/lib/calendar-wallet";
import { downloadTicketImage } from "@/lib/ticket-canvas";
import { buildTicketQrPayload } from "@/lib/ticket-qr";
import { trackBooking, trackContactClick } from "@/lib/analytics";
import {
  CheckCircle2,
  Star,
  MessageCircle,
  RotateCcw,
  Calendar,
  Download,
  QrCode,
  X,
  ShieldCheck,
} from "lucide-react";

interface IssuedTicket {
  id: string;
  name: string;
  phone: string;
  email: string;
  company: string;
  groupSize: number;
  preferredAt: string;
  rawDate: string;
  notes: string;
  status?: "pending" | "confirmed" | "deposit" | "completed" | "cancelled";
}

async function sendFormSubmitCopy(ticket: IssuedTicket) {
  try {
    const cleanPhone =
      ticket.phone && ticket.phone !== "—" ? ticket.phone.replace(/[^0-9]/g, "") : "";
    const waUrl = cleanPhone ? `https://wa.me/${cleanPhone}` : "—";

    const fields: Record<string, string> = {
      _subject: `[Form Submitted] حجز جديد ${ticket.id} — ${ticket.name}`,
      _template: "table",
      _captcha: "false",
      "حالة النموذج": "تم إرسال الفورم (Form Submitted)",
      "رقم التذكرة": ticket.id,
      "اسم العميل": ticket.name,
      "الجوال / واتساب": ticket.phone,
      "البريد الإلكتروني": ticket.email || "—",
      "الجهة / المناسبة": ticket.company,
      "عدد الضيوف": `${ticket.groupSize} شخص`,
      "الموعد المطلوب": ticket.preferredAt,
      "ملاحظات": ticket.notes || "—",
      "واتساب العميل": waUrl,
      "لوحة التحكم": "https://www.alghder.com/dashboard/bookings",
    };

    if (ticket.email) {
      fields._replyto = ticket.email;
    }

    await fetch("https://formsubmit.co/ajax/abeer.alghader@gmail.com", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(fields),
      keepalive: true,
    });
  } catch (err) {
    console.warn("[booking-form] client notification error:", err);
  }
}

export default function ContactBookingForm() {
  const { t, lang } = useLanguage();
  const isAr = lang === "ar";
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [company, setCompany] = useState("");
  const [groupSize, setGroupSize] = useState("20");
  const [preferredLocal, setPreferredLocal] = useState("");
  const [notes, setNotes] = useState("");
  const [website, setWebsite] = useState(""); // honeypot — must stay empty
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [issuedTicket, setIssuedTicket] = useState<IssuedTicket | null>(null);
  const [showWalletModal, setShowWalletModal] = useState(false);
  const [downloadingImage, setDownloadingImage] = useState(false);

  const minLocal = useMemo(() => minPreferredDatetimeLocal(MIN_LEAD_MS), []);

  async function handleDownloadImage() {
    if (!issuedTicket) return;
    setDownloadingImage(true);
    try {
      await downloadTicketImage(issuedTicket);
    } catch {
      // Fallback
    } finally {
      setDownloadingImage(false);
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!name.trim()) {
      setError(isAr ? "يرجى كتابة اسم الضيف." : "Please enter your name.");
      return;
    }

    const parsedGroupSize = Math.floor(Number(groupSize));
    if (!Number.isFinite(parsedGroupSize) || parsedGroupSize < 20) {
      setError(
        isAr
          ? "الحد الأدنى لحجوزات الشركات والمجموعات هو 20 فردًا. للأفراد، يمكنك التسجيل في الفعاليات المنشورة."
          : "Minimum booking size for companies & groups is 20 guests. Individuals can register in our published events."
      );
      return;
    }

    // Never create analytics events for honeypot submissions.
    if (website) return;

    setLoading(true);

    // Generate local unique ticket serial (e.g. ALG-4796)
    const generatedSerial = "ALG-" + Math.floor(1000 + Math.random() * 9000);
    const guestCount = parsedGroupSize;
    const formattedDate = preferredLocal
      ? new Date(preferredLocal).toLocaleString(isAr ? "ar-SA" : "en-US", {
          dateStyle: "full",
          timeStyle: "short",
        })
      : isAr ? "يُحدد مع الإدارة" : "To be arranged";

    const rawIsoDate = preferredLocal
      ? new Date(preferredLocal).toISOString()
      : new Date().toISOString();

    try {
      // 1. Post to API to store in database/dashboard
      let res: Response;
      try {
        res = await fetch("/api/bookings", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: generatedSerial,
            name: name.trim(),
            phone: phone.trim(),
            email: email.trim(),
            company: company.trim(),
            groupSize: guestCount,
            notes: notes.trim(),
            preferredAt: rawIsoDate,
            website, // honeypot — always empty for humans
          }),
        });
      } catch {
        setError(
          isAr
            ? "لا يوجد اتصال بالخادم. لم يتم إصدار تذكرة؛ حاول مرة أخرى أو تواصل واتساب."
            : "No server connection. No ticket was issued; please retry or contact us on WhatsApp."
        );
        return;
      }

      // Validation, rate limits and persistence failures never issue a ticket.
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        setError(
          data.error ||
            (isAr
              ? "تعذر إرسال الطلب. حاول مرة أخرى أو تواصل واتساب."
              : "Could not submit. Please retry or contact us on WhatsApp.")
        );
        return;
      }

      const data = (await res.json().catch(() => ({}))) as { id?: string };
      if (!data.id) {
        setError(
          isAr
            ? "لم يؤكد الخادم حفظ الطلب. لم يتم إصدار تذكرة؛ حاول مرة أخرى."
            : "The server did not confirm the booking. No ticket was issued; please retry."
        );
        return;
      }
      const finalId = String(data.id);

      const ticket: IssuedTicket = {
        id: finalId,
        name: name.trim(),
        phone: phone.trim() || "—",
        email: email.trim(),
        company: company.trim() || "—",
        groupSize: guestCount,
        preferredAt: formattedDate,
        rawDate: rawIsoDate,
        notes: notes.trim(),
        status: "pending",
      };
      trackBooking({ occasion: company.trim(), guests: guestCount });
      sendFormSubmitCopy(ticket);
      setIssuedTicket(ticket);
    } finally {
      setLoading(false);
    }
  }

  const directWaUrl = issuedTicket
    ? `https://wa.me/966594322226?text=${encodeURIComponent(
        `مرحباً مخيمات الغدير 🏕️\nأرغب بتأكيد حجز تذكرتي برقم:\n№ ${issuedTicket.id}\n• اسم الضيف: ${issuedTicket.name}\n${issuedTicket.phone !== "—" ? `• رقم الجوال: ${issuedTicket.phone}\n` : ""}${issuedTicket.email ? `• البريد: ${issuedTicket.email}\n` : ""}${issuedTicket.company !== "—" ? `• المناسبة/الجهة: ${issuedTicket.company}\n` : ""}• عدد الضيوف: ${issuedTicket.groupSize} شخص\n• موعد الفعالية: ${issuedTicket.preferredAt}\n${issuedTicket.notes ? `• ملاحظات: ${issuedTicket.notes}\n` : ""}يرجى تأكيد الحجز وإرسال تفاصيل التجهيزات والموقع.`
      )}`
    : "https://wa.me/966594322226";

  const [qrImageUrl, setQrImageUrl] = useState("");

  useEffect(() => {
    let active = true;
    if (!issuedTicket) {
      setQrImageUrl("");
      return;
    }
    QRCode.toDataURL(
      buildTicketQrPayload({
        id: issuedTicket.id,
        name: issuedTicket.name,
        preferredAt: issuedTicket.preferredAt,
      }),
      { width: 240, margin: 1, color: { dark: "#0B0C10", light: "#f4ead2" } }
    )
      .then((url) => {
        if (active) setQrImageUrl(url);
      })
      .catch(() => {
        if (active) setQrImageUrl("");
      });
    return () => {
      active = false;
    };
  }, [issuedTicket]);

  return (
    <div className="relative w-full">
      {/* Outer Ticket Container (Exact Beige Retro Aesthetic) */}
      <div className="relative bg-[#f4ead2] text-[#1a1610] rounded-none shadow-[0_20px_60px_rgba(0,0,0,0.65)] overflow-hidden">
        {/* 4 Corner Cutout Notches */}
        <span className="pointer-events-none absolute -top-4 -left-4 w-8 h-8 rounded-full bg-[#0B0C10] z-20" />
        <span className="pointer-events-none absolute -top-4 -right-4 w-8 h-8 rounded-full bg-[#0B0C10] z-20" />
        <span className="pointer-events-none absolute -bottom-4 -left-4 w-8 h-8 rounded-full bg-[#0B0C10] z-20" />
        <span className="pointer-events-none absolute -bottom-4 -right-4 w-8 h-8 rounded-full bg-[#0B0C10] z-20" />

        {issuedTicket ? (
          /* ============================================================ */
          /* TICKET ISSUED SUCCESS VIEW (AUTHENTIC RETRO TICKET PRESERVED) */
          /* ============================================================ */
          <div className="grid grid-cols-1 md:grid-cols-12">
            {/* Main Ticket Area (8 cols) */}
            <div className="md:col-span-8 p-5 sm:p-7 md:p-8 flex flex-col justify-between">
              <div className="border-2 border-[#1a1610]/30 p-4 sm:p-6 relative">
                {/* Header Bar */}
                <div className="flex items-center justify-between border-b-2 border-[#1a1610]/20 pb-3 mb-4">
                  <div className="flex items-center gap-1.5 text-[#b5382a]">
                    <Star size={14} className="fill-current" />
                    <Star size={16} className="fill-[#1a1610] text-[#1a1610]" />
                    <Star size={14} className="fill-current" />
                  </div>
                  <div className="text-center">
                    <span className="block text-[10px] tracking-[0.22em] uppercase font-bold text-[#b5382a]">
                      {isAr ? "PENDING CONFIRMATION • تذكرة مبدئية بانتظار التأكيد" : "PENDING CONFIRMATION • NOT YET ACTIVE"}
                    </span>
                    <h3 className="text-xl sm:text-2xl font-black tracking-[0.08em] uppercase text-[#1a1610] leading-tight">
                      {isAr ? "تم إصدار تذكرتك المبدئية" : "ALGHDEER PROVISIONAL TICKET"}
                    </h3>
                  </div>
                  <span dir="ltr" className="text-xs font-mono font-black text-[#b5382a]">
                    № {issuedTicket.id}
                  </span>
                </div>

                {/* Status Callout Banner — Requires Confirmation */}
                <div className="mb-4 p-3 bg-[#b5382a]/10 border-2 border-[#b5382a]/40 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-start gap-2">
                    <CheckCircle2 size={18} className="text-[#b5382a] shrink-0 mt-0.5" />
                    <div className="text-xs text-[#1a1610]">
                      <p className="font-black text-[#b5382a]">
                        {isAr ? "تنويه هام: هذه التذكرة لا تزال بحاجة لتأكيد الإدارة" : "Important: This ticket still requires confirmation"}
                      </p>
                      <p className="font-semibold text-[#1a1610]/80 mt-0.5">
                        {isAr
                          ? "تم تسجيل طلبك في النظام، ولن يُفعّل رمز QR أو الدخول إلا بعد تأكيد الحجز من إدارة المخيم."
                          : "Your request is saved, and QR entry will only activate once camp management confirms your booking."}
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] font-mono uppercase font-bold px-2.5 py-1 bg-[#b5382a] text-[#f4ead2]">
                    {isAr ? "بانتظار التأكيد • PENDING" : "PENDING CONFIRMATION"}
                  </span>
                </div>

                {/* Details Table */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs mb-4">
                  <div className="border-b border-[#1a1610]/15 pb-1.5">
                    <span className="text-[10px] font-bold text-[#1a1610]/60 block">{isAr ? "اسم الضيف:" : "Guest Name:"}</span>
                    <span className="font-bold text-sm text-[#1a1610]">{issuedTicket.name}</span>
                  </div>
                  <div className="border-b border-[#1a1610]/15 pb-1.5">
                    <span className="text-[10px] font-bold text-[#1a1610]/60 block">{isAr ? "الجهة / المناسبة:" : "Occasion:"}</span>
                    <span className="font-bold text-sm text-[#1a1610]">{issuedTicket.company !== "—" ? issuedTicket.company : (isAr ? "حجز مناسبة خاصة" : "Private Booking")}</span>
                  </div>
                  <div className="border-b border-[#1a1610]/15 pb-1.5">
                    <span className="text-[10px] font-bold text-[#1a1610]/60 block">{isAr ? "عدد الضيوف:" : "Guests:"}</span>
                    <span className="font-bold text-sm text-[#1a1610]">{issuedTicket.groupSize} {isAr ? "شخص" : "Guests"}</span>
                  </div>
                  <div className="border-b border-[#1a1610]/15 pb-1.5">
                    <span className="text-[10px] font-bold text-[#1a1610]/60 block">{isAr ? "موعد الفعالية:" : "Date & Time:"}</span>
                    <span className="font-bold text-sm text-[#1a1610]">{issuedTicket.preferredAt}</span>
                  </div>
                  {issuedTicket.notes ? (
                    <div className="sm:col-span-2 border-b border-[#1a1610]/15 pb-1.5">
                      <span className="text-[10px] font-bold text-[#1a1610]/60 block">{isAr ? "ملاحظات وتجهيزات خاصة:" : "Special Notes:"}</span>
                      <span className="font-medium text-xs text-[#1a1610]">{issuedTicket.notes}</span>
                    </div>
                  ) : null}
                </div>

                {/* Wallet & Pass Actions (Authentic Digital Pass & Calendar) */}
                <div className="pt-3 border-t border-[#1a1610]/20">
                  <span className="block text-[10px] font-bold uppercase tracking-[0.2em] text-[#1a1610]/70 mb-2">
                    {isAr ? "حفظ التذكرة كبطاقة رقمية وفي التقويم:" : "Save Digital Pass & Calendar:"}
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {/* 1. Save Image to Photos / Gallery */}
                    <button
                      type="button"
                      disabled={downloadingImage}
                      onClick={handleDownloadImage}
                      className="group relative flex items-center justify-center gap-2 py-2.5 px-3 bg-[#1a1610] hover:bg-black text-[#f4ead2] ticket-mask-cutout rounded-none border-y border-dashed border-[#f4ead2]/30 text-xs font-bold transition-all shadow-md cursor-pointer disabled:opacity-60 overflow-hidden"
                    >
                      <Download size={14} className="text-[#cba135]" />
                      <span>{downloadingImage ? (isAr ? "جاري التوليد..." : "Saving...") : (isAr ? "حفظ التذكرة بالصور (PNG)" : "Save to Photos (PNG)")}</span>
                    </button>

                    {/* 2. Interactive Digital Wallet Pass Modal */}
                    <button
                      type="button"
                      onClick={() => setShowWalletModal(true)}
                      className="group relative flex items-center justify-center gap-2 py-2.5 px-3 bg-white hover:bg-zinc-100 text-[#1a1610] ticket-mask-cutout rounded-none border-y border-dashed border-[#1a1610]/35 text-xs font-bold transition-all shadow-sm cursor-pointer overflow-hidden"
                    >
                      <QrCode size={14} className="text-[#b5382a]" />
                      <span>{isAr ? "بطاقة المحفظة (QR)" : "Digital Wallet Pass"}</span>
                    </button>

                    {/* 3. Native Phone Calendar */}
                    <button
                      type="button"
                      onClick={() => downloadIcsFile(issuedTicket)}
                      className="group relative flex items-center justify-center gap-2 py-2.5 px-3 bg-[#1a1610]/10 hover:bg-[#1a1610]/15 text-[#1a1610] ticket-mask-cutout rounded-none border-y border-dashed border-[#1a1610]/35 text-xs font-bold transition-all shadow-sm cursor-pointer overflow-hidden"
                    >
                      <Calendar size={14} />
                      <span>{isAr ? "إضافة لتقويم الهاتف" : "Add to Calendar"}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Perforated Tear-Off Stub (4 cols) */}
            <div className="md:col-span-4 relative bg-[#b5382a] text-[#f4ead2] p-5 sm:p-7 flex flex-col justify-between border-t-2 md:border-t-0 md:border-s-2 border-dashed border-[#0B0C10]/40">
              {/* Perforation Semi-Circle Notches */}
              <span className="hidden md:block pointer-events-none absolute -top-4 -start-4 w-8 h-8 rounded-full bg-[#0B0C10] z-20" />
              <span className="hidden md:block pointer-events-none absolute -bottom-4 -start-4 w-8 h-8 rounded-full bg-[#0B0C10] z-20" />

              <div className="text-center border-2 border-[#f4ead2]/35 p-4 flex flex-col justify-between h-full space-y-4">
                <div>
                  <span className="text-[10px] tracking-[0.28em] uppercase font-bold text-[#f4ead2]/80 block mb-1">
                    ADMIT VIP PASS
                  </span>
                  <img
                    src="/logo-white.png"
                    alt="ALGHDEER camp"
                    className="h-5 w-auto object-contain mx-auto mb-2"
                  />
                  <div className="my-2 py-2 border-y border-[#f4ead2]/25 text-xs space-y-1">
                    <p className="font-bold truncate">{issuedTicket.name}</p>
                    <p className="text-[11px] text-[#f4ead2]/80">
                      {issuedTicket.groupSize} {isAr ? "ضيوف" : "Guests"}
                    </p>
                    <p className="font-mono text-xs font-bold text-amber-200">
                      № {issuedTicket.id}
                    </p>
                    <p className="mt-1 inline-block rounded bg-black/30 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                      {isAr ? "⏳ بانتظار تأكيد الإدارة" : "⏳ Pending Confirmation"}
                    </p>
                  </div>
                </div>

                {/* Barcode Graphic */}
                <div
                  aria-hidden
                  className="my-2 h-9 w-full opacity-90"
                  style={{
                    backgroundImage:
                      "repeating-linear-gradient(90deg, #f4ead2 0px, #f4ead2 2px, transparent 2px, transparent 5px, #f4ead2 5px, #f4ead2 6px, transparent 6px, transparent 9px, #f4ead2 9px, #f4ead2 13px, transparent 13px, transparent 15px)",
                  }}
                />

                {/* Confirm via WhatsApp CTA */}
                <div className="space-y-2 pt-1">
                  <a
                    href={directWaUrl}
                    onClick={() => trackContactClick("whatsapp")}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group relative w-full py-3.5 px-4 ticket-mask-cutout rounded-none bg-[#25D366] hover:bg-[#1faa53] text-black font-black text-xs tracking-wider uppercase transition-all duration-300 shadow-xl flex items-center justify-center gap-2 cursor-pointer overflow-hidden border-y border-dashed border-black/30"
                  >
                    {/* Continuous Laser Scanner Sweep */}
                    <span className="pointer-events-none absolute top-0 bottom-0 w-8 bg-gradient-to-r from-transparent via-white/80 to-transparent opacity-75 animate-laser-sweep" />

                    <MessageCircle size={18} className="fill-black text-transparent shrink-0 relative z-10" />
                    <span className="relative z-10">{isAr ? "فتح محادثة الواتساب وتأكيد الحجز" : "Confirm via WhatsApp"}</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => setIssuedTicket(null)}
                    className="inline-flex items-center justify-center gap-1.5 w-full py-2 text-[11px] text-[#f4ead2]/80 hover:text-white underline font-bold tracking-wider cursor-pointer"
                  >
                    <RotateCcw size={12} />
                    <span>{isAr ? "إصدار تذكرة إضافية" : "Issue Another Ticket"}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* ============================================================ */
          /* TICKET INPUT FORM                                            */
          /* ============================================================ */
          <form onSubmit={onSubmit} className="grid grid-cols-1 md:grid-cols-12">
            {/* Main Ticket Area (8 cols) */}
            <div className="md:col-span-8 p-5 sm:p-7 md:p-8">
              <div className="border-2 border-[#1a1610]/30 p-4 sm:p-6 relative">
                {/* Ticket Header Bar */}
                <div className="flex items-center justify-between border-b-2 border-[#1a1610]/20 pb-3 mb-5">
                  <div className="flex items-center gap-1.5 text-[#b5382a]">
                    <Star size={14} className="fill-current" />
                    <Star size={16} className="fill-[#1a1610] text-[#1a1610]" />
                    <Star size={14} className="fill-current" />
                  </div>
                  <div className="text-center">
                    <span className="block text-[10px] tracking-[0.22em] uppercase font-bold text-[#b5382a]">
                      {isAr ? "CORPORATE & GROUPS (MIN 20) • حجوزات الشركات والمجموعات" : "CORPORATE & GROUPS • MIN 20 GUESTS"}
                    </span>
                    <h3 className="text-xl sm:text-2xl font-black tracking-[0.08em] uppercase text-[#1a1610] leading-tight">
                      {isAr ? "تذكرة حجز الشركات والمجموعات" : "CORPORATE & GROUP TICKET"}
                    </h3>
                  </div>
                  <span dir="ltr" className="text-[11px] font-mono font-bold text-[#1a1610]/60">
                    MIN 20
                  </span>
                </div>

                {/* Scope & Confirmation Notice Banner */}
                <div className="mb-5 border border-[#b5382a]/35 bg-[#b5382a]/[0.07] p-3 text-xs leading-relaxed text-[#1a1610]">
                  <p className="font-black text-[#b5382a]">
                    {isAr
                      ? "مخصّص للشركات والمجموعات فقط (الحد الأدنى 20 فردًا) — الأفراد يسجلون في الفعاليات المنشورة."
                      : "Dedicated to companies & groups only (minimum 20 guests) — individuals register in our published events."}
                  </p>
                  <p className="mt-1 font-semibold text-[#1a1610]/75">
                    {isAr
                      ? "تنويه: التذكرة التي تصدر بعد الإرسال تكون مبدئية وتحتاج لتأكيد إدارة المخيم قبل تفعيل الدخول."
                      : "Note: Issued tickets are provisional and require management confirmation before gate entry is active."}
                  </p>
                </div>

                {/* Form Inputs Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-[10px] font-bold tracking-[0.18em] uppercase text-[#1a1610]/65 mb-1">
                      {isAr ? "اسم الضيف *" : "Guest Name *"}
                    </label>
                    <input
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder={isAr ? "الاسم الكريم" : "Your full name"}
                      className="w-full bg-transparent border-b-2 border-[#1a1610]/25 focus:border-[#b5382a] py-1.5 text-sm font-bold text-[#1a1610] placeholder:text-[#1a1610]/30 focus:outline-none transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-[0.18em] uppercase text-[#1a1610]/65 mb-1">
                      {isAr ? "اسم الشركة / الجهة *" : "Company / Organization"}
                    </label>
                    <input
                      value={company}
                      onChange={(e) => setCompany(e.target.value)}
                      placeholder={isAr ? "اسم الشركة أو الجهة أو المجموعة" : "Company, team or group name"}
                      className="w-full bg-transparent border-b-2 border-[#1a1610]/25 focus:border-[#b5382a] py-1.5 text-sm font-bold text-[#1a1610] placeholder:text-[#1a1610]/30 focus:outline-none transition-colors"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-[10px] font-bold tracking-[0.18em] uppercase text-[#1a1610]/65 mb-1">
                      {isAr ? "رقم الجوال / الواتساب (اختياري)" : "Phone / WhatsApp (Optional)"}
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={isAr ? "05xxxxxxxx" : "+966 5x xxx xxxx"}
                      dir="ltr"
                      className="w-full bg-transparent border-b-2 border-[#1a1610]/25 focus:border-[#b5382a] py-1.5 text-sm font-bold text-[#1a1610] placeholder:text-[#1a1610]/30 focus:outline-none transition-colors text-right rtl:text-right ltr:text-left font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-[0.14em] uppercase text-[#1a1610]/70 mb-1">
                      {isAr ? `${t("groupSizeLabel")} (الحد الأدنى 20 فرد) *` : `${t("groupSizeLabel")} (Min 20) *`}
                    </label>
                    <input
                      required
                      type="number"
                      min={20}
                      value={groupSize}
                      onChange={(e) => setGroupSize(e.target.value)}
                      placeholder="20"
                      className="w-full bg-transparent border-b-2 border-[#1a1610]/25 focus:border-[#b5382a] py-1.5 text-sm font-bold text-[#1a1610] placeholder:text-[#1a1610]/30 focus:outline-none transition-colors"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-[10px] font-bold tracking-[0.18em] uppercase text-[#1a1610]/65 mb-1">
                      {t("dateLabel")} *
                    </label>
                    <input
                      required
                      type="datetime-local"
                      min={minLocal}
                      value={preferredLocal}
                      onChange={(e) => setPreferredLocal(e.target.value)}
                      className="w-full bg-[#1a1610]/[0.05] border-b-2 border-[#1a1610]/25 focus:border-[#b5382a] px-2 py-1 text-xs sm:text-sm font-bold text-[#1a1610] focus:outline-none transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-[0.18em] uppercase text-[#1a1610]/65 mb-1">
                      {isAr ? "البريد الإلكتروني (اختياري)" : "Email (Optional)"}
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder={isAr ? "name@email.com" : "name@email.com"}
                      dir="ltr"
                      className="w-full bg-transparent border-b-2 border-[#1a1610]/25 focus:border-[#b5382a] py-1.5 text-sm font-bold text-[#1a1610] placeholder:text-[#1a1610]/30 focus:outline-none transition-colors text-right rtl:text-right ltr:text-left"
                    />
                  </div>
                </div>

                <div className="mb-2">
                  <label className="block text-[10px] font-bold tracking-[0.18em] uppercase text-[#1a1610]/65 mb-1">
                    {isAr ? "ملاحظات خاصة (اختياري)" : "Special Requests (Optional)"}
                  </label>
                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={isAr ? "أي تجهيزات أو طلبات خاصة..." : "Any special catering or setup notes..."}
                    className="w-full bg-transparent border-b-2 border-[#1a1610]/25 focus:border-[#b5382a] py-1.5 text-sm font-bold text-[#1a1610] placeholder:text-[#1a1610]/30 focus:outline-none transition-colors"
                  />
                </div>

                {/* Honeypot — invisible to humans, bots fill it and get filtered server-side */}
                <input
                  type="text"
                  name="website"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  className="absolute opacity-0 pointer-events-none h-0 w-0"
                  style={{ position: "absolute", left: "-9999px" }}
                />

                {error ? (
                  <p className="text-[#b5382a] text-xs font-bold mt-2" role="alert">
                    {error}
                  </p>
                ) : null}
              </div>
            </div>

            {/* Perforated Tear-Off Stub (4 cols) */}
            <div className="md:col-span-4 relative bg-[#b5382a] text-[#f4ead2] p-5 sm:p-7 flex flex-col justify-between border-t-2 md:border-t-0 md:border-s-2 border-dashed border-[#0B0C10]/40">
              {/* Perforation Semi-Circle Notches */}
              <span className="hidden md:block pointer-events-none absolute -top-4 -start-4 w-8 h-8 rounded-full bg-[#0B0C10] z-20" />
              <span className="hidden md:block pointer-events-none absolute -bottom-4 -start-4 w-8 h-8 rounded-full bg-[#0B0C10] z-20" />

              <div className="text-center border-2 border-[#f4ead2]/35 p-4 flex flex-col justify-between h-full">
                <div>
                  <span className="text-[10px] tracking-[0.28em] uppercase font-bold text-[#f4ead2]/80 block mb-1">
                    ADMIT VIP
                  </span>
                  <img
                    src="/logo-white.png"
                    alt="ALGHDEER camp"
                    className="h-5 w-auto object-contain mx-auto mb-3"
                  />
                  <div className="my-3 py-2 border-y border-[#f4ead2]/25 text-xs space-y-1">
                    <p className="font-bold truncate">
                      {name ? name : isAr ? "اسم الضيف" : "Guest Name"}
                    </p>
                    <p className="text-[11px] text-[#f4ead2]/80 truncate">
                      {company ? company : isAr ? "حجز شركات ومجموعات" : "Corporate & Group"}
                    </p>
                    <p className="text-[11px] text-[#f4ead2]/80">
                      {groupSize ? `${groupSize} ${isAr ? "ضيف (حد أدنى 20)" : "Guests (min 20)"}` : isAr ? "20 ضيف (حد أدنى)" : "20 Guests (min)"}
                    </p>
                    <p className="text-[10px] font-bold text-amber-200 pt-1">
                      {isAr ? "⏳ تحتاج تأكيد الإدارة بعد الإصدار" : "⏳ Requires confirmation"}
                    </p>
                  </div>
                </div>

                {/* Barcode Graphic */}
                <div
                  aria-hidden
                  className="my-3 h-9 w-full opacity-85"
                  style={{
                    backgroundImage:
                      "repeating-linear-gradient(90deg, #f4ead2 0px, #f4ead2 2px, transparent 2px, transparent 5px, #f4ead2 5px, #f4ead2 6px, transparent 6px, transparent 9px, #f4ead2 9px, #f4ead2 13px, transparent 13px, transparent 15px)",
                  }}
                />

                <button
                  type="submit"
                  disabled={loading}
                  className="group relative w-full py-3.5 px-4 ticket-mask-cutout rounded-none bg-[#1a1610] hover:bg-black text-[#f4ead2] font-black text-xs tracking-[0.2em] uppercase transition-all duration-300 disabled:opacity-50 shadow-lg border-y border-dashed border-[#f4ead2]/35 cursor-pointer overflow-hidden flex items-center justify-center gap-2"
                >
                  {/* Continuous Laser Scanner Sweep */}
                  <span className="pointer-events-none absolute top-0 bottom-0 w-8 bg-gradient-to-r from-transparent via-[#ffd700] to-transparent opacity-80 animate-laser-sweep" />

                  <span className="relative z-10">{loading ? (isAr ? "جاري إصدار التذكرة..." : "Issuing...") : (isAr ? "إصدار تذكرة الحجز" : "Issue Ticket Now")}</span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      {/* ============================================================ */}
      {/* INTERACTIVE DIGITAL WALLET PASS MODAL (AUTHENTIC WALLET CARD) */}
      {/* ============================================================ */}
      {showWalletModal && issuedTicket ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="relative w-full max-w-sm bg-[#0B0C10] border border-[#cba135]/40 rounded-[16px] overflow-hidden shadow-[0_25px_70px_rgba(0,0,0,0.9)] text-white animate-in fade-in zoom-in-95 duration-200">
            {/* Top Close Button */}
            <button
              type="button"
              onClick={() => setShowWalletModal(false)}
              className="absolute top-4 end-4 z-20 w-8 h-8 rounded-[8px] bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/70 hover:text-white transition-colors"
            >
              <X size={18} />
            </button>

            {/* Wallet Pass Header */}
            <div className="p-6 bg-gradient-to-b from-[#1a1610] to-[#0B0C10] border-b border-white/10 text-center">
              <span className="inline-block text-[10px] font-mono tracking-[0.25em] text-[#cba135] uppercase font-bold mb-1">
                ALGHDEER DIGITAL PASS
              </span>
              <h4 className="text-xl font-black text-white tracking-wide">
                مخيمات الغدير الشتوية
              </h4>
              <div className="flex items-center justify-center gap-2 mt-2">
                <span className="font-mono text-xs font-bold text-[#cba135] px-2.5 py-0.5 rounded-full bg-[#cba135]/15 border border-[#cba135]/30">
                  № {issuedTicket.id}
                </span>
                <span className="text-[11px] text-amber-300 font-bold flex items-center gap-1">
                  <ShieldCheck size={13} />
                  <span>{isAr ? "بانتظار تأكيد الإدارة" : "Pending Confirmation"}</span>
                </span>
              </div>
            </div>

            {/* Pass QR Code Body */}
            <div className="p-6 text-center space-y-4">
              <div className="inline-block p-3.5 bg-[#f4ead2] rounded-2xl shadow-inner">
                {qrImageUrl ? (
                  <img
                    src={qrImageUrl}
                    alt="Alghdeer Pass QR"
                    className="w-44 h-44 object-contain rounded-lg"
                  />
                ) : (
                  <div className="w-44 h-44 flex items-center justify-center text-[#1a1610] font-mono text-xs">
                    № {issuedTicket.id}
                  </div>
                )}
                <span className="block text-[10px] font-bold text-[#b5382a] mt-2">
                  {isAr ? "يُفعّل QR عند البوابة بعد تأكيد الحجز" : "QR ACTIVATES AFTER CONFIRMATION"}
                </span>
              </div>

              {/* Guest Details */}
              <div className="text-xs space-y-1.5 font-sans pt-2 border-t border-white/10 text-start">
                <div className="flex justify-between">
                  <span className="text-white/50">{isAr ? "اسم الضيف:" : "Guest:"}</span>
                  <span className="font-bold text-white">{issuedTicket.name}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/50">{isAr ? "الموعد:" : "Date:"}</span>
                  <span className="font-bold text-[#fae5a5] text-[11px]">{issuedTicket.preferredAt}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/50">{isAr ? "عدد الضيوف:" : "Guests:"}</span>
                  <span className="font-bold text-white">{issuedTicket.groupSize} أشخاص</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-white/50">{isAr ? "بوابة الدخول:" : "Gate:"}</span>
                  <span className="font-bold text-[#cba135]">VIP MAIN GATE</span>
                </div>
              </div>

              {/* Modal Action Buttons */}
              <div className="space-y-2 pt-2">
                <button
                  type="button"
                  onClick={handleDownloadImage}
                  className="group relative w-full py-2.5 px-4 ticket-mask-cutout rounded-none bg-[#cba135] hover:bg-[#d4b458] text-black font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-md cursor-pointer overflow-hidden border-y border-dashed border-black/30"
                >
                  <Download size={14} />
                  <span>{isAr ? "حفظ التذكرة بالصور (PNG)" : "Save to Photos"}</span>
                </button>

                <button
                  type="button"
                  onClick={() => downloadIcsFile(issuedTicket)}
                  className="group relative w-full py-2 px-4 ticket-mask-cutout rounded-none bg-white/10 hover:bg-white/15 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer overflow-hidden border-y border-dashed border-white/20"
                >
                  <Calendar size={14} />
                  <span>{isAr ? "إضافة لتقويم الهاتف (Calendar)" : "Add to Calendar"}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
