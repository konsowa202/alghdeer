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
export type PolicyKind = "terms" | "cancellation";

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
        ar: ["الأسعار والدفع", ["الأسعار بالريال السعودي، والسعر المعتمد لتذاكرك هو الظاهر لك عند إرسال الطلب.", "لا يتم الدفع داخل الموقع. يوضح لك الفريق طريقة الدفع عند التواصل معك.", "أسعار المناسبات الخاصة والشركات تكون حسب عرض السعر المرسل لكم."]],
        en: ["Prices and payment", ["Prices are in Saudi riyals. The price that applies to your tickets is the one shown when you send the request.", "No payment is taken on this website. Our team explains how to pay when they contact you.", "Private and corporate events are priced in the quote we send you."]],
      },
      {
        ar: ["التذاكر والدخول", ["كل تذكرة تشمل عدد الأشخاص المكتوب عليها فقط.", "أحضر تذكرتك المؤكدة معك ليتم التحقق منها عند الدخول.", "تأكد من صحة اسمك ورقم جوالك، لأن التأكيد يصلك على الرقم نفسه."]],
        en: ["Tickets and entry", ["Each ticket covers only the number of people stated on it.", "Bring your confirmed ticket so it can be checked at the entrance.", "Make sure your name and mobile number are correct: the confirmation is sent to that number."]],
      },
      {
        ar: ["داخل المخيم", ["نرجو الالتزام بتعليمات السلامة وتوجيهات فريق المخيم، خصوصًا في الأنشطة الصحراوية والعروض.", "نرجو احترام الضيوف الآخرين والأنظمة المعمول بها في المملكة."]],
        en: ["At the camp", ["Please follow safety instructions and the camp team's directions, especially during desert activities and shows.", "Please respect other guests and the laws of the Kingdom."]],
      },
      {
        ar: ["تغيير الموعد أو البرنامج", ["قد يتغير البرنامج أو الموعد لظروف خارجة عن إرادتنا، مثل الأحوال الجوية.", "إذا تغير الموعد نبلغك على رقم الجوال المسجل في حجزك."]],
        en: ["Changes to the date or programme", ["The programme or date may change for reasons outside our control, such as the weather.", "If the date changes, we will tell you on the mobile number in your booking."]],
      },
      {
        ar: ["بياناتك", ["نستخدم اسمك ورقم جوالك وبريدك للتواصل معك وتنظيم حجزك.", "إذا بدأت الحجز ولم ترسل الطلب، قد يتواصل معك الفريق لمساعدتك على إكماله."]],
        en: ["Your details", ["We use your name, mobile number and email to contact you and manage your booking.", "If you start a booking without sending it, our team may contact you to help you finish."]],
      },
    ],
  },
  cancellation: {
    ar: "سياسة الإلغاء",
    en: "Cancellation policy",
    introAr: "توضح هذه السياسة متى يمكنك إلغاء حجزك وكيف تطلب ذلك.",
    introEn: "This policy explains when you can cancel your booking and how to ask for it.",
    blocks: [
      {
        ar: ["قبل تأكيد الحجز", ["يمكنك إلغاء طلبك أو تعديله مجانًا في أي وقت قبل تأكيد الحجز."]],
        en: ["Before confirmation", ["You can cancel or change your request free of charge at any time before the booking is confirmed."]],
      },
      {
        ar: ["بعد تأكيد الحجز", ["ينتهي الإلغاء المجاني عند تأكيد الحجز.", "إذا احتجت للإلغاء أو التعديل بعد التأكيد، تواصل معنا بأسرع وقت ليراجع الفريق طلبك ويوضح لك المتاح."]],
        en: ["After confirmation", ["Free cancellation ends once the booking is confirmed.", "If you need to cancel or change after that, contact us as soon as you can. Our team will review your request and explain what is possible."]],
      },
      {
        ar: ["كيف تلغي", ["أرسل لنا على الواتساب أو اتصل بنا من الرقم المسجل في الحجز.", "اكتب اسمك واسم الفعالية ورقم الطلب إن وجد.", "يُعد الإلغاء مكتملًا عندما يصلك الرد بتأكيده."]],
        en: ["How to cancel", ["Message us on WhatsApp or call from the number used in the booking.", "Give your name, the event, and your request number if you have one.", "The cancellation is complete when we reply to confirm it."]],
      },
      {
        ar: ["إذا ألغينا الفعالية أو غيّرنا موعدها", ["نتواصل معك على الرقم المسجل في الحجز.", "إذا لم يناسبك الموعد البديل، نعيد لك المبلغ الذي دفعته."]],
        en: ["If we cancel or move the event", ["We will contact you on the number in your booking.", "If the new date does not suit you, we refund what you paid."]],
      },
      {
        ar: ["المناسبات الخاصة والشركات", ["إذا تضمن عرض السعر أو الاتفاق شروط إلغاء خاصة، فهي المعتمدة لحجزكم."]],
        en: ["Private and corporate events", ["If your quote or agreement has its own cancellation terms, those apply to your booking."]],
      },
    ],
  },
};

export default function PolicyView({ kind }: { kind: PolicyKind }) {
  const { ar, L, lang, setLang } = useL();
  const page = PAGES[kind];
  const other = kind === "terms" ? "cancellation" : "terms";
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
                  <p className="po-contact">
                    <a href={WA} target="_blank" rel="noopener noreferrer" onClick={() => trackContactClick("whatsapp")} className="v2-btn v2-btn-ember h-12 px-6"><MessageCircle size={18} /> {L("واتساب", "WhatsApp")}</a>
                    <a href="tel:+966594322226" onClick={() => trackContactClick("phone")} className="v2-btn v2-btn-ghost h-12 px-6"><Phone size={18} /> <span dir="ltr">+966594322226</span></a>
                    <a href="mailto:alghdeercamp@gmail.com" className="v2-btn v2-btn-ghost h-12 px-6"><Mail size={18} /> <span dir="ltr">alghdeercamp@gmail.com</span></a>
                  </p>
                  <Link href={`/${other}`} className="po-other">{ar ? PAGES[other].ar : PAGES[other].en}</Link>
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
.po-other{display:inline-block;margin-top:1.25rem;font-weight:700;color:var(--ink);text-decoration:underline;text-underline-offset:5px}
.po-other:hover{color:var(--ember)}
@media(min-width:900px){.po-list section{grid-template-columns:18rem 1fr;gap:2.5rem;padding-block:2.25rem}}
`;
