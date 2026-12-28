"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { Calendar, MapPin, Ticket } from "lucide-react";
import type { PublicEventCampaign } from "@/lib/events-types";
import { EVENT_POSTERS, mediaSrc } from "@/lib/event-sections";
import { formatEventDay, formatEventTime } from "@/lib/format-date";
import { useL } from "./kit";
import Balloons from "./event/Balloons";
import { EVENT_CSS } from "./event/styles";

export type FeaturedEvent = Pick<
  PublicEventCampaign,
  "slug" | "titleAr" | "titleEn" | "subtitleAr" | "subtitleEn" | "eventDate" | "locationAr" | "locationEn" | "isOpen" | "spotsLeft"
> & { poster: string };

/** The next event that has an ad, first thing on the home page and in the ad's own colours. */
export default function PartyFeature({ event }: { event: FeaturedEvent }) {
  const { ar, L } = useL();
  const pick = (a: string, e: string) => (ar ? a : e || a);
  const poster = EVENT_POSTERS.find((p) => p.key === event.poster);
  const closed = !event.isOpen || event.spotsLeft === 0;
  const href = `/events/${event.slug}`;
  // The year is the ad's biggest element, so it gets its own line and colour here too.
  const [, name, year] = pick(event.titleAr, event.titleEn).match(/^(.*?)\s*(20\d\d)?$/)!;
  return (
    <section id="party" className="ev-party" aria-label={pick(event.titleAr, event.titleEn)}>
      <style dangerouslySetInnerHTML={{ __html: EVENT_CSS }} />
      <Balloons />
      <div className="v2-wrap ev-party-grid">
        <Link href={href} className="ev-poster ev-party-poster">
          <Image src={mediaSrc(event.poster).thumb} alt={(ar ? poster?.altAr : poster?.altEn) ?? ""} width={900} height={1600} quality={85} priority sizes="(min-width:768px) 420px, 92vw" />
        </Link>
        <div className="ev-party-text">
          <h2 className="ev-party-title">{name}{year ? <span>{year}</span> : null}</h2>
          <p className="ev-party-sub">{pick(event.subtitleAr, event.subtitleEn)}</p>
          <ul className="ev-facts">
            <li><Calendar size={20} />{formatEventDay(event.eventDate, ar)}{L("، ", ", ")}{formatEventTime(event.eventDate, ar)}</li>
            <li><MapPin size={20} />{pick(event.locationAr, event.locationEn)}</li>
          </ul>
          <Link href={`${href}#book`} className="v2-btn ev-party-cta">
            <Ticket size={20} /> {closed ? L("التسجيل مغلق، شوف التفاصيل", "Booking closed, see details") : L("احجز تذكرتك", "Book your ticket")}
          </Link>
        </div>
      </div>
    </section>
  );
}
