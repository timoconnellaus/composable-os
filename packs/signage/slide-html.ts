// A slide's HTML (stage 83 step 5, the spec's "Slides stay HTML, shown safely"): checked when it is
// written, and drawn on a screen in a sandboxed frame that runs no script.
//
// The check refuses, with the reason, what a slide must never hold: a script, an event attribute,
// a `javascript:` link, an embedded page, a form, and a picture or font from anywhere but the
// host's media and Google Fonts. It refuses rather than quietly removing, so whoever wrote the
// slide (a person, or the assistant through MCP) learns what to change. It is the early warning,
// not the boundary: `slideDocument` is drawn in an `<iframe sandbox srcdoc>` (no
// `allow-scripts`, no `allow-same-origin`) under a Content-Security-Policy that loads nothing
// else, so a slide that slipped past the check still runs nothing and reaches nothing on the
// screen's page.
//
// Pure string code (no DOM), so it runs in a tool's sandbox, in the TV's page and in tests alike.

/** The longest slide, in characters. */
export const MAX_SLIDE_HTML = 40_000;

/** Where a slide's pictures come from: the host's media library. */
const MEDIA_PATH = /^\/api\/(?:v1\/)?media\/[A-Za-z0-9_-]{1,64}(?:\?[A-Za-z0-9=&_.-]{0,100})?$/;
/** A small picture written into the slide itself (never SVG, which can carry script). */
const DATA_IMAGE = /^data:image\/(?:png|jpe?g|webp|gif|avif);base64,[A-Za-z0-9+/=\s]+$/i;
/** The one place fonts load from. */
const FONT_CSS = /^https:\/\/fonts\.googleapis\.com\/css2?\?[^"'<>\s\\]*$/;
const FONT_FILE = /^https:\/\/fonts\.gstatic\.com\/[^"'<>\s\\]*$/;

/** Elements a slide never holds, by why. */
const REFUSED: Record<string, string> = {
  script: "A slide runs no script: take out the <script>.",
  noscript: "A slide runs no script: take out the <noscript>.",
  iframe: "A slide shows no other page: take out the <iframe>.",
  frame: "A slide shows no other page: take out the <frame>.",
  frameset: "A slide shows no other page: take out the <frameset>.",
  object: "A slide shows no other page: take out the <object>.",
  embed: "A slide shows no other page: take out the <embed>.",
  portal: "A slide shows no other page: take out the <portal>.",
  form: "A slide is a picture, not a form: take out the <form>.",
  input: "A slide is a picture, not a form: take out the <input>.",
  button: "A slide is a picture, not a form: take out the <button>.",
  select: "A slide is a picture, not a form: take out the <select>.",
  textarea: "A slide is a picture, not a form: take out the <textarea>.",
  base: "A slide sets no base address: take out the <base>.",
  meta: "A slide sets nothing for the page it is shown in: take out the <meta>.",
  audio: "A slide plays no sound: take out the <audio>.",
  svg: "A slide draws no inline <svg> (it can carry script): use a picture from the media library.",
  math: "A slide draws no inline <math>: use a picture from the media library.",
};

export interface SlideProblem {
  /** A stable name for the kind of problem, for a screen's own words or a test. */
  rule:
    | "too_long"
    | "element"
    | "event_attribute"
    | "script_link"
    | "outside_picture"
    | "outside_font"
    | "outside_style";
  /** What to change, in plain words. */
  message: string;
}

/** The few entities that could hide `javascript:` in an attribute, decoded. */
function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_m, h: string) =>
      String.fromCodePoint(Math.min(Number.parseInt(h, 16), 0x10ffff)),
    )
    .replace(/&#(\d+);?/g, (_m, d: string) =>
      String.fromCodePoint(Math.min(Number.parseInt(d, 10), 0x10ffff)),
    )
    .replace(/&colon;/gi, ":")
    .replace(/&tab;/gi, "\t")
    .replace(/&newline;/gi, "\n")
    .replace(/&quot;/gi, '"')
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&");
}

/** Whether a picture's address is the host's media (or a small inline picture). */
export function allowedPicture(src: string): boolean {
  const s = src.trim();
  return MEDIA_PATH.test(s) || (DATA_IMAGE.test(s) && s.length <= 200_000);
}

/** A short quote of a value for a message (never the whole of something long). */
const quote = (value: string) => (value.length > 60 ? `${value.slice(0, 57)}...` : value);

const outsidePicture = (url: string): SlideProblem => ({
  rule: "outside_picture",
  message: `A slide shows pictures only from the media library, not ${quote(url || "nowhere")}.`,
});

/** What is wrong with a piece of CSS (a style attribute or a <style>), added to `problems`. */
function checkCss(written: string, add: (p: SlideProblem) => void): void {
  // Read twice, as written and with its comments taken out: a comment can sit between `@import`
  // and its address, and a string can hold what only looks like a comment's start.
  const bare = written.replace(/\/\*[\s\S]*?(?:\*\/|$)/g, " ");
  checkCssText(written, add);
  if (bare !== written) checkCssText(bare, add);
}

function checkCssText(css: string, add: (p: SlideProblem) => void): void {
  // An escape could hide a word: a slide's CSS has none.
  if (css.includes("\\")) {
    add({ rule: "outside_style", message: "A slide's CSS uses no backslash escapes." });
  }
  if (/expression\s*\(|behavior\s*:|-moz-binding|javascript:|vbscript:/i.test(css)) {
    add({ rule: "script_link", message: "A slide's CSS runs no script: take out the expression." });
  }
  // A picture named by a bare string (no url()) is read by no rule below.
  if (/image-set\s*\(/i.test(css)) {
    add({
      rule: "outside_style",
      message: "A slide's CSS uses no image-set(): name one picture with url().",
    });
  }
  for (const m of css.matchAll(/@import\s*(?:url\()?\s*['"]?([^'")\s;]*)/gi)) {
    if (!FONT_CSS.test(m[1] ?? "")) {
      add({
        rule: "outside_style",
        message: `A slide loads styles only from Google Fonts, not ${quote(m[1] || "there")}.`,
      });
    }
  }
  for (const m of css.matchAll(/url\(\s*(['"]?)(.*?)\1\s*\)/gi)) {
    const url = m[2] ?? "";
    if (FONT_FILE.test(url) || FONT_CSS.test(url) || allowedPicture(url)) continue;
    add(outsidePicture(url));
  }
}

interface Tag {
  /** Its name, lower case. */
  name: string;
  attrs: { name: string; value: string | null }[];
  /** Where it ends in the source (after its `>`, or the end of the source). */
  end: number;
}

const SPACE = new Set([" ", "\t", "\n", "\f", "\r"]);

/**
 * Every start tag in `source`, read as a browser's parser reads one, not as tidy HTML is written:
 * a `/` between attributes counts for nothing (`<img/src=x>` is an `<img>` with a `src`), an
 * unquoted value runs to the next space or `>` whatever it holds, a quoted value needs no space
 * after it, and a tag the source ends inside is still read. Anything that starts like a tag is
 * read as one, wherever it is (a comment, a <style>): the check may refuse more than a browser
 * would run, never less.
 */
function startTags(source: string): Tag[] {
  const tags: Tag[] = [];
  const n = source.length;
  let i = 0;
  while (i < n) {
    const open = source.indexOf("<", i);
    if (open === -1) break;
    i = open + 1;
    if (!/[a-zA-Z]/.test(source[i] ?? "")) continue;
    let at = i;
    const until = (stop: (c: string) => boolean) => {
      const from = at;
      while (at < n && !stop(source[at] as string)) at++;
      return source.slice(from, at);
    };
    const name = until((c) => SPACE.has(c) || c === "/" || c === ">").toLowerCase();
    const attrs: Tag["attrs"] = [];
    while (at < n) {
      until((c) => !SPACE.has(c) && c !== "/");
      if (at >= n || source[at] === ">") break;
      // A name may begin with "=": what follows it is still its name.
      const first = source[at] as string;
      at++;
      const attr = (
        first + until((c) => SPACE.has(c) || c === "/" || c === ">" || c === "=")
      ).toLowerCase();
      until((c) => !SPACE.has(c));
      let value: string | null = null;
      if (source[at] === "=") {
        at++;
        until((c) => !SPACE.has(c));
        const q = source[at];
        if (q === '"' || q === "'") {
          at++;
          value = until((c) => c === q);
          at++;
        } else {
          value = until((c) => SPACE.has(c) || c === ">");
        }
      }
      attrs.push({ name: attr, value });
    }
    const end = Math.min(n, at + 1);
    tags.push({ name, attrs, end });
    i = end;
  }
  return tags;
}

/**
 * What is wrong with a slide's HTML: each problem once, in the order found. Empty when the slide
 * may be saved.
 */
export function checkSlideHtml(html: string): SlideProblem[] {
  const problems: SlideProblem[] = [];
  const seen = new Set<string>();
  const add = (p: SlideProblem) => {
    if (seen.has(p.message)) return;
    seen.add(p.message);
    problems.push(p);
  };
  if (html.length > MAX_SLIDE_HTML) {
    add({
      rule: "too_long",
      message: `A slide is at most ${MAX_SLIDE_HTML} characters; this one is ${html.length}.`,
    });
  }
  // Comments are not taken out first: a browser ends one in more ways than `-->` (`<!-->` is a
  // whole comment), so what a comment seems to hide may be live.
  const source = html;
  for (const tag of startTags(source)) {
    const { name, attrs } = tag;
    const refused = REFUSED[name];
    if (refused) add({ rule: "element", message: refused });
    // A <style> block's CSS is checked as CSS, to its end tag (or the end of the slide).
    if (name === "style") {
      const rest = source.slice(tag.end);
      const close = rest.search(/<\/style/i);
      checkCss(close === -1 ? rest : rest.slice(0, close), add);
    }
    for (const attr of attrs) {
      if (attr.name.startsWith("on")) {
        add({
          rule: "event_attribute",
          message: `A slide runs no script: take out the ${attr.name} attribute.`,
        });
        continue;
      }
      if (attr.value === null) continue;
      const value = decodeEntities(attr.value);
      // Spaces and control characters a browser skips in a link's scheme.
      const bare = [...value]
        .filter((c) => (c.codePointAt(0) ?? 0) > 32)
        .join("")
        .toLowerCase();
      if (bare.startsWith("javascript:") || bare.startsWith("vbscript:")) {
        add({
          rule: "script_link",
          message: `A slide runs no script: take out the ${bare.split(":")[0]}: link.`,
        });
        continue;
      }
      if (attr.name === "style") checkCss(value, add);
      if (attr.name === "srcset") {
        for (const part of value.split(",")) {
          const url = part.trim().split(/\s+/)[0] ?? "";
          if (url && !allowedPicture(url)) add(outsidePicture(url));
        }
      }
      const picture =
        // A browser reads <image> as <img>.
        (attr.name === "src" &&
          (name === "img" || name === "image" || name === "source" || name === "video")) ||
        attr.name === "poster" ||
        attr.name === "background";
      if (picture && !allowedPicture(value)) add(outsidePicture(value));
      if (name === "link" && attr.name === "href" && !FONT_CSS.test(value)) {
        add({
          rule: "outside_font",
          message: `A slide loads fonts only from Google Fonts, not ${quote(value || "nowhere")}.`,
        });
      }
    }
    if (name === "link") {
      const rel = attrs.find((a) => a.name === "rel")?.value?.toLowerCase() ?? "";
      if (!rel || rel.split(/\s+/).some((r) => r !== "stylesheet" && r !== "preconnect")) {
        add({
          rule: "outside_font",
          message: "A slide's <link> only loads a Google Fonts stylesheet.",
        });
      }
    }
  }
  return problems;
}

/**
 * The policy a slide is drawn under, inside its frame: nothing loads but the host's own pictures
 * (`origin`), inline pictures (and the copies a screen's page made of the library's, issue #851)
 * and Google Fonts; no script, form, frame or base address.
 */
export function slidePolicy(origin: string): string {
  return [
    "default-src 'none'",
    "script-src 'none'",
    `img-src ${origin} data:`,
    `media-src ${origin}`,
    "style-src 'unsafe-inline' https://fonts.googleapis.com",
    "font-src https://fonts.gstatic.com data:",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-src 'none'",
  ].join("; ");
}

/** A library picture's address in a slide, with the query the check allows (issue #851). */
export const PICTURE_ADDRESS =
  /\/api\/(?:v1\/)?media\/(med_[A-Za-z0-9]{1,60})(?:\?[A-Za-z0-9=&_.-]{0,100})?/g;

/**
 * `html` with each picture's address replaced by the page's copy, where it has one; a picture it
 * has no copy of keeps the host's address (it shows nothing, as before). Applied to a slide only
 * after its check (`slideDocument`): a copy is the picture as the library holds it.
 */
export function withScreenPictures(
  html: string,
  copies: ReadonlyMap<string, string> | undefined,
): string {
  if (!copies?.size) return html;
  return html.replace(PICTURE_ADDRESS, (whole, id: string) => copies.get(id) ?? whole);
}

const escapeText = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * The whole document a slide is drawn as (an `<iframe sandbox srcdoc>`'s `srcdoc`): a 1920 by
 * 1080 canvas, black, under `slidePolicy`. A slide whose HTML the check refuses is drawn as its
 * title alone, so a screen never shows what was refused.
 */
export function slideDocument(
  slide: { title: string; html: string },
  origin: string,
  /** A screen's copies of the library's pictures, by id (issue #851), put in after the check. */
  pictures?: ReadonlyMap<string, string>,
): string {
  const safe = checkSlideHtml(slide.html).length === 0;
  const body = safe
    ? withScreenPictures(slide.html, pictures)
    : `<div style="display:flex;height:100%;align-items:center;justify-content:center;font:700 96px/1.1 sans-serif;text-align:center;padding:72px">${escapeText(slide.title)}</div>`;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${slidePolicy(origin)}">
<meta name="viewport" content="width=1920">
<style>html,body{margin:0;width:1920px;height:1080px;overflow:hidden;background:#000;color:#fff;font-family:system-ui,sans-serif}</style>
</head>
<body>
${body}
</body>
</html>
`;
}
