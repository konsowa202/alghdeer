"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, ImagePlus, Loader2, Play } from "lucide-react";
import { isUpload, mediaSrc, type EventMedia } from "@/lib/event-sections";

const MAX_SIDE = 1920;
const TARGET_BYTES = 1_400_000;

/** Shrinks a phone photo or a designer's export to a web-sized JPG before it is sent. */
async function toWebJpeg(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("تعذر فتح الصورة. اختر ملف JPG أو PNG.");
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.88, 0.75, 0.6]) {
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
    if (blob && (blob.size <= TARGET_BYTES || quality === 0.6)) return blob;
  }
  throw new Error("تعذر تجهيز الصورة.");
}

/** Pictures the team uploaded, newest first, shared by every picker on the screen. */
export function useEventUploads() {
  const [keys, setKeys] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    fetch("/api/events/media", { credentials: "include", cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { keys: [] }))
      .then((b: { keys?: string[] }) => alive && setKeys((now) => [...now, ...(b.keys ?? []).filter((k) => !now.includes(k))]))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);
  async function upload(file: File): Promise<string> {
    const blob = await toWebJpeg(file);
    const res = await fetch("/api/events/media", { method: "POST", credentials: "include", headers: { "Content-Type": "image/jpeg" }, body: blob });
    const body = (await res.json().catch(() => ({}))) as { key?: string; error?: string };
    if (!res.ok || !body.key) throw new Error(body.error || "تعذر رفع الصورة. حاول مرة ثانية.");
    setKeys((now) => [body.key!, ...now]);
    return body.key;
  }
  return { keys, upload };
}

export type EventUploads = ReturnType<typeof useEventUploads>;

export default function EventMediaPicker({
  options, selected, max, used, uploads, tall = false, onChange,
}: {
  options: EventMedia[];
  selected: string[];
  max: number;
  used?: Set<string>;
  uploads: EventUploads;
  /** Poster-shaped tiles that show the whole picture. */
  tall?: boolean;
  onChange: (v: string[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const latest = useRef({ selected, onChange });
  latest.current = { selected, onChange };

  async function send(file?: File) {
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      const key = await uploads.upload(file);
      // A new picture takes the place of the one shown now; with room for more it still replaces, as staff expect when swapping an ad.
      latest.current.onChange([key, ...latest.current.selected.slice(1)].slice(0, max));
    } catch (e) {
      setError(e instanceof Error ? e.message : "تعذر رفع الصورة.");
    } finally {
      setBusy(false);
    }
  }

  const all: EventMedia[] = [...uploads.keys.map((key) => ({ key, label: "صورة مرفوعة" })), ...options];
  for (const key of selected) if (isUpload(key) && !uploads.keys.includes(key)) all.unshift({ key, label: "صورة مرفوعة" });

  return (
    <div>
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        className="mb-2 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#cba135] px-3 py-2.5 text-sm font-black text-black hover:bg-[#dcb64f] disabled:opacity-60"
      >
        {busy ? <Loader2 size={16} className="animate-spin" /> : <ImagePlus size={16} />} {busy ? "جاري الرفع..." : "رفع صورة من جهازك"}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        aria-label="رفع صورة من جهازك"
        className="hidden"
        onChange={(e) => {
          void send(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {error ? <p role="alert" className="mb-2 text-xs font-bold text-red-300">{error}</p> : null}
      <div className="grid grid-cols-3 gap-2">
        {all.map((m) => {
          const at = selected.indexOf(m.key);
          const on = at >= 0;
          return (
            <button
              key={m.key}
              type="button"
              title={m.label}
              aria-label={m.label}
              aria-pressed={on}
              onClick={() => onChange(on ? selected.filter((k) => k !== m.key) : max === 1 ? [m.key] : [...selected, m.key].slice(-max))}
              className={`relative ${tall ? "aspect-[9/16]" : "aspect-[4/3]"} overflow-hidden rounded-lg border-2 bg-black/40 ${on ? "border-[#cba135]" : "border-transparent hover:border-white/40"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={mediaSrc(m.key).thumb} alt="" loading="lazy" className={`h-full w-full ${tall ? "object-contain" : "object-cover"}`} />
              {m.video ? <Play size={14} className="absolute bottom-1.5 left-1.5 fill-white text-white drop-shadow" /> : null}
              {on ? (
                <span className="absolute right-1 top-1 grid h-5 w-5 place-items-center rounded-full bg-[#cba135] text-[11px] font-black text-black">
                  {max > 1 ? at + 1 : <Check size={12} strokeWidth={3} />}
                </span>
              ) : used?.has(m.key) ? (
                <span className="absolute inset-x-0 bottom-0 bg-black/70 py-0.5 text-center text-[10px] font-bold text-white">مستخدمة</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
