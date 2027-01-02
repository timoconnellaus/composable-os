// A web screen takes its colours from the theme (design/tokens/README.md): `text-destructive`, never
// `text-red-700`. A palette colour stays the same in every brand and in the dark, so it is the one
// thing on the page that doesn't follow the business. A phone block's colours are
// scripts/check-blocks.mjs's. A colour given as a value (#f00, bg-white) is the review's.
export const why =
  "Use a colour role from the theme (packages/ui/src/styles/globals.css): bg-muted, text-destructive, border-warning-border, not a palette colour. Words in the brand's colour are text-primary-ink: text-primary is the fill, and a light one (the gym's lime) can't be read on the page.";

const SCREENS = /^(?:apps\/app\/src|packages\/ui\/src|blocks|packs\/[\w-]+\/blocks|templates)\//;
/** A wall TV's screens are drawn dark for a room, with a look of their own. */
const OWN_LOOK = /^packs\/(?:signage\/blocks\/signage-|programs\/blocks\/programs-screen-class\/)/;

const HUES =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
export const PALETTE = new RegExp(
  `(?<![\\w-])(?:bg|text|border(?:-[xytrblse])?|ring|fill|stroke|from|via|to|divide|outline|decoration|accent|caret|shadow|placeholder)-(?:${HUES})-\\d{2,3}\\b`,
  "g",
);

/**
 * The brand's fill used as ink. An icon may be drawn in it (it has a size on the same line), and it
 * is ink on its own partner, `bg-primary-foreground`.
 */
const FILL_AS_INK = /(?<![\w-])text-primary(?![\w/-])/;
const MAY_BE_FILL = /(?<![\w-])(?:size-\S|bg-primary-foreground)/;

export function coloursIn(source) {
  if (source.search(PALETTE) < 0 && source.search(FILL_AS_INK) < 0) return [];
  return source.split("\n").flatMap((text, index) => {
    if (/^\s*(?:\/\/|\*|\/\*)/.test(text)) return [];
    const named = text.match(PALETTE);
    if (!named && FILL_AS_INK.test(text) && !MAY_BE_FILL.test(text)) {
      return [{ line: index + 1, say: "text-primary on words: text-primary-ink" }];
    }
    return named ? [{ line: index + 1, say: `${[...new Set(named)].join(", ")}` }] : [];
  });
}

export function find({ files, read }) {
  return files
    .filter(
      (file) =>
        /\.tsx?$/.test(file) &&
        SCREENS.test(file) &&
        !OWN_LOOK.test(file) &&
        !/(?:^|\/)test\/|\.test\./.test(file),
    )
    .flatMap((file) => coloursIn(read(file)).map((one) => ({ file, ...one })));
}
