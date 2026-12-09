"use client";

import Link from "next/link";
import { Languages, Printer } from "lucide-react";

export default function PrintInvoiceButton({
  invoiceId,
  lang = "bi",
}: {
  invoiceId: string;
  lang?: "bi" | "en";
}) {
  const isEn = lang === "en";
  return (
    <div className="invoice-toolbar-inner">
      <div className="lang-switch" role="group" aria-label="Invoice language">
        <Languages size={15} className="lang-icon" />
        <Link
          href={`/dashboard/invoices/${invoiceId}/print`}
          className={`lang-pill ${!isEn ? "active" : ""}`}
        >
          عربي / EN
        </Link>
        <Link
          href={`/dashboard/invoices/${invoiceId}/print?lang=en`}
          className={`lang-pill ${isEn ? "active" : ""}`}
        >
          English Only
        </Link>
      </div>
      <button type="button" onClick={() => window.print()} className="print-button">
        <Printer size={17} /> {isEn ? "Print / Save PDF" : "طباعة / حفظ PDF"}
      </button>
    </div>
  );
}
