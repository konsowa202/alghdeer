"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Edit3,
  FileText,
  GripVertical,
  Languages,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Tags,
  Trash2,
  X,
} from "lucide-react";
import {
  PRICE_CATEGORIES,
  type PriceCatalogItem,
} from "@/lib/price-catalog-store";
import { matchesNormalizedQuery } from "@/lib/search-normalize";
import { formatSar } from "@/lib/invoice-pricing";

const inputClass =
  "w-full rounded-xl border border-white/10 bg-black/35 px-3.5 py-2.5 text-xs text-white outline-none transition-colors placeholder:text-white/25 focus:border-[#cba135]/60";

const emptyItem = (): PriceCatalogItem => ({
  id: "",
  category: PRICE_CATEGORIES[0],
  nameAr: "",
  nameEn: "",
  unitAr: "خدمة",
  unitEn: "service",
  quantity: 1,
  min: null,
  max: null,
  sellingPrice: null,
  noteAr: "",
});

export default function PriceCatalogPanel() {
  const [items, setItems] = useState<PriceCatalogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  // Modal state for adding / editing full details
  const [modalOpen, setModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [draft, setDraft] = useState<PriceCatalogItem>(emptyItem);
  const [translating, setTranslating] = useState(false);

  const loadCatalog = useCallback(async () => {
    setError("");
    try {
      const res = await fetch("/api/prices", {
        credentials: "include",
        cache: "no-store",
      });
      const data = (await res.json().catch(() => ({}))) as {
        items?: PriceCatalogItem[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "تعذر تحميل قائمة الأسعار.");
      setItems(Array.isArray(data.items) ? data.items : []);
      setDirty(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر تحميل قائمة الأسعار.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  async function persistItems(nextItems: PriceCatalogItem[], successMsg: string) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/prices", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ items: nextItems }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        items?: PriceCatalogItem[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "تعذر حفظ قائمة الأسعار.");
      setItems(Array.isArray(data.items) ? data.items : nextItems);
      setDirty(false);
      setNotice(successMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر حفظ قائمة الأسعار.");
    } finally {
      setSaving(false);
    }
  }

  async function handleResetDefaults() {
    if (
      !window.confirm(
        "هل تريد استعادة قائمة الأسعار الافتراضية؟ سيتم استبدال التعديلات الحالية."
      )
    ) {
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch("/api/prices", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ resetDefaults: true }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        items?: PriceCatalogItem[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "تعذر الاستعادة.");
      setItems(Array.isArray(data.items) ? data.items : []);
      setDirty(false);
      setNotice("تمت استعادة قائمة الأسعار الافتراضية وربطها بالذكاء الاصطناعي.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر الاستعادة.");
    } finally {
      setSaving(false);
    }
  }

  function updateInlineField(
    id: string,
    field: "min" | "max" | "sellingPrice",
    raw: string
  ) {
    const val = raw.trim() === "" ? null : Number(raw);
    const clean = val !== null && Number.isFinite(val) && val >= 0 ? val : null;
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: clean } : item))
    );
    setDirty(true);
    setNotice("");
  }

  function openNewModal() {
    setEditingIndex(null);
    setDraft(emptyItem());
    setModalOpen(true);
  }

  function openEditModal(item: PriceCatalogItem) {
    const idx = items.findIndex((i) => i.id === item.id);
    setEditingIndex(idx >= 0 ? idx : null);
    setDraft({ ...item });
    setModalOpen(true);
  }

  async function translateDraftName() {
    const sourceText = draft.nameAr.trim() || draft.nameEn.trim();
    if (!sourceText) return;
    const from: "ar" | "en" = draft.nameAr.trim() ? "ar" : "en";
    setTranslating(true);
    try {
      const [nameRes, unitRes] = await Promise.all([
        fetch("/api/ai/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: sourceText, from, kind: "item" }),
        }),
        draft.unitAr.trim()
          ? fetch("/api/ai/translate", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ text: draft.unitAr.trim(), from: "ar", kind: "unit" }),
            })
          : Promise.resolve(null),
      ]);
      const nameData = nameRes.ok
        ? ((await nameRes.json()) as { translation?: string })
        : {};
      const unitData =
        unitRes && unitRes.ok
          ? ((await unitRes.json()) as { translation?: string })
          : {};
      setDraft((prev) => ({
        ...prev,
        ...(from === "ar" && nameData.translation ? { nameEn: nameData.translation } : {}),
        ...(from === "en" && nameData.translation ? { nameAr: nameData.translation } : {}),
        ...(unitData.translation ? { unitEn: unitData.translation } : {}),
      }));
    } finally {
      setTranslating(false);
    }
  }

  async function saveModalItem(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.nameAr.trim() && !draft.nameEn.trim()) return;
    const finalItem: PriceCatalogItem = {
      ...draft,
      id:
        draft.id ||
        `price-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
      nameAr: draft.nameAr.trim() || draft.nameEn.trim(),
      nameEn: draft.nameEn.trim() || draft.nameAr.trim(),
      unitAr: draft.unitAr.trim() || "خدمة",
      unitEn: draft.unitEn.trim() || "service",
      quantity: Number(draft.quantity) > 0 ? Number(draft.quantity) : 1,
      noteAr: draft.noteAr.trim(),
    };
    const next =
      editingIndex !== null
        ? items.map((row, idx) => (idx === editingIndex ? finalItem : row))
        : items[0]?.id === "basic-package"
          ? [items[0], finalItem, ...items.slice(1)]
          : [finalItem, ...items];
    setModalOpen(false);
    await persistItems(
      next,
      editingIndex !== null
        ? `تم تحديث البند «${finalItem.nameAr}» وربطه بالذكاء الاصطناعي فورًا.`
        : `تمت إضافة البند «${finalItem.nameAr}» إلى قائمة الأسعار والذكاء الاصطناعي.`
    );
  }

  async function reorderById(sourceId: string, targetId: string) {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const fromIdx = items.findIndex((i) => i.id === sourceId);
    const toIdx = items.findIndex((i) => i.id === targetId);
    if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
    const next = [...items];
    const [moved] = next.splice(fromIdx, 1);
    if (!moved) return;
    next.splice(toIdx, 0, moved);
    setItems(next);
    await persistItems(next, "تم تحديث ترتيب البنود وحفظه تلقائيًا في قائمة الفواتير.");
  }

  async function moveByStep(itemId: string, delta: -1 | 1) {
    const visibleIds = filtered.map((i) => i.id);
    const visiblePos = visibleIds.indexOf(itemId);
    const targetVisiblePos = visiblePos + delta;
    if (visiblePos < 0 || targetVisiblePos < 0 || targetVisiblePos >= visibleIds.length) return;
    await reorderById(itemId, visibleIds[targetVisiblePos]!);
  }

  async function deleteItem(item: PriceCatalogItem) {
    if (!window.confirm(`حذف «${item.nameAr}» من قائمة الأسعار؟`)) return;
    const next = items.filter((row) => row.id !== item.id);
    await persistItems(next, `تم حذف «${item.nameAr}» من قائمة الأسعار.`);
  }

  const categories = useMemo(() => {
    const set = new Set<string>(PRICE_CATEGORIES);
    for (const item of items) {
      if (item.category) set.add(item.category);
    }
    return Array.from(set);
  }, [items]);

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (categoryFilter !== "all" && item.category !== categoryFilter) return false;
      if (!search.trim()) return true;
      return matchesNormalizedQuery(search, [
        item.nameAr,
        item.nameEn,
        item.category,
        item.unitAr,
        item.unitEn,
        item.noteAr,
      ]);
    });
  }, [items, search, categoryFilter]);

  const stats = useMemo(() => {
    const withSelling = items.filter((i) => i.sellingPrice !== null && i.sellingPrice > 0).length;
    const withCost = items.filter(
      (i) => (i.min !== null && i.min > 0) || (i.max !== null && i.max > 0)
    ).length;
    const unpriced = items.filter(
      (i) =>
        (i.sellingPrice === null || i.sellingPrice <= 0) &&
        (i.min === null || i.min <= 0) &&
        (i.max === null || i.max <= 0)
    ).length;
    return { total: items.length, withSelling, withCost, unpriced };
  }, [items]);

  return (
    <div className="space-y-6 pb-20 md:pb-8">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-bold text-[#cba135] flex items-center gap-1.5">
            <Tags size={13} />
            قاعدة الأسعار الموحّدة — مربوطة مباشرة بالذكاء الاصطناعي والفواتير
          </p>
          <h1 className="mt-1 text-2xl font-black text-white">قائمة الأسعار والموردين</h1>
          <p className="mt-1 text-xs text-white/45">
            أضف أو عدّل أي بند وسعره هنا — سيعتمدها مساعد الذكاء الاصطناعي تلقائيًا عند التسعير، وتظهر فورًا في القائمة المنسدلة داخل كل بند بصفحة الفواتير.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/dashboard/invoices"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-xs font-bold text-white/75 hover:bg-white/[0.08]"
          >
            <FileText size={14} />
            التسعير والفواتير
          </Link>
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleResetDefaults()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2.5 text-xs font-bold text-white/60 hover:text-white disabled:opacity-40"
          >
            <RotateCcw size={13} />
            استعادة الافتراضي
          </button>
          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#cba135] px-4 py-2.5 text-xs font-black text-black hover:bg-[#d7b24c]"
          >
            <Plus size={15} />
            إضافة بند جديد
          </button>
        </div>
      </div>

      {/* Live AI Sync Info Banner */}
      <div className="rounded-2xl border border-[#cba135]/25 bg-[#cba135]/[0.06] px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[#f1d17c]">
        <div className="flex items-center gap-2.5">
          <Sparkles size={16} className="shrink-0 text-[#cba135]" />
          <span>
            <strong>مربوطة مباشرة بالـ AI:</strong> عند إدخال <strong>سعر البيع المعتمد</strong> لأي بند، يستخدمه الذكاء الاصطناعي كسعر أساسي؛ وإذا تُرك فارغًا يعتمد مدى <strong>تكلفة المورد</strong>.
          </span>
        </div>
        {dirty ? (
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              void persistItems(items, "تم حفظ جميع تحديثات الأسعار ومزامنتها مع الذكاء الاصطناعي.")
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#cba135] px-4 py-2 text-xs font-black text-black hover:bg-[#d7b24c] disabled:opacity-50"
          >
            {saving ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
            حفظ التعديلات الآن
          </button>
        ) : null}
      </div>

      {error || notice ? (
        <div
          className={`flex items-center gap-2 rounded-xl border p-3.5 text-xs font-bold ${
            error
              ? "border-red-400/25 bg-red-500/10 text-red-200"
              : "border-emerald-400/25 bg-emerald-500/10 text-emerald-200"
          }`}
        >
          {error ? <AlertTriangle size={16} /> : <CheckCircle2 size={16} />}
          <span>{error || notice}</span>
        </div>
      ) : null}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-white/[0.08] bg-[#111319] p-4">
          <p className="text-[11px] font-bold text-white/45">إجمالي البنود</p>
          <p className="mt-1 text-2xl font-black text-white">{stats.total}</p>
        </div>
        <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.05] p-4">
          <p className="text-[11px] font-bold text-emerald-300/80">بسعر بيع معتمد</p>
          <p className="mt-1 text-2xl font-black text-emerald-300">{stats.withSelling}</p>
        </div>
        <div className="rounded-2xl border border-[#cba135]/20 bg-[#cba135]/[0.05] p-4">
          <p className="text-[11px] font-bold text-[#e5c979]/80">بتكلفة مورد مسجلة</p>
          <p className="mt-1 text-2xl font-black text-[#e5c979]">{stats.withCost}</p>
        </div>
        <div className="rounded-2xl border border-amber-500/20 bg-amber-500/[0.05] p-4">
          <p className="text-[11px] font-bold text-amber-300/80">بدون سعر حتى الآن</p>
          <p className="mt-1 text-2xl font-black text-amber-300">{stats.unpriced}</p>
        </div>
      </div>

      {/* Search & Category Filter */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#111319] p-4 space-y-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search
              size={15}
              className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-white/35"
            />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث باسم البند بالعربي أو الإنجليزي أو الملاحظة…"
              className={`${inputClass} pr-10`}
            />
          </div>
          {dirty ? (
            <button
              type="button"
              disabled={saving}
              onClick={() =>
                void persistItems(items, "تم حفظ التعديلات ومزامنتها مع الذكاء الاصطناعي.")
              }
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-black text-black hover:bg-emerald-400 disabled:opacity-50"
            >
              {saving ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
              حفظ تغييرات الأسعار
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setCategoryFilter("all")}
            className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors ${
              categoryFilter === "all"
                ? "bg-[#cba135] text-black"
                : "bg-white/[0.04] text-white/55 hover:text-white"
            }`}
          >
            الكل ({items.length})
          </button>
          {categories.map((cat) => {
            const count = items.filter((i) => i.category === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-lg px-3 py-1.5 text-[11px] font-bold transition-colors ${
                  categoryFilter === cat
                    ? "bg-[#cba135] text-black"
                    : "bg-white/[0.04] text-white/55 hover:text-white"
                }`}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Price List Cards / Editable Rows */}
      <div className="space-y-2.5">
        {loading ? (
          <div className="rounded-2xl border border-white/10 bg-[#111319] p-12 text-center text-xs text-white/40">
            جاري تحميل قائمة الأسعار…
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-white/15 bg-[#111319] p-12 text-center space-y-3">
            <Tags size={28} className="mx-auto text-white/25" />
            <p className="text-xs text-white/50">لا توجد بنود مطابقة للبحث أو التصنيف.</p>
          </div>
        ) : (
          filtered.map((item, filteredIdx) => {
            const isDragging = dragId === item.id;
            const isDragOver = dragOverId === item.id && dragId !== null && dragId !== item.id;
            return (
            <div
              key={item.id}
              onDragOver={(e) => {
                if (!dragId) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (dragOverId !== item.id) setDragOverId(item.id);
              }}
              onDragLeave={() => {
                if (dragOverId === item.id) setDragOverId(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const source = dragId || e.dataTransfer.getData("text/plain");
                setDragId(null);
                setDragOverId(null);
                if (source && source !== item.id) {
                  void reorderById(source, item.id);
                }
              }}
              className={`rounded-2xl border bg-[#111319] p-4 transition-all ${
                isDragOver
                  ? "border-[#cba135] bg-[#cba135]/[0.08] ring-1 ring-[#cba135]/40"
                  : isDragging
                    ? "border-[#cba135]/40 opacity-50"
                    : "border-white/[0.08] hover:border-white/15"
              }`}
            >
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center">
                {/* Drag Handle + Order Controls + Item Info */}
                <div className="lg:col-span-5 flex items-start gap-3">
                  <div className="flex flex-col items-center gap-1 pt-0.5 shrink-0">
                    <span
                      draggable
                      title="اسحب لتحريك وترتيب البند"
                      onDragStart={(e) => {
                        setDragId(item.id);
                        e.dataTransfer.effectAllowed = "move";
                        e.dataTransfer.setData("text/plain", item.id);
                      }}
                      onDragEnd={() => {
                        setDragId(null);
                        setDragOverId(null);
                      }}
                      className="flex h-7 w-7 cursor-grab active:cursor-grabbing items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-white/45 hover:border-[#cba135]/45 hover:text-[#e5c979]"
                    >
                      <GripVertical size={15} />
                    </span>
                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        disabled={saving || filteredIdx === 0}
                        onClick={() => void moveByStep(item.id, -1)}
                        title="تحريك للأعلى"
                        className="rounded-md border border-white/10 bg-white/[0.03] p-1 text-white/50 hover:border-[#cba135]/40 hover:text-[#e5c979] disabled:opacity-25"
                      >
                        <ArrowUp size={11} />
                      </button>
                      <button
                        type="button"
                        disabled={saving || filteredIdx === filtered.length - 1}
                        onClick={() => void moveByStep(item.id, 1)}
                        title="تحريك للأسفل"
                        className="rounded-md border border-white/10 bg-white/[0.03] p-1 text-white/50 hover:border-[#cba135]/40 hover:text-[#e5c979] disabled:opacity-25"
                      >
                        <ArrowDown size={11} />
                      </button>
                    </div>
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] font-bold text-white/55">
                        #{filteredIdx + 1}
                      </span>
                      <span className="rounded-full border border-[#cba135]/25 bg-[#cba135]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#e5c979]">
                        {item.category}
                      </span>
                      <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[10px] text-white/55">
                        الوحدة: {item.unitAr} / {item.unitEn}
                      </span>
                    </div>
                    <h3 className="text-sm font-black text-white">{item.nameAr}</h3>
                    <p dir="ltr" className="text-xs text-white/45 text-right">
                      {item.nameEn}
                    </p>
                    {item.noteAr ? (
                      <p className="text-[11px] text-amber-200/70">{item.noteAr}</p>
                    ) : null}
                  </div>
                </div>

                {/* Inline Editable Prices */}
                <div className="lg:col-span-5 grid grid-cols-3 gap-2">
                  <label className="block">
                    <span className="mb-1 block text-[10px] font-bold text-white/45">
                      المورد (من)
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={item.min ?? ""}
                      placeholder="—"
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => updateInlineField(item.id, "min", e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-black/35 px-2.5 py-2 text-xs font-bold text-white placeholder:text-white/25 focus:border-[#cba135] focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[10px] font-bold text-white/45">
                      المورد (إلى)
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={item.max ?? ""}
                      placeholder="—"
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => updateInlineField(item.id, "max", e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-black/35 px-2.5 py-2 text-xs font-bold text-white placeholder:text-white/25 focus:border-[#cba135] focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[10px] font-bold text-[#e5c979]">
                      سعر البيع (ر.س)
                    </span>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      value={item.sellingPrice ?? ""}
                      placeholder={
                        item.min !== null && item.max !== null
                          ? formatSar((item.min + item.max) / 2)
                          : "اختياري"
                      }
                      onWheel={(e) => e.currentTarget.blur()}
                      onChange={(e) => updateInlineField(item.id, "sellingPrice", e.target.value)}
                      className="w-full rounded-xl border border-[#cba135]/35 bg-[#cba135]/[0.07] px-2.5 py-2 text-xs font-black text-[#f1d17c] placeholder:text-white/25 focus:border-[#cba135] focus:outline-none"
                    />
                  </label>
                </div>

                {/* Actions */}
                <div className="lg:col-span-2 flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditModal(item)}
                    className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-bold text-white/75 hover:border-[#cba135]/40 hover:text-[#e5c979]"
                  >
                    <Edit3 size={13} />
                    تعديل
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteItem(item)}
                    title="حذف البند"
                    className="rounded-xl border border-white/10 bg-white/[0.04] p-2 text-white/45 hover:border-red-400/35 hover:text-red-300"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            </div>
            );
          })
        )}
      </div>

      {/* Add / Edit Item Modal */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          onClick={() => setModalOpen(false)}
        >
          <form
            onSubmit={saveModalItem}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[#cba135]/30 bg-[#101218] text-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <h2 className="text-base font-black text-white">
                {editingIndex !== null ? "تعديل بند في قائمة الأسعار" : "إضافة بند جديد لقائمة الأسعار"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-white/50 hover:bg-white/10 hover:text-white"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2 flex items-end gap-2">
                  <label className="flex-1">
                    <span className="mb-1 block text-[11px] font-bold text-white/60">
                      اسم البند بالعربية *
                    </span>
                    <input
                      required
                      value={draft.nameAr}
                      onChange={(e) => setDraft({ ...draft, nameAr: e.target.value })}
                      placeholder="مثال: بوفيه عشاء مشاوي فاخرة"
                      className={inputClass}
                    />
                  </label>
                  <button
                    type="button"
                    disabled={translating || (!draft.nameAr.trim() && !draft.nameEn.trim())}
                    onClick={() => void translateDraftName()}
                    className="inline-flex h-[40px] shrink-0 items-center gap-1.5 rounded-xl border border-[#cba135]/35 bg-[#cba135]/15 px-3 text-xs font-bold text-[#e5c979] hover:bg-[#cba135]/25 disabled:opacity-40"
                  >
                    {translating ? (
                      <RefreshCw size={13} className="animate-spin" />
                    ) : (
                      <Languages size={14} />
                    )}
                    ترجمة آلية
                  </button>
                </div>

                <label className="sm:col-span-2">
                  <span className="mb-1 block text-[11px] font-bold text-white/60">
                    Item Name in English
                  </span>
                  <input
                    dir="ltr"
                    value={draft.nameEn}
                    onChange={(e) => setDraft({ ...draft, nameEn: e.target.value })}
                    placeholder="Premium BBQ Dinner Buffet"
                    className={inputClass}
                  />
                </label>

                <label>
                  <span className="mb-1 block text-[11px] font-bold text-white/60">التصنيف</span>
                  <select
                    value={draft.category}
                    onChange={(e) => setDraft({ ...draft, category: e.target.value })}
                    style={{ colorScheme: "dark" }}
                    className={`${inputClass} bg-[#141720]`}
                  >
                    {categories.map((cat) => (
                      <option key={cat} value={cat} className="bg-[#141720] text-white">
                        {cat}
                      </option>
                    ))}
                  </select>
                </label>

                <label>
                  <span className="mb-1 block text-[11px] font-bold text-white/60">
                    العدد الافتراضي
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={draft.quantity}
                    onChange={(e) => setDraft({ ...draft, quantity: Number(e.target.value) })}
                    className={inputClass}
                  />
                </label>

                <label>
                  <span className="mb-1 block text-[11px] font-bold text-white/60">
                    الوحدة (عربي)
                  </span>
                  <input
                    value={draft.unitAr}
                    onChange={(e) => setDraft({ ...draft, unitAr: e.target.value })}
                    placeholder="خدمة / بوفيه / شخص / عرض"
                    className={inputClass}
                  />
                </label>

                <label>
                  <span className="mb-1 block text-[11px] font-bold text-white/60">
                    Unit (English)
                  </span>
                  <input
                    dir="ltr"
                    value={draft.unitEn}
                    onChange={(e) => setDraft({ ...draft, unitEn: e.target.value })}
                    placeholder="service / buffet / person / show"
                    className={inputClass}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 pt-2 border-t border-white/10">
                <label>
                  <span className="mb-1 block text-[11px] font-bold text-white/60">
                    تكلفة المورد — من (ر.س)
                  </span>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={draft.min ?? ""}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        min: e.target.value === "" ? null : Number(e.target.value),
                      })
                    }
                    placeholder="اختياري"
                    className={inputClass}
                  />
                </label>
                <label>
                  <span className="mb-1 block text-[11px] font-bold text-white/60">
                    تكلفة المورد — إلى (ر.س)
                  </span>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={draft.max ?? ""}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        max: e.target.value === "" ? null : Number(e.target.value),
                      })
                    }
                    placeholder="اختياري"
                    className={inputClass}
                  />
                </label>
                <label>
                  <span className="mb-1 block text-[11px] font-bold text-[#e5c979]">
                    سعر البيع المعتمد (ر.س)
                  </span>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={draft.sellingPrice ?? ""}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        sellingPrice: e.target.value === "" ? null : Number(e.target.value),
                      })
                    }
                    placeholder="يأخذه الـ AI مباشرة"
                    className={`${inputClass} border-[#cba135]/40 bg-[#cba135]/[0.07] font-bold text-[#f1d17c]`}
                  />
                </label>
              </div>

              <label className="block">
                <span className="mb-1 block text-[11px] font-bold text-white/60">
                  ملاحظة للمورد أو الـ AI (مثال: السعر للبوفيه كاملًا وليس للفرد)
                </span>
                <input
                  value={draft.noteAr}
                  onChange={(e) => setDraft({ ...draft, noteAr: e.target.value })}
                  placeholder="تساعد الذكاء الاصطناعي على تسعير هذا البند بدقة"
                  className={inputClass}
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-white/10 bg-black/30 px-5 py-3.5">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-white/15 px-4 py-2 text-xs font-bold text-white/70 hover:text-white"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#cba135] px-5 py-2 text-xs font-black text-black hover:bg-[#d7b24c] disabled:opacity-50"
              >
                <Save size={14} />
                {saving ? "جاري الحفظ…" : "حفظ في قائمة الأسعار"}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
