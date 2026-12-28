"use client";

import React from "react";
import Link from "next/link";
import { useL } from "./kit";

/** Footer links to the policy pages. */
export function PolicyLinks() {
  const { L } = useL();
  return (
    <>
      <Link href="/terms" className="v2-small hover:underline">{L("الشروط والأحكام", "Terms and conditions")}</Link>
      <Link href="/cancellation" className="v2-small hover:underline">{L("الإلغاء والاسترداد", "Cancellation and refunds")}</Link>
      <Link href="/privacy" className="v2-small hover:underline">{L("الخصوصية", "Privacy")}</Link>
    </>
  );
}

/** Shown beside the button that sends a booking request; opens in a new tab so the form is kept. */
export function PolicyNote({ className = "" }: { className?: string }) {
  const { L } = useL();
  const a = "font-bold underline underline-offset-4";
  return (
    <p className={`v2-small ${className}`}>
      {L("بإرسال الطلب أنت موافق على ", "By sending the request you agree to the ")}
      <a href="/terms" target="_blank" className={a}>{L("الشروط والأحكام", "terms and conditions")}</a>
      {L(" و", " and the ")}
      <a href="/cancellation" target="_blank" className={a}>{L("سياسة الإلغاء والاسترداد", "cancellation and refund policy")}</a>.
    </p>
  );
}
