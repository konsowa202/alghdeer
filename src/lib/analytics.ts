"use client";

import posthog from "posthog-js";

const ADS_BOOKING_CONVERSION = "AW-18563757916/uZxsCPq20bUdENzu8ZNF";

type AnalyticsWindow = Window & {
  gtag?: (...args: unknown[]) => void;
  fbq?: (...args: unknown[]) => void;
  ttq?: {
    track?: (event: string, params?: Record<string, unknown>) => void;
  };
};

function gtag(...args: unknown[]) {
  if (typeof window === "undefined") return;
  const analyticsWindow = window as AnalyticsWindow;
  if (typeof analyticsWindow.gtag === "function") {
    analyticsWindow.gtag(...args);
  }
}

/** Call once only after the server confirms the booking was saved. */
export function trackBooking({ occasion, guests }: { occasion: string; guests: number }) {
  try {
    const occasionClean = String(occasion || "").slice(0, 100);
    const guestsClean = Number(guests) || 0;

    gtag("event", "booking_submitted", {
      occasion: occasionClean,
      guests: guestsClean,
    });
    gtag("event", "conversion", { send_to: ADS_BOOKING_CONVERSION });

    if (typeof window !== "undefined") {
      const w = window as AnalyticsWindow;
      if (typeof w.fbq === "function") {
        w.fbq("track", "Lead", {
          content_name: occasionClean || "ALGHDEER Camp Booking",
          content_category: "Booking Inquiry",
          num_items: guestsClean,
        });
      }
      if (w.ttq && typeof w.ttq.track === "function") {
        w.ttq.track("Lead", {
          content_name: occasionClean || "ALGHDEER Camp Booking",
          content_type: "product",
          quantity: guestsClean,
        });
      }
      posthog.capture("Lead", {
        occasion: occasionClean || "ALGHDEER Camp Booking",
        guests: guestsClean,
      });
    }
  } catch {
    // Analytics must never interrupt a successful booking.
  }
}

/** Analytics contact clicks; these are not Google Ads conversions. */
export function trackContactClick(kind: "whatsapp" | "phone") {
  try {
    const eventName = kind === "whatsapp" ? "whatsapp_click" : "phone_click";
    gtag("event", eventName);
    posthog.capture(eventName);
  } catch {
    // Tracking must never prevent the contact link from opening.
  }
}
