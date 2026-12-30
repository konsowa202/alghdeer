import type { NextResponse } from "next/server";

/** Lets a guest who comes back from the bank in another tab or app see their own request. */
const COOKIE = "ev_request";

export function setRequestCookie(res: NextResponse, slug: string, id: string, token: string) {
  res.cookies.set(COOKIE, `${id}.${token}`, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production",
    path: `/api/events/${encodeURIComponent(slug)}/register`, maxAge: 7 * 86_400,
  });
}

/** The page's own copy when it has one, otherwise the cookie. */
export async function readRequestKey(req: Request): Promise<{ id: string; token: string; body: Record<string, unknown> } | null> {
  const body = ((await req.json().catch(() => null)) ?? {}) as Record<string, unknown>;
  if (typeof body.id === "string" && typeof body.token === "string" && body.token) return { id: body.id, token: body.token, body };
  const raw = (req.headers.get("cookie") ?? "").split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  const [id, token] = decodeURIComponent(raw ?? "").split(".");
  if (!id || !token || (typeof body.id === "string" && body.id !== id)) return null;
  return { id, token, body };
}
