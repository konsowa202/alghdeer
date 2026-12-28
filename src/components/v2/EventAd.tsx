"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Calendar, MapPin } from "lucide-react";
import { EVENT_POSTERS, mediaSrc } from "@/lib/event-sections";
import type { FeaturedEvent } from "@/lib/home-ad";
import { formatEventDay, formatEventTime } from "@/lib/format-date";
import { useL } from "./kit";

function useAd(event: FeaturedEvent) {
  const { ar, L } = useL();
  const closed = !event.isOpen || event.spotsLeft === 0;
  return {
    ar,
    L,
    closed,
    pick: (a: string, e: string) => (ar ? a : e || a),
    href: `/events/${event.slug}${closed ? "" : "#book"}`,
    day: formatEventDay(event.eventDate, ar),
    button: (closedText: string) => (closed ? closedText : ar ? event.buttonAr || "احجز تذكرتك" : event.buttonEn || "Book your ticket"),
    Next: ar ? ArrowLeft : ArrowRight,
  };
}

/** One slim line under the menu: the event is announced without touching the hero. */
export function EventAdBar({ event }: { event: FeaturedEvent }) {
  const { L, pick, href, day, button, Next } = useAd(event);
  return (
    <Link href={href} className="ad-bar">
      <span className="v2-wrap">
        <b>{pick(event.titleAr, event.titleEn)}</b>
        <span className="ad-bar-day">{day}</span>
        <span className="ad-bar-go">{button(L("التفاصيل", "Details"))} <Next size={16} /></span>
      </span>
    </Link>
  );
}

/** A compact banner between two sections, in the ad's own colours. */
export function EventAdBanner({ event }: { event: FeaturedEvent }) {
  const { ar, L, pick, href, day, button } = useAd(event);
  const poster = EVENT_POSTERS.find((p) => p.key === event.poster);
  const title = pick(event.titleAr, event.titleEn);
  return (
    <section className="ad-sec" aria-label={title}>
      <div className="v2-wrap">
        <div className={`ad-card ${event.poster ? "" : "no-poster"}`}>
          {event.poster ? <Link href={`/events/${event.slug}`} className="ad-poster">
            <Image src={mediaSrc(event.poster).thumb} alt={(ar ? poster?.altAr : poster?.altEn) ?? title} width={900} height={1600} quality={85} sizes="(min-width:768px) 200px, 120px" />
          </Link> : null}
          <div className="ad-text">
            <h2>{title}</h2>
            <p>{pick(event.textAr, event.textEn)}</p>
            <ul>
              <li><Calendar size={18} />{day}{L("، ", ", ")}{formatEventTime(event.eventDate, ar)}</li>
              <li><MapPin size={18} />{pick(event.locationAr, event.locationEn)}</li>
            </ul>
          </div>
          <Link href={href} className="v2-btn ad-cta">{button(L("شوف التفاصيل", "See details"))}</Link>
        </div>
      </div>
    </section>
  );
}

export const EVENT_AD_CSS = `
.ad-bar{display:block;background:linear-gradient(90deg,#0b1138,#1b2a80,#0b1138);color:#fff;font-size:.95rem}
.ad-bar>span{display:flex;align-items:center;justify-content:center;gap:1.25rem;height:44px;white-space:nowrap}
.ad-bar b{font-weight:900}
.ad-bar-day{color:#c9d8ff}
.ad-bar-go{display:inline-flex;align-items:center;gap:.35rem;font-weight:700;color:#a9c4ff}
.ad-bar:hover .ad-bar-go{color:#fff}
.ad-bar:focus-visible{outline:3px solid #6f9bff;outline-offset:-3px}
@media(max-width:639px){.ad-bar>span{justify-content:space-between;gap:.75rem}.ad-bar-day{display:none}}
.v2.has-ad .v2-hero{padding-top:108px}
@media(min-width:640px){.v2.has-ad .v2-hero{padding-top:120px}}
.ad-sec{padding-block:2.5rem;background:var(--sand)}
.ad-card{display:grid;grid-template-columns:auto 1fr;align-items:center;gap:1.1rem;padding:1rem;border-radius:22px;color:#fff;background:linear-gradient(120deg,#050818,#0f1950 60%,#22389c)}
.ad-card.no-poster{grid-template-columns:1fr;padding:1.5rem}
.ad-poster{display:block;width:112px;border-radius:12px;overflow:hidden;box-shadow:0 0 0 1px rgba(150,180,255,.3)}
.ad-poster img{display:block;width:100%;height:auto}
.ad-text h2{margin:0;font-family:var(--sans);font-weight:900;font-size:clamp(1.45rem,3vw,2.5rem);line-height:1.3;color:#fff}
.ad-text p{margin:.6rem 0 0;color:#dbe5ff;font-size:1.1rem;line-height:1.6}
.ad-text ul{display:grid;gap:.4rem;margin:.75rem 0 0;padding:0;list-style:none;font-weight:700;font-size:.95rem}
.ad-text li{display:flex;align-items:center;gap:.5rem}
.ad-text svg{color:#8fb0ff;flex-shrink:0}
.ad-cta{grid-column:1/-1;height:3.25rem;padding-inline:2.25rem;font-size:1.05rem;background:#3f74f0;color:#fff}
.ad-cta:hover{background:#5a89f5}
@media(max-width:767px){.ad-text p{display:none}}
@media(min-width:768px){
  .ad-sec{padding-block:3.5rem}
  .ad-card{grid-template-columns:auto 1fr auto;gap:2.25rem;padding:1.25rem 1.25rem;padding-inline-end:2.75rem;border-radius:28px}
  .ad-card.no-poster{grid-template-columns:1fr auto;padding:2.25rem 2.75rem}
  .ad-poster{width:160px}
  .ad-text ul{display:flex;flex-wrap:wrap;gap:.5rem 1.75rem;margin-top:1rem;font-size:1.02rem}
  .ad-cta{grid-column:auto}
}
`;
