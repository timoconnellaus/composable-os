// What the screens check (screens-check.mjs) reads off a drawn page. These run in the browser, so
// each stands alone: nothing from outside it can be used inside it but what `prepare` put on the
// window, and axe-core.
//
// A finding is `{ fault, name, detail?, shared? }`: what is wrong, in the words the list of known
// faults keeps; the words on the element, for whoever fixes it; and the shared thing it belongs to
// when it is not the screen's own.

/** Run once on each page opened: what the readings share. */
export function prepare() {
  /** The staff shell or a toast, drawn round many screens: a fault of theirs is one fault, not one a screen. */
  window.__sharedPlace = (el) => {
    if (el?.closest("[data-sonner-toast]")) return "a toast";
    const inShell = document.querySelector("[data-shell-page]") && el?.closest("#frame");
    return inShell && !el.closest("[data-shell-page]") ? "the staff shell" : undefined;
  };
  /** The code that drew it, near enough: its tag and classes, and the tags round it. Rows of one list are the same, a chosen one too. */
  window.__madeAs = (el) => {
    const out = [el?.getAttribute("class") ?? ""];
    for (let up = el; up && up !== document.body; up = up.parentElement) out.push(up.tagName);
    return out.join("<");
  };
}

/**
 * The controls smaller than `size` by `size` pixels. What counts is what a finger can hit, not what
 * is painted: from the control's middle, how far each way a press still lands on it (its label and
 * a part that reaches past its look included, further one way than the other where an edge of the
 * window is near), and a phone part's `hitSlop`. Not measured: a control that is off or
 * lies under a sheet, one inside another control of the full size, and a link in a sentence, which
 * is as high as its line (WCAG 2.5.8 leaves those out too).
 */
export function readTargets(size) {
  const CONTROLS =
    'a[href], button, input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"], [role="tab"], [role="checkbox"], [role="switch"], [role="radio"], [role="menuitem"], [role="option"], [role="combobox"], [role="slider"]';
  const nameOf = (el) =>
    (
      el.getAttribute("aria-label") ||
      el.innerText ||
      el.labels?.[0]?.innerText ||
      el.getAttribute("placeholder") ||
      el.getAttribute("title") ||
      ""
    )
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 60);
  /** A phone part's `hitSlop`, which react-native-web drops: read off the component that drew it. */
  const slopOf = (el) => {
    const key = Object.keys(el).find((k) => k.startsWith("__reactFiber$"));
    for (let at = el[key]?.return; at && typeof at.type !== "string"; at = at.return) {
      const slop = at.memoizedProps?.hitSlop;
      if (typeof slop === "number") return { left: slop, right: slop, top: slop, bottom: slop };
      if (slop) return slop;
    }
    return {};
  };
  /** The width and height a press lands on, from the middle of the control. */
  const reach = (el) => {
    let box = el.getBoundingClientRect();
    // A box to tick can be drawn by its label, its own input a pixel big.
    if (box.width < 2 && el.labels?.[0]) box = el.labels[0].getBoundingClientRect();
    if (box.width < 2 || box.height < 2) return null;
    const x = box.left + box.width / 2;
    const y = box.top + box.height / 2;
    const own = [el, ...(el.labels ?? [])];
    const hits = (px, py) => {
      const at = document.elementFromPoint(px, py);
      return at !== null && own.some((one) => one.contains(at));
    };
    if (!hits(x, y)) return null;
    const far = (dx, dy) => {
      let n = 0;
      while (n < size && hits(x + dx * (n + 0.5), y + dy * (n + 0.5))) n++;
      return n;
    };
    const slop = slopOf(el);
    const width = box.width + (slop.left ?? 0) + (slop.right ?? 0);
    const height = box.height + (slop.top ?? 0) + (slop.bottom ?? 0);
    // Pressing is tried a pixel at a time, so it can read one more than is there: it counts only
    // where it reaches well past the box.
    const real = (length, pressed) => Math.round(pressed > length + 1.5 ? pressed : length);
    return {
      width: real(width, far(-1, 0) + far(1, 0)),
      height: real(height, far(0, -1) + far(0, 1)),
    };
  };
  const inSentence = (el) => {
    if (el.tagName !== "A" || getComputedStyle(el).display !== "inline") return false;
    return [...el.parentElement.childNodes].some(
      (node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim(),
    );
  };
  const full = (at) => at !== null && at.width >= size && at.height >= size;
  const found = [];
  for (const el of document.querySelectorAll(CONTROLS)) {
    if (el.disabled || el.getAttribute("aria-disabled") === "true") continue;
    if (el.closest('[aria-hidden="true"], [inert]') || !el.checkVisibility()) continue;
    if (inSentence(el)) continue;
    const at = reach(el);
    if (!at || full(at)) continue;
    // A tick box is pressed by its label too.
    if ([...(el.labels ?? [])].some((label) => full(label.getBoundingClientRect()))) continue;
    const outer = el.parentElement?.closest(CONTROLS);
    if (outer && full(reach(outer))) continue;
    const small = [
      // Its words set how wide it is, so the number is a detail: other words are not a new fault.
      at.width < size ? "too narrow" : "",
      at.height < size ? `${at.height} high` : "",
    ];
    found.push({
      fault: `${el.getAttribute("role") ?? el.tagName.toLowerCase()} ${small.filter(Boolean).join(", ")}`,
      detail: `${at.width} by ${at.height}`,
      name: nameOf(el),
      shared: window.__sharedPlace(el),
      made: window.__madeAs(el),
    });
  }
  return found;
}

/**
 * The words that are cut off or run out of their box: cut by the edge of what holds them, past the
 * edge of the card or button they are written on, or past the side of the window. Words that can be
 * scrolled to are not cut, and a page longer than its picture is not cut at the bottom. A field in
 * a row may end in "…" (U48 says which); a heading's, a tab's, a label's or a button's only words
 * may not.
 */
export function readText() {
  // Letters differ by less than this between a Mac and CI's Linux, and what is really cut by more.
  const SLACK = 1;
  const WHOLE =
    'h1, h2, h3, h4, h5, h6, label, button, a, [role="tab"], [role="button"], [role="heading"]';
  const found = [];
  const seen = new Set();
  const tidy = (words) => words.replace(/\s+/g, " ").trim();
  const add = (el, words, fault, detail) => {
    if (seen.has(el)) return;
    seen.add(el);
    found.push({
      fault,
      detail,
      name: tidy(words).slice(0, 60),
      shared: window.__sharedPlace(el),
      made: window.__madeAs(el),
    });
  };
  const bottom = document.getElementById("frame").getBoundingClientRect().bottom;
  const painted = (cs) =>
    !/^(rgba\(0, 0, 0, 0\)|transparent)$/.test(cs.backgroundColor) ||
    (Number.parseFloat(cs.borderRightWidth) > 0 && Number.parseFloat(cs.borderLeftWidth) > 0);
  /** What can clip `el`, nearest first: overflow does not hold what is positioned past it. */
  const holders = (el) => {
    const out = [];
    let past = "static";
    for (let up = el; up && up !== document.body; up = up.parentElement) {
      const cs = getComputedStyle(up);
      const holds =
        past === "static" ||
        cs.transform !== "none" ||
        (past === "absolute" && cs.position !== "static");
      if (!holds) continue;
      out.push({ up, cs, box: up.getBoundingClientRect() });
      past = /fixed|absolute/.test(cs.position) ? cs.position : "static";
    }
    return out;
  };
  const pen = document.createElement("canvas").getContext("2d");
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const words = node.textContent;
    const el = node.parentElement;
    if (!words.trim() || !el || /^(SCRIPT|STYLE|TITLE|NOSCRIPT)$/.test(el.tagName)) continue;
    if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
    const around = holders(el);
    // Written for a screen reader alone: a box a pixel big.
    const spoken = ({ cs, box }) =>
      box.width <= 1 && box.height <= 1 && /hidden|clip/.test(cs.overflow);
    if (around.some(spoken)) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    // A line's box is taller than what is written on it: judge the letters, from the baseline.
    const type = getComputedStyle(el);
    // Written out: the shorthand is empty when the text has more to it (tabular figures).
    pen.font = `${type.fontStyle} ${type.fontWeight} ${type.fontSize} ${type.fontFamily}`;
    const shown = type.textTransform === "uppercase" ? words.toUpperCase() : words;
    const ink = pen.measureText(tidy(shown));
    const lines = [...range.getClientRects()]
      .filter((r) => r.width > 0)
      // The space a line wraps at hangs past its end as a box of its own, with nothing drawn in it.
      .filter((r, i, all) => {
        const before = all[i - 1];
        const hangs = before && before.top === r.top && Math.abs(before.right - r.left) < 0.1;
        return !(hangs && r.width <= pen.measureText(" ").width + 0.5);
      })
      .map((r) => {
        const base = r.top + ink.fontBoundingBoxAscent;
        return {
          left: r.left,
          right: r.right,
          top: base - ink.actualBoundingBoxAscent,
          bottom: base + ink.actualBoundingBoxDescent,
        };
      })
      // Past the bottom of the picture there is only the rest of a long page.
      .filter((l) => l.bottom <= bottom);
    let scrolls = false;
    let onCard = false;
    for (const { up, cs, box } of around) {
      if (!lines.length) break;
      const sideways = lines.some((l) => l.right > box.right + SLACK || l.left < box.left - SLACK);
      const below = lines.some((l) => l.bottom > box.bottom + SLACK || l.top < box.top - SLACK);
      if (
        (sideways && /auto|scroll/.test(cs.overflowX)) ||
        (below && /auto|scroll/.test(cs.overflowY))
      ) {
        scrolls = true;
        break;
      }
      // Cut through its letters. A line wholly past the edge is the rest of a list.
      const through = lines.some(
        (l) =>
          (l.top < box.bottom - SLACK && l.bottom > box.bottom + SLACK) ||
          (l.bottom > box.top + SLACK && l.top < box.top - SLACK),
      );
      if (through && /hidden|clip/.test(cs.overflowY)) {
        const over = Math.max(
          ...lines.map((l) => Math.max(l.bottom - box.bottom, box.top - l.top)),
        );
        add(el, words, "cut through", `by ${over.toFixed(1)} px`);
        break;
      }
      const dots =
        (sideways && cs.overflowX !== "visible" && cs.textOverflow === "ellipsis") ||
        (below && cs.webkitLineClamp !== "none");
      if (dots) {
        const whole = el.closest(WHOLE);
        const only =
          whole &&
          // A link among other words is part of their field.
          (whole.tagName !== "A" || tidy(whole.innerText) === tidy(up.innerText)) &&
          (up.contains(whole) || tidy(whole.innerText) === tidy(up.innerText)) &&
          tidy(whole.innerText).includes(tidy(words));
        if (only) add(el, words, "shortened");
        // The clipping is spoken for: what is outside this box is not drawn.
        scrolls = true;
        break;
      }
      if (sideways && /hidden|clip/.test(cs.overflowX)) {
        const over = Math.max(
          ...lines.map((l) => Math.max(l.right - box.right, box.left - l.left)),
        );
        add(el, words, "cut off at the side", `by ${over.toFixed(1)} px`);
        break;
      }
      if (!onCard && cs.display !== "inline" && painted(cs)) {
        onCard = true;
        if (sideways || below) {
          add(el, words, "runs out of its box");
          break;
        }
      }
    }
    if (!scrolls && lines.some((l) => l.right > innerWidth + SLACK || l.left < -SLACK))
      add(el, words, "off the side of the screen");
  }
  for (const el of document.querySelectorAll('input:not([type="checkbox"], [type="radio"])')) {
    if (el.checkVisibility() && el.value && el.scrollWidth > el.clientWidth + SLACK)
      add(el, el.value, "cut off in its field");
  }
  return found;
}

/**
 * The words code writes when it was handed nothing: "undefined", "NaN", "null", "[object Object]".
 * Read where they are drawn, typed in a field, and said by a screen reader alone (a control's name,
 * a value, a picture's description), which no picture shows. Of a name, the whole of it is given.
 */
export function readUnfilled() {
  // A unit can be stuck to it: "undefinedkg".
  const UNFILLED = /\b(?:undefined|NaN)|\bnull\b|\[object \w+\]/;
  const SPOKEN = [
    "aria-label",
    "aria-valuetext",
    "aria-valuenow",
    "aria-description",
    "aria-roledescription",
    "alt",
    "title",
    "placeholder",
  ];
  const found = [];
  const look = (el, words, where) => {
    const [unfilled] = words?.match(UNFILLED) ?? [];
    if (!unfilled) return;
    found.push({
      fault: `"${unfilled}" ${where}`,
      name: words.replace(/\s+/g, " ").trim().slice(0, 60),
      shared: window.__sharedPlace(el),
      made: window.__madeAs(el),
    });
  };
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!el || /^(SCRIPT|STYLE|TITLE|NOSCRIPT)$/.test(el.tagName)) continue;
    if (el.checkVisibility()) look(el, node.textContent, "written");
  }
  for (const el of document.body.querySelectorAll("*")) {
    if (!el.checkVisibility()) continue;
    for (const name of SPOKEN) look(el, el.getAttribute(name), `in ${name}`);
    if (el.matches("input, textarea")) look(el, el.value, "in a field");
  }
  return found;
}

/** The text axe reads as too close in colour to what is behind it (WCAG 1.4.3). */
export async function readContrast() {
  const { violations, incomplete, passes } = await window.axe.run(document, {
    runOnly: ["color-contrast"],
    resultTypes: ["violations", "incomplete", "passes"],
  });
  const nodes = (results) => results.flatMap((result) => result.nodes);
  // Text the very colour of what is behind it axe leaves undecided, as if it were hidden on purpose.
  const unseen = (node) => node.any[0]?.data?.messageKey === "equalRatio";
  const faults = [...nodes(violations), ...nodes(incomplete).filter(unseen)];
  return {
    read: faults.length + nodes(passes).length,
    // Text over a picture, or lying under something: axe cannot say, so nobody has checked it.
    undecided: nodes(incomplete).filter((node) => !unseen(node)).length,
    found: faults.map((node) => {
      const el = document.querySelector(node.target[0]);
      const { fgColor, bgColor, contrastRatio, expectedContrastRatio } = node.any[0].data;
      return {
        fault: `${fgColor} on ${bgColor}`,
        detail: `${contrastRatio} to 1, needs ${String(expectedContrastRatio).split(":")[0]}`,
        name: (el?.innerText || el?.value || el?.getAttribute("placeholder") || "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 60),
        shared: window.__sharedPlace(el),
        made: window.__madeAs(el),
      };
    }),
  };
}
