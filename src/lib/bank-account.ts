/** Where guests transfer the ticket price. */
export type EventBank = { holderAr: string; holderEn: string; bankAr: string; bankEn: string; iban: string };

export const EMPTY_BANK: EventBank = { holderAr: "", holderEn: "", bankAr: "", bankEn: "", iban: "" };

/** The standard IBAN check digits, so a mistyped number never reaches a guest. */
export function isSaudiIban(iban: string): boolean {
  if (!/^SA\d{22}$/.test(iban)) return false;
  let rest = 0;
  for (const c of iban.slice(4) + "2810" + iban.slice(2, 4)) rest = (rest * 10 + Number(c)) % 97;
  return rest === 1;
}

export const cleanIban = (v: string) => v.replace(/[^0-9a-z]/gi, "").toUpperCase();

/** Undefined when nothing usable is filled in. */
export function sanitizeBank(input: unknown): EventBank | undefined {
  if (!input || typeof input !== "object") return undefined;
  const o = input as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 100) : "");
  const iban = cleanIban(text(o.iban));
  if (!isSaudiIban(iban)) return undefined;
  return { holderAr: text(o.holderAr), holderEn: text(o.holderEn), bankAr: text(o.bankAr), bankEn: text(o.bankEn), iban };
}
