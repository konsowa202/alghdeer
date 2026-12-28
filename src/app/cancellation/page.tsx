import type { Metadata } from "next";
import PolicyView from "@/components/v2/PolicyView";

export const metadata: Metadata = {
  title: "سياسة الإلغاء والاسترداد | ALGHDEER camp",
  description: "متى تلغي حجزك وكيف تسترد المبلغ في مخيم الغدير بجدة.",
};

export default function Page() {
  return <PolicyView kind="cancellation" />;
}
