"use client";

import React, { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { EVENT_MEDIA, EVENT_POSTERS } from "@/lib/event-sections";
import type { EventCampaign } from "@/lib/events-types";
import { homeAdOf, pagePoster, toFeatured, type EventHomeAd } from "@/lib/home-ad";
import { EVENT_AD_CSS, EventAdBanner, EventAdBar } from "@/components/v2/EventAd";
import { V2_CSS } from "@/components/v2/styles";
import EventMediaPicker, { useEventUploads } from "./EventMediaPicker";

const INPUT = "w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-[#cba135] focus:outline-none";
const DESKTOP = 1280;

function Switch({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/25 p-3 text-start">
      <span>
        <span className="block text-sm font-bold">{label}</span>
        <span className="mt-0.5 block text-xs leading-5 text-white/60">{hint}</span>
      </span>
      <span className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${on ? "bg-emerald-500" : "bg-white/20"}`} aria-hidden>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-all ${on ? "left-0.5" : "left-[22px]"}`} />
      </span>
    </button>
  );
}

/** The event's ad on the home page: the line under the menu and the banner after the hero. */
export default function HomeAdEditor({ campaign, onClose, onSaved }: { campaign: EventCampaign; onClose: () => void; onSaved: () => void | Promise<void> }) {
  const [ad, setAd] = useState<EventHomeAd>(() => homeAdOf(campaign));
  const [landing, setLanding] = useState(campaign.showOnLanding);
  const state = JSON.stringify([ad, landing]);
  const [saved, setSaved] = useState(state);
  const dirty = state !== saved;
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const uploads = useEventUploads();
  const set = (p: Partial<EventHomeAd>) => setAd((x) => ({ ...x, ...p }));

  const box = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    // The ad's phone layout follows the screen, so only a wide screen needs scaling down.
    const ro = new ResizeObserver(() => setZoom(window.innerWidth >= 768 ? Math.min(1, el.clientWidth / DESKTOP) : 1));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  async function save() {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/events/${encodeURIComponent(campaign.slug)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ homeAd: ad, showOnLanding: landing }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) return setMessage({ ok: false, text: body.error || "تعذر حفظ الإعلان." });
      setSaved(state);
      setMessage({ ok: true, text: "تم الحفظ وظهر على الموقع" });
      await onSaved();
    } catch {
      setMessage({ ok: false, text: "انقطع الاتصال أثناء الحفظ." });
    } finally {
      setSaving(false);
    }
  }

  const featured = toFeatured(campaign, ad);
  const poster = pagePoster(campaign);
  const field = (label: string, key: "titleAr" | "titleEn" | "textAr" | "textEn" | "buttonAr" | "buttonEn", placeholder: string, max: number) => (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold text-white/65">{label}</span>
      <input dir={key.endsWith("En") ? "ltr" : "rtl"} maxLength={max} value={ad[key]} placeholder={placeholder} onChange={(e) => set({ [key]: e.target.value })} className={INPUT} />
    </label>
  );

  return (
    <div className="fixed inset-0 z-[70] !m-0 flex flex-col bg-[#0b0c10] text-white" dir="rtl" role="dialog" aria-modal="true" aria-label="إعلان الصفحة الرئيسية">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div className="min-w-0">
          <h2 className="truncate text-base font-black">إعلان الصفحة الرئيسية: {campaign.titleAr}</h2>
          <p className="text-xs text-white/60" role="status">
            {message && !(message.ok && dirty) ? <span className={message.ok ? "text-emerald-300" : "text-red-300"}>{message.text}</span> : dirty ? "توجد تعديلات غير محفوظة" : "كل التعديلات محفوظة"}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" disabled={saving || !dirty} onClick={() => void save()} className="rounded-xl bg-[#cba135] px-5 py-2 text-sm font-black text-black hover:bg-[#dcb64f] disabled:opacity-45">
            {saving ? "جاري الحفظ..." : "حفظ"}
          </button>
          <button
            type="button"
            aria-label="إغلاق"
            onClick={() => {
              if (!dirty || window.confirm("توجد تعديلات غير محفوظة. الإغلاق بدون حفظ؟")) onClose();
            }}
            className="rounded-xl p-2 text-white/60 hover:bg-white/10 hover:text-white"
          >
            <X size={20} />
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col-reverse overflow-y-auto lg:flex-row lg:overflow-hidden">
        <aside className="w-full shrink-0 space-y-4 border-white/10 bg-[#101218] p-4 lg:w-[380px] lg:overflow-y-auto lg:border-l">
          <Switch label="إظهار الفعالية في الموقع" hint="لو مقفول، لا يظهر أي إعلان لها في الصفحة الرئيسية." on={landing} onChange={setLanding} />
          <Switch label="الشريط العلوي" hint="سطر رفيع تحت القائمة." on={ad.bar} onChange={(bar) => set({ bar })} />
          <Switch label="البانر" hint="يظهر بعد أول شاشة وفيه الصورة والموعد وزر الحجز." on={ad.banner} onChange={(banner) => set({ banner })} />
          <p className="text-xs leading-6 text-white/60">أي خانة تتركها فاضية تأخذ بيانات الفعالية نفسها. لو أكثر من فعالية لها إعلان، تظهر الأقرب موعدًا.</p>
          {field("العنوان", "titleAr", campaign.titleAr, 80)}
          {field("السطر التعريفي (في البانر)", "textAr", campaign.subtitleAr, 200)}
          {field("كلام الزر", "buttonAr", "احجز تذكرتك", 30)}
          <details className="rounded-xl border border-white/10 bg-black/25">
            <summary className="cursor-pointer px-3 py-3 text-sm font-bold">النسخة الإنجليزية</summary>
            <div className="space-y-3 border-t border-white/10 p-3">
              {field("Title", "titleEn", campaign.titleEn, 80)}
              {field("Tagline (banner)", "textEn", campaign.subtitleEn, 200)}
              {field("Button", "buttonEn", "Book your ticket", 30)}
            </div>
          </details>
          <div>
            <span className="mb-1.5 block text-xs font-bold text-white/65">صورة البانر</span>
            {poster ? <p className="mb-2 text-xs leading-5 text-white/60">{ad.image ? <button type="button" onClick={() => set({ image: "" })} className="font-bold underline underline-offset-4">استخدم إعلان صفحة الفعالية</button> : "الآن: نفس إعلان صفحة الفعالية."}</p> : null}
            <EventMediaPicker tall uploads={uploads} options={[...EVENT_POSTERS, ...EVENT_MEDIA.filter((m) => !m.video)]} selected={ad.image ? [ad.image] : []} max={1} onChange={(v) => set({ image: v[0] ?? "" })} />
          </div>
        </aside>

        <div className="min-w-0 flex-1 bg-[#1a1c22] p-3 lg:overflow-y-auto lg:p-6">
          <style dangerouslySetInnerHTML={{ __html: V2_CSS + EVENT_AD_CSS }} />
          <div ref={box} className="mx-auto max-w-[1280px]">
            {landing && (ad.bar || ad.banner) ? (
              <div className="v2 pointer-events-none" dir="rtl" lang="ar" aria-hidden style={{ width: zoom < 1 ? DESKTOP : "100%", zoom, minHeight: 0 }}>
                {ad.bar ? <EventAdBar event={featured} /> : null}
                {ad.bar && ad.banner ? <div className="grid h-24 place-items-center text-lg font-bold text-[#5C4A36]">أول شاشة في الموقع</div> : null}
                {ad.banner ? <EventAdBanner event={featured} /> : null}
              </div>
            ) : (
              <p className="py-16 text-center text-sm text-white/60">الإعلان مقفول ولن يظهر في الصفحة الرئيسية.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
