"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  FileSpreadsheet,
  RefreshCw,
  Save,
  Send,
  X,
} from "lucide-react";

type SheetInfo = {
  feedUrl: string;
  importDataFormula: string;
  googleSheetUrl: string;
  googleSheetWebhookUrl: string;
  appsScriptCode: string;
  registrationCount: number;
};

const inputCls =
  "w-full rounded-xl border border-white/10 bg-black/35 px-3.5 py-2.5 text-xs text-white outline-none placeholder:text-white/25 focus:border-emerald-400/60 font-mono";

export default function GoogleSheetsSyncModal({
  eventSlug,
  eventTitle,
  open,
  onClose,
}: {
  eventSlug: string;
  eventTitle: string;
  open: boolean;
  onClose: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState<SheetInfo | null>(null);
  const [sheetUrl, setSheetUrl] = useState("");
  const [webhookUrl, setWebhookUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [copiedKey, setCopiedKey] = useState("");

  useEffect(() => {
    if (!open || !eventSlug) return;
    let active = true;
    setLoading(true);
    setError("");
    setNotice("");
    fetch(`/api/events/${encodeURIComponent(eventSlug)}/sheet`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "info" }),
    })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "تعذر تحميل إعدادات Google Sheets.");
        return data as SheetInfo;
      })
      .then((data) => {
        if (!active) return;
        setInfo(data);
        setSheetUrl(data.googleSheetUrl || "");
        setWebhookUrl(data.googleSheetWebhookUrl || "");
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, eventSlug]);

  if (!open) return null;

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((c) => (c === key ? "" : c)), 2000);
    } catch {}
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/events/${encodeURIComponent(eventSlug)}/sheet`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save",
          googleSheetUrl: sheetUrl.trim(),
          googleSheetWebhookUrl: webhookUrl.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "تعذر حفظ الروابط.");
      setInfo((prev) =>
        prev
          ? {
              ...prev,
              googleSheetUrl: data.googleSheetUrl || "",
              googleSheetWebhookUrl: data.googleSheetWebhookUrl || "",
            }
          : prev
      );
      setNotice("تم حفظ إعدادات الربط مع Google Sheets بنجاح.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "تعذر حفظ الإعدادات.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSyncNow() {
    setSyncing(true);
    setError("");
    setNotice("");
    try {
      const res = await fetch(`/api/events/${encodeURIComponent(eventSlug)}/sheet`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sync",
          googleSheetWebhookUrl: webhookUrl.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "فشلت المزامنة.");
      setNotice(`تمت مزامنة ${data.syncedCount} سجل إلى Google Sheets بنجاح!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "فشلت المزامنة.");
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-h-[92dvh] overflow-y-auto rounded-t-3xl border border-white/10 bg-[#14151b] shadow-2xl sm:max-w-2xl sm:rounded-2xl"
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/10 bg-[#14151b]/95 px-5 py-4 backdrop-blur">
          <div className="flex items-center gap-3 min-w-0">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
              <FileSpreadsheet size={18} />
            </span>
            <div className="min-w-0">
              <h3 className="truncate text-sm font-black text-white sm:text-base">
                ربط Google Sheets التلقائي
              </h3>
              <p className="truncate text-[11px] text-white/45">{eventTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-white/5 text-white/60 hover:bg-white/10 hover:text-white"
          >
            <X size={16} />
          </button>
        </div>

        <div className="space-y-5 p-5">
          {loading ? (
            <div className="py-12 text-center">
              <RefreshCw size={22} className="mx-auto animate-spin text-emerald-400" />
            </div>
          ) : null}

          {error ? (
            <p className="rounded-xl border border-red-400/25 bg-red-400/10 p-3 text-xs text-red-200">
              {error}
            </p>
          ) : null}

          {notice ? (
            <p className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 p-3 text-xs font-bold text-emerald-200">
              {notice}
            </p>
          ) : null}

          {info ? (
            <>
              {/* Linked Sheet quick open */}
              {sheetUrl ? (
                <a
                  href={sheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between rounded-xl border border-emerald-400/25 bg-emerald-500/10 px-4 py-3 text-xs font-bold text-emerald-200 hover:bg-emerald-500/15"
                >
                  <span className="flex items-center gap-2">
                    <FileSpreadsheet size={15} /> فتح ملف Google Sheet المرتبط
                  </span>
                  <ExternalLink size={14} />
                </a>
              ) : null}

              {/* Method 1: Instant Real-Time Push (Apps Script) */}
              <form
                onSubmit={handleSave}
                className="space-y-4 rounded-2xl border border-[#cba135]/25 bg-[#cba135]/[0.05] p-4"
              >
                <div>
                  <h4 className="text-xs font-black text-[#e5c979]">
                    1) المزامنة اللحظية الفورية (خلال ثانية مع كل تسجيل جديد) — الأفضل
                  </h4>
                  <p className="mt-1 text-[11px] leading-6 text-white/55">
                    افتح ملف Google Sheet ← من القائمة العلوية اختر{" "}
                    <strong className="text-white/80">Extensions ← Apps Script</strong> ← الصق الكود
                    أدناه ← اضغط{" "}
                    <strong className="text-white/80">Deploy ← New deployment ← Web app</strong>{" "}
                    (واجعل <span dir="ltr">Who has access: Anyone</span>) ← انسخ الرابط الناتج والصقه
                    هنا:
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void copyText("script", info.appsScriptCode)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-black/40 px-3.5 py-2 text-xs font-bold text-white/85 hover:bg-white/10"
                  >
                    {copiedKey === "script" ? (
                      <Check size={14} className="text-emerald-400" />
                    ) : (
                      <Copy size={14} />
                    )}
                    {copiedKey === "script" ? "تم نسخ كود Apps Script!" : "نسخ كود Apps Script"}
                  </button>
                  <span className="text-[10px] text-white/40">
                    يحافظ على أي أعمدة إضافية في الملف ويمنع التكرار برقم التذكرة
                  </span>
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="mb-1.5 block text-[11px] font-bold text-white/55">
                      رابط ملف Google Sheet (اختياري لسهولة الفتح)
                    </label>
                    <input
                      dir="ltr"
                      value={sheetUrl}
                      onChange={(e) => setSheetUrl(e.target.value)}
                      placeholder="https://docs.google.com/spreadsheets/d/..."
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-[11px] font-bold text-white/55">
                      رابط Apps Script Web App (للمزامنة الفورية)
                    </label>
                    <input
                      dir="ltr"
                      value={webhookUrl}
                      onChange={(e) => setWebhookUrl(e.target.value)}
                      placeholder="https://script.google.com/macros/s/.../exec"
                      className={inputCls}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#cba135] px-4 py-2.5 text-xs font-black text-black hover:bg-[#d4b458] disabled:opacity-40"
                  >
                    {saving ? <RefreshCw size={14} className="animate-spin" /> : <Save size={14} />}
                    حفظ الروابط
                  </button>
                  <button
                    type="button"
                    disabled={syncing || !webhookUrl.trim()}
                    onClick={() => void handleSyncNow()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-4 py-2.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-35"
                  >
                    {syncing ? (
                      <RefreshCw size={14} className="animate-spin" />
                    ) : (
                      <Send size={14} />
                    )}
                    مزامنة كل المسجلين الآن ({info.registrationCount})
                  </button>
                </div>
              </form>

              {/* Method 2: 1-line IMPORTDATA */}
              <div className="space-y-3 rounded-2xl border border-white/10 bg-white/[0.025] p-4">
                <div>
                  <h4 className="text-xs font-black text-white/85">
                    2) البديل السريع بدون كود (معادلة IMPORTDATA)
                  </h4>
                  <p className="mt-1 text-[11px] leading-6 text-white/45">
                    افتح تبويب جديد في Google Sheet والصق المعادلة التالية في الخلية{" "}
                    <strong className="text-white/75">A1</strong> — ستتحدث القائمة تلقائيًا من الموقع
                    (كل ~ساعة حسب كاش Google):
                  </p>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/40 p-3 font-mono text-[11px] text-emerald-300 break-all" dir="ltr">
                  {info.importDataFormula}
                </div>
                <button
                  type="button"
                  onClick={() => void copyText("formula", info.importDataFormula)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3.5 py-2 text-xs font-bold text-white/80 hover:bg-white/10"
                >
                  {copiedKey === "formula" ? (
                    <Check size={14} className="text-emerald-400" />
                  ) : (
                    <Copy size={14} />
                  )}
                  {copiedKey === "formula" ? "تم نسخ المعادلة!" : "نسخ معادلة IMPORTDATA"}
                </button>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
