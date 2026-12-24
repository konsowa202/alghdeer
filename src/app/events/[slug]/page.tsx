import { notFound } from "next/navigation";
import { getPublicEventBySlug } from "@/lib/events-store";
import EventRegistrationView from "@/components/v2/EventRegistrationView";
import EventLandingView from "@/components/v2/event/EventLandingView";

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
  if (event.sections.length > 0) return <EventLandingView event={event} />;
  return <EventRegistrationView initialEvent={event} />;
}
