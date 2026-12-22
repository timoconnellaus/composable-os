// How long a text message is: its encoding, its segments, and its plainest form (ADR 0670). Kept
// apart from `routine-mail.ts` and free of imports, so a client app counts a text as the host does
// without taking the schemas (and zod) into its bundle.

/** A text is at most two segments, the name and the stop line counted in. */
export const TEXT_MAX_SEGMENTS = 2;

// The GSM 03.38 alphabet a text is sent in when it can be; the extension table's characters take
// two units. Anything else sends the whole text in the longer encoding (UCS-2).
const GSM_BASIC = new Set(
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà",
);
const GSM_EXTENDED = new Set("^{}\\[~]|€\f");

/** How a text is sent: its encoding, its length in that encoding's units, and its segments. */
export function textSegments(value: string): {
  encoding: "gsm" | "ucs2";
  units: number;
  segments: number;
} {
  let units = 0;
  let gsm = true;
  for (const ch of value) {
    if (GSM_BASIC.has(ch)) units += 1;
    else if (GSM_EXTENDED.has(ch)) units += 2;
    else {
      gsm = false;
      break;
    }
  }
  if (gsm) return { encoding: "gsm", units, segments: units <= 160 ? 1 : Math.ceil(units / 153) };
  const length = value.length;
  return { encoding: "ucs2", units: length, segments: length <= 70 ? 1 : Math.ceil(length / 67) };
}

/**
 * A text in the plainest characters that say the same (a dash for an en dash, straight quotes,
 * a space for a no-break space), so one typographic character does not double its cost.
 */
export function textForm(value: string): string {
  return value
    .replace(/[\u2013\u2014\u2212]/g, "-")
    .replace(/[\u2018\u2019\u201b\u2032]/g, "'")
    .replace(/[\u201c\u201d\u2033]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/[\u00a0\u2007\u202f]/g, " ");
}
