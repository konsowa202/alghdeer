import { SUPPLIER_COSTS, type SupplierCost } from "@/data/supplier-costs";

export type PriceCatalogItem = {
  id: string;
  category: string;
  nameAr: string;
  nameEn: string;
  unitAr: string;
  unitEn: string;
  quantity: number;
  min: number | null;
  max: number | null;
  /** Optional approved selling price in SAR; when > 0, AI & quote dropdown use it as default unitPrice. */
  sellingPrice: number | null;
  noteAr: string;
};

export const PRICE_CATEGORIES = [
  "المخيم والمرافق",
  "الضيافة والبوفيه",
  "العروض والترفيه",
  "المغامرات والمركبات",
  "التجهيزات والخدمات",
] as const;

const DEFAULT_CATEGORY_BY_ID: Record<string, string> = {
  oud: "العروض والترفيه",
  singer: "العروض والترفيه",
  dj: "العروض والترفيه",
  "islamic-drum": "العروض والترفيه",
  speakers: "التجهيزات والخدمات",
  lighting: "التجهيزات والخدمات",
  juices: "الضيافة والبوفيه",
  snacks: "الضيافة والبوفيه",
  "dinner-200": "الضيافة والبوفيه",
  coffee: "الضيافة والبوفيه",
  cleaning: "التجهيزات والخدمات",
  horses: "المغامرات والمركبات",
  camel: "المغامرات والمركبات",
  wrangler: "المغامرات والمركبات",
  tanks: "المغامرات والمركبات",
  buggy: "المغامرات والمركبات",
};

const EXTRA_DEFAULT_ITEMS: PriceCatalogItem[] = [
  {
    id: "basic-package",
    category: "المخيم والمرافق",
    nameAr:
      "الباقة الأساسية شاملة: المخيم ومرافقه كاملة (جلسات داخلية وخارجية وحمامات منفصلة للنساء والرجال) - ألعاب الطاولة بأنواعها - كرة الطائرة - الرماية بالسهام - ركوب الخيل - رحلة الرانجلر والبقي - مأكولات ومشروبات (معجنات - كيك) والمشروبات (الساخنة والباردة والمياه المعدنية)",
    nameEn:
      "Basic Package Includes: Full camp & facilities (indoor & outdoor lounges, separate men's & women's restrooms) - All table games - Volleyball - Archery - Horseback riding - Wrangler & Buggy ride - Food & refreshments (pastries & cake) and hot, cold beverages & mineral water",
    unitAr: "باقة",
    unitEn: "package",
    quantity: 1,
    min: null,
    max: null,
    sellingPrice: null,
    noteAr: "الباقة الأساسية الشاملة لمخيم الغدير (شاملة الرماية والخيل والرانجلر والبقي)",
  },
  {
    id: "camp-rental",
    category: "المخيم والمرافق",
    nameAr: "إيجار مخيم الغدير بالكامل (الجلسات الداخلية والخارجية)",
    nameEn: "Full Alghdeer Camp Rental (Indoor & Outdoor Lounges)",
    unitAr: "مناسبة",
    unitEn: "event",
    quantity: 1,
    min: null,
    max: null,
    sellingPrice: null,
    noteAr: "أدخل سعر إيجار المخيم حسب الموسم وعدد الضيوف",
  },
  {
    id: "glass-hall",
    category: "المخيم والمرافق",
    nameAr: "القاعة الزجاجية المكيّفة",
    nameEn: "Air-Conditioned Glass Hall",
    unitAr: "مناسبة",
    unitEn: "event",
    quantity: 1,
    min: null,
    max: null,
    sellingPrice: null,
    noteAr: "تتسع حتى 250 ضيف",
  },
  {
    id: "fire-show",
    category: "العروض والترفيه",
    nameAr: "عروض النار",
    nameEn: "Fire Show",
    unitAr: "عرض",
    unitEn: "show",
    quantity: 1,
    min: null,
    max: null,
    sellingPrice: null,
    noteAr: "أدخل سعر المورد أو البيع المعتمد",
  },
  {
    id: "fireworks",
    category: "العروض والترفيه",
    nameAr: "ألعاب نارية",
    nameEn: "Fireworks Display",
    unitAr: "عرض",
    unitEn: "show",
    quantity: 1,
    min: null,
    max: null,
    sellingPrice: null,
    noteAr: "أدخل السعر المعتمد",
  },
  {
    id: "team-building",
    category: "العروض والترفيه",
    nameAr: "تيم بلدينق وأنشطة تفاعلية",
    nameEn: "Team Building Activities",
    unitAr: "خدمة",
    unitEn: "service",
    quantity: 1,
    min: null,
    max: null,
    sellingPrice: null,
    noteAr: "ألعاب وتحديات لفرق الشركات",
  },
  {
    id: "bbq-buffet",
    category: "الضيافة والبوفيه",
    nameAr: "بوفيه عشاء مشاوي",
    nameEn: "BBQ Dinner Buffet",
    unitAr: "بوفيه",
    unitEn: "buffet",
    quantity: 1,
    min: null,
    max: null,
    sellingPrice: null,
    noteAr: "بوفيه مشاوي على الفحم",
  },
];

export function defaultPriceCatalog(): PriceCatalogItem[] {
  const fromSupplier: PriceCatalogItem[] = SUPPLIER_COSTS.map((s: SupplierCost) => ({
    id: s.id,
    category: DEFAULT_CATEGORY_BY_ID[s.id] || "التجهيزات والخدمات",
    nameAr: s.nameAr,
    nameEn: s.nameEn,
    unitAr: s.unitAr,
    unitEn: s.unitEn,
    quantity: s.quantity,
    min: s.min,
    max: s.max,
    sellingPrice: null,
    noteAr: s.noteAr,
  }));
  return [...EXTRA_DEFAULT_ITEMS, ...fromSupplier];
}

const CATALOG_ROW_ID = "PRICECFG-CATALOG";

type DatabaseRow = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  company: string;
  group_size: number;
  notes: string;
  preferred_at: string;
  status: string;
  source: string;
  created_at: string;
  updated_at: string | null;
  history: unknown;
};

function dbConfig(staffAccessToken?: string) {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
  const apiKey = process.env.SUPABASE_PUBLISHABLE_KEY?.trim();
  const serverKey = process.env.SUPABASE_SERVER_KEY?.trim();
  if (!url || !apiKey || (!staffAccessToken && !serverKey)) {
    throw new Error("Supabase server environment is not configured.");
  }
  return {
    endpoint: `${url}/rest/v1/bookings`,
    headers: {
      apikey: apiKey,
      Authorization: `Bearer ${staffAccessToken || apiKey}`,
      ...(staffAccessToken ? {} : { "x-alghdeer-key": serverKey as string }),
      "Content-Type": "application/json",
    },
  };
}

async function dbRequest(
  path: string,
  init: RequestInit = {},
  staffAccessToken?: string
): Promise<Response> {
  const { endpoint, headers } = dbConfig(staffAccessToken);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const response = await fetch(`${endpoint}${path}`, {
      ...init,
      headers: { ...headers, ...init.headers },
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      const details = await response.text();
      throw new Error(`Price catalog DB failed (${response.status}): ${details.slice(0, 400)}`);
    }
    return response;
  } finally {
    clearTimeout(timer);
  }
}

function stripCtrl(v: unknown): string {
  // eslint-disable-next-line no-control-regex
  return String(v ?? "").replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, "").trim();
}

function toOptionalNum(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.min(10_000_000, Math.round(n * 100) / 100);
}

export function sanitizePriceCatalog(input: unknown): PriceCatalogItem[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: PriceCatalogItem[] = [];
  for (const raw of input) {
    if (!raw || typeof raw !== "object") continue;
    const obj = raw as Record<string, unknown>;
    const nameAr = stripCtrl(obj.nameAr).slice(0, 600);
    const nameEn = stripCtrl(obj.nameEn).slice(0, 600);
    if (!nameAr && !nameEn) continue;
    const rawId =
      stripCtrl(obj.id)
        .toLowerCase()
        .replace(/[^a-z0-9_-]/g, "-")
        .slice(0, 60) || `item-${out.length + 1}`;
    let id = rawId;
    while (seen.has(id)) id = `${rawId}-${out.length + 1}`;
    seen.add(id);
    const qtyRaw = Number(obj.quantity);
    const quantity = Number.isFinite(qtyRaw) && qtyRaw > 0 ? Math.min(5000, qtyRaw) : 1;
    out.push({
      id,
      category: stripCtrl(obj.category).slice(0, 60) || "التجهيزات والخدمات",
      nameAr: nameAr || nameEn,
      nameEn: nameEn || nameAr,
      unitAr: stripCtrl(obj.unitAr).slice(0, 40) || "خدمة",
      unitEn: stripCtrl(obj.unitEn).slice(0, 40) || "service",
      quantity,
      min: toOptionalNum(obj.min),
      max: toOptionalNum(obj.max),
      sellingPrice: toOptionalNum(obj.sellingPrice),
      noteAr: stripCtrl(obj.noteAr).slice(0, 300),
    });
  }
  return out;
}

export async function getPriceCatalog(staffAccessToken?: string): Promise<PriceCatalogItem[]> {
  try {
    const res = await dbRequest(
      `?id=eq.${encodeURIComponent(CATALOG_ROW_ID)}&select=*&limit=1`,
      {},
      staffAccessToken
    );
    const rows = (await res.json()) as DatabaseRow[];
    const row = rows[0];
    if (row && Array.isArray(row.history)) {
      const entry = row.history.find(
        (e): e is { type: "price_catalog"; items: unknown } =>
          Boolean(e) &&
          typeof e === "object" &&
          (e as { type?: unknown }).type === "price_catalog"
      );
      if (entry && Array.isArray(entry.items)) {
        return sanitizePriceCatalog(entry.items);
      }
    }
    // Seed initial defaults on first load
    const seeded = defaultPriceCatalog();
    if (staffAccessToken) {
      await savePriceCatalog(seeded, staffAccessToken).catch(() => {});
    }
    return seeded;
  } catch (err) {
    console.warn("[price-catalog] falling back to default catalog:", err);
    return defaultPriceCatalog();
  }
}

export async function savePriceCatalog(
  itemsInput: unknown,
  staffAccessToken: string
): Promise<PriceCatalogItem[]> {
  const items = sanitizePriceCatalog(itemsInput);
  const now = new Date().toISOString();
  const row = {
    id: CATALOG_ROW_ID,
    name: "Price Catalog Config",
    phone: "—",
    email: "",
    company: "System",
    group_size: Math.max(1, items.length),
    notes: `Live price catalog (${items.length} items)`,
    preferred_at: now,
    status: "completed",
    source: "staff",
    created_at: now,
    updated_at: now,
    history: [{ type: "price_catalog", updatedAt: now, items }],
  };
  await dbRequest(
    "?on_conflict=id&select=id",
    {
      method: "POST",
      headers: { Prefer: "resolution=merge-duplicates,return=representation" },
      body: JSON.stringify(row),
    },
    staffAccessToken
  );
  return items;
}
