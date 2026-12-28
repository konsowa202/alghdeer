import { unstable_cache } from "next/cache";
import V2Landing from "@/components/v2/V2Landing";
import { listPublicLandingEvents } from "@/lib/events-store";
import { homeAdOf, toFeatured, type FeaturedEvent } from "@/lib/home-ad";

// Rendered ahead and refreshed every minute, so the event is in the page itself and nothing jumps on load.
export const revalidate = 60;

const landingEvents = unstable_cache(listPublicLandingEvents, ["home-landing-events"], { revalidate: 60, tags: ["home-events"] });

/** The nearest landing event advertised on the home page; the ad disappears the morning after. */
async function featuredEvent(): Promise<FeaturedEvent | undefined> {
  try {
    const event = (await landingEvents()).find((e) => {
      const ad = homeAdOf(e);
      return (ad.bar || ad.banner) && Date.parse(e.eventDate) + 8 * 3600000 > Date.now();
    });
    return event && toFeatured(event);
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
