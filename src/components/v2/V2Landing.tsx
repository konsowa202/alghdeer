"use client";

import React from "react";
import { MotionConfig } from "framer-motion";
import { useLanguage } from "@/context/LanguageContext";
import { Hero, Manifesto, Nav, Ticker } from "./Top";
import Cinema from "./Cinema";
import Finale from "./Finale";
import UpcomingEvents from "./UpcomingEvents";
import PartyFeature, { type FeaturedEvent } from "./PartyFeature";
import Evening from "./Evening";
import { MapExplorer, NumbersBand } from "./Camp";
import { Occasions } from "./Life";
import { Booking, Clients, Foot } from "./Bottom";
import { V2_CSS } from "./styles";

export default function V2Landing({ featured }: { featured?: FeaturedEvent }) {
  const { lang } = useLanguage();
  return (
    <MotionConfig reducedMotion="user">
      <style dangerouslySetInnerHTML={{ __html: V2_CSS }} />
      <div className="v2" dir={lang === "ar" ? "rtl" : "ltr"} lang={lang}>
        <Nav />
        <main>
          {featured ? <PartyFeature event={featured} /> : null}
          <Hero />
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
