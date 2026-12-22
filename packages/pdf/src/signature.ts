// A signature drawn by hand, as the strokes the person made (stage 44 step 4, ADR 0645): the
// signed agreement draws it, and so does a job report's sign-off. Lines only, so nothing in it
// can be more than ink.
import { type Layout, LEFT, num } from "./core.ts";

/** The strokes of a signature in a box `width` by `height`: each stroke a list of [x, y]. */
export interface PdfSignature {
  width: number;
  height: number;
  strokes: number[][][];
}

/** The signature's strokes, drawn in a box at the cursor. */
export function drawSignature(layout: Layout, signature: PdfSignature): void {
  const boxWidth = 240;
  const scale = boxWidth / Math.max(1, signature.width);
  const boxHeight = Math.max(1, signature.height) * scale;
  layout.ensure(boxHeight + 8);
  const top = layout.y - 2;
  const bottom = top - boxHeight;
  const ops = [
    `0.75 G 0.5 w ${num(LEFT)} ${num(bottom)} ${num(boxWidth)} ${num(boxHeight)} re S`,
    "0 G 1.2 w 1 J 1 j",
  ];
  for (const stroke of signature.strokes) {
    const points = stroke.map(([x, y]) => [
      LEFT + (x ?? 0) * scale,
      bottom + (signature.height - (y ?? 0)) * scale,
    ]);
    const first = points[0];
    if (!first) continue;
    const path = [`${num(first[0] as number)} ${num(first[1] as number)} m`];
    const rest = points.length > 1 ? points.slice(1) : [first];
    for (const p of rest) path.push(`${num(p[0] as number)} ${num(p[1] as number)} l`);
    ops.push(`${path.join(" ")} S`);
  }
  layout.page.push(ops.join("\n"));
  layout.y = bottom - 8;
}
