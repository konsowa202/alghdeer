import type { Metadata } from "next";
import PolicyView from "@/components/v2/PolicyView";

export const metadata: Metadata = {
  title: "سياسة الإلغاء | ALGHDEER camp",
  description: "متى وكيف تلغي حجزك في مخيم الغدير بجدة.",
};

export default function Page() {
  return <PolicyView kind="cancellation" />;
}
