import { TICKET_FONT_METRICS } from "./ticket-font-metrics";

/**
 * Arabic text for Satori (`next/og` ImageResponse).
 *
 * Satori draws a single raw Arabic word correctly, but measures it as if every letter stood
 * alone, and scrambles words that were shaped beforehand ("راس" came out as "سار").
 * So each word is handed over raw, on its own, with its real width worked out here from the
 * ticket font's metrics. The contextual forms below serve only that measurement.
 */

// [isolated (standard Unicode so modern OTFs like Thmanyah Sans render 100% of glyphs), final, initial, medial]
const FORMS: Record<number, [number, number, number?, number?]> = {
  0x0621: [0x0621, 0x0621], // ء
  0x0622: [0x0622, 0xfe82], // آ
  0x0623: [0x0623, 0xfe84], // أ
  0x0624: [0x0624, 0xfe86], // ؤ
  0x0625: [0x0625, 0xfe88], // إ
  0x0626: [0x0626, 0xfe8a, 0xfe8b, 0xfe8c], // ئ
  0x0627: [0x0627, 0xfe8e], // ا
  0x0628: [0x0628, 0xfe90, 0xfe91, 0xfe92], // ب
  0x0629: [0x0629, 0xfe94], // ة
  0x062a: [0x062a, 0xfe96, 0xfe97, 0xfe98], // ت
  0x062b: [0x062b, 0xfe9a, 0xfe9b, 0xfe9c], // ث
  0x062c: [0x062c, 0xfe9e, 0xfe9f, 0xfea0], // ج
  0x062d: [0x062d, 0xfea2, 0xfea3, 0xfea4], // ح
  0x062e: [0x062e, 0xfea6, 0xfea7, 0xfea8], // خ
  0x062f: [0x062f, 0xfeaa], // د
  0x0630: [0x0630, 0xfeac], // ذ
  0x0631: [0x0631, 0xfeae], // ر
  0x0632: [0x0632, 0xfeb0], // ز
  0x0633: [0x0633, 0xfeb2, 0xfeb3, 0xfeb4], // س
  0x0634: [0x0634, 0xfeb6, 0xfeb7, 0xfeb8], // ش
  0x0635: [0x0635, 0xfeba, 0xfebb, 0xfebc], // ص
  0x0636: [0x0636, 0xfebe, 0xfebf, 0xfec0], // ض
  0x0637: [0x0637, 0xfec2, 0xfec3, 0xfec4], // ط
  0x0638: [0x0638, 0xfec6, 0xfec7, 0xfec8], // ظ
  0x0639: [0x0639, 0xfeca, 0xfecb, 0xfecc], // ع
  0x063a: [0x063a, 0xfece, 0xfecf, 0xfed0], // غ
  0x0640: [0x0640, 0x0640, 0x0640, 0x0640], // ـ tatweel
  0x0641: [0x0641, 0xfed2, 0xfed3, 0xfed4], // ف
  0x0642: [0x0642, 0xfed6, 0xfed7, 0xfed8], // ق
  0x0643: [0x0643, 0xfeda, 0xfedb, 0xfedc], // ك
  0x0644: [0x0644, 0xfede, 0xfedf, 0xfee0], // ل
  0x0645: [0x0645, 0xfee2, 0xfee3, 0xfee4], // م
  0x0646: [0x0646, 0xfee6, 0xfee7, 0xfee8], // ن
  0x0647: [0x0647, 0xfeea, 0xfeeb, 0xfeec], // ه
  0x0648: [0x0648, 0xfeee], // و
  0x0649: [0x0649, 0xfef0], // ى
  0x064a: [0x064a, 0xfef2, 0xfef3, 0xfef4], // ي
  0x067e: [0x067e, 0xfb57, 0xfb58, 0xfb59], // پ
  0x0686: [0x0686, 0xfb7b, 0xfb7c, 0xfb7d], // چ
  0x06a4: [0x06a4, 0xfb6b, 0xfb6c, 0xfb6d], // ڤ
};

// Persian/Urdu letters the ticket font does not have, drawn with their Arabic twin.
const TWINS: Record<string, string> = { "ک": "ك", "گ": "ك", "ی": "ي", "ے": "ي", "ہ": "ه", "ھ": "ه", "ٱ": "ا" };

// Lam-Alef ligatures: [isolated, final]
const LAM_ALEF: Record<number, [number, number]> = {
  0x0622: [0xfef5, 0xfef6], // لآ
  0x0623: [0xfef7, 0xfef8], // لأ
  0x0625: [0xfef9, 0xfefa], // لإ
  0x0627: [0xfefb, 0xfefc], // لا
};

const TASHKEEL_RE = /[\u064B-\u065F\u0670]/g;
const INVISIBLE_RE = /[\u200B-\u200F\u202A-\u202E\u2060-\u2069\uFEFF]/g;
const ARABIC_LETTER = "\\u0621-\\u064A\\u0671-\\u06D3";
const HAS_ARABIC_RE = new RegExp(`[${ARABIC_LETTER}]`);
/** Arabic letters, then numbers/Latin (which keep their own order), then single marks. */
const SEGMENT_RE = new RegExp(`[${ARABIC_LETTER}]+|[^\\s${ARABIC_LETTER}،؛؟()\\[\\]«»]+|.`, "gu");
const HAS_LETTER_RE = new RegExp("\\p{L}", "u");
const HAS_WORD_RE = new RegExp("[\\p{L}\\p{N}]", "u");
const MIRRORED: Record<string, string> = { "(": ")", ")": "(", "[": "]", "]": "[", "«": "»", "»": "«" };

function connectsLeft(code: number): boolean {
  const f = FORMS[code];
  return Boolean(f && f[2] !== undefined);
}

function connectsRight(code: number): boolean {
  return Boolean(FORMS[code] && code !== 0x0621);
}

/** The contextual form of every letter, left to right as drawn. */
export function shapeArabicWord(word: string): string {
  const codes = Array.from(word).map((c) => c.charCodeAt(0));
  const out: number[] = [];

  for (let i = 0; i < codes.length; i++) {
    const cur = codes[i]!;
    const prev = i > 0 ? codes[i - 1]! : 0;
    const next = i + 1 < codes.length ? codes[i + 1]! : 0;

    // Handle Lam + Alef ligatures
    if (cur === 0x0644 && LAM_ALEF[next]) {
      const lig = LAM_ALEF[next]!;
      const joinedPrev = prev !== 0 && connectsLeft(prev);
      out.push(joinedPrev ? lig[1] : lig[0]);
      i += 1;
      continue;
    }

    const f = FORMS[cur];
    if (!f) {
      out.push(cur);
      continue;
    }

    const joinedPrev = prev !== 0 && connectsLeft(prev);
    const joinedNext = next !== 0 && connectsRight(next) && connectsLeft(cur);

    if (joinedPrev && joinedNext && f[3] !== undefined) {
      out.push(f[3]);
    } else if (joinedNext && f[2] !== undefined) {
      out.push(f[2]);
    } else if (joinedPrev) {
      out.push(f[1]);
    } else {
      out.push(f[0]);
    }
  }

  return String.fromCharCode(...out.reverse());
}

export type OgWeight = 400 | 700;
/** `width` is in font sizes; absent when Satori can measure the text itself. */
export type OgSegment = { text: string; width?: number };

/** Width of one raw Arabic word as the ticket font draws it, in font sizes. */
export function arabicWidth(word: string, weight: OgWeight): number {
  const { advance, kern } = TICKET_FONT_METRICS[weight];
  const forms = shapeArabicWord(word);
  let units = 0;
  for (let i = 0; i < forms.length; i++) {
    units += advance[forms[i]!] ?? 500;
    if (i > 0) units += kern[forms[i - 1]! + forms[i]!] ?? 0;
  }
  return units / 1000;
}

/**
 * Words in reading order, each as segments in left-to-right drawing order.
 * A Latin phrase inside Arabic text stays one "word" so its own order is kept.
 */
export function layoutArabicForOg(input: string, weight: OgWeight): OgSegment[][] {
  const text = (input || "")
    .normalize("NFKC")
    .replace(INVISIBLE_RE, "")
    .replace(TASHKEEL_RE, "")
    .replace(/[کگیےہھٱ]/g, (c) => TWINS[c] ?? c)
    .trim();
  if (!text) return [];
  if (!HAS_ARABIC_RE.test(text)) return [[{ text }]];

  const tokens = text.split(/\s+/);
  const words: OgSegment[][] = [];
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (HAS_ARABIC_RE.test(token)) {
      const segments = token.match(SEGMENT_RE) ?? [];
      words.push(
        segments
          .reverse()
          .map((seg) =>
            HAS_ARABIC_RE.test(seg) ? { text: seg, width: arabicWidth(seg, weight) } : { text: MIRRORED[seg] ?? seg }
          )
      );
      continue;
    }
    let end = i;
    if (HAS_LETTER_RE.test(token)) {
      for (let j = i + 1; j < tokens.length && !HAS_ARABIC_RE.test(tokens[j]!); j++) {
        if (HAS_WORD_RE.test(tokens[j]!)) end = j;
      }
    }
    words.push([{ text: tokens.slice(i, end + 1).join(" ") }]);
    i = end;
  }
  return words;
}
