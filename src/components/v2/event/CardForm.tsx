"use client";

import React, { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import "moyasar-payment-form/dist/moyasar.css";
import type { CardFormConfig } from "@/lib/event-payments";
import { useL } from "../kit";

type MoyasarForm = { init: (config: Record<string, unknown>) => void };

/** Moyasar's card fields inside our page. The card number goes straight to Moyasar; the server confirms the result. */
export default function CardForm({ config, payUrl, onFailed }: { config: CardFormConfig; payUrl: string; onFailed: () => void }) {
  const { ar, L } = useL();
  const box = useRef<HTMLDivElement>(null);
  const failed = useRef(onFailed);
  failed.current = onFailed;
  const [state, setState] = useState<"wait" | "ready" | "broken">("wait");
  const [error, setError] = useState(false);
  const { key, invoiceId, amount, description, callbackUrl } = config;

  useEffect(() => {
    let alive = true;
    // A fresh element each time: the library keeps its own tree inside it.
    const el = document.createElement("div");
    box.current?.replaceChildren(el);
    import("moyasar-payment-form")
      .then((mod) => {
        if (!alive) return;
        const lib = mod as unknown as { default?: MoyasarForm & { default?: MoyasarForm }; init?: MoyasarForm["init"] };
        const form = [lib.default, lib.default?.default, lib].find((m) => typeof m?.init === "function") as MoyasarForm;
        form.init({
          element: el,
          language: ar ? "ar" : "en",
          amount, currency: "SAR", description,
          publishable_api_key: key,
          invoice_id: invoiceId,
          callback_url: callbackUrl,
          methods: ["applepay", "creditcard"],
          // Apple's own sheet over this page; the button shows only on devices that have Apple Pay.
          apple_pay: { country: "SA", label: "Alghdeer Camp", validate_merchant_url: "https://api.moyasar.com/v1/applepay/initiate" },
          supported_networks: ["mada", "visa", "mastercard"],
          fixed_width: false,
          translations: { ar: { "form.name_on_card": "الاسم على البطاقة بالإنجليزي" } },
          on_initiating: async () => {
            setError(false);
            return true;
          },
          on_failure: async () => {
            setError(true);
            failed.current();
          },
        });
        setState("ready");
      })
      .catch(() => alive && setState("broken"));
    return () => {
      alive = false;
      el.remove();
    };
  }, [ar, key, invoiceId, amount, description, callbackUrl]);

  return (
    <div className="ev-cardform">
      {error ? <p role="alert" className="ev-error">{L("لم تكتمل عملية الدفع. راجع بيانات البطاقة أو جرّب بطاقة أخرى.", "The payment did not go through. Check the card details or try another card.")}</p> : null}
      {state === "wait" ? <div className="ev-cardform-wait"><Loader2 size={30} className="animate-spin" /></div> : null}
      <div ref={box} hidden={state !== "ready"} />
      {state === "broken" ? <a href={payUrl} className="ev-otherpay">{L("أكمل الدفع في صفحة ميسر", "Continue on Moyasar's page")}</a> : null}
    </div>
  );
}
