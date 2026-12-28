import { randomBytes } from "node:crypto";
import { sniffImage } from "./event-media-store";
import { dbRequest, findQuote } from "./events-store";

/** Transfer receipts: one private row each, linked from the registration's history. Only staff can open them. */
const PREFIX = "EVTRCP-";
export const MAX_RECEIPT_BYTES = 3_000_000;
const MAX_PER_REGISTRATION = 5;

type HistoryEntry = { type?: string; id?: string; mime?: string; data?: string };

export function sniffReceipt(b: Buffer): string | null {
  return b.subarray(0, 5).toString("latin1") === "%PDF-" ? "application/pdf" : sniffImage(b);
}

export type SaveReceiptResult = { ok: true; receipt: { id: string; at: string } } | { ok: false; error: string; status: number };

export async function saveReceipt(slug: string, regId: string, token: string, data: Buffer, mime: string): Promise<SaveReceiptResult> {
  const lookup = () => findQuote(slug, regId, token);
  let found = await lookup();
  if (!found || found.meta.priceStage !== "accepted" || found.row.status === "cancelled") {
    return { ok: false, error: "لم نجد هذا الطلب. أرسل الإيصال على الواتساب.", status: 404 };
  }
  const count = (h: unknown) => (Array.isArray(h) ? (h as HistoryEntry[]).filter((e) => e?.type === "receipt").length : 0);
  if (count(found.row.history) >= MAX_PER_REGISTRATION) {
    return { ok: false, error: "وصلتنا إيصالاتك. لو تحتاج ترسل غيرها، أرسلها على الواتساب.", status: 409 };
  }

  const at = new Date().toISOString();
  const id = `${regId}-${randomBytes(6).toString("hex")}`;
  await dbRequest("?select=id", {
    method: "POST",
    headers: { Prefer: "return=representation" },
    body: JSON.stringify({
      id: PREFIX + id, name: "Transfer receipt", phone: "—", email: "", company: "System", group_size: 1, notes: "",
      preferred_at: at, status: "completed", source: "website", created_at: at, updated_at: at,
      history: [{ type: "receipt_file", mime, data: data.toString("base64") }],
    }),
  });

  // Staff may be confirming the same registration right now: write only over the version that was read.
  for (let attempt = 0; attempt < 4 && found; attempt++) {
    const history = [...(found.row.history as unknown[]), { type: "receipt", id, at }];
    const lock = found.row.updated_at ? `eq.${encodeURIComponent(found.row.updated_at)}` : "is.null";
    const res = await dbRequest(`?id=eq.${regId}&updated_at=${lock}&select=id`, {
      method: "PATCH",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({ history, updated_at: new Date().toISOString() }),
    });
    if (((await res.json()) as unknown[]).length > 0) return { ok: true, receipt: { id, at } };
    found = await lookup();
  }
  await dbRequest(`?id=eq.${PREFIX}${id}`, { method: "DELETE" }).catch(() => undefined);
  return { ok: false, error: "تعذر رفع الإيصال. حاول مرة ثانية.", status: 409 };
}

export async function readReceipt(id: string, staffToken: string): Promise<{ mime: string; data: Buffer } | null> {
  if (!/^EVT-[A-Z0-9]{6}-[a-f0-9]{12}$/.test(id)) return null;
  const res = await dbRequest(`?id=eq.${PREFIX}${id}&select=id,history&limit=1`, {}, staffToken);
  const file = ((await res.json()) as { history?: HistoryEntry[] }[])[0]?.history?.[0];
  if (file?.type !== "receipt_file" || !file.mime || !file.data) return null;
  return { mime: file.mime, data: Buffer.from(file.data, "base64") };
}
