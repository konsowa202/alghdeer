import type { Metadata } from "next";
import PolicyView from "@/components/v2/PolicyView";

export const metadata: Metadata = {
  title: "سياسة الخصوصية | ALGHDEER camp",
  description: "كيف يستخدم مخيم الغدير بياناتك ويحفظها.",
};

export default function Page() {
  return <PolicyView kind="privacy" />;
}
