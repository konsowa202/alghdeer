import React from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import GatePanel from "@/components/gate/GatePanel";
import { isGateSession } from "@/lib/gate-session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "بوابة الدخول | الغدير",
  robots: { index: false, follow: false },
};

export default async function GatePage() {
  if (!(await isGateSession())) redirect("/dashboard/login");
  return <GatePanel />;
}
