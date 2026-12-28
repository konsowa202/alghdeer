import { readEventImage } from "@/lib/event-media-store";

export const dynamic = "force-dynamic";

type RouteContext = { params: { id: string } | Promise<{ id: string }> };

/** Pictures staff uploaded for events. An id never changes its picture, so it can be cached for good. */
export async function GET(_req: Request, context: RouteContext) {
  const { id } = await Promise.resolve(context.params);
  try {
    const image = await readEventImage(id);
    if (!image) return new Response("Not found", { status: 404 });
    return new Response(new Uint8Array(image.data), {
      headers: { "Content-Type": image.mime, "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable" },
    });
  } catch (error) {
    console.error("[event-media]", error);
    return new Response("Unavailable", { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
