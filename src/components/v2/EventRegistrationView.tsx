"use client";

import React, { useMemo } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Clock,
  MapPin,
  MessageCircle,
  Tag,
  User,
  UsersRound,
} from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { trackContactClick } from "@/lib/analytics";
import type { PublicEventCampaign } from "@/lib/events-types";
import { useL } from "./kit";
import RegisterCard, { formatEventDate } from "./event/RegisterCard";
import { EVENT_CSS } from "./event/styles";
import { PolicyLinks } from "./PolicyLinks";
import { V2_CSS } from "./styles";
import { WA } from "./Top";

export default function EventRegistrationView({
  initialEvent,
}: {
  initialEvent: PublicEventCampaign;
}) {
  const { lang, setLang } = useLanguage();
  const { ar, L, n } = useL();
  const event = initialEvent;
  const formattedDate = useMemo(() => formatEventDate(event.eventDate, ar), [event.eventDate, ar]);
  const eventTitle = ar ? event.titleAr : event.titleEn || event.titleAr;
  const eventSubtitle = ar ? event.subtitleAr : event.subtitleEn || event.subtitleAr;
  const eventDesc = ar ? event.descriptionAr : event.descriptionEn || event.descriptionAr;
  const eventLoc = ar ? event.locationAr : event.locationEn || event.locationAr;
  const soldOut = event.spotsLeft !== null && event.spotsLeft <= 0;

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: V2_CSS + EVENT_CSS }} />
      <div className="v2 v2-paper-photo min-h-screen flex flex-col" dir={ar ? "rtl" : "ltr"} lang={lang}>
        {/* Top V2 Desert-Paper Header */}
        <header className="v2-nav v2-nav-solid">
          <div className="v2-wrap flex h-16 items-center justify-between gap-4 sm:h-[74px]">
            <Link href="/" className="shrink-0" aria-label="ALGHDEER camp">
              <Image
                src="/logo-black.png"
                alt="ALGHDEER camp"
                width={190}
                height={30}
                className="h-6 w-auto sm:h-7"
                priority
              />
            </Link>

            <div className="flex items-center gap-2.5">
              <Link
                href="/"
                className="v2-btn v2-btn-ghost h-9 px-3.5 text-xs sm:text-sm"
              >
                {ar ? <ArrowRight size={15} /> : <ArrowLeft size={15} />}
                <span>{L("الرئيسية", "Home")}</span>
              </Link>
              <button
                type="button"
                onClick={() => setLang(lang === "ar" ? "en" : "ar")}
                className="v2-btn v2-btn-ink h-9 px-3.5 text-xs sm:text-sm"
              >
                {ar ? "EN" : "عربي"}
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 pt-24 pb-16 sm:pt-28 sm:pb-24">
          <div className="v2-wrap max-w-4xl">
            {/* Editorial Event Header */}
            <div className="text-center max-w-2xl mx-auto mb-10">
              <p className="v2-kicker text-center">
                {L("تسجيل فعاليات الغدير", "ALGHDEER EVENT REGISTRATION")}
              </p>
              <h1 className="v2-title mt-2">{eventTitle}</h1>
              {eventSubtitle ? (
                <p className="mt-2 font-bold text-base sm:text-lg text-[#8C6A1C]">
                  {eventSubtitle}
                </p>
              ) : null}
              {eventDesc ? (
                <p className="v2-body mt-4 mx-auto max-w-xl">{eventDesc}</p>
              ) : null}

              {/* Metadata Pills */}
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
                <span className="v2-chip inline-flex items-center gap-2 font-bold">
                  <Calendar size={15} className="text-[#B5382A]" />
                  {formattedDate}
                </span>
                <span className="v2-chip inline-flex items-center gap-2 font-bold">
                  <MapPin size={15} className="text-[#8C6A1C]" />
                  {eventLoc}
                </span>
                <span className="v2-chip inline-flex items-center gap-2 font-bold">
                  {event.mode === "individual" ? (
                    <>
                      <User size={15} className="text-[#2A7F78]" />
                      {L("فعالية أفراد (تذكرة لشخص واحد)", "Individual Pass (1 Guest)")}
                    </>
                  ) : event.minGroupSize <= 1 ? (
                    <>
                      <UsersRound size={15} className="text-[#2A7F78]" />
                      {L(
                        `أفراد وشركات (${n(event.minGroupSize)}–${n(event.maxGroupSize)} شخص)`,
                        `Individuals & Companies (${event.minGroupSize}–${event.maxGroupSize} Guests)`
                      )}
                    </>
                  ) : (
                    <>
                      <UsersRound size={15} className="text-[#2A7F78]" />
                      {L(
                        `فعالية جماعات (${n(event.minGroupSize)}–${n(event.maxGroupSize)} أشخاص)`,
                        `Group Pass (${event.minGroupSize}–${event.maxGroupSize} Guests)`
                      )}
                    </>
                  )}
                </span>
                {event.showPrice ? (
                  <span className="inline-flex items-center gap-2 rounded-full bg-[#B5382A] px-4 py-1.5 text-sm font-black text-[#FBF5E6] shadow-sm">
                    <Tag size={14} />
                    {event.pricePerPerson > 0
                      ? L(`${n(event.pricePerPerson)} ر.س / للفرد`, `SAR ${event.pricePerPerson} / guest`)
                      : L("دخول مجاني", "Free Entry")}
                  </span>
                ) : null}
                {event.spotsLeft !== null ? (
                  <span className="v2-chip inline-flex items-center gap-1.5 font-bold">
                    <Clock size={14} className="text-[#B5382A]" />
                    {soldOut
                      ? L("اكتمل العدد", "Sold Out")
                      : L(`متبقي ${n(event.spotsLeft)} مقعد`, `${event.spotsLeft} spots left`)}
                  </span>
                ) : null}
              </div>
            </div>

            {/* SUCCESS TICKET VIEW OR REGISTRATION FORM */}
            <RegisterCard event={event} />
          </div>
        </main>

        {/* Minimal V2 Footer */}
        <footer className="border-t border-[rgba(140,106,28,0.22)] py-6 text-center">
          <div className="v2-wrap flex flex-wrap items-center justify-between gap-3 text-xs text-[#5C4A36]">
            <span>© {new Date().getFullYear()} ALGHDEER camp</span>
            <span className="flex flex-wrap gap-x-5 gap-y-1"><PolicyLinks /></span>
            <a
              href={WA}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => trackContactClick("whatsapp")}
              className="inline-flex items-center gap-1.5 font-bold text-[#1F1812] hover:text-[#B5382A]"
            >
              <MessageCircle size={14} />
              <span dir="ltr">+966594322226</span>
            </a>
          </div>
        </footer>
      </div>
    </>
  );
}
