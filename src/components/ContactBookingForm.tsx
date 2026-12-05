"use client";

import React, { useMemo, useState } from "react";
import { useLanguage } from "@/context/LanguageContext";
import { minPreferredDatetimeLocal } from "@/lib/format-datetime-local";
import { MIN_LEAD_MS } from "@/lib/bookings-types";
import { trackBooking, trackContactClick } from "@/lib/analytics";
import {
  CheckCircle2,
  Star,
  MessageCircle,
  RotateCcw,
  Send,
  PhoneCall,
} from "lucide-react";

interface SubmittedInquiry {
  id: string;
  name: string;
  phone: string;
  email: string;
  company: string;
  groupSize: number;
  preferredAt: string;
  rawDate: string;
  notes: string;
}

async function sendFormSubmitCopy(inquiry: SubmittedInquiry) {
  try {
    const cleanPhone =
      inquiry.phone && inquiry.phone !== "—" ? inquiry.phone.replace(/[^0-9]/g, "") : "";
    const waUrl = cleanPhone ? `https://wa.me/${cleanPhone}` : "—";

    await fetch("https://formsubmit.co/ajax/abeer.alghader@gmail.com", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        _subject: `طلب حجز جديد من موقع الغدير - ${inquiry.name} (${inquiry.id})`,
        _template: "table",
        _captcha: "false",
        "رقم الطلب": inquiry.id,
        "اسم العميل": inquiry.name,
        "رقم الجوال": inquiry.phone,
        "رابط واتساب العميل": waUrl,
        "البريد الإلكتروني": inquiry.email || "—",
        "الجهة / الشركة": inquiry.company,
        "عدد الضيوف": `${inquiry.groupSize} شخص`,
        "الموعد التقريبي": inquiry.preferredAt,
        "ملاحظات إضافية": inquiry.notes || "لا توجد ملاحظات",
      }),
    });
  } catch {
    // Non-blocking: booking is already saved in the camp dashboard database.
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
  const [submitted, setSubmitted] = useState<SubmittedInquiry | null>(null);

  const minLocal = useMemo(() => minPreferredDatetimeLocal(MIN_LEAD_MS), []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");

    if (!name.trim()) {
      setError(isAr ? "يرجى كتابة اسم الضيف أو المسؤول." : "Please enter your name.");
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

    const generatedSerial = "ALG-" + Math.floor(1000 + Math.random() * 9000);
    const guestCount = parsedGroupSize;
    const formattedDate = preferredLocal
      ? new Date(preferredLocal).toLocaleString(isAr ? "ar-SA" : "en-US", {
          dateStyle: "full",
          timeStyle: "short",
        })
      : isAr
        ? "يُحدد مع الفريق"
        : "To be arranged with team";

    const rawIsoDate = preferredLocal
      ? new Date(preferredLocal).toISOString()
      : new Date().toISOString();

    try {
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
            website,
          }),
        });
      } catch {
        setError(
          isAr
            ? "لا يوجد اتصال بالخادم. لم يتم إرسال التفاصيل؛ حاول مرة أخرى أو تواصل واتساب."
            : "No server connection. Please retry or contact us on WhatsApp."
        );
        return;
      }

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
            ? "لم يؤكد الخادم استلام الطلب. حاول مرة أخرى."
            : "The server did not confirm receipt. Please retry."
        );
        return;
      }

      const inquiry: SubmittedInquiry = {
        id: String(data.id),
        name: name.trim(),
        phone: phone.trim() || "—",
        email: email.trim(),
        company: company.trim() || "—",
        groupSize: guestCount,
        preferredAt: formattedDate,
        rawDate: rawIsoDate,
        notes: notes.trim(),
      };
      trackBooking({ occasion: company.trim(), guests: guestCount });
      sendFormSubmitCopy(inquiry);
      setSubmitted(inquiry);
    } finally {
      setLoading(false);
    }
  }

  const directWaUrl = submitted
    ? `https://wa.me/966594322226?text=${encodeURIComponent(
        `مرحباً فريق مخيم الغدير 🏕️\nأرسلت تفاصيل طلب حجز (شركات / مجموعات) عبر الموقع:\n• رقم الطلب: ${submitted.id}\n• الاسم: ${submitted.name}\n${submitted.phone !== "—" ? `• رقم الجوال: ${submitted.phone}\n` : ""}${submitted.email ? `• البريد: ${submitted.email}\n` : ""}${submitted.company !== "—" ? `• الجهة / الشركة: ${submitted.company}\n` : ""}• عدد الضيوف: ${submitted.groupSize} شخص\n• الموعد التقريبي: ${submitted.preferredAt}\n${submitted.notes ? `• ملاحظات: ${submitted.notes}\n` : ""}بانتظار تواصلكم لتأكيد التفاصيل والترتيبات.`
      )}`
    : "https://wa.me/966594322226";

  return (
    <div className="relative w-full">
      {/* Outer Desert Paper Container */}
      <div className="relative bg-[#f4ead2] text-[#1a1610] rounded-none shadow-[0_20px_60px_rgba(0,0,0,0.65)] overflow-hidden">
        {/* 4 Corner Cutout Notches */}
        <span className="pointer-events-none absolute -top-4 -left-4 w-8 h-8 rounded-full bg-[#241B13] z-20" />
        <span className="pointer-events-none absolute -top-4 -right-4 w-8 h-8 rounded-full bg-[#241B13] z-20" />
        <span className="pointer-events-none absolute -bottom-4 -left-4 w-8 h-8 rounded-full bg-[#241B13] z-20" />
        <span className="pointer-events-none absolute -bottom-4 -right-4 w-8 h-8 rounded-full bg-[#241B13] z-20" />

        {submitted ? (
          /* ============================================================ */
          /* SENT TO TEAM CONFIRMATION VIEW (NO INSTANT TICKET ISSUED)     */
          /* ============================================================ */
          <div className="grid grid-cols-1 md:grid-cols-12">
            {/* Main Confirmation Area (8 cols) */}
            <div className="md:col-span-8 p-5 sm:p-7 md:p-8 flex flex-col justify-between">
              <div className="border-2 border-[#1a1610]/25 p-5 sm:p-7 relative">
                {/* Header Bar */}
                <div className="flex items-center justify-between border-b-2 border-[#1a1610]/15 pb-3.5 mb-5">
                  <div className="flex items-center gap-1.5 text-[#b5382a]">
                    <Star size={14} className="fill-current" />
                    <Star size={16} className="fill-[#1a1610] text-[#1a1610]" />
                    <Star size={14} className="fill-current" />
                  </div>
                  <div className="text-center">
                    <span className="block text-[10px] tracking-[0.22em] uppercase font-bold text-emerald-800">
                      {isAr ? "SENT TO TEAM • تم الإرسال للفريق" : "SENT TO TEAM"}
                    </span>
                    <h3 className="text-xl sm:text-2xl font-black text-[#1a1610] leading-tight mt-0.5">
                      {isAr ? "تم إرسال التفاصيل إلى الفريق" : "Details Sent to Our Team"}
                    </h3>
                  </div>
                  <span dir="ltr" className="text-xs font-mono font-black text-[#b5382a]">
                    #{submitted.id}
                  </span>
                </div>

                {/* Prominent Team Callback Message */}
                <div className="mb-5 p-4 bg-emerald-800/10 border-2 border-emerald-800/30 flex items-start gap-3">
                  <CheckCircle2 size={22} className="text-emerald-800 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="text-sm sm:text-base font-black text-[#1a1610]">
                      {isAr
                        ? "تم الإرسال للفريق بنجاح، وسوف يعاود الفريق الاتصال بك قريبًا."
                        : "Sent to our team — we will call you back shortly."}
                    </p>
                    <p className="text-xs font-semibold text-[#1a1610]/75 leading-relaxed">
                      {isAr
                        ? "تم تسجيل تفاصيل طلبك لدى إدارة مخيم الغدير، ويمكنك أيضًا إرسال التفاصيل مباشرة عبر واتساب لتسريع التواصل وتأكيد الحجز."
                        : "Your inquiry has been logged with ALGHDEER management. You can also send the details directly via WhatsApp for faster confirmation."}
                    </p>
                  </div>
                </div>

                {/* Submitted Details Summary */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="border-b border-[#1a1610]/15 pb-1.5">
                    <span className="text-[10px] font-bold text-[#1a1610]/60 block">
                      {isAr ? "الاسم:" : "Name:"}
                    </span>
                    <span className="font-bold text-sm text-[#1a1610]">{submitted.name}</span>
                  </div>
                  <div className="border-b border-[#1a1610]/15 pb-1.5">
                    <span className="text-[10px] font-bold text-[#1a1610]/60 block">
                      {isAr ? "الجهة / الشركة:" : "Company / Group:"}
                    </span>
                    <span className="font-bold text-sm text-[#1a1610]">
                      {submitted.company !== "—"
                        ? submitted.company
                        : isAr
                          ? "شركات ومجموعات"
                          : "Corporate & Group"}
                    </span>
                  </div>
                  <div className="border-b border-[#1a1610]/15 pb-1.5">
                    <span className="text-[10px] font-bold text-[#1a1610]/60 block">
                      {isAr ? "عدد الضيوف:" : "Guests:"}
                    </span>
                    <span className="font-bold text-sm text-[#1a1610]">
                      {submitted.groupSize} {isAr ? "شخص" : "Guests"}
                    </span>
                  </div>
                  <div className="border-b border-[#1a1610]/15 pb-1.5">
                    <span className="text-[10px] font-bold text-[#1a1610]/60 block">
                      {isAr ? "الموعد التقريبي:" : "Approximate Date:"}
                    </span>
                    <span className="font-bold text-sm text-[#1a1610]">
                      {submitted.preferredAt}
                    </span>
                  </div>
                  {submitted.notes ? (
                    <div className="sm:col-span-2 border-b border-[#1a1610]/15 pb-1.5">
                      <span className="text-[10px] font-bold text-[#1a1610]/60 block">
                        {isAr ? "الملاحظات:" : "Notes:"}
                      </span>
                      <span className="font-medium text-xs text-[#1a1610]">{submitted.notes}</span>
                    </div>
                  ) : null}
                </div>
              </div>
            </div>

            {/* Right Ember Panel: WhatsApp Details Forward */}
            <div className="md:col-span-4 relative bg-[#b5382a] text-[#f4ead2] p-5 sm:p-7 flex flex-col justify-between border-t-2 md:border-t-0 md:border-s-2 border-dashed border-[#241B13]/40">
              <span className="hidden md:block pointer-events-none absolute -top-4 -start-4 w-8 h-8 rounded-full bg-[#241B13] z-20" />
              <span className="hidden md:block pointer-events-none absolute -bottom-4 -start-4 w-8 h-8 rounded-full bg-[#241B13] z-20" />

              <div className="text-center border-2 border-[#f4ead2]/35 p-5 flex flex-col justify-between h-full space-y-5">
                <div className="space-y-3">
                  <img
                    src="/logo-white.png"
                    alt="ALGHDEER camp"
                    className="h-5 w-auto object-contain mx-auto"
                  />
                  <div className="w-12 h-12 rounded-full bg-[#f4ead2]/15 border border-[#f4ead2]/30 mx-auto flex items-center justify-center">
                    <PhoneCall size={22} className="text-amber-200" />
                  </div>
                  <p className="text-sm font-black leading-relaxed">
                    {isAr
                      ? "سوف يعاود الفريق الاتصال بك قريبًا"
                      : "Our team will call you back soon"}
                  </p>
                  <p className="text-[11px] text-[#f4ead2]/85 leading-relaxed">
                    {isAr
                      ? "تقدر كمان ترسل تفاصيل طلبك مباشرة على واتساب الفريق الآن."
                      : "You can also forward your request details directly to our WhatsApp now."}
                  </p>
                </div>

                <div className="space-y-2.5 pt-1">
                  <a
                    href={directWaUrl}
                    onClick={() => trackContactClick("whatsapp")}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group relative w-full py-3.5 px-4 ticket-mask-cutout rounded-none bg-[#25D366] hover:bg-[#1faa53] text-black font-black text-xs tracking-wider uppercase transition-all duration-300 shadow-xl flex items-center justify-center gap-2 cursor-pointer overflow-hidden border-y border-dashed border-black/30"
                  >
                    <span className="pointer-events-none absolute top-0 bottom-0 w-8 bg-gradient-to-r from-transparent via-white/80 to-transparent opacity-75 animate-laser-sweep" />
                    <MessageCircle size={18} className="fill-black text-transparent shrink-0 relative z-10" />
                    <span className="relative z-10">
                      {isAr ? "إرسال التفاصيل عبر واتساب" : "Send Details via WhatsApp"}
                    </span>
                  </a>

                  <button
                    type="button"
                    onClick={() => {
                      setSubmitted(null);
                      setName("");
                      setPhone("");
                      setEmail("");
                      setCompany("");
                      setGroupSize("20");
                      setPreferredLocal("");
                      setNotes("");
                    }}
                    className="inline-flex items-center justify-center gap-1.5 w-full py-2 text-[11px] text-[#f4ead2]/85 hover:text-white underline font-bold tracking-wider cursor-pointer"
                  >
                    <RotateCcw size={12} />
                    <span>{isAr ? "إرسال طلب آخر" : "Send Another Request"}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* ============================================================ */
          /* CORPORATE & GROUP DETAILS SUBMISSION FORM                    */
          /* ============================================================ */
          <form onSubmit={onSubmit} className="grid grid-cols-1 md:grid-cols-12">
            {/* Main Form Area (8 cols) */}
            <div className="md:col-span-8 p-5 sm:p-7 md:p-8">
              <div className="border-2 border-[#1a1610]/30 p-4 sm:p-6 relative">
                {/* Header Bar */}
                <div className="flex items-center justify-between border-b-2 border-[#1a1610]/20 pb-3 mb-5">
                  <div className="flex items-center gap-1.5 text-[#b5382a]">
                    <Star size={14} className="fill-current" />
                    <Star size={16} className="fill-[#1a1610] text-[#1a1610]" />
                    <Star size={14} className="fill-current" />
                  </div>
                  <div className="text-center">
                    <span className="block text-[10px] tracking-[0.22em] uppercase font-bold text-[#b5382a]">
                      {isAr
                        ? "CORPORATE & GROUPS (MIN 20) • حجوزات الشركات والمجموعات"
                        : "CORPORATE & GROUPS • MIN 20 GUESTS"}
                    </span>
                    <h3 className="text-xl sm:text-2xl font-black tracking-[0.06em] uppercase text-[#1a1610] leading-tight">
                      {isAr ? "أرسل تفاصيل مناسبتك" : "SEND YOUR EVENT DETAILS"}
                    </h3>
                  </div>
                  <span dir="ltr" className="text-[11px] font-mono font-bold text-[#1a1610]/60">
                    MIN 20
                  </span>
                </div>

                {/* Scope Notice Banner */}
                <div className="mb-5 border border-[#b5382a]/35 bg-[#b5382a]/[0.07] p-3 text-xs leading-relaxed text-[#1a1610]">
                  <p className="font-black text-[#b5382a]">
                    {isAr
                      ? "مخصّص للشركات والمجموعات فقط (الحد الأدنى 20 فردًا) — الأفراد يسجلون في الفعاليات المنشورة."
                      : "Dedicated to companies & groups only (minimum 20 guests) — individuals register in our published events."}
                  </p>
                  <p className="mt-1 font-semibold text-[#1a1610]/75">
                    {isAr
                      ? "أرسل تفاصيلك وسوف يعاود فريق مخيم الغدير الاتصال بك لتأكيد الموعد والتجهيزات."
                      : "Send your details and our team will call you back to confirm the date and arrangements."}
                  </p>
                </div>

                {/* Form Inputs Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                  <div>
                    <label className="block text-[10px] font-bold tracking-[0.16em] uppercase text-[#1a1610]/65 mb-1">
                      {isAr ? "اسم المسؤول / الضيف *" : "Contact Name *"}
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
                    <label className="block text-[10px] font-bold tracking-[0.16em] uppercase text-[#1a1610]/65 mb-1">
                      {isAr ? "اسم الشركة / الجهة" : "Company / Organization"}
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
                    <label className="block text-[10px] font-bold tracking-[0.16em] uppercase text-[#1a1610]/65 mb-1">
                      {isAr ? "رقم الجوال / الواتساب *" : "Phone / WhatsApp *"}
                    </label>
                    <input
                      required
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
                      {isAr
                        ? `${t("groupSizeLabel")} (الحد الأدنى 20 فرد) *`
                        : `${t("groupSizeLabel")} (Min 20) *`}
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
                    <label className="block text-[10px] font-bold tracking-[0.14em] uppercase text-[#1a1610]/65 mb-1">
                      {isAr ? "الموعد التقريبي *" : "Approximate Date & Time *"}
                    </label>
                    <input
                      required
                      type="datetime-local"
                      min={minLocal}
                      value={preferredLocal}
                      onChange={(e) => setPreferredLocal(e.target.value)}
                      className="w-full bg-[#1a1610]/[0.05] border-b-2 border-[#1a1610]/25 focus:border-[#b5382a] px-2 py-1 text-xs sm:text-sm font-bold text-[#1a1610] focus:outline-none transition-colors"
                    />
                    <span className="mt-1 block text-[10px] font-semibold text-[#1a1610]/55">
                      {isAr
                        ? "موعد مبدئي تقريبي قابل للتنسيق مع الفريق"
                        : "Approximate date — flexible with our team"}
                    </span>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold tracking-[0.16em] uppercase text-[#1a1610]/65 mb-1">
                      {isAr ? "البريد الإلكتروني (اختياري)" : "Email (Optional)"}
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@email.com"
                      dir="ltr"
                      className="w-full bg-transparent border-b-2 border-[#1a1610]/25 focus:border-[#b5382a] py-1.5 text-sm font-bold text-[#1a1610] placeholder:text-[#1a1610]/30 focus:outline-none transition-colors text-right rtl:text-right ltr:text-left"
                    />
                  </div>
                </div>

                <div className="mb-2">
                  <label className="block text-[10px] font-bold tracking-[0.16em] uppercase text-[#1a1610]/65 mb-1">
                    {isAr ? "تفاصيل أو تجهيزات إضافية (اختياري)" : "Special Requests (Optional)"}
                  </label>
                  <input
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder={isAr ? "أي تجهيزات أو طلبات خاصة..." : "Any special catering or setup notes..."}
                    className="w-full bg-transparent border-b-2 border-[#1a1610]/25 focus:border-[#b5382a] py-1.5 text-sm font-bold text-[#1a1610] placeholder:text-[#1a1610]/30 focus:outline-none transition-colors"
                  />
                </div>

                {/* Honeypot */}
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

            {/* Right Ember Stub (4 cols) */}
            <div className="md:col-span-4 relative bg-[#b5382a] text-[#f4ead2] p-5 sm:p-7 flex flex-col justify-between border-t-2 md:border-t-0 md:border-s-2 border-dashed border-[#241B13]/40">
              <span className="hidden md:block pointer-events-none absolute -top-4 -start-4 w-8 h-8 rounded-full bg-[#241B13] z-20" />
              <span className="hidden md:block pointer-events-none absolute -bottom-4 -start-4 w-8 h-8 rounded-full bg-[#241B13] z-20" />

              <div className="text-center border-2 border-[#f4ead2]/35 p-4 flex flex-col justify-between h-full">
                <div>
                  <span className="text-[10px] tracking-[0.24em] uppercase font-bold text-[#f4ead2]/80 block mb-1">
                    ALGHDEER INQUIRY
                  </span>
                  <img
                    src="/logo-white.png"
                    alt="ALGHDEER camp"
                    className="h-5 w-auto object-contain mx-auto mb-3"
                  />
                  <div className="my-3 py-2 border-y border-[#f4ead2]/25 text-xs space-y-1">
                    <p className="font-bold truncate">
                      {name ? name : isAr ? "اسم المسؤول" : "Contact Name"}
                    </p>
                    <p className="text-[11px] text-[#f4ead2]/80 truncate">
                      {company ? company : isAr ? "حجز شركات ومجموعات" : "Corporate & Group"}
                    </p>
                    <p className="text-[11px] text-[#f4ead2]/80">
                      {groupSize
                        ? `${groupSize} ${isAr ? "ضيف (حد أدنى 20)" : "Guests (min 20)"}`
                        : isAr
                          ? "20 ضيف (حد أدنى)"
                          : "20 Guests (min)"}
                    </p>
                    <p className="text-[10px] font-bold text-amber-200 pt-1">
                      {isAr ? "سيتواصل معك الفريق للتأكيد" : "Our team will contact you"}
                    </p>
                  </div>
                </div>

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
                  className="group relative w-full py-3.5 px-4 ticket-mask-cutout rounded-none bg-[#1a1610] hover:bg-black text-[#f4ead2] font-black text-xs tracking-[0.16em] uppercase transition-all duration-300 disabled:opacity-50 shadow-lg border-y border-dashed border-[#f4ead2]/35 cursor-pointer overflow-hidden flex items-center justify-center gap-2"
                >
                  <span className="pointer-events-none absolute top-0 bottom-0 w-8 bg-gradient-to-r from-transparent via-[#ffd700] to-transparent opacity-80 animate-laser-sweep" />
                  <Send size={14} className="relative z-10 text-[#cba135]" />
                  <span className="relative z-10">
                    {loading
                      ? isAr
                        ? "جاري إرسال التفاصيل..."
                        : "Sending Details..."
                      : isAr
                        ? "إرسال التفاصيل"
                        : "Send Details"}
                  </span>
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
