// A certificate somebody keeps (stage 175, ADR 2351): the business's mark, their name, what they
// reached, the day and who gave it, on one A4 page. The caller gives the words; the page is drawn
// from them each time and nothing is stored.
import {
  encode,
  type Font,
  Layout,
  LEFT,
  num,
  PAGE_HEIGHT,
  PAGE_WIDTH,
  type PdfImage,
  pdfFile,
  RIGHT,
  widthOf,
} from "./core.ts";
import { shownSize } from "./jpeg.ts";

export interface CertificatePdf {
  /** The business's name. */
  business: string;
  /** Their first and last name. */
  name: string;
  /** What it says of them: "has passed the grading for". */
  says: string;
  /** What they reached: "Orange belt". */
  what: string;
  /** The day, as the business writes it. */
  on: string;
  /** Who gave it, when somebody did. */
  by?: string | null;
  /** The colour of what they reached, `#rrggbb`. */
  colour?: string | null;
}

/** The mark's box, in points. */
const MARK = { width: 200, height: 90 };

/** A letter the standard fonts cannot draw, without its accents ("ễ" is "e"). */
const plain = (text: string) =>
  [...text.normalize("NFC")]
    .map((char) => (encode(char).lossy ? char.normalize("NFD").replace(/\p{M}/gu, "") : char))
    .join("")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .replace(/ł/g, "l")
    .replace(/Ł/g, "L");

/**
 * Whether every letter of `certificate` can be written, with or without its accents. A name in
 * Chinese, Arabic or Greek cannot: it would be a row of question marks, so no page is made of it.
 */
export const certificateFits = ({ business, name, says, what, on, by }: CertificatePdf): boolean =>
  [business, name, says, what, on, by ?? ""].every((text) => !encode(plain(text)).lossy);

/** The PDF file of `certificate`. The same words and picture always give the same bytes. */
export function certificatePdf(
  certificate: CertificatePdf,
  mark: PdfImage | null = null,
): Uint8Array<ArrayBuffer> {
  if (!certificateFits(certificate))
    throw new Error("The certificate has letters a PDF cannot show");
  const layout = new Layout("This certificate is too long for a PDF");
  const width = RIGHT - LEFT;
  /** One line in the middle of the page, as large as fits. */
  const say = (text: string, font: Font, size: number, room: number, grey = false) => {
    const bytes = layout.encode(plain(text));
    const wide = widthOf(bytes, font, size);
    const fits = wide > width ? (size * width) / wide : size;
    layout.line(
      [{ font, bytes }],
      (PAGE_WIDTH - widthOf(bytes, font, fits)) / 2,
      fits,
      size * 1.3,
      grey,
    );
    layout.space(room);
  };
  layout.page.push(
    `0.8 G 1 w 34 34 ${num(PAGE_WIDTH - 68)} ${num(PAGE_HEIGHT - 68)} re S ` +
      `0.5 w 40 40 ${num(PAGE_WIDTH - 80)} ${num(PAGE_HEIGHT - 80)} re S 0 G`,
  );
  layout.y = PAGE_HEIGHT - 130;
  if (mark) {
    const shown = shownSize(mark);
    const scale = Math.min(MARK.width / shown.width, MARK.height / shown.height);
    const [w, h] = [shown.width * scale, shown.height * scale];
    layout.image(mark, (PAGE_WIDTH - w) / 2, layout.y - MARK.height + (MARK.height - h) / 2, w, h);
  }
  layout.space(MARK.height + 24);
  say(certificate.business, "F2", 16, 70);
  say(certificate.name, "F2", 34, 14);
  say(certificate.says, "F1", 13, 14, true);
  say(certificate.what, "F2", 26, 18);
  const colour = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(certificate.colour ?? "");
  if (colour) {
    const rgb = colour.slice(1).map((part) => num(Number.parseInt(part, 16) / 255));
    layout.page.push(
      `q ${rgb.join(" ")} rg 0.75 G 0.75 w ${num(PAGE_WIDTH / 2 - 60)} ${num(layout.y - 12)} ` +
        "120 12 re B Q",
    );
  }
  layout.space(60);
  say(certificate.on, "F1", 13, 4);
  if (certificate.by) say(certificate.by, "F1", 13, 0, true);
  return pdfFile(
    layout.pages.map((ops) => `${ops.join("\n")}\n`),
    { title: `${certificate.name}: ${certificate.what}`, producer: "Composable OS certificates" },
    layout.images,
  );
}
