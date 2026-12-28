"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import { Mail, MessageCircle, Phone } from "lucide-react";
import { trackContactClick } from "@/lib/analytics";
import { Foot } from "./Bottom";
import { useL } from "./kit";
import { V2_CSS } from "./styles";
import { WA } from "./Top";

type Block = { ar: [string, string[]]; en: [string, string[]] };
export type PolicyKind = "terms" | "cancellation" | "privacy";

const PAGES: Record<PolicyKind, { ar: string; en: string; introAr: string; introEn: string; blocks: Block[] }> = {
  terms: {
    ar: "الشروط والأحكام",
    en: "Terms and conditions",
    introAr: "تنطبق هذه الشروط على حجوزات الفعاليات وطلبات المناسبات التي تصلنا عن طريق الموقع أو الواتساب.",
    introEn: "These terms apply to event bookings and private event requests made through this website or WhatsApp.",
    blocks: [
      {
        ar: ["طلب الحجز وتأكيده", ["إرسال الطلب من الموقع لا يعني تأكيد الحجز.", "يراجع فريق الغدير طلبك ويتواصل معك على الواتساب خلال 24 ساعة.", "يصبح الحجز مؤكدًا عندما يصلك التأكيد من فريق الغدير."]],
        en: ["Requests and confirmation", ["Sending a request on the website does not confirm a booking.", "Our team reviews your request and contacts you on WhatsApp within 24 hours.", "A booking is confirmed once you receive confirmation from the ALGHDEER team."]],
      },
      {
        ar: ["الأسعار والدفع", ["الأسعار بالريال السعودي، والسعر المعتمد لتذاكرك هو الظاهر لك عند إرسال الطلب.", "تدفع بالطريقة التي يوضحها لك الفريق، أو إلكترونيًا عن طريق بوابة دفع مرخصة عندما يكون الدفع متاحًا في الموقع.", "يظهر لك المبلغ الإجمالي قبل الدفع.", "أسعار المناسبات الخاصة والشركات تكون حسب عرض السعر المرسل لكم."]],
        en: ["Prices and payment", ["Prices are in Saudi riyals. The price that applies to your tickets is the one shown when you send the request.", "You pay in the way our team explains to you, or online through a licensed payment gateway when online payment is available on the website.", "You see the total before you pay.", "Private and corporate events are priced in the quote we send you."]],
      },
      {
        ar: ["التذاكر والدخول", ["تصلك تذكرتك إلكترونيًا بعد تأكيد الحجز، ولا يوجد شحن أو توصيل.", "كل تذكرة تشمل عدد الأشخاص المكتوب عليها فقط.", "أحضر تذكرتك المؤكدة معك ليتم التحقق منها عند الدخول.", "تأكد من صحة اسمك ورقم جوالك، لأن التأكيد يصلك على الرقم نفسه."]],
        en: ["Tickets and entry", ["Your ticket is sent to you electronically once the booking is confirmed. Nothing is shipped.", "Each ticket covers only the number of people stated on it.", "Bring your confirmed ticket so it can be checked at the entrance.", "Make sure your name and mobile number are correct: the confirmation is sent to that number."]],
      },
      {
        ar: ["داخل المخيم", ["نرجو الالتزام بتعليمات السلامة وتوجيهات فريق المخيم، خصوصًا في الأنشطة الصحراوية والعروض.", "نرجو احترام الضيوف الآخرين والأنظمة المعمول بها في المملكة."]],
        en: ["At the camp", ["Please follow safety instructions and the camp team's directions, especially during desert activities and shows.", "Please respect other guests and the laws of the Kingdom."]],
      },
      {
        ar: ["تغيير الموعد أو البرنامج", ["قد يتغير البرنامج أو الموعد لظروف خارجة عن إرادتنا، مثل الأحوال الجوية.", "إذا تغير الموعد نبلغك على رقم الجوال المسجل في حجزك."]],
        en: ["Changes to the date or programme", ["The programme or date may change for reasons outside our control, such as the weather.", "If the date changes, we will tell you on the mobile number in your booking."]],
      },
    ],
  },
  cancellation: {
    ar: "سياسة الإلغاء والاسترداد",
    en: "Cancellation and refund policy",
    introAr: "توضح هذه السياسة متى يمكنك إلغاء حجزك، ومتى يُعاد لك المبلغ وكيف.",
    introEn: "This policy explains when you can cancel your booking, and when and how you are refunded.",
    blocks: [
      {
        ar: ["قبل تأكيد الحجز", ["يمكنك إلغاء طلبك أو تعديله مجانًا في أي وقت قبل تأكيد الحجز.", "إذا دفعت قبل التأكيد ثم ألغيت، نعيد لك المبلغ كاملًا."]],
        en: ["Before confirmation", ["You can cancel or change your request free of charge at any time before the booking is confirmed.", "If you paid before confirmation and then cancel, we refund the full amount."]],
      },
      {
        ar: ["بعد تأكيد الحجز", ["بعد تأكيد الحجز لا يمكن إلغاؤه ولا استرداد قيمته، إلا في الحالات المذكورة أدناه أو إذا نص النظام على غير ذلك.", "إذا كان لديك ظرف طارئ، تواصل معنا بأسرع وقت لنوضح لك المتاح."]],
        en: ["After confirmation", ["A confirmed booking cannot be cancelled or refunded, except in the cases below or where the law says otherwise.", "If something urgent comes up, contact us as soon as you can and we will explain what is possible."]],
      },
      {
        ar: ["متى نعيد لك المبلغ كاملًا", ["إذا ألغينا الفعالية.", "إذا غيّرنا موعدها ولم يناسبك الموعد الجديد.", "إذا لم نتمكن من تأكيد حجزك.", "إذا خُصم المبلغ منك أكثر من مرة بالخطأ، نعيد المبلغ الزائد."]],
        en: ["When we refund you in full", ["If we cancel the event.", "If we move it and the new date does not suit you.", "If we cannot confirm your booking.", "If you are charged more than once by mistake, we return the extra amount."]],
      },
      {
        ar: ["كيف يصلك المبلغ", ["يُعاد المبلغ بالريال السعودي إلى وسيلة الدفع نفسها التي استخدمتها.", "تختلف مدة ظهوره في حسابك حسب البنك أو الجهة المصدرة لبطاقتك."]],
        en: ["How refunds are paid", ["Refunds are made in Saudi riyals to the payment method you used.", "How long the money takes to appear depends on your bank or card issuer."]],
      },
      {
        ar: ["كيف تطلب الإلغاء أو الاسترداد", ["تواصل معنا على الواتساب أو الهاتف أو البريد الإلكتروني.", "اكتب اسمك ورقم الجوال المسجل في الحجز واسم الفعالية ورقم الطلب إن وجد.", "يُعد الطلب مكتملًا عندما يصلك ردنا بتأكيده."]],
        en: ["How to ask for a cancellation or refund", ["Contact us by WhatsApp, phone or email.", "Give your name, the mobile number in the booking, the event, and your request number if you have one.", "Your request is complete when we reply to confirm it."]],
      },
      {
        ar: ["المناسبات الخاصة والشركات", ["إذا تضمن عرض السعر أو الاتفاق شروط إلغاء خاصة، فهي المعتمدة لحجزكم."]],
        en: ["Private and corporate events", ["If your quote or agreement has its own cancellation terms, those apply to your booking."]],
      },
    ],
  },
  privacy: {
    ar: "سياسة الخصوصية",
    en: "Privacy policy",
    introAr: "توضح هذه السياسة البيانات التي نجمعها عند استخدامك للموقع، ولماذا نحتاجها.",
    introEn: "This policy explains what we collect when you use this website and why we need it.",
    blocks: [
      {
        ar: ["البيانات التي نجمعها", ["ما تكتبه في نموذج الحجز: الاسم ورقم الجوال، والبريد الإلكتروني وأي تفاصيل تضيفها.", "تفاصيل حجزك، مثل الفعالية ونوع التذاكر وعددها، وإيصال التحويل إذا رفعته.", "بيانات عن استخدام الموقع، مثل الصفحات التي زرتها ونوع جهازك."]],
        en: ["What we collect", ["What you enter in the booking form: your name and mobile number, plus your email and any details you add.", "Your booking details, such as the event and the type and number of tickets, plus your transfer receipt if you upload one.", "Data about how the website is used, such as the pages you visit and your device type."]],
      },
      {
        ar: ["كيف نستخدمها", ["لمراجعة حجزك وتأكيده وتنظيم دخولك.", "للتواصل معك بخصوص طلبك. إذا بدأت الحجز ولم ترسل الطلب، قد يتواصل معك الفريق لمساعدتك على إكماله.", "لتحسين الموقع وقياس نتائج إعلاناتنا."]],
        en: ["How we use it", ["To review and confirm your booking and manage your entry.", "To contact you about your request. If you start a booking without sending it, our team may contact you to help you finish.", "To improve the website and measure our advertising."]],
      },
      {
        ar: ["بيانات الدفع", ["عند الدفع الإلكتروني تُدخل بيانات بطاقتك لدى مزود خدمة الدفع مباشرة.", "لا نطلع على رقم بطاقتك ولا نحفظه."]],
        en: ["Payment details", ["When you pay online, you enter your card details directly with the payment provider.", "We do not see or store your card number."]],
      },
      {
        ar: ["مع من نشاركها", ["لا نبيع بياناتك.", "نستعين بمزودي خدمات لتشغيل الموقع وحفظ الحجوزات وإرسال الرسائل ومعالجة الدفع، ويصلهم ما يحتاجونه لذلك فقط.", "قد نقدم البيانات للجهات المختصة إذا طُلب ذلك نظامًا."]],
        en: ["Who we share it with", ["We do not sell your data.", "We use service providers to run the website, store bookings, send messages and process payments. They receive only what they need to do so.", "We may give data to the authorities where the law requires it."]],
      },
      {
        ar: ["ملفات الارتباط وأدوات القياس", ["نستخدم أدوات من Google وMeta وTikTok وPostHog لمعرفة أداء الموقع والإعلانات، وقد تحفظ ملفات ارتباط على جهازك.", "يمكنك حذف ملفات الارتباط أو منعها من إعدادات المتصفح."]],
        en: ["Cookies and measurement tools", ["We use tools from Google, Meta, TikTok and PostHog to understand how the website and our ads perform. They may store cookies on your device.", "You can delete or block cookies in your browser settings."]],
      },
      {
        ar: ["حقوقك", ["يمكنك طلب الاطلاع على بياناتك أو تصحيحها أو حذفها بالتواصل معنا.", "قد نحتفظ ببعض البيانات إذا كان النظام يلزمنا بذلك."]],
        en: ["Your rights", ["Contact us to see, correct or delete your data.", "We may keep some data where the law requires it."]],
      },
    ],
  },
};

export default function PolicyView({ kind }: { kind: PolicyKind }) {
  const { ar, L, lang, setLang } = useL();
  const page = PAGES[kind];
  const others = (Object.keys(PAGES) as PolicyKind[]).filter((k) => k !== kind);
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: V2_CSS + CSS }} />
      <div className="v2" dir={ar ? "rtl" : "ltr"} lang={lang}>
        <header className="v2-nav v2-nav-solid">
          <div className="v2-wrap flex h-16 items-center justify-between gap-4 sm:h-[76px]">
            <Link href="/" className="shrink-0" aria-label="ALGHDEER camp">
              <Image src="/logo-black.png" alt="ALGHDEER camp" width={190} height={30} className="h-6 w-auto sm:h-7" priority />
            </Link>
            <button type="button" onClick={() => setLang(ar ? "en" : "ar")} className="v2-btn v2-btn-ghost h-10 px-3.5 text-sm" aria-label={ar ? "Switch to English" : "التبديل إلى العربية"}>
              {ar ? "EN" : "عربي"}
            </button>
          </div>
        </header>
        <main className="v2-paper po-main">
          <div className="v2-wrap">
            <h1 className="v2-title">{ar ? page.ar : page.en}</h1>
            <p className="v2-lead po-intro">{ar ? page.introAr : page.introEn}</p>
            <div className="po-list">
              {page.blocks.map((b) => {
                const [title, items] = ar ? b.ar : b.en;
                return (
                  <section key={title}>
                    <h2>{title}</h2>
                    <ul>{items.map((t) => <li key={t}>{t}</li>)}</ul>
                  </section>
                );
              })}
              <section>
                <h2>{L("تواصل معنا", "Contact us")}</h2>
                <div>
                  <p className="po-where">{L("مخيم الغدير، طريق بريمان، جدة، المملكة العربية السعودية", "ALGHDEER Camp, Briman Road, Jeddah, Saudi Arabia")}</p>
                  <p className="po-contact">
                    <a href={WA} target="_blank" rel="noopener noreferrer" onClick={() => trackContactClick("whatsapp")} className="v2-btn v2-btn-ember h-12 px-6"><MessageCircle size={18} /> {L("واتساب", "WhatsApp")}</a>
                    <a href="tel:+966594322226" onClick={() => trackContactClick("phone")} className="v2-btn v2-btn-ghost h-12 px-6"><Phone size={18} /> <span dir="ltr">+966594322226</span></a>
                    <a href="mailto:alghdeercamp@gmail.com" className="v2-btn v2-btn-ghost h-12 px-6"><Mail size={18} /> <span dir="ltr">alghdeercamp@gmail.com</span></a>
                  </p>
                  <p className="po-others">{others.map((k) => <Link key={k} href={`/${k}`}>{ar ? PAGES[k].ar : PAGES[k].en}</Link>)}</p>
                </div>
              </section>
            </div>
          </div>
        </main>
        <Foot />
      </div>
    </>
  );
}

const CSS = `
.po-main{padding-top:calc(76px + clamp(2.5rem,6vw,5rem));padding-bottom:clamp(3rem,6vw,5rem)}
.po-intro{max-width:44rem;margin-top:1rem}
.po-list{margin-top:clamp(2rem,4vw,3.5rem)}
.po-list section{display:grid;gap:.75rem;padding-block:1.75rem;border-top:1px solid rgba(140,106,28,.28)}
.po-list h2{margin:0;font-family:var(--sans);font-weight:900;font-size:1.3rem;line-height:1.5;color:var(--ink)}
.po-list ul{display:grid;gap:.6rem;margin:0;padding-inline-start:1.2rem;list-style:disc;max-width:46rem}
.po-list li{font-size:1.06rem;line-height:1.85;color:var(--ink-soft)}
.po-list li::marker{color:var(--ember)}
.po-contact{display:flex;flex-wrap:wrap;gap:.75rem;margin:0}
.po-where{margin:0 0 1.25rem;font-size:1.06rem;line-height:1.85;color:var(--ink-soft)}
.po-others{display:flex;flex-wrap:wrap;gap:.75rem 1.75rem;margin:1.25rem 0 0}
.po-others a{font-weight:700;color:var(--ink);text-decoration:underline;text-underline-offset:5px}
.po-others a:hover{color:var(--ember)}
@media(min-width:900px){.po-list section{grid-template-columns:18rem 1fr;gap:2.5rem;padding-block:2.25rem}}
`;
