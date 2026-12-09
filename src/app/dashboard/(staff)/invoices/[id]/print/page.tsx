import Image from "next/image";
import { notFound } from "next/navigation";
import PrintInvoiceButton from "@/components/dashboard/PrintInvoiceButton";
import { getStaffContext } from "@/lib/staff-session";
import { getInvoice } from "@/lib/invoices-store";
import { formatSar } from "@/lib/invoice-pricing";
import { formatDateTime, formatShortDate } from "@/lib/format-date";
import { breakdownLabel } from "@/lib/guests";

const money = (value: number) => `${formatSar(value)} SAR`;

function cleanDiscountPercentLabel(discount: number, subtotal: number): string {
  if (!discount || discount <= 0 || !subtotal || subtotal <= 0) return "";
  const pct = Math.round(((discount / subtotal) * 100) * 100) / 100;
  const recomputed = Math.round(((subtotal * pct) / 100 + Number.EPSILON) * 100) / 100;
  const isCleanHalfStep = Math.abs(pct * 2 - Math.round(pct * 2)) < 0.01;
  if (isCleanHalfStep && Math.abs(recomputed - discount) <= 0.05) {
    return ` (${pct}%)`;
  }
  return "";
}

export default async function InvoicePrintPage(props: {
  params: { id: string } | Promise<{ id: string }>;
  searchParams?: { lang?: string } | Promise<{ lang?: string }>;
}) {
  const { id } = await Promise.resolve(props.params);
  const search = (await Promise.resolve(props.searchParams)) ?? {};
  const isEn = search.lang === "en";

  const staff = await getStaffContext();
  if (!staff) notFound();
  const invoice = await getInvoice(id, staff.accessToken);
  if (!invoice) notFound();

  const isIssued = invoice.status === "issued";
  const eventDate = invoice.eventAt ? formatDateTime(invoice.eventAt) : "—";
  const issueDate = formatShortDate(invoice.updatedAt);
  const discountPctLabel = cleanDiscountPercentLabel(invoice.discount, invoice.subtotal);

  const statusText = isEn
    ? isIssued
      ? "Issued"
      : invoice.status === "approved"
        ? "Approved"
        : "Draft"
    : isIssued
      ? "صادرة / Issued"
      : invoice.status === "approved"
        ? "معتمد / Approved"
        : "مسودة / Draft";

  const defaultNotes = isEn
    ? "Final booking is subject to date confirmation and payment as agreed with camp management."
    : "يعتمد الحجز النهائي بعد تأكيد الموعد والدفع وفق الاتفاق مع إدارة المخيم.\nFinal booking is subject to date confirmation and payment as agreed with camp management.";

  return (
    <div className={`invoice-page ${isEn ? "is-en" : "is-bi"}`} dir={isEn ? "ltr" : "rtl"}>
      <style>{`
        .invoice-page,.invoice-page *{box-sizing:border-box}
        .invoice-page{--ink:#161b26;--muted:#687080;--gold:#a98125;--line:#e4e5e9;max-width:1050px;margin:0 auto;background:#fff;color:var(--ink);font-family:${isEn ? "Inter,Arial,Helvetica,sans-serif" : "Tahoma,Arial,sans-serif"};min-height:100vh;padding:28px}
        .invoice-toolbar{margin-bottom:18px}
        .invoice-toolbar-inner{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}
        .lang-switch{display:inline-flex;align-items:center;gap:4px;border:1px solid var(--line);border-radius:12px;padding:4px;background:#f8f7f3}
        .lang-icon{color:var(--gold);margin:0 6px}
        .lang-pill{display:inline-flex;align-items:center;padding:8px 14px;border-radius:8px;font-size:12px;font-weight:700;color:var(--muted);text-decoration:none;transition:all .15s}
        .lang-pill:hover{color:var(--ink)}
        .lang-pill.active{background:#111319;color:#f1d17c}
        .print-button{display:inline-flex;align-items:center;gap:8px;border:0;border-radius:10px;background:#cba135;color:#111;padding:11px 20px;font-weight:700;font-size:13px;cursor:pointer}
        .print-frame{width:100%;border-collapse:collapse}
        .print-frame>thead,.print-frame>tfoot{display:none}
        .print-frame>tbody>tr>td{padding:0}
        .invoice-sheet{border:1px solid var(--line);border-radius:18px;overflow:hidden;background:#fff}
        .invoice-hero{display:flex;align-items:center;justify-content:space-between;gap:24px;background:#111319;padding:24px 30px;color:#fff}
        .invoice-brand{width:185px;height:auto}
        .invoice-title{text-align:${isEn ? "right" : "left"}}
        .invoice-title h1{font-size:24px;margin:0 0 6px;color:#f1d17c;letter-spacing:${isEn ? "1.5px" : "0"}}
        .invoice-title p{margin:0;color:#b5b7bf;font:12px Arial;letter-spacing:1px}
        .invoice-number{font:600 14px monospace;color:#fff;margin-top:8px;direction:ltr}
        .invoice-meta{display:grid;grid-template-columns:repeat(4,1fr);border-bottom:1px solid var(--line)}
        .invoice-meta>div{padding:15px 20px;border-${isEn ? "right" : "left"}:1px solid var(--line)}
        .invoice-meta>div:last-child{border-${isEn ? "right" : "left"}:0}
        .invoice-label{display:block;color:var(--muted);font-size:11px;margin-bottom:5px}
        .invoice-value{display:block;font-size:14px;font-weight:700;word-break:break-word}
        .invoice-ltr{direction:ltr;text-align:${isEn ? "left" : "right"};unicode-bidi:embed}
        .invoice-customer{display:grid;grid-template-columns:1fr 1fr;gap:18px;padding:20px 26px}
        .customer-box{border:1px solid var(--line);border-radius:12px;padding:16px}
        .customer-box h2{font-size:12px;margin:0 0 11px;color:var(--gold);letter-spacing:${isEn ? ".8px" : "0"}}
        .customer-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
        .customer-grid p{margin:0;font-size:12px;line-height:1.7}
        .customer-grid small{display:block;color:var(--muted);font-size:10px}
        .invoice-table-wrap{padding:0 26px}
        .invoice-table{width:100%;border-collapse:collapse;table-layout:fixed}
        .invoice-table thead{display:table-header-group}
        .invoice-table th{background:#f5f2e9;color:#69541f;padding:12px 10px;font-size:11px;text-align:${isEn ? "left" : "right"};border-bottom:1px solid #ded4b8}
        .invoice-table td{padding:14px 10px;border-bottom:1px solid var(--line);font-size:12px;vertical-align:top}
        .invoice-table .num{text-align:center;width:54px}
        .invoice-table .qty-col{text-align:center;width:62px}
        .invoice-table .price{text-align:${isEn ? "right" : "left"};width:136px;direction:ltr;white-space:nowrap}
        .item-ar{font-weight:700;font-size:13px;line-height:1.55}
        .item-en{display:block;color:var(--muted);font:11px Arial;margin-top:5px;direction:ltr;text-align:${isEn ? "left" : "right"};line-height:1.5}
        .item-unit{color:var(--muted);font-size:10px;margin-top:4px}
        .invoice-bottom{display:grid;grid-template-columns:1fr 340px;gap:28px;padding:24px 26px}
        .invoice-notes{font-size:11px;line-height:1.9;color:var(--muted);white-space:pre-wrap}
        .invoice-notes h3{color:var(--ink);font-size:12px;margin:0 0 8px}
        .invoice-totals{font-size:12px}
        .total-row{display:flex;justify-content:space-between;gap:18px;padding:8px 0;color:var(--muted)}
        .total-row strong{color:var(--ink);direction:ltr;white-space:nowrap}
        .grand-total{display:flex;justify-content:space-between;align-items:center;gap:15px;border-top:2px solid var(--gold);margin-top:8px;padding-top:15px;font-size:15px;font-weight:800}
        .grand-total strong{color:var(--gold);font-size:20px;direction:ltr;white-space:nowrap}
        .invoice-footer{display:flex;justify-content:space-between;gap:20px;border-top:1px solid var(--line);padding:18px 26px;color:var(--muted);font-size:10px;line-height:1.8}
        .invoice-status{display:inline-block;border:1px solid #d9c486;color:#80631a;border-radius:20px;padding:4px 12px;font-size:10px;font-weight:700}

        /* Suppress browser URL/date/page-number header & footer in PDF/Print */
        @page{size:A4;margin:0}
        @media print{
          html,body{margin:0!important;padding:0!important;background:#fff!important;-webkit-print-color-adjust:exact;print-color-adjust:exact}
          aside,header,nav,.invoice-toolbar{display:none!important}
          main{padding:0!important;margin:0!important;background:#fff!important}
          .invoice-page{padding:0 10mm!important;max-width:none!important;min-height:auto!important}
          .print-frame>thead{display:table-header-group}
          .print-frame>tfoot{display:table-footer-group}
          .print-margin-top{height:10mm}
          .print-margin-bottom{height:10mm}
          .invoice-sheet{border:0;border-radius:0}
          .invoice-hero{padding:18px 22px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
          .invoice-brand{width:155px}
          .invoice-meta>div{padding:11px 14px}
          .invoice-customer{padding:14px 18px;gap:14px}
          .customer-box{padding:12px 14px}
          .invoice-table-wrap{padding:0 18px}
          .invoice-table th{padding:10px 8px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
          .invoice-table td{padding:11px 8px}
          .invoice-table .price{width:128px;font-size:11.5px}
          .invoice-bottom{padding:18px 18px 14px;break-inside:avoid}
          .invoice-footer{padding:14px 18px;break-inside:avoid}
          .invoice-customer,.invoice-table tr{break-inside:avoid}
        }
        @media(max-width:700px){
          .invoice-page{padding:10px}
          .invoice-hero{padding:20px;flex-direction:column;align-items:flex-start}
          .invoice-title{text-align:${isEn ? "left" : "right"}}
          .invoice-meta{grid-template-columns:1fr 1fr}
          .invoice-meta>div:nth-child(2){border-${isEn ? "right" : "left"}:0}
          .invoice-customer,.invoice-bottom{grid-template-columns:1fr;padding:18px}
          .invoice-table-wrap{padding:0 10px;overflow-x:auto}
          .invoice-table{min-width:700px}
          .invoice-footer{padding:16px;flex-direction:column}
          .invoice-brand{width:160px}
        }
      `}</style>

      <div className="invoice-toolbar">
        <PrintInvoiceButton invoiceId={invoice.id} lang={isEn ? "en" : "bi"} />
      </div>

      <table className="print-frame">
        <thead>
          <tr>
            <td className="print-margin-top" />
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <article className="invoice-sheet">
                <div className="invoice-hero">
                  <Image
                    src="/logo-dark-bg.png"
                    alt="ALGHDEER camp"
                    width={1205}
                    height={190}
                    className="invoice-brand"
                    priority
                  />
                  <div className="invoice-title">
                    <h1>{isEn ? (isIssued ? "INVOICE" : "QUOTATION") : isIssued ? "فاتورة" : "عرض سعر"}</h1>
                    {!isEn ? <p>{isIssued ? "INVOICE" : "QUOTATION"}</p> : <p>ALGHDEER CAMP • JEDDAH</p>}
                    <div className="invoice-number">{invoice.invoiceNumber}</div>
                  </div>
                </div>

                <div className="invoice-meta">
                  <div>
                    <span className="invoice-label">{isEn ? "Date" : "التاريخ / Date"}</span>
                    <span className="invoice-value invoice-ltr">{issueDate}</span>
                  </div>
                  <div>
                    <span className="invoice-label">{isEn ? "Status" : "الحالة / Status"}</span>
                    <span className="invoice-status">{statusText}</span>
                  </div>
                  <div>
                    <span className="invoice-label">{isEn ? "Event Date" : "تاريخ المناسبة / Event"}</span>
                    <span className="invoice-value invoice-ltr">{eventDate}</span>
                  </div>
                  <div>
                    <span className="invoice-label">{isEn ? "Guests" : "عدد الضيوف / Guests"}</span>
                    <span className="invoice-value">{invoice.guestCount}</span>
                    {invoice.guestBreakdown ? (
                      <span className="invoice-label" style={{ marginTop: 5, marginBottom: 0 }}>
                        {breakdownLabel(invoice.guestBreakdown, isEn ? "en" : "ar")}
                      </span>
                    ) : null}
                  </div>
                </div>

                <section className="invoice-customer">
                  <div className="customer-box">
                    <h2>{isEn ? "CLIENT DETAILS" : "بيانات العميل / CLIENT DETAILS"}</h2>
                    <div className="customer-grid">
                      <p>
                        <small>{isEn ? "Name" : "الاسم / Name"}</small>
                        {invoice.customerName}
                      </p>
                      <p>
                        <small>{isEn ? "Phone" : "الجوال / Phone"}</small>
                        <span className="invoice-ltr">{invoice.customerPhone || "—"}</span>
                      </p>
                      <p>
                        <small>{isEn ? "Company" : "الجهة / Company"}</small>
                        {invoice.company || "—"}
                      </p>
                      <p>
                        <small>{isEn ? "Email" : "البريد / Email"}</small>
                        <span className="invoice-ltr">{invoice.customerEmail || "—"}</span>
                      </p>
                    </div>
                  </div>

                  <div className="customer-box">
                    <h2>{isEn ? "ISSUED BY" : "الجهة المصدرة / ISSUED BY"}</h2>
                    <div className="customer-grid">
                      <p>
                        <small>{isEn ? "Business" : "المنشأة / Business"}</small>
                        {isEn ? "ALGHDEER camp" : <>مخيمات الغدير<br />ALGHDEER camp</>}
                      </p>
                      <p>
                        <small>{isEn ? "Location" : "الموقع / Location"}</small>
                        {isEn ? "Jeddah — Briman Road" : <>جدة — طريق بريمان<br />Jeddah — Briman Road</>}
                      </p>
                      {invoice.bookingId ? (
                        <p>
                          <small>{isEn ? "Booking Ref" : "رقم الحجز / Booking"}</small>
                          <span className="invoice-ltr">{invoice.bookingId}</span>
                        </p>
                      ) : null}
                      <p>
                        <small>{isEn ? "Currency" : "العملة / Currency"}</small>
                        {isEn ? "Saudi Riyal (SAR)" : "الريال السعودي / SAR"}
                      </p>
                    </div>
                  </div>
                </section>

                <div className="invoice-table-wrap">
                  <table className="invoice-table">
                    <thead>
                      <tr>
                        <th className="num">#</th>
                        <th>{isEn ? "DESCRIPTION" : "وصف الخدمة / DESCRIPTION"}</th>
                        <th className="qty-col">{isEn ? "QTY" : <>العدد<br />QTY</>}</th>
                        <th className="price">{isEn ? "UNIT PRICE" : <>سعر الوحدة<br />UNIT PRICE</>}</th>
                        <th className="price">{isEn ? "AMOUNT" : <>الإجمالي<br />AMOUNT</>}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {invoice.items.map((item, index) => (
                        <tr key={item.id}>
                          <td className="num">{index + 1}</td>
                          <td>
                            {isEn ? (
                              <>
                                <div className="item-ar">{item.descriptionEn || item.descriptionAr}</div>
                                <div className="item-unit">{item.unitEn || item.unitAr}</div>
                              </>
                            ) : (
                              <>
                                <div className="item-ar">{item.descriptionAr || item.descriptionEn}</div>
                                {item.descriptionEn && item.descriptionAr ? (
                                  <span className="item-en">{item.descriptionEn}</span>
                                ) : null}
                                <div className="item-unit">
                                  {item.unitAr} / {item.unitEn}
                                </div>
                              </>
                            )}
                          </td>
                          <td className="qty-col">{item.quantity}</td>
                          <td className="price">{money(item.unitPrice)}</td>
                          <td className="price">{money(item.quantity * item.unitPrice)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="invoice-bottom">
                  <div className="invoice-notes">
                    <h3>{isEn ? "NOTES & TERMS" : "ملاحظات وشروط / NOTES & TERMS"}</h3>
                    {invoice.notes || defaultNotes}
                  </div>
                  <div className="invoice-totals">
                    <div className="total-row">
                      <span>{isEn ? "Subtotal" : "الإجمالي الفرعي / Subtotal"}</span>
                      <strong>{money(invoice.subtotal)}</strong>
                    </div>
                    <div className="total-row">
                      <span>
                        {isEn
                          ? `Discount${discountPctLabel}`
                          : `الخصم / Discount${discountPctLabel}`}
                      </span>
                      <strong>- {money(invoice.discount)}</strong>
                    </div>
                    {invoice.showCommission && invoice.commissionAmount > 0 ? (
                      <div className="total-row">
                        <span>
                          {isEn
                            ? `Service Commission${invoice.commissionType === "percent" ? ` (${invoice.commissionValue}%)` : ""}`
                            : `عمولة المنصة / Service commission ${invoice.commissionType === "percent" ? `(${invoice.commissionValue}%)` : ""}`}
                        </span>
                        <strong>{money(invoice.commissionAmount)}</strong>
                      </div>
                    ) : null}
                    <div className="total-row">
                      <span>
                        {isEn
                          ? `VAT (${invoice.taxRate}%)`
                          : `الضريبة / VAT (${invoice.taxRate}%)`}
                      </span>
                      <strong>{money(invoice.taxAmount)}</strong>
                    </div>
                    <div className="grand-total">
                      <span>{isEn ? "TOTAL" : "الإجمالي / TOTAL"}</span>
                      <strong>{money(invoice.total)}</strong>
                    </div>
                  </div>
                </div>

                <footer className="invoice-footer">
                  <span>
                    {isEn ? (
                      "Thank you for choosing ALGHDEER camp"
                    ) : (
                      <>
                        شكرًا لاختياركم مخيمات الغدير
                        <br />
                        Thank you for choosing ALGHDEER camp
                      </>
                    )}
                  </span>
                  <span dir="ltr" style={{ textAlign: isEn ? "right" : "left" }}>
                    www.alghder.com
                    <br />
                    @alghdeer_sa
                  </span>
                </footer>
              </article>
            </td>
          </tr>
        </tbody>
        <tfoot>
          <tr>
            <td className="print-margin-bottom" />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
