import { notFound } from "next/navigation";
import { getPublicEventBySlug } from "@/lib/events-store";
import EventRegistrationView from "@/components/v2/EventRegistrationView";

export const dynamic = "force-dynamic";

type PageProps = {
  params: { slug: string } | Promise<{ slug: string }>;
};

export default async function PublicEventRegistrationPage(props: PageProps) {
  const { slug } = await Promise.resolve(props.params);
  const event = await getPublicEventBySlug(slug);
  if (!event) {
    notFound();
  }
  return <EventRegistrationView initialEvent={event} />;
}
