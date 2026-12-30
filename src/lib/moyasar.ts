/** Moyasar hosted invoices. Server only: the secret key never reaches the browser. */
const API = "https://api.moyasar.com/v1";

export type MoyasarPayment = {
  id: string;
  status: string;
  amount: number;
  currency: string;
  created_at?: string;
  updated_at?: string;
  source?: {
    type?: string;
    company?: string;
    number?: string;
    message?: string | null;
    reference_number?: string | null;
    authorization_code?: string | null;
    response_code?: string | null;
  };
};

export type MoyasarInvoice = {
  id: string;
  status: string;
  amount: number;
  currency: string;
  url: string;
  metadata?: Record<string, string> | null;
  payments?: MoyasarPayment[] | null;
};

function secretKey(): string {
  const key = process.env.MOYASAR_SECRET_KEY?.trim() ?? "";
  // A test key on the live site would hand out real tickets for test cards.
  if (process.env.VERCEL_ENV === "production") return key.startsWith("sk_live_") ? key : "";
  return key.startsWith("sk_") ? key : "";
}

/** Made to be seen by browsers: it can only create payments. Without it the guest pays on Moyasar's own page. */
export function publishableKey(): string {
  const key = process.env.MOYASAR_PUBLISHABLE_KEY?.trim() ?? "";
  const mode = secretKey().startsWith("sk_live_") ? "pk_live_" : "pk_test_";
  return secretKey() && key.startsWith(mode) ? key : "";
}

export function onlinePaymentEnabled(): boolean {
  return secretKey() !== "";
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const key = secretKey();
  if (!key) throw new Error("Moyasar is not configured.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10_000);
  try {
    const res = await fetch(`${API}/${path}`, {
      method,
      headers: {
        Authorization: `Basic ${Buffer.from(`${key}:`).toString("base64")}`,
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      cache: "no-store",
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Moyasar ${method} failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

export function createInvoice(input: {
  amount: number;
  description: string;
  callbackUrl: string;
  successUrl: string;
  backUrl: string;
  expiresAt: string;
  metadata: Record<string, string>;
}): Promise<MoyasarInvoice> {
  return call("POST", "invoices", {
    amount: input.amount,
    currency: "SAR",
    description: input.description,
    callback_url: input.callbackUrl,
    success_url: input.successUrl,
    back_url: input.backUrl,
    expired_at: input.expiresAt,
    metadata: input.metadata,
  });
}

export const fetchInvoice = (id: string) => call<MoyasarInvoice>("GET", `invoices/${encodeURIComponent(id)}`);
export const cancelInvoice = (id: string) => call<MoyasarInvoice>("PUT", `invoices/${encodeURIComponent(id)}/cancel`);
