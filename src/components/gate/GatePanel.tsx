"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import jsQR from "jsqr";
import { Camera, CheckCircle2, LogOut, Minus, Plus, QrCode, RotateCcw, ShieldAlert, SwitchCamera } from "lucide-react";
import { formatDateTime } from "@/lib/format-date";

type GateTicket = {
  id: string;
  name: string;
  event: string;
  preferredAt: string;
  guests: number;
  given: number;
  active: boolean;
  reason: string | null;
};
type Detector = { detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>> };

const DAY_MS = 86_400_000;
const bands = (n: number) => (n === 1 ? "إسورة واحدة" : n === 2 ? "إسورتين" : n <= 10 ? `${n} أساور` : `${n} إسورة`);

function cameraMessage(error: unknown): string {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") return "الكاميرا غير مسموح بها. فعّلها من إعدادات المتصفح ثم حاول مرة أخرى.";
  if (name === "NotFoundError") return "لا توجد كاميرا في هذا الجهاز. اكتب رقم التذكرة بالأسفل.";
  if (name === "NotReadableError") return "الكاميرا مستخدمة في تطبيق آخر. أغلقه ثم حاول مرة أخرى.";
  return "تعذر تشغيل الكاميرا. اكتب رقم التذكرة بالأسفل.";
}

export default function GatePanel() {
  const [ticket, setTicket] = useState<GateTicket | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [count, setCount] = useState(1);
  const [lastGiven, setLastGiven] = useState(0);
  const [code, setCode] = useState("");
  const [cameraOn, setCameraOn] = useState(false);
  const [facing, setFacing] = useState<"environment" | "user">("environment");
  const [canFlip, setCanFlip] = useState(false);
  const [cameraError, setCameraError] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  // The camera keeps running behind an open ticket, but reads nothing until the next one.
  const pausedRef = useRef(false);
  // The ticket just closed may still be in front of the camera, so it is skipped for a moment.
  const closedRef = useRef({ code: "", until: 0 });
  const audioRef = useRef<AudioContext | null>(null);

  const signal = useCallback((good: boolean) => {
    navigator.vibrate?.(good ? 80 : [120, 80, 120]);
    const ctx = audioRef.current;
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = good ? 1046 : 240;
    gain.gain.value = 0.15;
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (good ? 0.18 : 0.4));
  }, []);

  const request = useCallback(async (url: string, init?: RequestInit) => {
    const res = await fetch(url, { cache: "no-store", ...init });
    if (res.status === 401) window.location.href = "/dashboard/login";
    const data = (await res.json().catch(() => ({}))) as { ticket?: GateTicket; error?: string };
    return { ...data, error: res.ok ? "" : data.error || "تعذر الاتصال. حاول مرة أخرى." };
  }, []);

  const open = useCallback(
    async (raw: string) => {
      pausedRef.current = true;
      setBusy(true);
      setError("");
      setLastGiven(0);
      try {
        const data = await request(`/api/gate?code=${encodeURIComponent(raw.trim())}`);
        setTicket(data.ticket ?? null);
        setError(data.error);
        const left = data.ticket ? data.ticket.guests - data.ticket.given : 0;
        setCount(Math.max(1, left));
        signal(Boolean(data.ticket?.active) && left > 0);
        if (data.ticket) window.scrollTo({ top: 0 });
      } catch {
        setTicket(null);
        setError("انقطع الاتصال. حاول مرة أخرى.");
        signal(false);
      } finally {
        setBusy(false);
      }
    },
    [request, signal]
  );

  function next() {
    setTicket(null);
    setError("");
    setCode("");
    setLastGiven(0);
    closedRef.current.until = Date.now() + 3000;
    pausedRef.current = false;
    void videoRef.current?.play().catch(() => {});
  }

  async function give(delta: number) {
    if (!ticket || busy) return;
    setBusy(true);
    setError("");
    try {
      const data = await request("/api/gate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: ticket.id, delta }),
      });
      if (data.ticket) {
        setTicket(data.ticket);
        setCount(Math.max(1, data.ticket.guests - data.ticket.given));
      }
      setError(data.error);
      if (!data.error) setLastGiven(Math.max(0, delta));
      signal(!data.error);
    } catch {
      setError("انقطع الاتصال. امسح التذكرة مرة أخرى وتأكد من العدد قبل تسليم الأساور.");
      signal(false);
    } finally {
      setBusy(false);
    }
  }

  function startCamera() {
    setCameraError("");
    try {
      audioRef.current ??= new AudioContext();
      void audioRef.current.resume();
    } catch {}
    setCameraOn(true);
  }

  useEffect(() => {
    if (!cameraOn) return;
    let cancelled = false;
    let timer = 0;
    let stream: MediaStream | null = null;
    const Ctor = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector })
      .BarcodeDetector;
    let detector = Ctor ? new Ctor({ formats: ["qr_code"] }) : null;
    const canvas = document.createElement("canvas");

    async function read(video: HTMLVideoElement): Promise<string> {
      if (detector) {
        try {
          return (await detector.detect(video))[0]?.rawValue?.trim() ?? "";
        } catch {
          detector = null;
        }
      }
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return "";
      ctx.drawImage(video, 0, 0);
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      return jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" })?.data.trim() ?? "";
    }

    async function loop() {
      const video = videoRef.current;
      if (video && !pausedRef.current && video.readyState >= 2 && video.videoWidth > 0) {
        const value = await read(video).catch(() => "");
        const justClosed = value === closedRef.current.code && Date.now() < closedRef.current.until;
        if (value && !justClosed && !cancelled && !pausedRef.current) {
          closedRef.current = { code: value, until: 0 };
          await open(value);
        }
      }
      if (!cancelled) timer = window.setTimeout(loop, 150);
    }

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error("unsupported");
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) return stream.getTracks().forEach((t) => t.stop());
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        void loop();
        // Devices are only listed in full once the camera has been allowed.
        const devices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
        if (!cancelled) setCanFlip(devices.filter((d) => d.kind === "videoinput").length > 1);
      } catch (err) {
        if (cancelled) return;
        setCameraError(cameraMessage(err));
        setCameraOn(false);
      }
    })();

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [cameraOn, facing, open]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    window.location.href = "/dashboard/login";
  }

  const left = ticket ? Math.max(0, ticket.guests - ticket.given) : 0;
  const state = !ticket ? null : !ticket.active ? "blocked" : left === 0 ? "full" : "ok";
  const otherDay = ticket ? Math.abs(Date.now() - Date.parse(ticket.preferredAt)) > DAY_MS : false;

  return (
    <main dir="rtl" className="min-h-screen bg-[#0b0c10] text-white">
      <div className="mx-auto flex w-full max-w-md flex-col gap-4 px-4 pb-10 pt-4">
        <header className="flex items-center justify-between">
          <Image src="/logo-dark-bg.png" alt="الغدير كامب" width={1205} height={190} className="h-auto w-36" priority />
          <button
            type="button"
            onClick={() => void logout()}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm text-white/65 hover:bg-white/5"
          >
            <LogOut size={16} /> خروج
          </button>
        </header>

        {error ? (
          <div role="alert" className="flex items-start gap-3 rounded-2xl border border-red-400/40 bg-red-500/15 p-4 font-bold leading-7 text-red-100">
            <ShieldAlert size={22} className="mt-0.5 shrink-0 text-red-400" />
            <span>{error}</span>
          </div>
        ) : null}

        {ticket ? (
          <section className="overflow-hidden rounded-3xl border border-white/10 bg-white/[0.04]">
            <div
              role="status"
              className={`px-5 py-4 text-center text-xl font-black ${
                state === "ok" ? "bg-emerald-500 text-black" : state === "full" ? "bg-amber-400 text-black" : "bg-red-600 text-white"
              }`}
            >
              {state === "ok" ? "تذكرة سليمة" : state === "full" ? "تم تسليم كل الأساور" : "ممنوع الدخول"}
            </div>

            <div className="space-y-5 p-5">
              <div className="text-center">
                <h1 className="break-words text-2xl font-black leading-snug">{ticket.name}</h1>
                <p dir="ltr" className="mt-1 font-mono text-lg font-bold tracking-wider text-[#e5c979]">{ticket.id}</p>
                <p className="mt-2 text-sm leading-6 text-white/65">
                  {ticket.event ? <span className="block">{ticket.event}</span> : null}
                  <span className="block">{formatDateTime(ticket.preferredAt)}</span>
                </p>
              </div>

              {state === "blocked" && ticket.reason ? (
                <p className="text-center text-sm leading-7 text-red-200">{ticket.reason}</p>
              ) : null}
              {otherDay && state !== "blocked" ? (
                <p className="rounded-xl bg-amber-400/15 p-3 text-center text-sm font-bold text-amber-200">
                  انتبه: موعد هذه التذكرة ليس اليوم.
                </p>
              ) : null}

              <dl className="grid grid-cols-3 gap-2 text-center">
                {[
                  ["الأشخاص", ticket.guests],
                  ["استلموا", ticket.given],
                  ["المتبقي", left],
                ].map(([label, value]) => (
                  <div key={label} className="flex flex-col-reverse rounded-2xl bg-black/35 py-3">
                    <dt className="text-xs text-white/65">{label}</dt>
                    <dd className="text-3xl font-black">{value}</dd>
                  </div>
                ))}
              </dl>

              {state === "ok" ? (
                <div className="space-y-3">
                  {left > 1 ? (
                    <div className="flex items-center justify-center gap-5">
                      <button type="button" aria-label="أقل" disabled={count <= 1} onClick={() => setCount((c) => Math.max(1, c - 1))} className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 disabled:opacity-30">
                        <Minus size={22} />
                      </button>
                      <span className="w-14 text-center text-4xl font-black" aria-live="polite">{count}</span>
                      <button type="button" aria-label="أكثر" disabled={count >= left} onClick={() => setCount((c) => Math.min(left, c + 1))} className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 disabled:opacity-30">
                        <Plus size={22} />
                      </button>
                    </div>
                  ) : null}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void give(Math.min(count, left))}
                    className="flex min-h-16 w-full items-center justify-center gap-2 rounded-2xl bg-emerald-500 text-lg font-black text-black disabled:opacity-50"
                  >
                    <CheckCircle2 size={22} /> تسليم {bands(Math.min(count, left))}
                  </button>
                </div>
              ) : null}

              {lastGiven > 0 ? (
                <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-500/10 px-4 py-2 text-sm font-bold text-emerald-200">
                  <span>تم تسليم {bands(lastGiven)}</span>
                  <button type="button" disabled={busy} onClick={() => void give(-lastGiven)} className="inline-flex min-h-11 items-center gap-1.5 text-white/75 disabled:opacity-50">
                    <RotateCcw size={15} /> تراجع
                  </button>
                </div>
              ) : null}

              <button type="button" disabled={busy} onClick={next} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[#cba135] text-base font-black text-black disabled:opacity-50">
                <QrCode size={20} /> التذكرة التالية
              </button>
            </div>
          </section>
        ) : null}

        <section className={ticket ? "hidden" : "space-y-4"}>
          <div className="relative aspect-[3/4] max-h-[60vh] w-full overflow-hidden rounded-3xl border border-white/10 bg-black">
            <video ref={videoRef} autoPlay playsInline muted className={`h-full w-full object-cover ${cameraOn ? "" : "hidden"} ${facing === "user" ? "-scale-x-100" : ""}`} />
            {cameraOn ? (
              <>
                <div className="pointer-events-none absolute inset-0 m-auto h-56 w-56 rounded-3xl border-4 border-[#e5c979] shadow-[0_0_0_999px_rgba(0,0,0,0.45)]" />
                {canFlip ? (
                  <button
                    type="button"
                    aria-label="قلب الكاميرا"
                    onClick={() => setFacing((f) => (f === "environment" ? "user" : "environment"))}
                    className="absolute left-4 top-4 flex h-14 w-14 items-center justify-center rounded-full bg-black/70 text-white"
                  >
                    <SwitchCamera size={24} />
                  </button>
                ) : null}
                {error ? (
                  <button type="button" onClick={next} className="absolute inset-x-6 bottom-6 min-h-14 rounded-2xl bg-[#cba135] font-black text-black">
                    امسح تذكرة أخرى
                  </button>
                ) : (
                  <p className="absolute inset-x-0 bottom-5 text-center text-sm font-bold">
                    {busy ? "جاري الفحص…" : "وجّه الكاميرا على رمز التذكرة"}
                  </p>
                )}
              </>
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-5 p-6 text-center">
                <QrCode size={64} className="text-[#cba135]" />
                <button type="button" onClick={startCamera} className="inline-flex min-h-16 items-center gap-2 rounded-2xl bg-[#cba135] px-8 text-lg font-black text-black">
                  <Camera size={22} /> تشغيل الكاميرا
                </button>
                {cameraError ? <p role="alert" className="text-sm leading-7 text-amber-200">{cameraError}</p> : null}
              </div>
            )}
          </div>

          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (code.trim()) void open(code);
            }}
          >
            <label htmlFor="gate-code" className="mb-2 block text-sm text-white/65">لو الرمز لا يُقرأ، اكتب رقم التذكرة</label>
            <div className="flex gap-2">
              <input
                id="gate-code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                dir="ltr"
                autoComplete="off"
                autoCapitalize="characters"
                placeholder="EVT-XXXXXX"
                className="min-h-14 w-full min-w-0 rounded-2xl border border-white/15 bg-black/40 px-4 text-lg outline-none placeholder:text-white/30 focus:border-[#cba135]"
              />
              <button type="submit" disabled={busy || !code.trim()} className="shrink-0 rounded-2xl bg-white/10 px-6 font-black disabled:opacity-40">فحص</button>
            </div>
          </form>
        </section>
      </div>
    </main>
  );
}
