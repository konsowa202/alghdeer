import type { PublicEventCampaign } from "./events-types";
import { EVENT_MEDIA, EVENT_POSTERS, isUpload } from "./event-sections";

/** How an event is advertised on the home page. Empty texts and image fall back to the event's own. */
export type EventHomeAd = {
  bar: boolean;
  banner: boolean;
  titleAr: string;
  titleEn: string;
  textAr: string;
  textEn: string;
  buttonAr: string;
  buttonEn: string;
  image: string;
};

export type FeaturedEvent = Pick<
  PublicEventCampaign,
  "slug" | "titleAr" | "titleEn" | "eventDate" | "locationAr" | "locationEn" | "isOpen" | "spotsLeft"
> & Pick<EventHomeAd, "bar" | "banner" | "textAr" | "textEn" | "buttonAr" | "buttonEn"> & { poster: string };

export const isAdImage = (key: string) =>
  isUpload(key) || EVENT_POSTERS.some((p) => p.key === key) || EVENT_MEDIA.some((m) => m.key === key && !m.video);

export function sanitizeHomeAd(input: unknown): EventHomeAd | undefined {
  if (!input || typeof input !== "object") return undefined;
  const o = input as Record<string, unknown>;
  const text = (v: unknown, max: number) =>
    typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "";
  return {
    bar: o.bar === true,
    banner: o.banner === true,
    titleAr: text(o.titleAr, 80),
    titleEn: text(o.titleEn, 80),
    textAr: text(o.textAr, 200),
    textEn: text(o.textEn, 200),
    buttonAr: text(o.buttonAr, 30),
    buttonEn: text(o.buttonEn, 30),
    image: typeof o.image === "string" && isAdImage(o.image) ? o.image : "",
  };
}

type AdSource = Pick<
  PublicEventCampaign,
  "slug" | "titleAr" | "titleEn" | "subtitleAr" | "subtitleEn" | "eventDate" | "locationAr" | "locationEn" | "isOpen" | "sections" | "homeAd"
> & { spotsLeft?: number | null };

export const pagePoster = (e: Pick<AdSource, "sections">) =>
  e.sections[0]?.layout === "posters" ? e.sections[0].media[0] ?? "" : "";

/** Until staff choose, an event whose page opens with an ad is advertised and others are not. */
export function homeAdOf(e: Pick<AdSource, "homeAd" | "sections">): EventHomeAd {
  const on = Boolean(pagePoster(e));
  return e.homeAd ?? { bar: on, banner: on, titleAr: "", titleEn: "", textAr: "", textEn: "", buttonAr: "", buttonEn: "", image: "" };
}

export function toFeatured(e: AdSource, ad = homeAdOf(e)): FeaturedEvent {
  return {
    slug: e.slug, eventDate: e.eventDate, locationAr: e.locationAr, locationEn: e.locationEn, isOpen: e.isOpen, spotsLeft: e.spotsLeft ?? null,
    bar: ad.bar, banner: ad.banner, buttonAr: ad.buttonAr, buttonEn: ad.buttonEn,
    titleAr: ad.titleAr || e.titleAr,
    titleEn: ad.titleEn || e.titleEn,
    textAr: ad.textAr || e.subtitleAr,
    textEn: ad.textEn || e.subtitleEn,
    poster: ad.image || pagePoster(e),
  };
}
