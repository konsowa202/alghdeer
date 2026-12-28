"use client";

import React from "react";
import { MotionConfig } from "framer-motion";
import { useLanguage } from "@/context/LanguageContext";
import { Hero, Manifesto, Nav, Ticker } from "./Top";
import Cinema from "./Cinema";
import Finale from "./Finale";
import UpcomingEvents from "./UpcomingEvents";
import { EVENT_AD_CSS, EventAdBanner, EventAdBar, type FeaturedEvent } from "./EventAd";
import Evening from "./Evening";
import { MapExplorer, NumbersBand } from "./Camp";
import { Occasions } from "./Life";
import { Booking, Clients, Foot } from "./Bottom";
import { V2_CSS } from "./styles";

export default function V2Landing({ featured }: { featured?: FeaturedEvent }) {
  const { lang } = useLanguage();
  return (
    <MotionConfig reducedMotion="user">
      <style dangerouslySetInnerHTML={{ __html: V2_CSS + (featured ? EVENT_AD_CSS : "") }} />
      <div className={featured ? "v2 has-ad" : "v2"} dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
        <Nav ad={featured ? <EventAdBar event={featured} /> : null} />
        <main>
          <Hero />
          {featured ? <EventAdBanner event={featured} /> : null}
          <Clients />
          <Finale />
          <UpcomingEvents except={featured?.slug} />
          <Manifesto />
          <Ticker />
          <Evening />
          <Cinema />
          <MapExplorer />
          <NumbersBand />
          <Occasions />
          <Booking />
        </main>
        <Foot />
      </div>
    </MotionConfig>
  );
}
