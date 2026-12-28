import { unstable_cache } from "next/cache";
import V2Landing from "@/components/v2/V2Landing";
import type { FeaturedEvent } from "@/components/v2/PartyFeature";
import { listPublicLandingEvents } from "@/lib/events-store";

// Rendered ahead and refreshed every minute, so the event is in the page itself and nothing jumps on load.
export const revalidate = 60;

const landingEvents = unstable_cache(listPublicLandingEvents, ["home-landing-events"], { revalidate: 60 });

/** The nearest landing event that has an ad; it leaves the top of the page the morning after. */
async function featuredEvent(): Promise<FeaturedEvent | undefined> {
  try {
    const event = (await landingEvents()).find(
      (e) => e.sections[0]?.layout === "posters" && e.sections[0].media[0] && Date.parse(e.eventDate) + 8 * 3600000 > Date.now()
    );
    if (!event) return undefined;
    const { slug, titleAr, titleEn, subtitleAr, subtitleEn, eventDate, locationAr, locationEn, isOpen, spotsLeft } = event;
    return { slug, titleAr, titleEn, subtitleAr, subtitleEn, eventDate, locationAr, locationEn, isOpen, spotsLeft, poster: event.sections[0]!.media[0]! };
  } catch (error) {
    console.error("[home] featured event:", error);
    return undefined;
  }
}

// Home page: "desert paper" identity (V2). The previous home components are kept
// in src/components for now but no longer rendered.
export default async function Home() {
  return <V2Landing featured={await featuredEvent()} />;
}
