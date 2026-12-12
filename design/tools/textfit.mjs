#!/usr/bin/env node
// Fails when text is cut short while there is room for it, or runs out of its box (U48 in
// docs/ui-rules.md: "A row is drawn with its longest real value"; design/README.md, Rules: "none
// may be cut while there is room in the row"). A cut that the row cannot avoid is the line giving
// way, as U48 asks; a cut beside empty room is a box set too small, and a reviewer reads a name
// that the screen would have shown in full.
//
// - Cut short: a text on one line (`maxLines` 1, or set to truncate) that is wider than its box,
//   where the frame it sits in has room to spare beside it (or its frame hugs, and the frame
//   around that has the room). Each is listed with how much is cut and how much room is left.
// - Runs out of its box: a text in a fixed box (`textAutoResize: none`), or held to some lines,
//   whose words need more height than the box gives, so the end is clipped or lies on what is
//   under it.
//
// How it measures, reusing the Tradies agent's way (a script that measured one-line text against
// its width) with FigCraft in place of ImageMagick: it asks FigCraft for each text's laid-out box
// and its frame's, then, in a second run that is never saved, lets each text size itself to its
// words (`textAutoResize: widthAndHeight`, then `height` at its own width) and reads the size it
// takes. That is FigCraft's own layout, with the file's fonts, spacing and features. It needs
// FigCraft, so it runs from design/check.mjs, not `pnpm lint`:
//   node design/tools/textfit.mjs [file ...]   (default: the library and each product's file)
import { filesFrom, forEachLayer, load, productOf, report } from "./doc.mjs";

const SLACK = 2; // rounding, in canvas units
const FIELDS = ["width", "height", "sizing", "textAutoResize", "maxLines", "absoluteBounds"];
const FRAME = ["width", "sizing", "layout", "absoluteBounds"];

function lint(file) {
  const design = load(file);
  const problems = [];
  const skipPages = productOf(file) ? ["Cover", "Components"] : ["Cover"];
  const byPage = new Map();
  for (const screen of design.screens({ skipPages })) {
    for (const { id, words } of design.textsIn(screen.id)) {
      const resize = design.textSetting(id, "auto_resize");
      const lines = design.textSetting(id, "max_lines");
      if (resize !== "truncate" && resize !== "none" && !(lines >= 1)) continue;
      const list = byPage.get(screen.pageId) ?? [];
      list.push({ id, words, screen });
      byPage.set(screen.pageId, list);
    }
  }
  for (const [pageId, texts] of byPage) {
    const ids = texts.map((text) => text.id);
    const frameIds = [];
    for (const id of ids) {
      const parent = design.nodes[id].parent;
      frameIds.push(parent, design.nodes[parent]?.parent);
    }
    const boxes = forEachLayer(file, pageId, ids, (id) => [
      { command: "node.get", params: { id, fields: FIELDS } },
    ]);
    const frames = forEachLayer(
      file,
      pageId,
      [...new Set(frameIds.filter((id) => id != null))],
      (id) => [{ command: "node.get", params: { id, fields: FRAME } }],
    );
    // Each text sized to its words, in a run that is never saved.
    const natural = forEachLayer(file, pageId, ids, (id) => {
      const box = boxes.get(id)?.[0]?.result;
      return [
        {
          command: "node.set",
          params: { id, textAutoResize: "widthAndHeight", maxLines: null, sizingH: "hug" },
        },
        { command: "node.get", params: { id, fields: ["width"] } },
        {
          command: "node.set",
          params: { id, sizingH: "fixed", width: box?.width ?? 1, textAutoResize: "height" },
        },
        { command: "node.get", params: { id, fields: ["height"] } },
      ];
    });
    const shown = (id) => design.shown(id);
    // The room beside a layer in its frame: what the frame's width leaves after its padding, its
    // gaps and what else is in it. A frame that hugs passes on the room of the frame around it.
    const roomBeside = (id, depth = 0) => {
      const parent = design.nodes[id]?.parent;
      const frame = frames.get(parent)?.[0]?.result;
      if (!frame) return 0;
      const layout = frame.layout ?? {};
      const [, right = 0, , left = 0] = layout.padding ?? [];
      const inner = frame.width - left - right;
      const kids = (design.nodes[parent].children ?? []).filter(shown);
      let room;
      if (layout.mode === "horizontal") {
        const widths = kids.map(
          (kid) => (kid === id ? boxes.get(id)?.[0]?.result?.width : sizeOf(kid)) ?? 0,
        );
        room =
          inner -
          widths.reduce((sum, w) => sum + w, 0) -
          (layout.gap ?? 0) * Math.max(0, kids.length - 1);
      } else {
        room = inner - (boxes.get(id)?.[0]?.result?.width ?? sizeOf(id) ?? inner);
      }
      if (frame.sizing?.horizontal === "hug" && depth < 1) room += roomBeside(parent, depth + 1);
      return room;
    };
    const sizeOf = (id) => {
      const node = design.nodes[id];
      return node?.width;
    };
    for (const text of texts) {
      const box = boxes.get(text.id)?.[0]?.result;
      const [, wide, , tall] = natural.get(text.id) ?? [];
      if (!box || !wide?.ok || !tall?.ok) continue;
      const where = `${design.label}, page "${text.screen.page}", "${text.screen.name}"`;
      const words = text.words.replace(/\s+/g, " ").slice(0, 60);
      const oneLine =
        box.maxLines === 1 || (box.textAutoResize === "truncate" && !(box.maxLines > 1));
      if (box.textAutoResize === "none" && tall.result.height > box.height + SLACK) {
        problems.push(
          `${where}: "${words}" runs out of its box (${Math.round(tall.result.height)} high in ${Math.round(box.height)})`,
        );
        continue;
      }
      const short = oneLine ? wide.result.width - box.width : 0;
      const clipped = !oneLine && box.maxLines > 1 ? tall.result.height - box.height : 0;
      if (short <= SLACK && clipped <= SLACK) continue;
      const room = Math.floor(roomBeside(text.id));
      if (room < SLACK) continue;
      problems.push(
        short > SLACK
          ? `${where}: "${words}" is cut by ${Math.ceil(short)} with ${room} to spare beside it`
          : `${where}: "${words}" is cut to ${box.maxLines} lines with ${room} to spare beside it`,
      );
    }
  }
  return problems;
}

const files = filesFrom(process.argv.slice(2));
report(files.flatMap(lint), {
  what: (n) =>
    `text${n === 1 ? "" : "s"} cut with room to spare or running out of ${n === 1 ? "its box" : "their boxes"}`,
  fix: "set each box to its longest real value, or let it fill the room (U48), and run this again.",
  clean: `No text is cut while there is room, in ${files.length} file${files.length === 1 ? "" : "s"}.`,
});
