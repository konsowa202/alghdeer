/** Building blocks of an event landing page: section types, the approved media library and templates. */

export type EventSectionLayout =
  | "hero"
  | "package"
  | "split"
  | "mosaic"
  | "night"
  | "wide"
  | "program"
  | "location";

/** A titled list inside a section: a package group, or one step of the program. */
export type EventSectionGroup = {
  id: string;
  titleAr: string;
  titleEn: string;
  itemsAr: string[];
  itemsEn: string[];
  media?: string;
};

export type EventSection = {
  id: string;
  /** Library block this section was created from. */
  type: string;
  layout: EventSectionLayout;
  titleAr: string;
  titleEn: string;
  textAr: string;
  textEn: string;
  /** Keys from EVENT_MEDIA. */
  media: string[];
  groups?: EventSectionGroup[];
};

export type EventMedia = { key: string; label: string; video?: boolean };

/**
 * Photos and clips staff can use on event pages. Only approved ones are listed: images that were
 * removed from the deck and the home page (kunafa, the old prints album, the night aerial) stay out.
 */
export const EVENT_MEDIA: EventMedia[] = [
  { key: "v:fireworks", label: "ألعاب نارية فوق المخيم", video: true },
  { key: "v:fireworks-2", label: "ألعاب نارية فوق الخيام", video: true },
  { key: "v:fire", label: "عرض النار", video: true },
  { key: "v:crowd", label: "الضيوف في الساحة", video: true },
  { key: "v:hero", label: "جيب على الكثبان", video: true },
  { key: "v:convoy", label: "قافلة جيبات", video: true },
  { key: "p:rubicon", label: "رانجلر روبيكون" },
  { key: "p:drift-black", label: "رانجلر يصعد المنحدر" },
  { key: "p:cover", label: "رانجلر أبيض وقت الغروب" },
  { key: "p:inside-jeep", label: "من داخل الجيب" },
  { key: "p:pov", label: "خلف المقود" },
  { key: "p:divider", label: "غبار على الرمل" },
  { key: "p:tracks", label: "مسارات الكثبان" },
  { key: "p:welcome", label: "فارس على حصان" },
  { key: "p:volley-dusk", label: "كرة طائرة وقت الغروب" },
  { key: "p:fireshow", label: "شرر عرض النار" },
  { key: "p:coffee", label: "قهوة سعودية" },
  { key: "p:skewers", label: "مشويات على الفحم" },
  { key: "p:kebab", label: "كباب مشوي" },
  { key: "p:hall", label: "القاعة الزجاجية" },
  { key: "p:camp-dusk", label: "المخيم وقت الغروب" },
  { key: "p:event-aerial", label: "ساحة الفعاليات من الأعلى" },
  { key: "p:numbers", label: "مدخل المخيم" },
  { key: "p:map", label: "المخيم من الأعلى نهارًا" },
];

const MEDIA_KEYS = new Set(EVENT_MEDIA.map((m) => m.key));
const LAYOUTS: EventSectionLayout[] = ["hero", "package", "split", "mosaic", "night", "wide", "program", "location"];

/** Layouts staff can switch a normal section between. */
export const SWITCHABLE_LAYOUTS: { id: EventSectionLayout; label: string; maxMedia: number }[] = [
  { id: "split", label: "صورة بجانب النص", maxMedia: 1 },
  { id: "mosaic", label: "معرض ثلاث صور", maxMedia: 3 },
  { id: "wide", label: "لقطة عريضة", maxMedia: 1 },
  { id: "night", label: "ليلي داكن", maxMedia: 1 },
];

export function maxMediaFor(layout: EventSectionLayout): number {
  if (layout === "package" || layout === "program") return 0;
  return layout === "mosaic" ? 3 : 1;
}

export function mediaSrc(key: string): { video: boolean; name: string; thumb: string } {
  const name = key.slice(2);
  return key.startsWith("v:")
    ? { video: true, name, thumb: `/v2/video/${name}.jpg` }
    : { video: false, name, thumb: `/proposal/${name}.jpg` };
}

export type EventBlock = { type: string; label: string; hint: string; section: Omit<EventSection, "id" | "type"> };

const list = (s: string) => s.split("|");

export const EVENT_BLOCKS: EventBlock[] = [
  {
    type: "hero",
    label: "الواجهة",
    hint: "العنوان والموعد وزر الحجز",
    section: {
      layout: "hero",
      titleAr: "", titleEn: "", textAr: "", textEn: "",
      media: ["v:fireworks"],
    },
  },
  {
    type: "package",
    label: "الباقة الأساسية",
    hint: "كل ما تشمله التذكرة، مقسم لمجموعات",
    section: {
      layout: "package",
      titleAr: "كل هذا داخل تذكرتك",
      titleEn: "All of this is in your ticket",
      textAr: "", textEn: "",
      media: [],
      groups: [
        { id: "place", titleAr: "المخيم", titleEn: "The camp", itemsAr: list("جلسات داخلية وخارجية|دورات مياه منفصلة"), itemsEn: list("Indoor & outdoor lounges|Separate restrooms"), media: "p:hall" },
        { id: "rides", titleAr: "المغامرات", titleEn: "Adventures", itemsAr: list("رحلة رانجلر|بقي|ركوب الخيل"), itemsEn: list("Wrangler ride|Buggy|Horse riding"), media: "p:rubicon" },
        { id: "games", titleAr: "الألعاب", titleEn: "Games", itemsAr: list("كرة الطائرة|الرماية بالسهام|ألعاب الطاولة"), itemsEn: list("Volleyball|Archery|Table games"), media: "p:event-aerial" },
        { id: "drinks", titleAr: "الضيافة", titleEn: "Refreshments", itemsAr: list("معجنات وكيك|مشروبات ساخنة وباردة"), itemsEn: list("Pastries & cake|Hot & cold drinks"), media: "p:coffee" },
        { id: "dinner", titleAr: "العشاء", titleEn: "Dinner", itemsAr: list("مشويات مشكلة|مقبلات|فواكه|مشروبات غازية"), itemsEn: list("Mixed grills|Appetizers|Fruit|Soft drinks"), media: "p:skewers" },
      ],
    },
  },
  {
    type: "wrangler",
    label: "رانجلر وتطعيس",
    hint: "فيديو وصورتان من الكثبان",
    section: {
      layout: "mosaic",
      titleAr: "رانجلر على الكثبان", titleEn: "Wranglers on the dunes",
      textAr: "جولة على رمال بريمان مع مرافق يعرف كل منحدر.",
      textEn: "A ride across the Briman sands with a guide who knows every slope.",
      media: ["v:hero", "p:drift-black", "p:pov"],
    },
  },
  {
    type: "horses",
    label: "الخيل",
    hint: "ركوب الخيل في المضمار",
    section: {
      layout: "split",
      titleAr: "جولة على الخيل", titleEn: "Time in the saddle",
      textAr: "ركوب الخيل على رمال المخيم، للمبتدئ وللمتمرس.",
      textEn: "Horse riding on the camp sands, for first-timers and seasoned riders.",
      media: ["p:welcome"],
    },
  },
  {
    type: "games",
    label: "الألعاب والتحديات",
    hint: "طائرة ورماية وألعاب طاولة",
    section: {
      layout: "split",
      titleAr: "مباراة قبل الغروب", titleEn: "A match before sunset",
      textAr: "كرة طائرة ورماية بالسهام، وألعاب طاولة لمن يفضّل الجلسة.",
      textEn: "Volleyball and archery, with table games for those who prefer a seat.",
      media: ["p:volley-dusk"],
    },
  },
  {
    type: "coffee",
    label: "القهوة والضيافة",
    hint: "استقبال بالقهوة السعودية",
    section: {
      layout: "split",
      titleAr: "القهوة أولًا", titleEn: "Coffee first",
      textAr: "نستقبلكم بالقهوة السعودية والمعجنات والمشروبات الساخنة والباردة.",
      textEn: "We welcome you with Saudi coffee, pastries, and hot and cold drinks.",
      media: ["p:coffee"],
    },
  },
  {
    type: "dinner",
    label: "العشاء",
    hint: "مشويات على الفحم",
    section: {
      layout: "split",
      titleAr: "عشاء على الفحم", titleEn: "Dinner off the coals",
      textAr: "مشويات مشكلة ومقبلات وفواكه، تُقدَّم وأنتم في جلستكم.",
      textEn: "Mixed grills, appetizers and fruit, served while you sit back.",
      media: ["p:kebab"],
    },
  },
  {
    type: "dj",
    label: "دي جي والسهرة",
    hint: "الموسيقى والساحة",
    section: {
      layout: "split",
      titleAr: "الساحة لكم", titleEn: "The yard is yours",
      textAr: "دي جي وصوتيات كاملة، والساحة مفتوحة للجميع.",
      textEn: "A DJ, a full sound system and an open yard for everyone.",
      media: ["v:crowd"],
    },
  },
  {
    type: "fireshow",
    label: "عرض النار",
    hint: "عرض حي في الساحة",
    section: {
      layout: "wide",
      titleAr: "عرض النار", titleEn: "The fire show",
      textAr: "عرض حي بالنار والشرر في وسط ساحة المخيم.",
      textEn: "Live fire and sparks in the middle of the camp yard.",
      media: ["v:fire"],
    },
  },
  {
    type: "fireworks",
    label: "الألعاب النارية",
    hint: "سكشن ليلي داكن بفيديو",
    section: {
      layout: "night",
      titleAr: "ألعاب نارية فوق المخيم", titleEn: "Fireworks over the camp",
      textAr: "ختام الليلة في السماء، والمخيم كله تحتها.",
      textEn: "The night ends in the sky, with the whole camp beneath it.",
      media: ["v:fireworks-2"],
    },
  },
  {
    type: "program",
    label: "برنامج الليلة",
    hint: "ترتيب الفقرات خطوة بخطوة",
    section: {
      layout: "program",
      titleAr: "كيف تمشي الليلة", titleEn: "How the night runs",
      textAr: "", textEn: "",
      media: [],
      groups: [
        { id: "s1", titleAr: "الاستقبال", titleEn: "Welcome", itemsAr: ["قهوة وضيافة"], itemsEn: ["Coffee and refreshments"] },
        { id: "s2", titleAr: "قبل الغروب", titleEn: "Before sunset", itemsAr: ["رانجلر وخيل وألعاب"], itemsEn: ["Wranglers, horses and games"] },
        { id: "s3", titleAr: "العشاء", titleEn: "Dinner", itemsAr: ["مشويات على الفحم"], itemsEn: ["Charcoal grills"] },
        { id: "s4", titleAr: "السهرة", titleEn: "The night", itemsAr: ["دي جي وعرض النار"], itemsEn: ["DJ and fire show"] },
        { id: "s5", titleAr: "الختام", titleEn: "The finale", itemsAr: ["ألعاب نارية"], itemsEn: ["Fireworks"] },
      ],
    },
  },
  {
    type: "location",
    label: "المكان",
    hint: "العنوان والتواصل",
    section: {
      layout: "location",
      titleAr: "على طريق بريمان", titleEn: "On Briman Road",
      textAr: "مواقف واسعة بجانب المخيم مباشرة.",
      textEn: "Ample parking right next to the camp.",
      media: ["p:numbers"],
    },
  },
  {
    type: "custom",
    label: "سكشن حر",
    hint: "عنوان ونص وصورة من اختيارك",
    section: {
      layout: "split",
      titleAr: "عنوان السكشن", titleEn: "",
      textAr: "", textEn: "",
      media: ["p:camp-dusk"],
    },
  },
];

export function newSection(type: string, id: string): EventSection {
  const block = EVENT_BLOCKS.find((b) => b.type === type) ?? EVENT_BLOCKS[EVENT_BLOCKS.length - 1]!;
  return JSON.parse(JSON.stringify({ id, type: block.type, ...block.section })) as EventSection;
}

export function starterSections(types = ["hero", "package", "location"]): EventSection[] {
  return types.map((t) => newSection(t, t));
}

const clean = (v: unknown, max: number) =>
  // eslint-disable-next-line no-control-regex
  (typeof v === "string" ? v : "").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "").trim().slice(0, max);
const cleanId = (v: unknown, fallback: string) =>
  clean(v, 40).toLowerCase().replace(/[^a-z0-9-]/g, "") || fallback;
const cleanList = (v: unknown) =>
  Array.isArray(v) ? v.map((x) => clean(x, 80)).filter(Boolean).slice(0, 12) : [];

/** Validates sections coming from the builder or the database; the hero is unique and always first. */
export function sanitizeSections(input: unknown): EventSection[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: EventSection[] = [];
  input.slice(0, 30).forEach((raw, i) => {
    if (!raw || typeof raw !== "object") return;
    const o = raw as Record<string, unknown>;
    const layout = LAYOUTS.find((l) => l === o.layout);
    if (!layout || (layout === "hero" && out.some((s) => s.layout === "hero"))) return;
    let id = cleanId(o.id, `s${i}`);
    while (seen.has(id)) id = `${id}-${i}`;
    seen.add(id);
    const groups = Array.isArray(o.groups)
      ? o.groups.slice(0, 12).flatMap((g, gi) => {
          if (!g || typeof g !== "object") return [];
          const q = g as Record<string, unknown>;
          const media = typeof q.media === "string" && MEDIA_KEYS.has(q.media) ? q.media : undefined;
          return [{
            id: cleanId(q.id, `g${gi}`),
            titleAr: clean(q.titleAr, 60),
            titleEn: clean(q.titleEn, 60),
            itemsAr: cleanList(q.itemsAr),
            itemsEn: cleanList(q.itemsEn),
            ...(media ? { media } : {}),
          }];
        })
      : undefined;
    out.push({
      id,
      type: cleanId(o.type, "custom"),
      layout,
      titleAr: clean(o.titleAr, 120),
      titleEn: clean(o.titleEn, 120),
      textAr: clean(o.textAr, 600),
      textEn: clean(o.textEn, 600),
      media: Array.isArray(o.media)
        ? o.media.filter((m): m is string => typeof m === "string" && MEDIA_KEYS.has(m)).slice(0, maxMediaFor(layout))
        : [],
      ...(groups ? { groups } : {}),
    });
  });
  return out.sort((a, b) => Number(b.layout === "hero") - Number(a.layout === "hero"));
}

/** One priced ticket category (e.g. couples = 2 guests for one price). */
export type EventTicketType = {
  id: string;
  labelAr: string;
  labelEn: string;
  guests: number;
  price: number;
};

export function sanitizeTicketTypes(input: unknown): EventTicketType[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  return input.slice(0, 10).flatMap((raw, i) => {
    if (!raw || typeof raw !== "object") return [];
    const o = raw as Record<string, unknown>;
    const labelAr = clean(o.labelAr, 40);
    const price = Number(o.price);
    if (!labelAr || !Number.isFinite(price) || price < 0) return [];
    let id = cleanId(o.id, `t${i}`);
    while (seen.has(id)) id = `${id}-${i}`;
    seen.add(id);
    return [{
      id,
      labelAr,
      labelEn: clean(o.labelEn, 40) || labelAr,
      guests: Math.max(1, Math.min(50, Math.trunc(Number(o.guests)) || 1)),
      price: Math.min(100000, Math.round(price * 100) / 100),
    }];
  });
}

export const DEFAULT_TICKET_TYPES: EventTicketType[] = [
  { id: "men", labelAr: "شباب", labelEn: "Men", guests: 1, price: 300 },
  { id: "women", labelAr: "بنات", labelEn: "Women", guests: 1, price: 150 },
  { id: "couple", labelAr: "كابلز", labelEn: "Couple", guests: 2, price: 400 },
];

/** Ready-made 31 December event with every activity; staff can edit everything afterwards. */
export const DEC31_TEMPLATE = {
  slug: "dec-31-night",
  titleAr: "ليلة 31 ديسمبر",
  titleEn: "31 December Night",
  subtitleAr: "من الكثبان وقت العصر إلى الألعاب النارية",
  subtitleEn: "From the dunes in the afternoon to the fireworks",
  descriptionAr: "يوم وليلة في مخيم الغدير: رانجلر وخيل وعشاء على الفحم، ثم دي جي وعرض نار وألعاب نارية.",
  descriptionEn: "A day and night at ALGHDEER Camp: Wranglers, horses and a charcoal dinner, then a DJ, a fire show and fireworks.",
  // 4:00 PM Riyadh time
  eventDate: "2026-12-31T13:00:00.000Z",
  mode: "individual" as const,
  capacity: 0,
  showOnLanding: false,
  showPrice: false,
  isOpen: true,
  autoConfirm: false,
  ticketTypes: DEFAULT_TICKET_TYPES,
  sections: starterSections([
    "hero", "package", "wrangler", "horses", "games", "dinner", "dj", "fireshow", "fireworks", "program", "location",
  ]),
};
