// What the frame measures in the browser once a drawing has settled: the measured standards
// (docs/stages/88-component-workbench.md, Standards), reported to the shell beside the frame.
// - sideways: the page scrolls sideways at this width.
// - small-target: something to tap or click is under 44 by 44 pixels, at a touch width (< 1024).
// - contrast: words that don't stand out from what is behind them (WCAG 2: 4.5, or 3 for large
//   words), disabled controls aside.
// - console: the part wrote an error to the console.
export interface Check {
  kind: "sideways" | "small-target" | "contrast" | "console";
  message: string;
  /** Where, as selectors from the frame's root, for the shell to outline. */
  selectors: string[];
}

const consoleErrors: string[] = [];
const originalError = console.error.bind(console);
console.error = (...args: unknown[]) => {
  const text = args.map((a) => (a instanceof Error ? a.message : String(a))).join(" ");
  // React's own noise about keys in a scenario's lists is the scenario's, not the part's.
  if (!/Each child in a list should have a unique "key"/.test(text))
    consoleErrors.push(text.slice(0, 300));
  originalError(...args);
};

const INTERACTIVE =
  'button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [role="checkbox"], [role="switch"], [role="radio"], [role="tab"], [role="menuitem"], [role="option"], [role="combobox"], [role="slider"], [tabindex]:not([tabindex="-1"])';

/** A selector for an element, from the document's body down: tags with nth-of-type. */
export function selectorOf(element: Element): string {
  const parts: string[] = [];
  let node: Element | null = element;
  while (node && node !== node.ownerDocument.body && node.parentElement) {
    const parent: Element = node.parentElement;
    const tag = node.tagName.toLowerCase();
    const same = [...parent.children].filter((c) => c.tagName === node?.tagName);
    parts.unshift(same.length > 1 ? `${tag}:nth-of-type(${same.indexOf(node) + 1})` : tag);
    node = parent;
  }
  return `body > ${parts.join(" > ")}`;
}

function visible(element: Element): boolean {
  const rect = element.getBoundingClientRect();
  if (rect.width === 0 || rect.height === 0) return false;
  const style = getComputedStyle(element);
  return style.visibility !== "hidden" && style.display !== "none" && Number(style.opacity) > 0;
}

// Any CSS colour (oklch, color-mix, rgb…) as sRGB bytes, by painting it.
const paint = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
function rgba(colour: string): [number, number, number, number] {
  if (!paint) return [0, 0, 0, 1];
  paint.clearRect(0, 0, 1, 1);
  paint.fillStyle = "#000";
  paint.fillStyle = colour;
  paint.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = paint.getImageData(0, 0, 1, 1).data;
  return [r ?? 0, g ?? 0, b ?? 0, (a ?? 255) / 255];
}

function over(top: [number, number, number, number], under: [number, number, number]) {
  const a = top[3];
  return [0, 1, 2].map((i) => (top[i] ?? 0) * a + (under[i] ?? 0) * (1 - a)) as [
    number,
    number,
    number,
  ];
}

function luminance([r, g, b]: [number, number, number]) {
  const c = (v: number) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * c(r) + 0.7152 * c(g) + 0.0722 * c(b);
}

/** What is painted behind an element: its own and its ancestors' backgrounds, stacked. */
function backdrop(element: Element): [number, number, number] | null {
  const layers: [number, number, number, number][] = [];
  let node: Element | null = element;
  while (node) {
    const style = getComputedStyle(node);
    if (style.backgroundImage !== "none") return null; // a picture or gradient: can't tell
    const colour = rgba(style.backgroundColor);
    if (colour[3] > 0) layers.push(colour);
    if (colour[3] >= 1) break;
    node = node.parentElement;
  }
  let result: [number, number, number] = [255, 255, 255];
  for (const layer of layers.reverse()) result = over(layer, result);
  return result;
}

function lowContrast(): Element[] {
  const found: Element[] = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const seen = new Set<Element>();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const element = node.parentElement;
    if (!element || seen.has(element) || !node.textContent?.trim()) continue;
    seen.add(element);
    if (!visible(element) || element.closest("[data-workbench]")) continue;
    if (element.closest(":disabled, [aria-disabled='true'], [data-disabled]")) continue;
    const style = getComputedStyle(element);
    const back = backdrop(element);
    if (!back) continue;
    const opacity = Number(style.opacity);
    const fore = over(rgba(style.color), back);
    const shown = opacity < 1 ? over([...fore, opacity], back) : fore;
    const [hi, lo] = [luminance(shown), luminance(back)].sort((a, b) => b - a) as [number, number];
    const ratio = (hi + 0.05) / (lo + 0.05);
    const size = Number.parseFloat(style.fontSize);
    const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
    if (ratio < (large ? 3 : 4.5)) found.push(element);
  }
  return found;
}

export function measure(): Check[] {
  const checks: Check[] = [];
  const doc = document.documentElement;
  if (doc.scrollWidth > window.innerWidth + 1)
    checks.push({
      kind: "sideways",
      message: `Scrolls sideways: ${doc.scrollWidth}px wide in a ${window.innerWidth}px frame`,
      selectors: [],
    });
  if (window.innerWidth < 1024) {
    const small = [...document.querySelectorAll(INTERACTIVE)].filter((element) => {
      if (!visible(element)) return false;
      // A control drawn inside a larger label or row is tapped through it.
      const target = element.closest("label") ?? element;
      const rect = target.getBoundingClientRect();
      return rect.height < 43.5 || rect.width < 43.5;
    });
    if (small.length)
      checks.push({
        kind: "small-target",
        message: `${small.length} tap target${small.length === 1 ? "" : "s"} under 44×44px`,
        selectors: small.slice(0, 30).map(selectorOf),
      });
  }
  const faint = lowContrast();
  if (faint.length)
    checks.push({
      kind: "contrast",
      message: `${faint.length} piece${faint.length === 1 ? "" : "s"} of text under WCAG contrast (4.5, or 3 when large)`,
      selectors: faint.slice(0, 30).map(selectorOf),
    });
  if (consoleErrors.length)
    checks.push({
      kind: "console",
      message: `${consoleErrors.length} console error${consoleErrors.length === 1 ? "" : "s"}: ${consoleErrors[0]}`,
      selectors: [],
    });
  return checks;
}
