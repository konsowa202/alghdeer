import type { Metadata } from "next";
import PolicyView from "@/components/v2/PolicyView";

export const metadata: Metadata = {
  title: "الشروط والأحكام | ALGHDEER camp",
  description: "شروط حجز الفعاليات والمناسبات في مخيم الغدير بجدة.",
};

export default function Page() {
  return <PolicyView kind="terms" />;
}
