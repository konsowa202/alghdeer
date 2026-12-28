"use client";

import React, { useState } from "react";
import Image from "next/image";
import { Calendar, MapPin, MessageCircle } from "lucide-react";
import type { EventSection } from "@/lib/event-sections";
import { mediaSrc } from "@/lib/event-sections";
import { trackContactClick } from "@/lib/analytics";
import { Photo, Reveal, useL, Video } from "../kit";
import { WA } from "../Top";
import Posters from "./Posters";

/** What a section needs to know about its event (the builder passes unsaved values). */
export type EventInfo = {
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  eventDate: string;
  locationAr: string;
  locationEn: string;
};

function Media({ id, alt, className = "", sizes, priority }: { id?: string; alt: string; className?: string; sizes?: string; priority?: boolean }) {
  if (!id) return null;
  const m = mediaSrc(id);
  return m.video ? (
    <div className={`v2-photo v2-photo-round ${className}`}><Video name={m.name} label={alt} /></div>
  ) : (
    <Photo src={m.name} alt={alt} className={className} sizes={sizes} priority={priority} strength={4} />
  );
}

function Arch({ id, alt, eager }: { id?: string; alt: string; eager?: boolean }) {
  if (!id) return null;
  const m = mediaSrc(id);
  return (
    <div className="v2-arch">
      {m.video ? <Video name={m.name} label={alt} eager={eager} /> : <Image src={m.thumb} alt={alt} fill quality={72} priority={eager} sizes="420px" className="object-cover" />}
      <span className="v2-film-grain" aria-hidden />
    </div>
  );
}

/** `index` is the section's place on the page: it alternates paper tones and picture sides. */
export default function EventSectionView({ section: s, info, index, booking }: { section: EventSection; info: EventInfo; index: number; booking?: React.ReactNode }) {
  const { ar, L } = useL();
  const pick = (a: string, e: string) => (ar ? a : e || a);
  const title = pick(s.titleAr, s.titleEn);
  const text = pick(s.textAr, s.textEn);
  const tone = index % 2 ? "v2-kraft" : "v2-paper";
  const lead = text ? <Reveal y={20}><p className="v2-lead max-w-xl">{text}</p></Reveal> : null;
  const heading = title ? <Reveal y={24}><h2 className="ev-h">{title}</h2></Reveal> : null;

  switch (s.layout) {
    case "posters":
    case "hero": {
      const d = new Date(info.eventDate);
      const zone = { timeZone: "Asia/Riyadh" } as const;
      const loc = ar ? "ar-SA-u-ca-gregory" : "en-US";
      const day = new Intl.DateTimeFormat(loc, { ...zone, weekday: "long", day: "numeric", month: "long" }).format(d);
      const time = new Intl.DateTimeFormat(loc, { ...zone, hour: "numeric", minute: "2-digit" }).format(d);
      const name = title || pick(info.titleAr, info.titleEn);
      const sub = text || pick(info.subtitleAr, info.subtitleEn);
      const facts = (
        <ul className="ev-facts v2-fade" style={{ animationDelay: ".22s" }}>
          <li><Calendar size={20} />{L(`${day}، ${time}`, `${day}, ${time}`)}</li>
          <li><MapPin size={20} />{pick(info.locationAr, info.locationEn)}</li>
        </ul>
      );
      if (s.layout === "posters") {
        return (
          <section id="top" className="v2-night ev-posters">
            <div className="v2-wrap ev-posters-grid">
              <Posters media={s.media} />
              <div className="ev-posters-side">
                <h1 className="ev-hero-title">{name}</h1>
                {facts}
                {booking}
              </div>
            </div>
          </section>
        );
      }
      return (
        <section id="top" className="v2-night ev-hero relative overflow-hidden">
          <div className="v2-wrap ev-hero-grid">
            <div>
              <h1 className="ev-hero-title v2-fade">{name}</h1>
              {sub ? <p className="v2-lead v2-fade mt-5 max-w-xl" style={{ animationDelay: ".12s" }}>{sub}</p> : null}
              {facts}
              <a href="#book" className="v2-btn v2-btn-ember v2-fade mt-9 h-14 px-9 text-lg" style={{ animationDelay: ".32s" }}>
                {L("احجز تذكرتك", "Book your ticket")}
              </a>
            </div>
            <Arch id={s.media[0]} alt={name} eager />
          </div>
        </section>
      );
    }

    case "package":
      return <Package section={s} tone={tone} heading={heading} lead={lead} />;

    case "mosaic":
      return (
        <section className={`${tone} ev-sec`}>
          <div className="v2-wrap">
            <div className="ev-mosaic-head">{heading}{lead}</div>
            <div className="ev-mosaic">
              {s.media.map((m, i) => <Media key={m} id={m} alt={title} sizes={i ? "(min-width:1024px) 30vw, 50vw" : "(min-width:1024px) 60vw, 100vw"} />)}
            </div>
          </div>
        </section>
      );

    case "wide":
      return (
        <section className={`${tone} ev-sec`}>
          <div className="v2-wrap">
            <div className="ev-mosaic-head">{heading}{lead}</div>
            <Media id={s.media[0]} alt={title} className="ev-wide" sizes="100vw" />
          </div>
        </section>
      );

    case "night":
      return (
        <section className="v2-night ev-sec">
          <div className="v2-wrap ev-night">
            <div className="space-y-5">{heading}{lead}</div>
            <Arch id={s.media[0]} alt={title} />
          </div>
        </section>
      );

    case "program":
      return (
        <section className={`${tone} ev-sec`}>
          <div className="v2-wrap">
            <div className="space-y-4">{heading}{lead}</div>
            <ol className="ev-prog">
              {(s.groups ?? []).map((g) => (
                <li key={g.id}>
                  <h3>{pick(g.titleAr, g.titleEn)}</h3>
                  <p>{(ar || !g.itemsEn.length ? g.itemsAr : g.itemsEn).join(L("، ", ", "))}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>
      );

    default: {
      const isLocation = s.layout === "location";
      return (
        <section className={`${tone} ev-sec`}>
          <div className={`v2-wrap ev-split ${index % 2 ? "is-flip" : ""}`}>
            <div className="space-y-5">
              {heading}
              {lead}
              {isLocation ? (
                <Reveal y={20}>
                  <p className="v2-cap m-0">{pick(info.locationAr, info.locationEn)}</p>
                  <a href={WA} target="_blank" rel="noopener noreferrer" onClick={() => trackContactClick("whatsapp")} className="v2-btn v2-btn-ghost mt-5 h-12 px-6 text-base">
                    <MessageCircle size={18} /> {L("اطلب الموقع عبر واتساب", "Get directions on WhatsApp")}
                  </a>
                </Reveal>
              ) : null}
            </div>
            <Media id={s.media[0]} alt={title} className="ev-split-media" sizes="(min-width:1024px) 55vw, 100vw" />
          </div>
        </section>
      );
    }
  }
}

function Package({ section: s, tone, heading, lead }: { section: EventSection; tone: string; heading: React.ReactNode; lead: React.ReactNode }) {
  const { ar } = useL();
  const [active, setActive] = useState(0);
  const groups = s.groups ?? [];
  const on = groups[active]?.media ? active : groups.findIndex((g) => g.media);
  return (
    <section className={`${tone} ev-sec`}>
      <div className="v2-wrap">
        <div className="space-y-4">{heading}{lead}</div>
        <div className="ev-pack">
          {on >= 0 ? (
            <div className="ev-pack-photo v2-photo v2-photo-round" aria-hidden>
              {groups.map((g, i) => {
                if (!g.media) return null;
                const m = mediaSrc(g.media);
                return (
                  <div key={g.id} className={i === on ? "is-on" : ""}>
                    <Image src={m.thumb} alt="" fill quality={72} sizes="(min-width:1024px) 42vw, 100vw" className="object-cover" />
                  </div>
                );
              })}
            </div>
          ) : null}
          <div className="ev-pack-rows">
            {groups.map((g, i) => (
              <div key={g.id} className={`ev-pack-row ${i === on ? "is-on" : ""}`} onMouseEnter={() => setActive(i)} onClick={() => setActive(i)}>
                <h3>{ar ? g.titleAr : g.titleEn || g.titleAr}</h3>
                <ul>
                  {(ar || !g.itemsEn.length ? g.itemsAr : g.itemsEn).map((it) => <li key={it} className="v2-chip">{it}</li>)}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
