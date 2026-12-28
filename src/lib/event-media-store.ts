import { randomBytes } from "node:crypto";
import { dbRequest } from "./events-store";

/** Uploaded event pictures: one row each, kept out of every bookings list. */
const PREFIX = "EVTIMG-";
export const MAX_UPLOAD_BYTES = 2_000_000;

type Row = { id: string; history?: { type?: string; mime?: string; data?: string }[] };

/** The real type from the file's first bytes; the browser's claim is not trusted. */
export function sniffImage(b: Buffer): string | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

export async function saveEventImage(data: Buffer, mime: string, token: string): Promise<string> {
  const id = randomBytes(8).toString("hex");
  const now = new Date().toISOString();
  await dbRequest(
    "?select=id",
    {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        id: PREFIX + id, name: "Event image", phone: "—", email: "", company: "System", group_size: 1, notes: "",
        preferred_at: now, status: "completed", source: "staff", created_at: now, updated_at: now,
        history: [{ type: "event_image", mime, data: data.toString("base64") }],
      }),
    },
    token
  );
  return `u:${id}`;
}

export async function listEventImages(token: string): Promise<string[]> {
  const res = await dbRequest(`?id=like.${PREFIX}*&select=id&order=created_at.desc&limit=60`, {}, token);
  return ((await res.json()) as Row[]).map((r) => `u:${r.id.slice(PREFIX.length)}`);
}

export async function readEventImage(id: string): Promise<{ mime: string; data: Buffer } | null> {
  if (!/^[a-f0-9]{16}$/.test(id)) return null;
  const res = await dbRequest(`?id=eq.${PREFIX}${id}&select=id,history&limit=1`);
  const image = ((await res.json()) as Row[])[0]?.history?.[0];
  if (image?.type !== "event_image" || !image.mime || !image.data) return null;
  return { mime: image.mime, data: Buffer.from(image.data, "base64") };
}
