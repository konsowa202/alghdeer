"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { MotionConfig } from "framer-motion";
import { MessageCircle } from "lucide-react";
import { trackContactClick } from "@/lib/analytics";
import type { PublicEventCampaign } from "@/lib/events-types";
import { useL } from "../kit";
import { PolicyLinks } from "../PolicyLinks";
import { V2_CSS } from "../styles";
import { WA } from "../Top";
import EventSectionView from "./EventSections";
import RegisterCard from "./RegisterCard";
import { EVENT_CSS } from "./styles";

/** Public event page assembled from the sections staff arranged in the dashboard. */
export default function EventLandingView({ event }: { event: PublicEventCampaign }) {
  const { ar, L, lang, setLang } = useL();
  const book = useRef<HTMLDivElement>(null);
  const withPosters = event.sections[0]?.layout === "posters";
  const [bar, setBar] = useState(true);

  useEffect(() => {
    if (!book.current) return;
    const io = new IntersectionObserver(([e]) => setBar(!e.isIntersecting && e.boundingClientRect.top > 0), {
      // keep the button until a good part of the form is on screen, not just its top edge
      rootMargin: "0px 0px -35% 0px",
    });
    io.observe(book.current);
    return () => io.disconnect();
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <style dangerouslySetInnerHTML={{ __html: V2_CSS + EVENT_CSS }} />
      <div className={`v2 ${withPosters ? "ev-blue" : ""}`} dir={ar ? "rtl" : "ltr"} lang={lang}>
        <header className="v2-nav v2-nav-solid">
          <div className="v2-wrap flex h-16 items-center justify-between gap-4 sm:h-[76px]">
            <Link href="/" className="shrink-0" aria-label="ALGHDEER camp">
              <Image src="/logo-black.png" alt="ALGHDEER camp" width={190} height={30} className="h-6 w-auto sm:h-7" priority />
            </Link>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setLang(ar ? "en" : "ar")} className="v2-btn v2-btn-ghost h-10 px-3.5 text-sm" aria-label={ar ? "Switch to English" : "التبديل إلى العربية"}>
                {ar ? "EN" : "عربي"}
              </button>
              <a href="#book" className="v2-btn v2-btn-ink h-10 px-5 text-sm">{L("احجز", "Book")}</a>
            </div>
          </div>
        </header>

        <main>
          {event.sections.map((s, i) => (
            <EventSectionView
              key={s.id}
              section={s}
              info={event}
              index={i}
              booking={s.layout === "posters" ? <div id="book" ref={book} className="ev-book"><RegisterCard event={event} /></div> : undefined}
            />
          ))}
          {withPosters ? null : <section className="v2-paper ev-sec">
            <div id="book" ref={book} className="ev-book v2-wrap">
              <div className="mx-auto max-w-4xl">
                <h2 className="ev-h">{L("احجز تذكرتك", "Book your ticket")}</h2>
                <RegisterCard event={event} />
              </div>
            </div>
          </section>}
        </main>

        <footer className="ev-foot v2-paper border-t border-[rgba(140,106,28,0.22)] py-6">
          <div className="v2-wrap flex flex-wrap items-center justify-between gap-3 text-sm text-[#5C4A36]">
            <span>© {new Date().getFullYear()} ALGHDEER camp</span>
            <span className="flex flex-wrap gap-x-5 gap-y-1"><PolicyLinks /></span>
            <a href={WA} target="_blank" rel="noopener noreferrer" onClick={() => trackContactClick("whatsapp")} className="inline-flex items-center gap-1.5 font-bold text-[#1F1812] hover:text-[#B5382A]">
              <MessageCircle size={15} /> <span dir="ltr">+966594322226</span>
            </a>
          </div>
        </footer>

        <div className={`ev-bar ${bar ? "" : "is-off"}`}>
          <a href="#book" className="v2-btn v2-btn-ember h-12 w-full text-base">{L("احجز تذكرتك", "Book your ticket")}</a>
        </div>
      </div>
    </MotionConfig>
  );
}
