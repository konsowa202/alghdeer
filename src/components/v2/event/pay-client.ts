import type { CardFormConfig } from "@/lib/event-payments";
import type { EventRegistrationRecord } from "@/lib/events-types";

/** The payment page's address; without one the request is already settled and only the registration comes back. */
export type PayStart = { url?: string; form?: CardFormConfig; registration?: EventRegistrationRecord; error?: string };

async function post<T>(slug: string, path: string, body: unknown): Promise<T & { error?: string; code: number }> {
  const res = await fetch(`/api/events/${encodeURIComponent(slug)}/register/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  return { ...data, code: res.status };
}

export const requestPayment = (slug: string, id: string, token: string, lang: "ar" | "en") =>
  post<PayStart>(slug, "pay", { id, token, lang });

/** Without an id the server uses the cookie set when the payment page was opened. */
export const requestStatus = (slug: string, id?: string, token?: string) =>
  post<{ registration?: EventRegistrationRecord; image?: string }>(slug, "status", id && token ? { id, token } : {});
