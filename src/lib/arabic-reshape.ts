/**
 * Lightweight zero-dependency Arabic contextual shaper + RTL visual reorderer
 * for Satori (`next/og` ImageResponse), which does not run HarfBuzz Arabic shaping.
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
};

// Lam-Alef ligatures: [isolated, final]
const LAM_ALEF: Record<number, [number, number]> = {
  0x0622: [0xfef5, 0xfef6], // لآ
  0x0623: [0xfef7, 0xfef8], // لأ
  0x0625: [0xfef9, 0xfefa], // لإ
  0x0627: [0xfefb, 0xfefc], // لا
};

const TASHKEEL_RE = /[\u064B-\u065F\u0670]/g;
const HAS_ARABIC_RE = /[\u0600-\u06FF]/;

function connectsLeft(code: number): boolean {
  const f = FORMS[code];
  return Boolean(f && f[2] !== undefined);
}

function connectsRight(code: number): boolean {
  return Boolean(FORMS[code] && code !== 0x0621);
}

function shapeArabicWord(word: string): string {
  const clean = word.replace(TASHKEEL_RE, "");
  const codes = Array.from(clean).map((c) => c.charCodeAt(0));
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

/**
 * Prepares Arabic (or mixed Arabic/Latin) text for Satori (`ImageResponse`)
 * so glyphs connect properly and words read right-to-left on a single line.
 */
export function shapeArabicForOg(input: string): string {
  const text = (input || "").trim();
  if (!text || !HAS_ARABIC_RE.test(text)) return text;

  const tokens = text.split(/\s+/);
  const shapedTokens = tokens.map((tok) =>
    HAS_ARABIC_RE.test(tok) ? shapeArabicWord(tok) : tok
  );
  return shapedTokens.reverse().join(" ");
}
