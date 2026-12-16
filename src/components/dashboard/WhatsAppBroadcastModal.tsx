"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FlaskConical,
  Loader2,
  MessageCircle,
  RefreshCw,
  Send,
  Square,
  X,
} from "lucide-react";

type StatusPayload = {
  ok: boolean;
  configured: boolean;
  totalRegistrations: number;
  confirmedTotal: number;
  sentCount: number;
  unsentCount: number;
  sampleBookingId: string | null;
  sampleImageUrl: string | null;
};

type BatchErrorItem = {
  id: string;
  name: string;
  error: string;
};

type Props = {
  eventSlug: string;
  eventTitle: string;
  open: boolean;
  onClose: () => void;
  onSentUpdate?: () => void;
};

export default function WhatsAppBroadcastModal({
  eventSlug,
  eventTitle,
  open,
  onClose,
  onSentUpdate,
}: Props) {
  const [status, setStatus] = useState<StatusPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Dry run state
  const [dryRunning, setDryRunning] = useState(false);
  const [dryResult, setDryResult] = useState<{
    ok: boolean;
    bookingId?: string;
    name?: string;
    message: string;
    workerResponse?: unknown;
  } | null>(null);

  // Batch sending state
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState({
    totalTarget: 0,
    sent: 0,
    failed: 0,
    errors: [] as BatchErrorItem[],
    stopped: false,
    done: false,
  });
  const stopRef = useRef(false);
  const sentAnyRef = useRef(false);

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/events/${encodeURIComponent(eventSlug)}/whatsapp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "status" }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<StatusPayload> & {
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setError(data.error || "تعذر تحميل حالة إرسال الواتساب.");
        return;
      }
      setStatus(data as StatusPayload);
    } catch {
      setError("انقطع الاتصال أثناء تحميل حالة الواتساب.");
    } finally {
      setLoading(false);
    }
  }, [eventSlug]);

  useEffect(() => {
    if (!open) return;
    setDryResult(null);
    setProgress({
      totalTarget: 0,
      sent: 0,
      failed: 0,
      errors: [],
      stopped: false,
      done: false,
    });
    sentAnyRef.current = false;
    stopRef.current = false;
    void loadStatus();
  }, [open, loadStatus]);

  function handleClose() {
    if (sending) {
      stopRef.current = true;
    }
    if (sentAnyRef.current && onSentUpdate) {
      onSentUpdate();
    }
    onClose();
  }

  async function runDryTest() {
    setDryRunning(true);
    setDryResult(null);
    setError("");
    try {
      const res = await fetch(`/api/events/${encodeURIComponent(eventSlug)}/whatsapp`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action: "dry_run" }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        bookingId?: string;
        name?: string;
        error?: string;
        result?: {
          ok?: boolean;
          phone?: string;
          error?: string;
          workerResponse?: unknown;
        };
      };
      if (res.ok && data.ok) {
        setDryResult({
          ok: true,
          bookingId: data.bookingId,
          name: data.name,
          message: `نجح الاختبار (dry_run: true) للتذكرة ${data.bookingId || ""} — بدون إرسال رسالة فعلية للعميل.`,
          workerResponse: data.result?.workerResponse,
        });
      } else {
        setDryResult({
          ok: false,
          bookingId: data.bookingId,
          name: data.name,
          message: data.result?.error || data.error || "فشل اختبار الإرسال.",
          workerResponse: data.result?.workerResponse,
        });
      }
    } catch {
      setDryResult({
        ok: false,
        message: "تعذر الاتصال بالسيرفر أثناء التجربة.",
      });
    } finally {
      setDryRunning(false);
    }
  }

  async function startBatchSend() {
    if (!status || status.unsentCount === 0 || sending) return;
    if (!status.configured) {
      setError("أضف المفتاح WHATSAPP_TICKET_KEY في إعدادات Vercel أولًا.");
      return;
    }

    const okConfirm = window.confirm(
      `سيتم إرسال تذكرة الـ QR عبر الواتساب إلى ${status.unsentCount} مسجّل مؤكد لم تصلهم التذكرة بعد. هل تريد المتابعة؟`
    );
    if (!okConfirm) return;

    stopRef.current = false;
    setSending(true);
    setError("");
    const totalTarget = status.unsentCount;
    let totalSent = 0;
    let totalFailed = 0;
    const allErrors: BatchErrorItem[] = [];
    const failedIds: string[] = [];

    setProgress({
      totalTarget,
      sent: 0,
      failed: 0,
      errors: [],
      stopped: false,
      done: false,
    });

    try {
      while (!stopRef.current) {
        const res = await fetch(`/api/events/${encodeURIComponent(eventSlug)}/whatsapp`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            action: "send_batch",
            limit: 10,
            excludeIds: failedIds,
          }),
        });
        const data = (await res.json().catch(() => ({}))) as {
          ok?: boolean;
          processed?: number;
          sent?: number;
          failed?: number;
          remaining?: number;
          errors?: BatchErrorItem[];
          error?: string;
        };

        if (!res.ok || !data.ok) {
          setError(data.error || "توقف الإرسال بسبب خطأ من الخادم.");
          break;
        }

        const batchSent = Number(data.sent || 0);
        const batchFailed = Number(data.failed || 0);
        const batchErrors = Array.isArray(data.errors) ? data.errors : [];

        totalSent += batchSent;
        totalFailed += batchFailed;
        if (batchSent > 0) sentAnyRef.current = true;
        for (const item of batchErrors) {
          allErrors.push(item);
          failedIds.push(item.id);
        }

        setProgress({
          totalTarget,
          sent: totalSent,
          failed: totalFailed,
          errors: [...allErrors],
          stopped: stopRef.current,
          done: false,
        });

        if (!data.processed || (data.remaining ?? 0) <= 0) {
          break;
        }
      }
    } catch {
      setError("انقطع الاتصال أثناء الإرسال — يمكنك المتابعة لاحقًا وسيُكمِل النظام فقط لمن لم تصلهم التذكرة.");
    } finally {
      setSending(false);
      setProgress((prev) => ({
        ...prev,
        stopped: stopRef.current,
        done: !stopRef.current,
      }));
      await loadStatus();
      if (sentAnyRef.current && onSentUpdate) {
        onSentUpdate();
      }
    }
  }

  if (!open) return null;

  const processedCount = progress.sent + progress.failed;
  const pct =
    progress.totalTarget > 0
      ? Math.min(100, Math.round((processedCount / progress.totalTarget) * 100))
      : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-6 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      dir="rtl"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-emerald-400/30 bg-[#101218] text-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300">
              <MessageCircle size={18} />
            </div>
            <div>
              <h2 className="text-base font-black text-white">إرسال تذاكر الواتساب التلقائي</h2>
              <p className="text-[11px] text-white/50">{eventTitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg border border-white/10 bg-white/[0.04] p-1.5 text-white/60 hover:text-white"
            aria-label="إغلاق"
          >
            <X size={16} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {error ? (
            <div className="rounded-xl border border-red-400/35 bg-red-500/10 px-4 py-3 text-xs text-red-200 flex items-start gap-2">
              <AlertTriangle size={15} className="shrink-0 mt-0.5 text-red-300" />
              <span>{error}</span>
            </div>
          ) : null}

          {/* Server key configuration status */}
          {status ? (
            status.configured ? (
              <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-200 flex items-start gap-2.5">
                <CheckCircle2 size={16} className="shrink-0 mt-0.5 text-emerald-300" />
                <div>
                  <p className="font-bold">
                    ربط بوت الواتساب مفعّل على السيرفر وجاهز للإرسال ✓
                  </p>
                  <p className="mt-0.5 text-[11px] text-emerald-200/75">
                    أي مسجّل جديد يتم تأكيد وتفعيل الـ QR الخاص به (من صفحة الفعاليات أو الحجوزات) ستصله
                    التذكرة تلقائيًا على الواتساب من رقم عبير — ومن هنا يمكنك إرسال التذاكر للمؤكدين حاليًا
                    دفعة واحدة بدون تكرار.
                  </p>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-3.5 text-xs text-amber-100 space-y-1.5">
                <div className="flex items-center gap-2 font-bold text-amber-200">
                  <AlertTriangle size={15} className="shrink-0" />
                  <span>باقي خطوة واحدة فقط: إضافة مفتاح الواتساب في السيرفر (Vercel)</span>
                </div>
                <p className="text-[11px] text-amber-100/80 leading-relaxed">
                  أضف المتغير{" "}
                  <code
                    dir="ltr"
                    className="rounded bg-black/40 px-1.5 py-0.5 font-mono text-[#e5c979]"
                  >
                    WHATSAPP_TICKET_KEY
                  </code>{" "}
                  في إعدادات مشروع الموقع على Vercel ←{" "}
                  <span className="font-bold">Settings → Environment Variables (Production)</span> ثم
                  اعمل Redeploy، وبعدها سيعمل الاختبار والإرسال التلقائي والدفعي فورًا والمفتاح يبقى
                  سريًا على السيرفر فقط.
                </p>
              </div>
            )
          ) : null}

          {/* KPI Counters */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-white/[0.08] bg-black/30 p-3.5 text-center">
              <p className="text-[11px] font-bold text-white/45">المؤكدين (QR مفعّل)</p>
              <p className="mt-1 text-2xl font-black text-white">
                {loading && !status ? "—" : status?.confirmedTotal ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] p-3.5 text-center">
              <p className="text-[11px] font-bold text-emerald-300/80">تم إرسالها واتساب</p>
              <p className="mt-1 text-2xl font-black text-emerald-300">
                {loading && !status ? "—" : status?.sentCount ?? 0}
              </p>
            </div>
            <div className="rounded-xl border border-[#cba135]/25 bg-[#cba135]/[0.07] p-3.5 text-center">
              <p className="text-[11px] font-bold text-[#e5c979]/85">بانتظار الإرسال</p>
              <p className="mt-1 text-2xl font-black text-[#e5c979]">
                {loading && !status ? "—" : status?.unsentCount ?? 0}
              </p>
            </div>
          </div>

          {/* Live Batch Progress */}
          {progress.totalTarget > 0 ? (
            <div className="rounded-xl border border-white/10 bg-black/40 p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-white">
                  {sending
                    ? `جاري الإرسال... (${processedCount} من ${progress.totalTarget})`
                    : progress.stopped
                      ? `تم إيقاف الإرسال مؤقتًا عند ${processedCount} من ${progress.totalTarget}`
                      : `اكتمل الإرسال (${progress.sent} ناجح${progress.failed > 0 ? ` • ${progress.failed} فشل` : ""})`}
                </span>
                <span dir="ltr" className="font-mono text-emerald-300">
                  {pct}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
              {progress.errors.length > 0 ? (
                <div className="max-h-32 overflow-y-auto rounded-lg border border-red-400/20 bg-red-500/[0.06] p-2.5 space-y-1 text-[11px] text-red-200">
                  {progress.errors.map((errItem) => (
                    <div key={`${errItem.id}-${errItem.error}`} className="flex justify-between gap-2">
                      <span className="font-bold shrink-0">
                        {errItem.name} ({errItem.id})
                      </span>
                      <span className="text-red-200/80 truncate">{errItem.error}</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {/* Dry Run Result */}
          {dryResult ? (
            <div
              className={`rounded-xl border px-4 py-3 text-xs space-y-2 ${
                dryResult.ok
                  ? "border-emerald-400/35 bg-emerald-500/10 text-emerald-100"
                  : "border-red-400/35 bg-red-500/10 text-red-100"
              }`}
            >
              <p className="font-bold">{dryResult.message}</p>
              {dryResult.workerResponse !== undefined ? (
                <pre
                  dir="ltr"
                  className="max-h-32 overflow-auto rounded-lg bg-black/50 p-2.5 text-[11px] font-mono text-white/80"
                >
                  {typeof dryResult.workerResponse === "string"
                    ? dryResult.workerResponse
                    : JSON.stringify(dryResult.workerResponse, null, 2)}
                </pre>
              ) : null}
            </div>
          ) : null}

          {/* Ticket PNG Preview */}
          {status?.sampleImageUrl ? (
            <div className="rounded-xl border border-white/10 bg-black/30 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-bold text-white">
                    معاينة صورة التذكرة الفعلية المرسلة عبر الواتساب
                  </p>
                  <p className="text-[11px] text-white/45">
                    نموذج للتذكرة{" "}
                    <span dir="ltr" className="font-mono text-[#e5c979]">
                      {status.sampleBookingId}
                    </span>{" "}
                    — تُولَّد تلقائيًا لكل ضيف باسمه ورمز QR الخاص به
                  </p>
                </div>
                <a
                  href={status.sampleImageUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-bold text-white/80 hover:text-white"
                >
                  <ExternalLink size={12} />
                  فتح الصورة بالحجم الكامل
                </a>
              </div>

              <div className="flex justify-center rounded-xl bg-black/50 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={status.sampleImageUrl}
                  alt="معاينة تذكرة QR"
                  className="max-h-[340px] w-auto rounded-xl border border-[#cba135]/25 shadow-lg"
                />
              </div>
            </div>
          ) : null}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-white/10 bg-black/30 px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loading || sending}
              onClick={() => void loadStatus()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.04] px-3 py-2 text-xs font-bold text-white/75 hover:text-white disabled:opacity-40"
            >
              <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
              تحديث
            </button>

            <button
              type="button"
              disabled={dryRunning || sending || !status || status.confirmedTotal === 0}
              onClick={() => void runDryTest()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-400/35 bg-sky-500/15 px-3.5 py-2 text-xs font-bold text-sky-200 hover:bg-sky-500/25 disabled:opacity-40"
            >
              {dryRunning ? <Loader2 size={14} className="animate-spin" /> : <FlaskConical size={14} />}
              تجربة بدون إرسال (Dry Run)
            </button>
          </div>

          <div className="flex items-center gap-2">
            {sending ? (
              <button
                type="button"
                onClick={() => {
                  stopRef.current = true;
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-red-400/40 bg-red-500/20 px-4 py-2 text-xs font-black text-red-100 hover:bg-red-500/30"
              >
                <Square size={13} />
                إيقاف مؤقت
              </button>
            ) : (
              <button
                type="button"
                disabled={
                  !status ||
                  !status.configured ||
                  status.unsentCount === 0 ||
                  loading ||
                  dryRunning
                }
                onClick={() => void startBatchSend()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-black text-black hover:bg-emerald-400 disabled:opacity-40"
              >
                <Send size={14} />
                {status && status.unsentCount > 0
                  ? `إرسال التذاكر للمؤكدين (${status.unsentCount})`
                  : "تم إرسال كل المؤكدين ✓"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
