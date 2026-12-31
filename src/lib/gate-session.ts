import { createHmac, scryptSync, timingSafeEqual } from "crypto";
import { cookies } from "next/headers";

/**
 * Shared sign-in for event organizers. It opens /gate and /api/gate only: it is not a Supabase
 * user, so nothing in the dashboard or its APIs accepts it. Changing the hash signs everyone out.
 */
export const GATE_EMAIL = "gate@alghder.com";
const PASSWORD_SALT = "713f6bfd091d0b339588e85901dd4e6b";
const PASSWORD_HASH = "101ef080fc03afb4df898984f0a13aa1f0f4fb6a03067ee2d9db4a62e02c8626";

const COOKIE = "alghdeer_gate";
const MAX_AGE_SEC = 48 * 60 * 60;

function sign(expiresAt: string): string | null {
  const secret = process.env.SUPABASE_SERVER_KEY?.trim();
  if (!secret) return null;
  return createHmac("sha256", secret).update(`alghdeer:gate:${PASSWORD_HASH}:${expiresAt}`).digest("hex");
}

function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function isGateEmail(email: string): boolean {
  return email.trim().toLowerCase() === GATE_EMAIL;
}

export function checkGatePassword(password: string): boolean {
  return sameText(scryptSync(password.trim(), PASSWORD_SALT, 32).toString("hex"), PASSWORD_HASH);
}

export async function startGateSession(): Promise<boolean> {
  const expiresAt = String(Date.now() + MAX_AGE_SEC * 1000);
  const signature = sign(expiresAt);
  if (!signature) return false;
  (await Promise.resolve(cookies())).set(COOKIE, `${expiresAt}.${signature}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SEC,
  });
  return true;
}

export async function endGateSession(): Promise<void> {
  (await Promise.resolve(cookies())).delete(COOKIE);
}

export async function isGateSession(): Promise<boolean> {
  const [expiresAt = "", signature = ""] =
    (await Promise.resolve(cookies())).get(COOKIE)?.value.split(".") ?? [];
  const expected = sign(expiresAt);
  return Boolean(expected) && Number(expiresAt) > Date.now() && sameText(signature, expected as string);
}
