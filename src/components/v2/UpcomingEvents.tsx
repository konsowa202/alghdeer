"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Calendar, MapPin, Tag, Ticket, User, UsersRound } from "lucide-react";
import type { PublicEventCampaign } from "@/lib/events-types";
import { Band, Heading, Reveal, useL } from "./kit";

function formatShortDate(iso: string, ar: boolean): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat(ar ? "ar-SA-u-ca-gregory" : "en-US", {
    timeZone: "Asia/Riyadh",
    weekday: "short",
    month: "long",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

/**
 * Upcoming Events section on the V2 landing page.
 * Renders ONLY when at least one campaign has `showOnLanding === true`.
 * When none are enabled, returns `null` so the entire section stays hidden.
 */
export default function UpcomingEvents({ except }: { except?: string }) {
  const { ar, L, n } = useL();
  const [events, setEvents] = useState<PublicEventCampaign[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/events", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { events: [] }))
      .then((data: { events?: PublicEventCampaign[] }) => {
        if (!alive) return;
        setEvents((Array.isArray(data.events) ? data.events : []).filter((e) => e.slug !== except));
        setLoaded(true);
      })
      .catch(() => {
        if (alive) {
          setEvents([]);
          setLoaded(true);
        }
      });
    return () => {
      alive = false;
    };
  }, [except]);

  if (!loaded || events.length === 0) {
    return null;
  }

  return (
    <section
      id="upcoming-events"
      className="v2-kraft v2-section relative"
      aria-label={L("فعالياتنا القريبة", "Upcoming events")}
    >
      <Band className="absolute inset-x-0 top-0 opacity-90" />
      <div className="v2-wrap">
        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr] lg:items-end">
          <Heading
            kicker={L("فعالياتنا القريبة", "UPCOMING EVENTS")}
            a={L("موعدنا القادم", "Our next gathering")}
            b={L("في مخيم الغدير", "at ALGHDEER Camp")}
          />
          <Reveal>
            <p className="v2-body max-w-md">
              {L(
                "سجّل حضورك في فعالياتنا المفتوحة القادمة واحصل على تذكرتك الرقمية فورًا.",
                "Reserve your spot in our upcoming open events and receive your digital pass instantly."
              )}
            </p>
          </Reveal>
        </div>

        <div
          className={`mt-12 grid gap-6 ${
            events.length === 1
              ? "max-w-3xl mx-auto grid-cols-1"
              : events.length === 2
                ? "grid-cols-1 md:grid-cols-2"
                : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
          }`}
        >
          {events.map((ev, idx) => {
            const title = ar ? ev.titleAr : ev.titleEn || ev.titleAr;
            const subtitle = ar ? ev.subtitleAr : ev.subtitleEn || ev.subtitleAr;
            const desc = ar ? ev.descriptionAr : ev.descriptionEn || ev.descriptionAr;
            const loc = ar ? ev.locationAr : ev.locationEn || ev.locationAr;
            const soldOut = ev.spotsLeft !== null && ev.spotsLeft <= 0;
            const closed = !ev.isOpen || soldOut;

            return (
              <Reveal key={ev.slug} delay={idx * 0.08}>
                <article className="v2-card h-full flex flex-col justify-between gap-6 transition-transform duration-300 hover:-translate-y-1">
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#241B13] px-3 py-1 text-xs font-bold text-[#FBF5E6]">
                        {ev.mode === "individual" ? <User size={12} className="text-[#CBA135]" /> : <UsersRound size={12} className="text-[#CBA135]" />}
                        {ev.mode === "individual"
                          ? L("تسجيل أفراد", "Individual")
                          : ev.minGroupSize <= 1
                            ? L("أفراد وشركات", "Individuals & Companies")
                            : L("تسجيل جماعات", "Group")}
                      </span>
                      {ev.showPrice ? (
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#B5382A] px-3 py-1 text-xs font-black text-[#FBF5E6]">
                          <Tag size={12} />
                          {ev.pricePerPerson > 0
                            ? L(`${n(ev.pricePerPerson)} ر.س / للفرد`, `SAR ${ev.pricePerPerson} / guest`)
                            : L("دخول مجاني", "Free Entry")}
                        </span>
                      ) : null}
                      {ev.spotsLeft !== null ? (
                        <span className="v2-chip v2-chip-sm font-bold">
                          {soldOut
                            ? L("مكتمل", "Sold out")
                            : L(`متبقي ${n(ev.spotsLeft)} مقعد`, `${ev.spotsLeft} spots left`)}
                        </span>
                      ) : null}
                    </div>

                    <div>
                      <h3 className="v2-title-sm">{title}</h3>
                      {subtitle ? (
                        <p className="mt-1 text-sm font-bold text-[#8C6A1C]">{subtitle}</p>
                      ) : null}
                      {desc ? (
                        <p className="v2-body mt-3 line-clamp-3">{desc}</p>
                      ) : null}
                    </div>

                    <div className="space-y-2 pt-2 border-t border-[rgba(140,106,28,0.2)] text-sm font-semibold text-[#5C4A36]">
                      <p className="flex items-center gap-2 m-0">
                        <Calendar size={15} className="text-[#B5382A] shrink-0" />
                        <span>{formatShortDate(ev.eventDate, ar)}</span>
                      </p>
                      <p className="flex items-center gap-2 m-0">
                        <MapPin size={15} className="text-[#8C6A1C] shrink-0" />
                        <span>{loc}</span>
                      </p>
                      {ev.showPrice && (ev.priceNoteAr || ev.priceNoteEn) ? (
                        <p className="flex items-center gap-2 m-0 text-xs font-bold text-[#8C6A1C]">
                          <Tag size={13} className="shrink-0" />
                          <span>{ar ? ev.priceNoteAr || ev.priceNoteEn : ev.priceNoteEn || ev.priceNoteAr}</span>
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <div className="pt-2">
                    <Link
                      href={`/events/${ev.slug}`}
                      className={`v2-btn h-12 w-full px-6 text-sm ${
                        closed ? "v2-btn-ghost opacity-70" : "v2-btn-ember"
                      }`}
                    >
                      <Ticket size={16} />
                      <span>
                        {closed
                          ? L("التفاصيل — التسجيل مغلق", "Details — Closed")
                          : L("سجّل الآن واحصل على تذكرتك", "Register & Get Your Pass")}
                      </span>
                    </Link>
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}
