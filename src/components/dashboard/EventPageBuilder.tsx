"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown, ArrowUp, Copy, ExternalLink, GripVertical, Layers, Plus, Settings2, Tag, Trash2, X,
} from "lucide-react";
import {
  EVENT_BLOCKS, SWITCHABLE_LAYOUTS, isTopLayout, maxMediaFor, mediaFor, mediaSrc, newSection, starterSections,
  type EventSection, type EventSectionGroup, type EventTicketType,
} from "@/lib/event-sections";
import { cleanIban, EMPTY_BANK, isSaudiIban, type EventBank } from "@/lib/bank-account";
import type { EventCampaign } from "@/lib/events-types";
import EventSectionView from "@/components/v2/event/EventSections";
import { EVENT_CSS } from "@/components/v2/event/styles";
import { V2_CSS } from "@/components/v2/styles";
import EventMediaPicker, { useEventUploads } from "./EventMediaPicker";
import DateTimeField from "./DateTimeField";
import { isoToRiyadhLocal, riyadhLocalToIso } from "@/lib/format-date";

type Drag = { kind: "new"; type: string } | { kind: "move"; id: string };
type Tab = "sections" | "edit" | "tickets";

const PREVIEW_WIDTH = 1280;
/** Dragging updates state on every move; memo keeps that from re-rendering every section. */
const SectionPreview = React.memo(EventSectionView);
const BOOKING_PLACEHOLDER = (
  <div className="ev-book grid place-items-center rounded-2xl bg-white px-8 py-16 text-center"><span className="v2-title-sm">فورم الحجز</span></div>
);
const INPUT = "w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm text-white placeholder:text-white/30 focus:border-[#cba135] focus:outline-none";
const uid = () => Math.random().toString(36).slice(2, 9);
const blockLabel = (s: EventSection) => EVENT_BLOCKS.find((b) => b.type === s.type)?.label ?? "سكشن";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold text-white/65">{label}</span>
      {children}
    </label>
  );
}

/** Text box for a list with one item per line; keeps what is typed until it loses focus. */
function LinesField({ label, value, onChange, dir }: { label: string; value: string[]; onChange: (v: string[]) => void; dir?: "ltr" }) {
  const [text, setText] = useState(value.join("\n"));
  return (
    <Field label={label}>
      <textarea
        rows={3}
        dir={dir}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange(e.target.value.split("\n").map((x) => x.trim()).filter(Boolean));
        }}
        className={INPUT}
      />
    </Field>
  );
}

/** Full-screen drag-and-drop editor for an event's landing page and its ticket prices. */
export default function EventPageBuilder({
  campaign,
  onClose,
  onSaved,
}: {
  campaign: EventCampaign;
  onClose: () => void;
  onSaved: () => void | Promise<void>;
}) {
  const [info, setInfo] = useState(() => ({
    titleAr: campaign.titleAr,
    titleEn: campaign.titleEn,
    subtitleAr: campaign.subtitleAr,
    subtitleEn: campaign.subtitleEn,
    eventDate: campaign.eventDate,
    locationAr: campaign.locationAr,
    locationEn: campaign.locationEn,
  }));
  const [sections, setSections] = useState<EventSection[]>(() => (campaign.sections.length ? campaign.sections : starterSections()));
  const [tickets, setTickets] = useState<EventTicketType[]>(campaign.ticketTypes);
  const [bank, setBank] = useState<EventBank>(campaign.bank ?? EMPTY_BANK);
  const [priceNote, setPriceNote] = useState(campaign.priceNoteAr ?? "");
  const [selectedId, setSelectedId] = useState("");
  const [tab, setTab] = useState<Tab>("sections");
  const uploads = useEventUploads();
  const [mobilePreview, setMobilePreview] = useState(false);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [dropAt, setDropAt] = useState<number | null>(null);
  const dropRef = useRef<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const state = JSON.stringify([info, sections, tickets, priceNote, bank]);
  const [saved, setSaved] = useState(campaign.sections.length ? state : "");
  const dirty = state !== saved;

  const canvas = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(0.6);
  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ro = new ResizeObserver(() => el.clientWidth && setZoom(el.clientWidth / PREVIEW_WIDTH));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const withPosters = sections[0]?.layout === "posters";
  const selected = sections.find((s) => s.id === selectedId);
  const used = useMemo(
    () => new Set(sections.flatMap((s) => [...s.media, ...(s.groups ?? []).flatMap((g) => (g.media ? [g.media] : []))])),
    [sections],
  );

  function open(id: string) {
    setSelectedId(id);
    setTab("edit");
    setMobilePreview(false);
  }
  const reveal = (id: string) =>
    setTimeout(() => document.getElementById(`pv-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 60);

  const patch = (p: Partial<EventSection>) =>
    setSections((list) => list.map((s) => (s.id === selectedId ? { ...s, ...p } : s)));
  const patchGroup = (id: string, p: Partial<EventSectionGroup>) =>
    patch({ groups: (selected?.groups ?? []).map((g) => (g.id === id ? { ...g, ...p } : g)) });

  /** The opening section stays first, so nothing can land above it. */
  const clamp = (at: number, list: EventSection[]) => Math.max(list[0] && isTopLayout(list[0].layout) ? 1 : 0, Math.min(at, list.length));

  function add(type: string, at = sections.length) {
    const s = newSection(type, `${type}-${uid()}`);
    setSections((list) => {
      // A page has one opening section, so adding the other kind swaps it.
      if (isTopLayout(s.layout)) return [s, ...list.filter((x) => !isTopLayout(x.layout))];
      const next = [...list];
      next.splice(clamp(at, list), 0, s);
      return next;
    });
    reveal(s.id);
  }

  function move(id: string, to: number) {
    setSections((list) => {
      const from = list.findIndex((s) => s.id === id);
      if (from < 0 || isTopLayout(list[from]!.layout)) return list;
      const next = [...list];
      const [item] = next.splice(from, 1);
      next.splice(clamp(to > from ? to - 1 : to, next), 0, item!);
      return next;
    });
  }

  function duplicate(id: string) {
    setSections((list) => {
      const i = list.findIndex((s) => s.id === id);
      if (i < 0) return list;
      const next = [...list];
      next.splice(i + 1, 0, { ...JSON.parse(JSON.stringify(list[i])), id: `${list[i]!.type}-${uid()}` });
      return next;
    });
  }

  function remove(id: string) {
    setSections((list) => list.filter((s) => s.id !== id));
    if (selectedId === id) {
      setSelectedId("");
      setTab("sections");
    }
  }

  const dragProps = (d: Drag) => ({
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", d.kind === "new" ? d.type : d.id);
      dropRef.current = null;
      setDrag(d);
    },
    onDragEnd: () => {
      setDrag(null);
      setDropAt(null);
    },
  });
  /** Handles dragenter as well as dragover: a quick flick can release before any dragover fires. */
  const dropProps = (i: number) => {
    const aim = (e: React.DragEvent) => {
      if (!drag) return;
      e.preventDefault();
      e.stopPropagation();
      const r = e.currentTarget.getBoundingClientRect();
      const at = clamp(e.clientY > r.top + r.height / 2 ? i + 1 : i, sections);
      dropRef.current = at;
      setDropAt(at);
    };
    return { onDragEnter: aim, onDragOver: aim };
  };
  const acceptDrop = (e: React.DragEvent) => {
    if (drag) e.preventDefault();
  };
  function drop(e: React.DragEvent) {
    if (!drag) return;
    e.preventDefault();
    const at = dropRef.current ?? sections.length;
    if (drag.kind === "new") add(drag.type, at);
    else move(drag.id, at);
    setDrag(null);
    setDropAt(null);
  }
  const line = (i: number) =>
    drag && dropAt === i ? (
      // Takes no space, so rows never shift under the pointer while dragging.
      <div className="pointer-events-none relative z-20 !m-0 h-0" aria-hidden>
        <div className="absolute inset-x-0 -top-0.5 h-1.5 rounded-full bg-[#cba135]" />
      </div>
    ) : null;

  async function save(next = sections) {
    if (tickets.some((t) => !t.labelAr.trim())) {
      setTab("tickets");
      setMessage({ ok: false, text: "اكتب اسم كل نوع تذكرة أو احذفه." });
      return false;
    }
    if (bank.iban && !isSaudiIban(cleanIban(bank.iban))) {
      setTab("tickets");
      setMessage({ ok: false, text: "رقم الآيبان غير صحيح. راجعه قبل الحفظ." });
      return false;
    }
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/events/${encodeURIComponent(campaign.slug)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ ...info, sections: next, ticketTypes: tickets, priceNoteAr: priceNote, bank }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setMessage({ ok: false, text: body.error || "تعذر حفظ الصفحة." });
        return false;
      }
      setSaved(state);
      setMessage({ ok: true, text: "تم الحفظ" });
      await onSaved();
      return true;
    } catch {
      setMessage({ ok: false, text: "انقطع الاتصال أثناء الحفظ." });
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function backToForm() {
    if (!window.confirm("حذف كل السكاشن والرجوع لصفحة الفورم البسيطة؟ أنواع التذاكر والأسعار ستبقى.")) return;
    if (await save([])) onClose();
  }

  const setTicket = (i: number, p: Partial<EventTicketType>) =>
    setTickets((l) => l.map((t, j) => (j === i ? { ...t, ...p } : t)));

  const tabs: [Tab, string, React.ReactNode][] = [
    ["sections", "السكاشن", <Layers key="i" size={15} />],
    ["edit", "تعديل", <Settings2 key="i" size={15} />],
    ["tickets", "التذاكر والأسعار", <Tag key="i" size={15} />],
  ];

  return (
    <div className="fixed inset-0 z-[70] !m-0 flex flex-col bg-[#0b0c10] text-white" dir="rtl" role="dialog" aria-modal="true" aria-label="تصميم صفحة الفعالية">
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
        <div className="min-w-0">
          <h2 className="truncate text-base font-black">تصميم صفحة: {info.titleAr || "فعالية"}</h2>
          <p className="text-xs text-white/55" role="status">
            {message ? <span className={message.ok && !dirty ? "text-emerald-300" : message.ok ? "" : "text-red-300"}>{message.ok && dirty ? "توجد تعديلات غير محفوظة" : message.text}</span> : dirty ? "توجد تعديلات غير محفوظة" : "كل التعديلات محفوظة"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setMobilePreview((v) => !v)} className="rounded-xl border border-white/15 px-3 py-2 text-xs font-bold lg:hidden">
            {mobilePreview ? "رجوع للتعديل" : "معاينة"}
          </button>
          <a href={`/events/${campaign.slug}`} target="_blank" rel="noopener noreferrer" className="hidden items-center gap-1.5 rounded-xl border border-white/15 px-3 py-2 text-xs font-bold text-white/80 hover:bg-white/10 sm:inline-flex">
            <ExternalLink size={14} /> فتح الصفحة
          </a>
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

      <div className="flex min-h-0 flex-1">
        <aside className={`${mobilePreview ? "hidden" : "flex"} w-full shrink-0 flex-col border-l border-white/10 bg-[#101218] lg:flex lg:w-[380px]`}>
          <div className="flex shrink-0 border-b border-white/10" role="tablist">
            {tabs.map(([key, label, icon]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                onClick={() => setTab(key)}
                className={`flex flex-1 items-center justify-center gap-1.5 border-b-2 px-2 py-3 text-xs font-bold ${tab === key ? "border-[#cba135] text-[#e5c979]" : "border-transparent text-white/60 hover:text-white"}`}
              >
                {icon} {label}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-4">
            {tab === "sections" ? (
              <div className="space-y-6">
                <div>
                  <h3 className="mb-2 text-sm font-black">ترتيب الصفحة</h3>
                  <div className="space-y-1.5" onDrop={drop} onDragEnter={acceptDrop} onDragOver={acceptDrop}>
                    {sections.map((s, i) => {
                      const fixed = isTopLayout(s.layout);
                      return (
                        <React.Fragment key={s.id}>
                          {line(i)}
                          <div
                            {...(fixed ? {} : dragProps({ kind: "move", id: s.id }))}
                            {...dropProps(i)}
                            className={`flex items-center gap-1 rounded-xl border bg-black/30 py-1.5 pe-1.5 ps-2.5 ${selectedId === s.id ? "border-[#cba135]" : "border-white/10 hover:border-white/25"} ${fixed ? "" : "cursor-grab"} ${drag?.kind === "move" && drag.id === s.id ? "opacity-40" : ""}`}
                          >
                            <GripVertical size={15} className={fixed ? "opacity-0" : "text-white/40"} aria-hidden />
                            <button type="button" onClick={() => { open(s.id); reveal(s.id); }} className="min-w-0 flex-1 truncate py-1 text-start text-sm font-bold">
                              {blockLabel(s)}
                            </button>
                            {fixed ? null : (
                              <>
                                <button type="button" aria-label={`تحريك ${blockLabel(s)} لأعلى`} disabled={i <= 1} onClick={() => move(s.id, i - 1)} className="rounded-lg p-1.5 text-white/55 hover:bg-white/10 hover:text-white disabled:opacity-25"><ArrowUp size={15} /></button>
                                <button type="button" aria-label={`تحريك ${blockLabel(s)} لأسفل`} disabled={i === sections.length - 1} onClick={() => move(s.id, i + 2)} className="rounded-lg p-1.5 text-white/55 hover:bg-white/10 hover:text-white disabled:opacity-25"><ArrowDown size={15} /></button>
                                <button type="button" aria-label={`حذف ${blockLabel(s)}`} onClick={() => remove(s.id)} className="rounded-lg p-1.5 text-white/55 hover:bg-red-500/20 hover:text-red-200"><Trash2 size={15} /></button>
                              </>
                            )}
                          </div>
                        </React.Fragment>
                      );
                    })}
                    {line(sections.length)}
                    <p className="rounded-xl border border-dashed border-white/15 px-3 py-2.5 text-center text-xs text-white/50">
                      {withPosters ? "فورم الحجز يظهر بجانب الإعلانات" : "فورم الحجز يأتي دائمًا في آخر الصفحة"}
                    </p>
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-black">أضف سكشن</h3>
                  <p className="mb-3 mt-1 text-xs text-white/55">اسحبه إلى مكانه في الصفحة، أو اضغط عليه ليُضاف في الآخر.</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {EVENT_BLOCKS.filter((b) => !isTopLayout(b.section.layout) || !sections.some((s) => s.layout === b.section.layout)).map((b) => {
                      const cover = b.section.media[0] ?? b.section.groups?.find((g) => g.media)?.media;
                      return (
                        <button
                          key={b.type}
                          type="button"
                          {...dragProps({ kind: "new", type: b.type })}
                          onClick={() => add(b.type)}
                          className="group cursor-grab overflow-hidden rounded-xl border border-white/10 bg-black/30 text-start hover:border-[#cba135]/60"
                        >
                          {cover ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={mediaSrc(cover).thumb} alt="" draggable={false} className="aspect-[16/9] w-full object-cover" />
                          ) : (
                            <span className="grid aspect-[16/9] w-full place-items-center bg-[#F4EAD2] text-[#8C6A1C]"><Layers size={24} /></span>
                          )}
                          <span className="block p-2.5">
                            <span className="flex items-center justify-between gap-1 text-sm font-bold">{b.label}<Plus size={14} className="text-[#cba135]" /></span>
                            <span className="mt-0.5 block text-[11px] leading-5 text-white/55">{b.hint}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {campaign.sections.length ? (
                  <button type="button" onClick={() => void backToForm()} className="text-xs font-bold text-white/50 underline underline-offset-4 hover:text-red-200">
                    إلغاء الصفحة والرجوع للفورم البسيط
                  </button>
                ) : null}
              </div>
            ) : null}

            {tab === "edit" ? (
              !selected ? (
                <p className="py-10 text-center text-sm text-white/55">اضغط على أي سكشن في الصفحة لتعديله.</p>
              ) : (
                <div key={selected.id} className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-black">{blockLabel(selected)}</h3>
                    {!isTopLayout(selected.layout) ? (
                      <div className="flex gap-1">
                        <button type="button" onClick={() => duplicate(selected.id)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold text-white/65 hover:bg-white/10"><Copy size={13} /> تكرار</button>
                        <button type="button" onClick={() => remove(selected.id)} className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold text-red-300 hover:bg-red-500/15"><Trash2 size={13} /> حذف</button>
                      </div>
                    ) : null}
                  </div>

                  {isTopLayout(selected.layout) ? (
                    <>
                      <Field label="اسم الفعالية"><input value={info.titleAr} onChange={(e) => setInfo({ ...info, titleAr: e.target.value })} className={INPUT} /></Field>
                      <Field label="السطر التعريفي"><textarea rows={2} value={info.subtitleAr} onChange={(e) => setInfo({ ...info, subtitleAr: e.target.value })} className={INPUT} /></Field>
                      <div role="group" aria-label="موعد الفعالية">
                        <span className="mb-1.5 block text-xs font-bold text-white/65">موعد الفعالية</span>
                        <DateTimeField
                          value={isoToRiyadhLocal(info.eventDate)}
                          onChange={(v: string) => {
                            const eventDate = riyadhLocalToIso(v);
                            if (eventDate) setInfo((x) => ({ ...x, eventDate }));
                          }}
                        />
                      </div>
                      <Field label="المكان"><input value={info.locationAr} onChange={(e) => setInfo({ ...info, locationAr: e.target.value })} className={INPUT} /></Field>
                      <Field label="Title (English)"><input dir="ltr" value={info.titleEn} onChange={(e) => setInfo({ ...info, titleEn: e.target.value })} className={INPUT} /></Field>
                      <Field label="Tagline (English)"><textarea dir="ltr" rows={2} value={info.subtitleEn} onChange={(e) => setInfo({ ...info, subtitleEn: e.target.value })} className={INPUT} /></Field>
                    </>
                  ) : (
                    <>
                      <Field label="العنوان"><input value={selected.titleAr} onChange={(e) => patch({ titleAr: e.target.value })} className={INPUT} /></Field>
                      <Field label="النص"><textarea rows={3} value={selected.textAr} onChange={(e) => patch({ textAr: e.target.value })} className={INPUT} /></Field>
                    </>
                  )}

                  {SWITCHABLE_LAYOUTS.some((l) => l.id === selected.layout) ? (
                    <div>
                      <span className="mb-1.5 block text-xs font-bold text-white/65">شكل السكشن</span>
                      <div className="grid grid-cols-2 gap-1.5">
                        {SWITCHABLE_LAYOUTS.map((l) => (
                          <button key={l.id} type="button" aria-pressed={selected.layout === l.id} onClick={() => patch({ layout: l.id, media: selected.media.slice(0, l.maxMedia) })} className={`rounded-lg border px-2 py-2 text-xs font-bold ${selected.layout === l.id ? "border-[#cba135] bg-[#cba135]/15 text-[#e5c979]" : "border-white/10 text-white/70 hover:border-white/30"}`}>
                            {l.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {(selected.groups ?? []).map((g, gi) => (
                    <details key={g.id} open={gi === 0} className="rounded-xl border border-white/10 bg-black/25">
                      <summary className="cursor-pointer px-3 py-3 text-sm font-bold">{g.titleAr || "مجموعة جديدة"}</summary>
                      <div className="space-y-3 border-t border-white/10 p-3">
                        <Field label="العنوان"><input value={g.titleAr} onChange={(e) => patchGroup(g.id, { titleAr: e.target.value })} className={INPUT} /></Field>
                        <LinesField label="البنود (كل بند في سطر)" value={g.itemsAr} onChange={(v) => patchGroup(g.id, { itemsAr: v })} />
                        <Field label="Title (English)"><input dir="ltr" value={g.titleEn} onChange={(e) => patchGroup(g.id, { titleEn: e.target.value })} className={INPUT} /></Field>
                        <LinesField label="Items (English)" dir="ltr" value={g.itemsEn} onChange={(v) => patchGroup(g.id, { itemsEn: v })} />
                        {selected.layout === "package" ? (
                          <EventMediaPicker uploads={uploads} options={mediaFor("package")} selected={g.media ? [g.media] : []} max={1} used={used} onChange={(v) => patchGroup(g.id, { media: v[0] })} />
                        ) : null}
                        <button type="button" onClick={() => patch({ groups: selected.groups!.filter((x) => x.id !== g.id) })} className="inline-flex items-center gap-1 text-xs font-bold text-red-300"><Trash2 size={13} /> حذف «{g.titleAr || "المجموعة"}»</button>
                      </div>
                    </details>
                  ))}
                  {selected.groups && selected.groups.length < 12 ? (
                    <button type="button" onClick={() => patch({ groups: [...selected.groups!, { id: uid(), titleAr: "", titleEn: "", itemsAr: [], itemsEn: [] }] })} className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/20 py-2.5 text-xs font-bold text-white/75 hover:border-[#cba135]/60"><Plus size={14} /> {selected.layout === "program" ? "أضف فقرة" : "أضف مجموعة"}</button>
                  ) : null}

                  {maxMediaFor(selected.layout) > 0 ? (
                    <div>
                      <span className="mb-1.5 block text-xs font-bold text-white/65">
                        {maxMediaFor(selected.layout) > 1 ? selected.layout === "posters" ? "الإعلانات (حتى 2)" : "الصور والفيديو (حتى 3، الأولى هي الكبيرة)" : "الصورة أو الفيديو"}
                      </span>
                      <EventMediaPicker uploads={uploads} tall={selected.layout === "posters"} options={mediaFor(selected.layout)} selected={selected.media} max={maxMediaFor(selected.layout)} used={used} onChange={(media) => patch({ media })} />
                    </div>
                  ) : null}

                  {!isTopLayout(selected.layout) ? (
                    <>
                      <Field label="Title (English)"><input dir="ltr" value={selected.titleEn} onChange={(e) => patch({ titleEn: e.target.value })} className={INPUT} /></Field>
                      <Field label="Text (English)"><textarea dir="ltr" rows={3} value={selected.textEn} onChange={(e) => patch({ textEn: e.target.value })} className={INPUT} /></Field>
                    </>
                  ) : null}
                </div>
              )
            ) : null}

            {tab === "tickets" ? (
              <div className="space-y-4">
                <p className="text-xs leading-6 text-white/60">
                  {campaign.showPrice
                    ? "الأسعار ظاهرة للزائر في خطوة اختيار التذاكر. لإخفائها اضغط «إخفاء السعر» من قائمة الفعاليات."
                    : "الأسعار مخفية حتى آخر خطوة. لإظهارها في خطوة اختيار التذاكر اضغط «إظهار السعر» من قائمة الفعاليات."}
                </p>
                {tickets.map((t, i) => (
                  <div key={t.id} className="space-y-3 rounded-xl border border-white/10 bg-black/25 p-3">
                    <div className="grid grid-cols-2 gap-2.5">
                      <Field label="النوع"><input value={t.labelAr} onChange={(e) => setTicket(i, { labelAr: e.target.value })} className={INPUT} /></Field>
                      <Field label="English"><input dir="ltr" value={t.labelEn} onChange={(e) => setTicket(i, { labelEn: e.target.value })} className={INPUT} /></Field>
                      <Field label="السعر (ريال)"><input type="number" min={0} max={100000} value={t.price} onChange={(e) => setTicket(i, { price: Number(e.target.value) })} className={INPUT} /></Field>
                      <Field label="عدد الأشخاص"><input type="number" min={1} max={50} value={t.guests} onChange={(e) => setTicket(i, { guests: Number(e.target.value) })} className={INPUT} /></Field>
                    </div>
                    <button type="button" onClick={() => setTickets((l) => l.filter((_, j) => j !== i))} className="inline-flex items-center gap-1 text-xs font-bold text-red-300"><Trash2 size={13} /> حذف النوع</button>
                  </div>
                ))}
                {tickets.length < 10 ? (
                  <button type="button" onClick={() => setTickets((l) => [...l, { id: uid(), labelAr: "", labelEn: "", guests: 1, price: 0 }])} className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/20 py-2.5 text-xs font-bold text-white/75 hover:border-[#cba135]/60"><Plus size={14} /> أضف نوع تذكرة</button>
                ) : null}
                <Field label="ملاحظة بجانب السعر (اختياري)"><input value={priceNote} onChange={(e) => setPriceNote(e.target.value)} placeholder="مثال: شامل العشاء" className={INPUT} /></Field>
                <fieldset className="space-y-3 rounded-xl border border-white/10 bg-black/25 p-3">
                  <legend className="px-1 text-sm font-black">حساب التحويل</legend>
                  <p className="text-xs leading-6 text-white/60">احتياطي: يظهر للزائر فقط إذا كان الدفع بالبطاقة متوقفًا. اترك الآيبان فاضي لإخفائه.</p>
                  <Field label="الآيبان"><input dir="ltr" value={bank.iban} onChange={(e) => setBank({ ...bank, iban: e.target.value })} placeholder="SA..." className={INPUT} /></Field>
                  <Field label="اسم الحساب"><input value={bank.holderAr} onChange={(e) => setBank({ ...bank, holderAr: e.target.value })} className={INPUT} /></Field>
                  <Field label="البنك"><input value={bank.bankAr} onChange={(e) => setBank({ ...bank, bankAr: e.target.value })} className={INPUT} /></Field>
                  <Field label="Account name (English)"><input dir="ltr" value={bank.holderEn} onChange={(e) => setBank({ ...bank, holderEn: e.target.value })} className={INPUT} /></Field>
                  <Field label="Bank (English)"><input dir="ltr" value={bank.bankEn} onChange={(e) => setBank({ ...bank, bankEn: e.target.value })} className={INPUT} /></Field>
                </fieldset>
              </div>
            ) : null}
          </div>
        </aside>

        <div className={`${mobilePreview ? "block" : "hidden"} min-w-0 flex-1 overflow-y-auto bg-[#1a1c22] p-3 lg:block lg:p-6`} onDrop={drop} onDragEnter={acceptDrop} onDragOver={acceptDrop}>
          <style dangerouslySetInnerHTML={{ __html: V2_CSS + EVENT_CSS }} />
          <div ref={canvas} className="mx-auto max-w-[1280px]">
            <div className="v2" dir="rtl" lang="ar" style={{ width: PREVIEW_WIDTH, zoom, minHeight: 0 }}>
              {sections.map((s, i) => (
                <React.Fragment key={s.id}>
                  {line(i)}
                  <div id={`pv-${s.id}`} className="relative" {...dropProps(i)}>
                    <div className="pointer-events-none" aria-hidden><SectionPreview section={s} info={info} index={i} booking={s.layout === "posters" ? BOOKING_PLACEHOLDER : undefined} /></div>
                    <button
                      type="button"
                      aria-label={`تعديل ${blockLabel(s)}`}
                      onClick={() => open(s.id)}
                      {...(isTopLayout(s.layout) ? {} : dragProps({ kind: "move", id: s.id }))}
                      className={`group absolute inset-0 z-10 w-full ${isTopLayout(s.layout) ? "cursor-pointer" : "cursor-grab"} ${selectedId === s.id ? "shadow-[inset_0_0_0_5px_#cba135]" : "hover:shadow-[inset_0_0_0_4px_rgba(203,161,53,.55)]"}`}
                    >
                      <span className={`absolute start-5 top-5 inline-flex items-center gap-2 rounded-xl bg-black px-4 py-2 text-xl font-bold text-white ${selectedId === s.id ? "" : "opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"}`}>
                        {isTopLayout(s.layout) ? null : <GripVertical size={20} />} {blockLabel(s)}
                      </span>
                    </button>
                  </div>
                </React.Fragment>
              ))}
              {line(sections.length)}
              {withPosters ? null : <button type="button" onClick={() => setTab("tickets")} className="v2-kraft block w-full px-12 py-16 text-center" {...dropProps(sections.length - 1)}>
                <span className="ev-h block">احجز تذكرتك</span>
                <span className="v2-lead mt-4 block">فورم الحجز: البيانات، ثم {tickets.length ? tickets.map((t) => t.labelAr).filter(Boolean).join(" أو ") : "بيانات التذكرة"}، ثم السعر والتأكيد</span>
              </button>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
