import { readFileSync } from "node:fs";
// The generator's rules, one test each (vitest, globals): a design layer built by hand, the code
// it gives, and the faults it refuses with.

import { t as proofWords } from "../../../apps/screens/gen-proof/words.ts";
import { framesToCheck, PAGE_MAX, SPARSE, shellCommands, weighted } from "../frames.mjs";
import { brandsModule } from "../native-brands.mjs";
import { compare, expected, isField, propsOf } from "../structure.mjs";
import { besideBlock, blockImport } from "./blocks.mjs";
import {
  classifyText,
  DATA,
  headingLevel,
  merge,
  pinned,
  sampleDay,
  semanticsOf,
  valuesIn,
} from "./core.mjs";
import { fixtureModule, generate, generateFrom, pinnable, screenFrames } from "./generate.mjs";
import { linkOf } from "./links.mjs";
import { namedControl, openTagEnd } from "./print.mjs";
import { children, node, openDocument, readDocument } from "./read.mjs";
import { importsOf, parseSpec, regionsIn, specLine, splice } from "./regions.mjs";
import { fill, holes, parseTemplate, placements } from "./template.mjs";
import { corner, nativeFont, webFont } from "./tokens.mjs";

const THEME = "C:theme";
const BASE = "C:base";
const RADIUS = "C:radius";
const variables = [
  ["V:bg", "background", THEME, "#ffffff"],
  ["V:fg", "foreground", THEME, "#0a0a0a"],
  ["V:muted", "muted", THEME, "#f5f5f5"],
  ["V:muted50", "muted-50", THEME, "#f5f5f580"],
  ["V:ink", "primary-ink", THEME, "#123456"],
  ["V:nbg", "native/background", THEME, "#ffffff"],
  ["V:s2", "space/2", BASE, 8],
  ["V:s3", "space/3", BASE, 12],
  ["V:s4", "space/4", BASE, 16],
  ["V:c8", "corner/8", BASE, 8],
  ["V:rmd", "radius-md", RADIUS, 8],
  ["V:t14", "text/14", BASE, 14],
  ["V:l20", "leading/20", BASE, 20],
];
const ROLES = new Set(["background", "foreground", "muted", "border"]);
const NATIVE = new Set(["background", "text", "surface"]);

const fixed = { sizing_h: "fixed", sizing_v: "fixed" };
const solid = (r = 1, g = 1, b = 1) => [{ type: "solid", color: { r, g, b, a: 1 }, visible: true }];
const STYLE = {
  font_family: "Inter",
  font_style: "Regular",
  font_size: 14,
  line_height: { unit: "pixels", value: 20 },
  letter_spacing: { unit: "percent", value: 0 },
  case: "original",
  variations: { wght: 400 },
};

/** A document from layers given as {id, parent, …}; the page is 1. */
function documentOf(
  layers,
  {
    pageName = "Screens",
    connect = [],
    designOnly = [],
    styles = [],
    file = "design/test.figcraft",
  } = {},
) {
  const nodes = { 1: { id: 1, type: "page", name: pageName, children: [] } };
  for (const l of layers) {
    nodes[l.id] = { children: [], ...l };
    const parent = nodes[l.parent ?? 1];
    parent.children = [...(parent.children ?? []), l.id];
  }
  const json = {
    pages: [1],
    nodes,
    styles,
    variables: {
      collections: [
        { id: THEME, name: "Theme" },
        { id: BASE, name: "Base" },
        { id: RADIUS, name: "Radius" },
      ],
      variables: variables.map(([id, name, collection, value]) => ({
        id,
        name,
        collection,
        values: { m: { type: "value", value } },
      })),
    },
  };
  const doc = openDocument(json, file);
  const links = new Map(connect.map((l) => [l.component, l]));
  links.regions = new Map();
  links.designOnly = new Set(designOnly);
  return { doc, links };
}

function gen(layers, rootId, spec = {}, opts = {}) {
  const { doc, links } = documentOf(layers, opts);
  const root = doc.resolved.get(rootId) ?? Object.assign({}, doc.nodes[rootId]);
  return generateFrom(
    doc,
    root,
    { file: doc.file, id: String(rootId), words: "#/words", ...spec },
    { connect: links, format: false, webRoles: ROLES, nativeRoles: NATIVE },
  );
}

/** As gen, with the generator's own options (the theme's shadows). */
function genWith(layers, rootId, spec, options) {
  const { doc, links } = documentOf(layers);
  const root = doc.resolved.get(rootId) ?? Object.assign({}, doc.nodes[rootId]);
  return generateFrom(
    doc,
    root,
    { file: doc.file, id: String(rootId), words: "#/words", ...spec },
    { connect: links, format: false, webRoles: ROLES, nativeRoles: NATIVE, ...options },
  );
}

const frame = (id, parent, extra = {}) => ({
  id,
  parent,
  type: "frame",
  name: `f${id}`,
  width: 200,
  height: 40,
  ...extra,
});
const text = (id, parent, name, characters, extra = {}) => ({
  id,
  parent,
  type: "text",
  name,
  characters,
  style: STYLE,
  fills: solid(0, 0, 0),
  bound: { fill: "V:fg" },
  child_layout: { sizing_h: "hug", sizing_v: "hug" },
  ...extra,
});
const row = (extra = {}) => ({
  mode: "horizontal",
  gap: 16,
  cross_gap: 0,
  padding: [8, 16, 8, 16],
  main_align: "min",
  cross_align: "center",
  ...extra,
});

describe("a layer whose proportions are locked", () => {
  const layers = [
    frame(2, 1, {
      layout: row({ mode: "vertical", gap: 8, padding: [0, 0, 0, 0], cross_align: "min" }),
      bound: { gap: "V:s2" },
    }),
    // A photo held to 3:4, drawn 120 by 160, as wide as its column.
    frame(3, 2, {
      child_layout: { sizing_h: "fill", sizing_v: "fixed" },
      width: 120,
      height: 160,
      constrain_proportions: true,
    }),
  ];
  it("keeps its ratio on the web: its height follows its width", () => {
    const r = gen(layers, 2);
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('className="shrink-0 self-stretch aspect-[3/4]"');
    expect(r.code).not.toMatch(/h-40/);
  });
  it("keeps its ratio on a phone", () => {
    const r = gen(layers, 2, { native: true });
    expect(r.faults).toEqual([]);
    expect(r.code).toMatch(/aspectRatio: 3 \/ 4/);
    expect(r.code).not.toMatch(/height: 160/);
  });
});

describe("auto layout", () => {
  it("is flex with gap, padding and alignment from the bound steps", () => {
    const r = gen(
      [
        frame(2, 1, {
          layout: row({ main_align: "spaceBetween" }),
          bound: { paddingHorizontal: "V:s4", paddingVertical: "V:s2" },
        }),
        frame(3, 2, { child_layout: fixed }),
      ],
      2,
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('className="flex px-4 py-2 justify-between items-center"');
  });
  it("sizes children: fill, hug, fixed, min and max", () => {
    const r = gen(
      [
        frame(2, 1, {
          layout: row({ mode: "vertical", gap: 8, padding: [0, 0, 0, 0], cross_align: "min" }),
          bound: { gap: "V:s2" },
        }),
        frame(3, 2, { child_layout: { sizing_h: "fill", sizing_v: "hug", min_w: 24 } }),
        frame(4, 2, { child_layout: { sizing_h: "fixed", sizing_v: "fill" }, width: 152 }),
      ],
      2,
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('className="flex flex-col gap-2 items-start"');
    expect(r.code).toContain('className="self-stretch min-w-6"');
    expect(r.code).toContain('className="min-h-0 flex-1 w-38"');
  });
  it("keeps the floor of a part that hugs its height (a row a finger presses)", () => {
    const r = gen(
      [
        frame(2, 1, {
          type: "component",
          name: "Row",
          layout: row({ padding: [0, 0, 0, 0] }),
          child_layout: { sizing_h: "fixed", sizing_v: "hug", min_h: 44 },
        }),
        frame(3, 2, { child_layout: fixed }),
      ],
      2,
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("min-h-11");
  });
  it("keeps the floor of a part that hugs its width (a tab a finger presses)", () => {
    const r = gen(
      [
        frame(2, 1, {
          type: "component",
          name: "Tab",
          layout: row({ padding: [0, 0, 0, 0] }),
          child_layout: { sizing_h: "hug", sizing_v: "fixed", min_w: 44 },
        }),
        frame(3, 2, { child_layout: fixed }),
      ],
      2,
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("w-fit min-w-11");
  });
  it("refuses a layer placed by position, and a frame without auto layout", () => {
    const r = gen(
      [
        frame(2, 1, { layout: row() }),
        frame(3, 2, { child_layout: { absolute: true } }),
        frame(4, 2, {}),
        frame(5, 4, { transform: [1, 0, 0, 1, 10, 10] }),
        frame(6, 4, {}),
      ],
      2,
    );
    expect(r.faults.map((f) => f.kind).sort()).toEqual(["absolute-position", "not-auto-layout"]);
    expect(r.faults.find((f) => f.kind === "absolute-position").path).toBe("Screens / f2 / f3");
  });
  it("takes a frame with no auto layout around one layer at its corner as its holder", () => {
    const r = gen([frame(2, 1, {}), frame(3, 2, { layout: row(), child_layout: fixed })], 2);
    expect(r.faults).toEqual([]);
    expect(r.code).toMatch(/<div className="flex flex-col">\s*<div className="flex/);
  });
  it("refuses a drawing part, to be written by hand", () => {
    const r = gen(
      [{ id: 2, parent: 1, type: "component", name: "BarChart", width: 10, height: 10 }],
      2,
    );
    expect(r.code).toBeNull();
    expect(r.faults[0].kind).toBe("drawing");
    // Every chart part is one, whatever its layers: its marks sit on a scale its code works out.
    for (const name of ["MeasureRow", "HeatCell", "Tick", "LegendKey"]) {
      const part = gen([{ id: 2, parent: 1, type: "component", name, width: 10, height: 10 }], 2);
      expect(part.faults.map((f) => f.kind)).toEqual(["drawing"]);
    }
  });
});

describe("variables", () => {
  it("are the theme's classes: a role, a role at an opacity, a radius", () => {
    const r = gen(
      [
        frame(2, 1, {
          layout: row(),
          fills: solid(),
          bound: { fill: "V:muted50", cornerRadius: "V:rmd" },
          corners: { radii: [8, 8, 8, 8] },
        }),
      ],
      2,
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("bg-muted/50 rounded-md");
  });
  it("take a raw value only when it is a step of the scale", () => {
    const ok = gen([frame(2, 1, { layout: row({ gap: 12, padding: [0, 0, 0, 0] }) })], 2);
    expect(ok.code).toContain("gap-3");
    const bad = gen([frame(2, 1, { layout: row({ gap: 13, padding: [0, 0, 0, 0] }) })], 2);
    expect(bad.faults).toMatchObject([
      {
        kind: "raw-value",
        message: "gap: raw spacing 13 matches no Base space step",
        path: "Screens / f2",
      },
    ]);
  });
  it("refuse a raw colour and a role the code's theme lacks", () => {
    const r = gen(
      [
        frame(2, 1, { layout: row(), fills: solid(1, 0, 0) }),
        frame(3, 2, { fills: solid(), bound: { fill: "V:ink" }, child_layout: fixed }),
      ],
      2,
    );
    expect(r.faults.map((f) => [f.kind, f.message])).toEqual([
      ["raw-value", "fill: raw colour #ff0000: bind a Theme role"],
      ["missing-role", 'fill: Theme role "primary-ink" has no colour in packages/ui (globals.css)'],
    ]);
  });
});

describe("text", () => {
  it("named by its word key is t(key)", () => {
    const r = gen(
      [frame(2, 1, { layout: row() }), text(3, 2, "trade.queue.title", "Work orders")],
      2,
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('{t("trade.queue.title")}');
    expect(r.code).toContain('import { t } from "#/words";');
    expect(r.code).toContain('className="shrink-0 text-sm text-foreground"');
  });
  it("not named by a key is refused, with its path", () => {
    const r = gen([frame(2, 1, { layout: row() }), text(3, 2, "title", "Work orders")], 2);
    expect(r.faults).toMatchObject([{ kind: "text-not-key", path: "Screens / f2 / title" }]);
  });
  it("with --literal is written as it is, marked TODO-words", () => {
    const r = gen([frame(2, 1, { layout: row() }), text(3, 2, "title", "Work orders")], 2, {
      literal: true,
    });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('{"Work orders" /* TODO-words */}');
  });
  it("draws a weekday named whole as long, Monday and Friday too", () => {
    const r = gen(
      [frame(2, 1, { layout: row() }), text(3, 2, "{weekStart}", "Monday 7 December")],
      2,
    );
    expect(r.code).toContain(
      'formatDay(weekStart, { weekday: "long", month: "long", year: false })',
    );
  });
  it("money, dates and times in sample text go through the display helpers", () => {
    const r = gen(
      [
        frame(2, 1, { layout: row() }),
        text(3, 2, "{total}", "$1,240.00"),
        text(4, 2, "due", "Mon 7 Dec"),
        text(5, 2, "at", "9:30 am"),
        text(6, 2, "dot", "·"),
      ],
      2,
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("{formatMinor(total, currency)}");
    // Drawn as the sample is: its weekday, no year.
    expect(r.code).toContain('{formatDay(due, { weekday: "short", year: false })}');
    // A moment's clock in the zone the screen is given, never the device's.
    expect(r.code).toContain("{formatClock(at, timeZone)}");
    expect(r.code).toContain("timeZone: string | null;");
    expect(r.code).toContain(">·</span>");
    expect(r.code).toContain(
      'import { formatClock, formatDay, formatMinor } from "@composable-os/client";',
    );
  });
  it("with one key showing two texts is refused", () => {
    const r = gen(
      [
        frame(2, 1, { layout: row() }),
        text(3, 2, "trade.queue.title", "Work orders"),
        text(4, 2, "trade.queue.title", "Jobs"),
      ],
      2,
    );
    expect(r.faults).toMatchObject([
      { kind: "word-mismatch", path: "Screens / f2 / trade.queue.title" },
    ]);
  });
  it("in a row that wraps may wrap", () => {
    const r = gen(
      [
        frame(2, 1, { layout: row({ wrap: true }) }),
        text(3, 2, "trade.queue.title", "Work orders"),
      ],
      2,
    );
    expect(r.code).toContain('className="shrink-0 max-w-full text-sm text-foreground"');
  });
  it("classifies words, data and marks", () => {
    expect(classifyText("shop.orders.markSent", "Mark sent").kind).toBe("key");
    expect(classifyText("{name}", "Jack").kind).toBe("data");
    expect(classifyText("label", "–").kind).toBe("mark");
    expect(classifyText("label", "Mark sent").kind).toBe("words");
  });
});

describe("a heading in the brand's face", () => {
  it("takes font-heading for its face, weight and case, not the base's classes", () => {
    const brand = { family: true, weight: true, upper: true, size: false };
    const { classes } = webFont(
      { variables: new Map() },
      { family: "Inter", size: 20, weight: 600, upper: true, brand },
    );
    expect(classes).toContain("font-heading");
    expect(classes).not.toContain("font-semibold");
    expect(classes).not.toContain("uppercase");
  });
  it("on the phone, takes a line height that grows with the brand's section size (Impact 20 draws 24)", () => {
    const brand = { family: true, weight: true, upper: true, size: true };
    const { style } = nativeFont({}, { family: "Inter", size: 16, leading: 0, brand });
    expect(style.fontSize).toBe("theme.font.sectionHead");
    expect(style.lineHeight).toBe("Math.round(theme.font.sectionHead * 1.21)");
    const plain = nativeFont({}, { family: "Inter", size: 16, leading: 0, brand: {} }).style;
    expect(plain.lineHeight).toBe("19");
  });
});

describe("instances", () => {
  const badge = {
    component: "Badge",
    importPath: "@composable-os/ui/components/badge",
    name: "Badge",
    template: "<Badge variant={variant}>{label}</Badge>",
    values: { variant: { quiet: "secondary" } },
  };
  const layers = [
    frame(2, 1, { layout: row() }),
    { id: 10, parent: 1, type: "componentSet", name: "Badge" },
    {
      id: 11,
      parent: 10,
      type: "component",
      name: "variant=quiet",
      props: { label: { type: "text", default: "Badge" } },
    },
    text(12, 11, "label", "Badge", { prop_refs: { characters: "label" } }),
    {
      id: 3,
      parent: 2,
      kind: { type: "instance", component: 11, props: { label: "Waiting" } },
      source: 11,
      name: "Badge",
    },
    {
      id: 4,
      parent: 3,
      mirror: true,
      source: 12,
      name: "trade.queue.waiting",
      overrides: ["name"],
    },
  ];
  it("are our part, imported through its code link, values mapped", () => {
    const r = gen(layers, 2, {}, { connect: [badge] });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('<Badge variant="secondary">{t("trade.queue.waiting")}</Badge>');
    expect(r.code).toContain('import { Badge } from "@composable-os/ui/components/badge";');
  });
  it("show the text a layer inside them was given", () => {
    const own = [
      ...layers.slice(0, 5),
      {
        id: 4,
        parent: 3,
        mirror: true,
        source: 12,
        name: "label",
        overrides: ["characters"],
        kind: { type: "text", characters: "Waiting" },
      },
    ];
    const { doc } = documentOf(own);
    expect(node(doc, 4).characters).toBe("Waiting");
    expect(node(doc, 4).prop_refs).toEqual({ characters: "label" });
  });
  it("linked to a call (a toast) are a note of the call, for the action that raises it", () => {
    const call = {
      component: "Badge",
      name: "toast",
      raw: true,
      template: 'toast.{variant}("{label}")',
      values: { variant: { quiet: "message" } },
    };
    const r = gen(layers, 2, {}, { connect: [call] });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain(
      '{/* On the action that raises it: toast.message(t("trade.queue.waiting")) */}',
    );
    expect(r.code).not.toContain("import { toast }");
  });
  it("with no link are refused, never inlined", () => {
    const r = gen(layers, 2);
    expect(r.faults).toMatchObject([
      { kind: "unlinked-instance", message: '"Badge" has no code link' },
    ]);
    expect(r.code).not.toContain("Waiting");
  });
  it("of a part only the design draws (parts-checks.json, designOnly) are left out", () => {
    const r = gen(layers, 2, {}, { designOnly: ["Badge"] });
    expect(r.faults).toEqual([]);
    expect(r.code).not.toContain("Waiting");
  });
  it("leave what the link leaves to the code as typed props", () => {
    const button = {
      component: "Badge",
      importPath: "./native-base/button.tsx",
      name: "Button",
      template: "<Button label={label} onPress={…} />",
    };
    const r = gen(layers, 2, {}, { connect: [button] });
    expect(r.code).toContain("onPress={badgeOnPress}");
    expect(r.code).toContain('badgeOnPress?: ComponentProps<typeof Button>["onPress"];');
  });
});

describe("variants", () => {
  const layers = [
    { id: 2, parent: 1, type: "componentSet", name: "Chip" },
    {
      id: 3,
      parent: 2,
      type: "component",
      name: "breakpoint=desktop, state=default",
      layout: row(),
      fills: solid(),
      bound: { fill: "V:bg" },
      props: { hasNote: { type: "boolean", default: false } },
    },
    {
      id: 4,
      parent: 2,
      type: "component",
      name: "breakpoint=desktop, state=hover",
      layout: row(),
      fills: solid(),
      bound: { fill: "V:muted" },
    },
    {
      id: 5,
      parent: 2,
      type: "component",
      name: "breakpoint=desktop, state=open",
      layout: row(),
      fills: solid(),
      bound: { fill: "V:muted" },
    },
    {
      id: 6,
      parent: 2,
      type: "component",
      name: "breakpoint=phone, state=default",
      layout: row({ mode: "vertical" }),
      fills: solid(),
      bound: { fill: "V:bg" },
    },
    {
      id: 7,
      parent: 2,
      type: "component",
      name: "breakpoint=phone, state=open",
      layout: row({ mode: "vertical" }),
      fills: solid(),
      bound: { fill: "V:muted" },
    },
    frame(8, 3, {
      name: "note",
      visible: false,
      prop_refs: { visible: "hasNote" },
      child_layout: fixed,
    }),
  ];
  it("become props and classes: state a prop, breakpoint phone: and desk:, hover hover:", () => {
    const r = gen(layers, 2);
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('state?: "default" | "open";');
    expect(r.code).toContain("phone:flex-col");
    expect(r.code).toContain("data-breakpoint={breakpoint}");
    expect(r.code).not.toContain("null");
    // Hover is drawn at the desktop width only, so it is desk:hover:.
    expect(r.code).toContain('state === "default" && "bg-background desk:hover:bg-muted"');
    expect(r.code).toContain('state === "open" && "bg-muted"');
    expect(r.code).toMatch(/hasNote && \(?<div className="[^"]*phone:hidden/);
  });
});

describe("a variant the code draws no differently", () => {
  it("is told to the part's own element, so the prop is read", () => {
    const variant = (id, name) => ({
      id,
      parent: 2,
      type: "component",
      name,
      layout: row(),
      fills: solid(),
      bound: { fill: "V:bg" },
    });
    const r = gen(
      [
        { id: 2, parent: 1, type: "componentSet", name: "Head" },
        variant(3, "avatar=round"),
        variant(4, "avatar=square"),
      ],
      2,
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('avatar?: "round" | "square";');
    expect(r.code).toContain("data-avatar={avatar}");
  });
});

describe("a true/false property", () => {
  it("is a boolean prop, tested as it is, when the part's link maps it to true and false", () => {
    const r = gen(
      [
        { id: 2, parent: 1, type: "componentSet", name: "DayHead" },
        {
          id: 3,
          parent: 2,
          type: "component",
          name: "today=false",
          layout: row(),
          fills: solid(),
          bound: { fill: "V:bg" },
        },
        {
          id: 4,
          parent: 2,
          type: "component",
          name: "today=true",
          layout: row(),
          fills: solid(),
          bound: { fill: "V:muted" },
        },
      ],
      2,
      {},
      {
        connect: [
          {
            component: "DayHead",
            importPath: "@composable-os/ui/components/schedule",
            name: "DayHead",
            template: "<DayHead today={today} />",
            values: { today: { true: true, false: false } },
          },
        ],
      },
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("today?: boolean;");
    expect(r.code).toContain("{ today = false, className, ...props }");
    expect(r.code).toContain('!today && "bg-background"');
    expect(r.code).toContain('today && "bg-muted"');
  });
});

describe("the phone", () => {
  it("is React Native views styled from native-base's theme", () => {
    const r = gen(
      [
        frame(2, 1, {
          layout: row({ padding: [16, 16, 16, 16] }),
          fills: solid(),
          bound: { fill: "V:nbg" },
        }),
        text(3, 2, "trade.app.title", "Today"),
      ],
      2,
      {},
      { pageName: "Native · Screens" },
    );
    expect(r.faults).toEqual([]);
    expect(r.platform).toBe("native");
    expect(r.code).toContain("<View style={styles.root}>");
    expect(r.code).toContain(
      'root: { flexDirection: "row", gap: theme.space.md, padding: theme.space.md, alignItems: "center", backgroundColor: theme.color.background }',
    );
    expect(r.code).toContain("fontSize: 14");
  });
});

describe("regions", () => {
  const spec = { file: "design/library.figcraft", id: "13327", name: "WorkRow" };
  it("are marked with what regenerates them", () => {
    expect(specLine(spec)).toBe(
      "// @generated by design/tools/gen.mjs: design/library.figcraft#13327 --name WorkRow",
    );
    const text = `import x from "y";\n${specLine(spec)}\nconst a = 1;\n// @end generated\nconst handWritten = 2;\n`;
    const [r] = regionsIn(text);
    expect(r.spec).toMatchObject(spec);
    expect(r.body).toBe("const a = 1;");
  });
  it("are replaced in place, leaving hand code alone", () => {
    const before = `${specLine(spec)}\nold\n// @end generated\nconst hand = 1;\n`;
    const after = splice(before, spec, `${specLine(spec)}\nnew\n// @end generated\n`);
    expect(after).toBe(`${specLine(spec)}\nnew\n// @end generated\nconst hand = 1;\n`);
    expect(splice("const hand = 1;\n", spec, "R\n")).toBe("R\n\nconst hand = 1;\n");
  });
  it("go under the file's last region when the file holds a family of parts", () => {
    const first = `${specLine(spec)}\nfirst\n// @end generated\n`;
    const other = { file: "design/library.figcraft", id: "13521", name: "QueueGroup" };
    const second = `${specLine(other)}\nsecond\n// @end generated\n`;
    expect(splice(`${first}const hand = 1;\n`, other, second)).toBe(
      `${first.trimEnd()}\n\n${second.trimEnd()}\nconst hand = 1;\n`,
    );
  });
  it("leave out an import a region above them in the file makes", () => {
    const above = importsOf(
      'import { cn } from "@composable-os/ui/lib/utils";\nimport type {\n  ComponentProps,\n  ReactNode,\n} from "react";\n',
    );
    expect([...above.get("react")]).toEqual(["ComponentProps", "ReactNode"]);
    const layers = [
      frame(2, 1, { type: "component", name: "Heading", layout: row(), props: {} }),
      frame(3, 2, { child_layout: fixed }),
    ];
    const { doc, links } = documentOf(layers);
    const options = { connect: links, format: false, webRoles: ROLES, nativeRoles: NATIVE };
    const alone = generateFrom(doc, doc.nodes[2], { file: doc.file, id: "2" }, options);
    expect(alone.code).toContain('import { cn } from "@composable-os/ui/lib/utils";');
    const under = generateFrom(
      doc,
      doc.nodes[2],
      { file: doc.file, id: "2" },
      { ...options, above },
    );
    expect(under.code).not.toContain("import");
    expect(under.code).toContain("export function Heading(");
  });
});

describe("code connect templates", () => {
  it("are filled: values, conditions and holes", () => {
    const pieces = parseTemplate(
      '<Button variant={variant}{disabled ? " disabled" : ""}>{label}</Button>',
    );
    expect(pieces.filter((p) => p.prop).map((p) => p.prop)).toEqual([
      "variant",
      "disabled",
      "label",
    ]);
    expect(
      fill('<Button variant={variant}{disabled ? " disabled" : ""}>{label}</Button>', {
        variant: { literal: "outline" },
        disabled: { bool: true },
        label: { expr: 't("a.b")' },
      }),
    ).toBe('<Button variant="outline" disabled>{t("a.b")}</Button>');
    expect(holes("<Field label=… onSave={…} />").map((h) => h.attr)).toEqual(["label", "onSave"]);
  });
  it("fill a row's words with values from the row (a set row's tick label)", () => {
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "176224",
      name: "ClassSessionView",
      page: true,
      literal: true,
    });
    expect(r.code).toMatch(/tickLabel=\{`Set \$\{setRow\.n\d?\} done`/);
  });

  it("fill the placeholders in what a condition puts in, and place them", () => {
    const t = '<BackHeader title={title}{hasLine ? " line={line}" : ""} />';
    expect(placements(parseTemplate(t))).toMatchObject({ hasLine: "cond", line: "attr" });
    expect(
      fill(t, { title: { expr: "name" }, hasLine: { bool: true }, line: { expr: "when" } }),
    ).toBe("<BackHeader title={name} line={when} />");
    expect(
      fill(t, { title: { expr: "name" }, hasLine: { bool: false }, line: { expr: "when" } }),
    ).toBe("<BackHeader title={name} />");
  });
  it("fill the placeholders inside an object a call is given, and keep other braces", () => {
    const call =
      'toast.message("{title}", { description: "{description}"{action ? ", action: undo" : ""} })';
    expect(
      fill(
        call,
        {
          title: { literal: "Added" },
          description: { literal: "Fri 11 Dec" },
          action: { bool: true },
        },
        { deep: true },
      ),
    ).toBe('toast.message("Added", { description: "Fri 11 Dec", action: undo })');
    expect(fill("<Button onClick={() => {}}>{label}</Button>", { label: { literal: "Go" } })).toBe(
      "<Button onClick={() => {}}>Go</Button>",
    );
  });

  it("fills a placeholder in a condition's words, and leaves it to the caller with no value", () => {
    const t = '<BackHeader title={title}{hasLine ? " line={line}" : ""} />';
    const on = { title: { literal: "My code" }, hasLine: { bool: true } };
    expect(fill(t, { ...on, line: { expr: "line" } })).toBe(
      '<BackHeader title="My code" line={line} />',
    );
    expect(fill(t, { ...on, line: { literal: "5:30 pm" } })).toBe(
      '<BackHeader title="My code" line="5:30 pm" />',
    );
    expect(fill(t, on)).toBe('<BackHeader title="My code" line=… />');
    expect(fill(t, { ...on, hasLine: { bool: false } })).toBe('<BackHeader title="My code" />');
  });
});

describe("parts and overlays", () => {
  const card = {
    component: "Card",
    importPath: "./card",
    name: "Card",
    template: "<Card hasNote={hasNote} body={body} empty={empty} />",
  };
  const cardParts = [
    { id: 20, parent: 1, type: "componentSet", name: "Card" },
    {
      id: 21,
      parent: 20,
      type: "component",
      name: "size=one",
      layout: row(),
      props: {
        hasNote: { type: "boolean", default: false },
        body: { type: "slot" },
        empty: { type: "text", default: "Nothing here yet." },
      },
    },
    frame(22, 21, {
      name: "noteWrap",
      visible: false,
      prop_refs: { visible: "hasNote" },
      layout: row(),
    }),
    frame(23, 22, { name: "body", prop_refs: { slot: "body" }, layout: row() }),
  ];
  const instance = (props, name = "Card") => [
    frame(2, 1, { layout: row() }),
    { id: 30, parent: 2, kind: { type: "instance", component: 21, props }, source: 21, name },
    { id: 31, parent: 30, mirror: true, source: 22, visible: false },
    { id: 32, parent: 31, mirror: true, source: 23, overrides: ["slot"] },
    text(33, 32, "label", "All jobs"),
  ];
  it("hold nothing to key in a slot their boolean hides", () => {
    const r = gen([...cardParts, ...instance({ hasNote: false })], 2, {}, { connect: [card] });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("<Card hasNote={false} />");
  });
  it("leave words they do not draw to the part, unless the design changed them", () => {
    expect(
      gen([...cardParts, ...instance({ empty: "No jobs" })], 2, {}, { connect: [card] }).faults,
    ).toMatchObject([{ kind: "text-not-key" }]);
    const keyed = gen(
      [...cardParts, ...instance({ empty: "No jobs" }, "trade.jobs.empty")],
      2,
      {},
      { connect: [card] },
    );
    expect(keyed.faults).toEqual([]);
    expect(keyed.code).toContain('empty={t("trade.jobs.empty")}');
  });

  it("key words with no layer by their value when it is written as its key and words", () => {
    const plain = gen(
      [...cardParts, ...instance({ empty: "trade.jobs.empty: No jobs" })],
      2,
      {},
      { connect: [card] },
    );
    expect(plain.faults).toEqual([]);
    expect(plain.code).toContain('empty={t("trade.jobs.empty")}');
    const withValues = gen(
      [...cardParts, ...instance({ empty: "trade.jobs.emptyIn: No jobs in {place}" })],
      2,
      {},
      { connect: [card] },
    );
    expect(withValues.faults).toEqual([]);
    expect(withValues.code).toContain('empty={t("trade.jobs.emptyIn", { place })}');
  });

  it("leave a slot of a part in a library part to its caller, the sample a picture of a use", () => {
    const layers = [
      ...cardParts,
      frame(2, 1, { type: "component", name: "Panel", layout: row() }),
      {
        id: 30,
        parent: 2,
        kind: { type: "instance", component: 21, props: { hasNote: true } },
        source: 21,
        name: "Card",
      },
      { id: 31, parent: 30, mirror: true, source: 22, visible: true },
      { id: 32, parent: 31, mirror: true, source: 23, overrides: ["slot"] },
      text(33, 32, "label", "Try again"),
    ];
    const r = gen(layers, 2, {}, { connect: [card], file: "design/library.figcraft" });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('cardBody?: ComponentProps<typeof Card>["body"];');
    expect(r.code).not.toContain("Try again");
    // In a product's file, the slot holds what the design draws (its words keyed).
    expect(gen(layers, 2, {}, { connect: [card] }).faults).toMatchObject([
      { kind: "text-not-key" },
    ]);
  });

  const sheet = {
    component: "Sheet",
    importPath: "@composable-os/ui/components/sheet",
    name: "Sheet",
    template: "<Sheet side={side} />",
  };
  const sheetParts = [
    { id: 40, parent: 1, type: "componentSet", name: "Sheet" },
    { id: 41, parent: 40, type: "component", name: "side=right", layout: row() },
    { id: 42, parent: 40, type: "component", name: "side=left", layout: row() },
    { id: 45, parent: 1, type: "component", name: "DialogOverlay", width: 10, height: 10 },
  ];
  it("drawn over a screen are the screen beneath and the part open", () => {
    const r = gen(
      [
        ...sheetParts,
        frame(2, 1, { width: 400, height: 800 }),
        frame(3, 2, { name: "screen", width: 400, height: 900, layout: row() }),
        {
          id: 4,
          parent: 2,
          kind: { type: "instance", component: 45, props: {} },
          source: 45,
          name: "scrim",
          transform: [1, 0, 0, 1, 0, 0],
        },
        {
          id: 5,
          parent: 2,
          kind: { type: "instance", component: 41, props: {} },
          source: 41,
          name: "Sheet",
          transform: [1, 0, 0, 1, 0, 400],
        },
      ],
      2,
      {},
      { connect: [sheet] },
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('<Sheet open onOpenChange={sheetOnOpenChange} side="right" />');
    expect(r.code).not.toContain("DialogOverlay");
  });
  it("placed by position in a layout are the part open", () => {
    const r = gen(
      [
        ...sheetParts,
        frame(2, 1, { layout: row() }),
        {
          id: 5,
          parent: 2,
          kind: { type: "instance", component: 42, props: {} },
          source: 42,
          name: "Sheet",
          child_layout: { absolute: true },
        },
      ],
      2,
      {},
      { connect: [sheet] },
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('<Sheet open onOpenChange={sheetOnOpenChange} side="left" />');
  });
  it("drawn over a frame's shell are kept with its page (--page), the part open", () => {
    const r = gen(
      [
        ...sheetParts,
        frame(2, 1, { width: 400, height: 800 }),
        frame(3, 2, { name: "shell", width: 400, height: 800, layout: row() }),
        frame(4, 3, { name: "page", prop_refs: { slot: "page" }, layout: row() }),
        text(7, 4, "trade.roster.title", "Week"),
        {
          id: 5,
          parent: 2,
          kind: { type: "instance", component: 45, props: {} },
          source: 45,
          name: "DialogOverlay",
          transform: [1, 0, 0, 1, 0, 0],
        },
        {
          id: 6,
          parent: 2,
          kind: { type: "instance", component: 41, props: {} },
          source: 41,
          name: "Sheet",
          transform: [1, 0, 0, 1, 200, 0],
        },
      ],
      2,
      { page: true },
      { connect: [sheet] },
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('t("trade.roster.title")');
    expect(r.code).toContain('<Sheet open onOpenChange={sheetOnOpenChange} side="right" />');
    expect(r.code).not.toContain("DialogOverlay");
    expect(r.code).not.toContain("shell");
  });
});

describe("an icon-only part", () => {
  const button = {
    component: "Button",
    importPath: "@composable-os/ui/components/button",
    name: "Button",
    template: "<Button size={size}>{label}</Button>",
  };
  const parts = [
    { id: 60, parent: 1, type: "componentSet", name: "Button" },
    {
      id: 61,
      parent: 60,
      type: "component",
      name: "size=icon",
      layout: row(),
      props: { label: { type: "text", default: "Button" } },
    },
    frame(2, 1, { layout: row() }),
  ];
  const inst = (name) => ({
    id: 3,
    parent: 2,
    kind: { type: "instance", component: 61, props: { label: "Next week" } },
    source: 61,
    name,
  });
  it("is named by its aria-label, keyed by the instance's layer name", () => {
    const r = gen([...parts, inst("gym.programs.week.next")], 2, {}, { connect: [button] });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain(
      '<Button aria-label={t("gym.programs.week.next")} size="icon" {...nextPress}></Button>',
    );
  });
  it("with an instance not named by a key is refused", () => {
    const r = gen([...parts, inst("Button")], 2, {}, { connect: [button] });
    expect(r.faults).toMatchObject([{ kind: "text-not-key", path: "Screens / f2 / Button" }]);
  });
});

describe("words another variant draws", () => {
  it("are not keyed where the instance's variant does not draw them", () => {
    const row2 = {
      component: "CountRow",
      importPath: "./count-row",
      name: "CountRow",
      template: "<CountRow state={state} count={count} />",
    };
    const r = gen(
      [
        { id: 70, parent: 1, type: "componentSet", name: "CountRow" },
        {
          id: 71,
          parent: 70,
          type: "component",
          name: "state=waiting",
          layout: row(),
          props: { count: { type: "text", default: "5" } },
        },
        { id: 72, parent: 70, type: "component", name: "state=counted", layout: row() },
        text(73, 72, "count", "5", { prop_refs: { characters: "count" } }),
        frame(2, 1, { layout: row() }),
        {
          id: 3,
          parent: 2,
          kind: { type: "instance", component: 71, props: { count: "30 s" } },
          source: 71,
          name: "CountRow",
        },
      ],
      2,
      {},
      { connect: [row2] },
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('<CountRow state="waiting" />');
  });
});

describe("layers placed by position", () => {
  const at = (x, y) => [1, 0, 0, 1, x, y];
  it("on a regular grid are a CSS grid", () => {
    const cell = (id, x, y) =>
      frame(id, 2, { width: 50, height: 50, transform: at(x, y), layout: row() });
    const r = gen(
      [
        frame(2, 1, { width: 108, height: 108 }),
        cell(3, 0, 0),
        cell(4, 58, 0),
        cell(5, 0, 58),
        cell(6, 58, 58),
      ],
      2,
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('className="grid grid-cols-2 gap-x-2 gap-y-2"');
  });
  it("off a grid (a day by the clock) are a drawing", () => {
    const block = (id, x, y, h) => ({
      id,
      parent: 2,
      kind: { type: "instance", component: 50, props: {} },
      source: 50,
      name: "Visit",
      width: 100,
      height: h,
      transform: at(x, y),
    });
    const r = gen(
      [
        { id: 50, parent: 1, type: "component", name: "Visit", layout: row() },
        frame(2, 1, { name: "day", width: 300, height: 300 }),
        block(3, 0, 10, 40),
        block(4, 0, 70, 90),
        block(5, 110, 20, 30),
      ],
      2,
      {},
      {
        connect: [
          { component: "Visit", importPath: "./visit", name: "Visit", template: "<Visit />" },
        ],
      },
    );
    expect(r.faults).toMatchObject([{ kind: "drawing" }]);
  });
  it("draws a layer --draw names by hand, as a place: a van's run on a phone", () => {
    const spec = {
      file: "design/apps/trade.figcraft",
      id: "64881",
      phone: "65955",
      name: "DayByPersonView",
      page: true,
      literal: true,
      draw: "run",
      out: "packs/jobs/blocks/jobs-schedule/day-view.tsx",
    };
    const r = generate(spec);
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("run: ReactNode;");
    expect(r.code).toMatch(/data-callers>\s*\{run\}\s*<\/div>/);
    expect(r.code).not.toContain("DriveSegment");
    expect(specLine(spec)).toContain("--draw run");
  });

  it("draws a layer --draw names by its id, in a part's slot too: the assign sheet's class type", () => {
    const spec = {
      file: "design/apps/gym.figcraft",
      id: "152300",
      name: "BuilderView",
      page: true,
      words: "@composable-os/pack-programs/messages",
      states: "assign=163007",
      draw: "document,panel,165498",
      out: "packs/programs/blocks/programs-builder/builder-view.tsx",
    };
    const r = generate(spec);
    expect(r.code).toContain("panelGroup: ReactNode;");
    expect(r.code).toMatch(/data-callers>\s*\{panelGroup\}\s*<\/div>/);
    expect(specLine(spec)).toContain("--draw document,panel,165498");
  });

  it("names a chooser with no label for the words it shows until chosen (the bank's filters)", () => {
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "183619",
      name: "BankView",
      page: true,
      literal: true,
      out: "packs/programs/blocks/programs-bank/bank-view.tsx",
    });
    expect(r.faults).toEqual([]);
    for (const chooser of ["allEquipment", "allBodyAreas", "allLevels"]) {
      expect(r.code).toContain(`${chooser}Select?: Partial<ComponentProps<typeof Select>>;`);
      expect(r.code).toContain(`<SelectContent>{${chooser}Options}</SelectContent>`);
    }
    expect(r.code).not.toContain("selectTriggerSelect");
  });

  it("gives each Select a person chooses with its own choices, and the chosen one's words", () => {
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "72007",
      phone: "72577",
      name: "BookVisitView",
      page: true,
      unwrap: true,
      literal: true,
      draw: "PageHeader,body",
      out: "apps/screens/waiting/jobs/book-visit.tsx",
    });
    expect(r.faults).toEqual([]);
    for (const input of ["work", "window", "length"]) {
      expect(r.code).toContain(`${input}Select?: Partial<ComponentProps<typeof Select>>;`);
      expect(r.code).toContain(`<SelectContent>{${input}Options}</SelectContent>`);
    }
    expect(r.code).toContain("{workSelect?.value === undefined");
    expect(r.code).not.toContain("selectTriggerChildren");
  });

  it("draws a part --draw names as a place: the page a sheet is opened over", () => {
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "72007",
      phone: "72577",
      name: "BookVisitView",
      page: true,
      literal: true,
      draw: "PageHeader,body",
      out: "apps/screens/waiting/jobs/book-visit.tsx",
    });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("pageHeader: ReactNode;");
    // Marked as the caller's, for the frames check's structure to leave out.
    expect(r.code).toMatch(/data-callers>\s*\{pageHeader\}\s*<\/div>/);
    expect(r.code).toContain("{body}");
    expect(r.code).not.toContain("<PageHeader");
    expect(r.code).toContain("{...bookPress}");
    // A sheet whose link leaves its open and its change to the code says its change once.
    expect(r.code).not.toMatch(/onOpenChange=\{\w+\}\s+onOpenChange=/);
  });

  it("a stepper's caption is its words", () => {
    const t = generate({
      file: "design/apps/trade.figcraft",
      id: "121035",
      name: "SetArrivedView",
      native: true,
      page: true,
      words: "./messages/en",
      out: "apps/screens/waiting/stock/transfer.tsx",
    });
    expect(t.code).toContain('caption={t("trade.transfer.arrived.of", { count: count2 })}');
  });

  it("draws words --optional names only when their data is given (My day's back at the depot)", () => {
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "88827",
      name: "MyDayView",
      native: true,
      literal: true,
      page: true,
      draw: "map",
      optional: "trade.myDay.backAbout",
    });
    expect(r.code).toMatch(/depot\?: string;/);
    // Each value the words hold is optional, and the words are drawn when every one is given.
    expect(r.code).toMatch(/time\?: string;/);
    expect(r.code).toMatch(/\{depot !== undefined && time !== undefined && \(/);
  });

  it("draws a phone control whose press --optional names only when the press is given", () => {
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "88827",
      name: "MyDayView",
      native: true,
      literal: true,
      page: true,
      draw: "map",
      optional: "startPress",
    });
    // Never a button that does nothing: no press, no button.
    expect(r.code).toMatch(/startPress\?: ComponentProps<typeof Button>\["onPress"\];/);
    expect(r.code).toMatch(/\{startPress !== undefined && \(/);
  });

  it("data named as a state takes another name: the state is its prop (My day's done count)", () => {
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "88827",
      name: "MyDayView",
      native: true,
      page: true,
      literal: true,
      draw: "map",
      states: "done=89599,pulledUp=90023",
      out: "packs/jobs/blocks/jobs-native-parts/my-day-view.tsx",
    });
    expect(r.code).toContain("done?: boolean;");
    expect(r.code).toMatch(/done2: number;/);
  });

  it("keyed words some rows show and others do not are an optional field of each row", () => {
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "66282",
      name: "ScheduleWeekView",
      page: true,
      literal: true,
      out: "packs/jobs/blocks/jobs-schedule/week-view.tsx",
    });
    // A visit's "Window ends 12 pm" (trade.schedule.chip.windowEnds) on one visit of a day.
    expect(r.code).toMatch(/note\?: NonNullable<ComponentProps<typeof VisitChip>\["note"\]>;/);
    expect(r.code).toMatch(/note=\{visitChip\.note\}/);
    expect(r.code).not.toContain('note={"Window ends');
  });

  it("inside a screen, a drawing is a place its caller fills with the part drawn by hand", () => {
    const block = (id, x, y, h) => ({
      id,
      parent: 3,
      kind: { type: "instance", component: 50, props: {} },
      source: 50,
      name: "Visit",
      width: 100,
      height: h,
      transform: at(x, y),
    });
    const r = gen(
      [
        { id: 50, parent: 1, type: "component", name: "Visit", layout: row() },
        frame(2, 1, { name: "Day", width: 300, height: 400, layout: { mode: "vertical" } }),
        frame(3, 2, { name: "day", width: 300, height: 300 }),
        block(4, 0, 10, 40),
        block(5, 0, 70, 90),
        block(6, 110, 20, 30),
        frame(7, 2, { name: "map", width: 300, height: 100 }),
        { id: 8, parent: 7, type: "rectangle", name: "tiles", width: 300, height: 100 },
      ],
      2,
      {},
      {
        connect: [
          { component: "Visit", importPath: "./visit", name: "Visit", template: "<Visit />" },
        ],
      },
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toMatch(/day: ReactNode;/);
    expect(r.code).toMatch(/map: ReactNode;/);
    expect(r.code).toMatch(/>\{day\}<\/div>/);
    expect(r.code).toMatch(/>\{map\}<\/div>/);
    expect(r.code).toContain('import type { ReactNode } from "react";');
    // Its parts are the hand part's: none is written here.
    expect(r.code).not.toContain("<Visit");
  });
});

describe("the phone's own parts", () => {
  it("are known by the native theme's roles they are painted with", () => {
    const r = gen(
      [
        {
          id: 2,
          parent: 1,
          type: "component",
          name: "AppFrame",
          layout: row(),
          fills: solid(),
          bound: { fill: "V:nbg" },
        },
      ],
      2,
    );
    expect(r.platform).toBe("native");
    expect(r.faults).toEqual([]);
  });
});

describe("what a layer's own size and lines say", () => {
  it("words on several lines of their own keep their line breaks", () => {
    const r = gen(
      [
        frame(2, 1, { layout: row() }),
        text(3, 2, "trade.paper.from", "ABN 51 824 753 556\n02 9555 0142"),
      ],
      2,
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("whitespace-pre-line");
  });
  it("an icon drawn at a size of its own says the size", () => {
    const r = gen(
      [
        { id: 60, parent: 1, type: "component", name: "icon/check", width: 24, height: 24 },
        frame(2, 1, { layout: row() }),
        {
          id: 3,
          parent: 2,
          kind: { type: "instance", component: 60, props: {} },
          source: 60,
          name: "icon",
          width: 16,
          height: 16,
          overrides: ["size"],
        },
      ],
      2,
      {},
      {
        connect: [
          {
            component: "icon/check",
            importPath: "lucide-react",
            name: "CheckIcon",
            template: "<CheckIcon />",
          },
        ],
      },
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('<CheckIcon className="size-4 shrink-0" />');
  });
});

describe("a part its file's hand code wraps", () => {
  const key = (extra = {}) => [
    {
      id: 2,
      parent: 1,
      type: "component",
      name: "Native / Key",
      width: 106,
      height: 56,
      layout: row({ padding: [0, 0, 0, 0] }),
      child_layout: { sizing_h: "fill", sizing_v: "fixed" },
      fills: solid(),
      bound: { fill: "V:nbg" },
      ...extra,
    },
    text(3, 2, "{label}", "1", { style: { ...STYLE, line_height: undefined, font_size: 24 } }),
  ];
  it("shares its file: no imports, and styles named for the part (--shared)", () => {
    const r = gen(key(), 2, { name: "KeyLook", shared: true });
    expect(r.faults).toEqual([]);
    expect(r.code).not.toContain("import ");
    expect(r.code).toContain("export function KeyLook(");
    expect(r.code).toContain("const keyLookStyles = StyleSheet.create({");
    expect(r.code).toContain("style={keyLookStyles.root}");
  });
  it("is not exported (--local)", () => {
    const r = gen(key(), 2, { name: "KeyLook", local: true });
    expect(r.code).toContain("\nfunction KeyLook(");
    expect(r.code).toContain("\ninterface KeyLookProps");
    expect(r.code).not.toContain("export ");
  });
  it("takes its press from the hand code (--press)", () => {
    const r = gen(key(), 2, { name: "KeyLook", press: "root" });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('rootPress?: Omit<PressableProps, "style" | "children">;');
    expect(r.code).toContain("<Pressable style={styles.root} {...rootPress}>");
  });
  it("takes only its handler, under the name given (--press root=onPress)", () => {
    const r = gen(key(), 2, { name: "Key", press: "root=onPress" });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('onPress?: PressableProps["onPress"];');
    expect(r.code).toContain('<Pressable style={styles.root} role="button" onPress={onPress}>');
    expect(r.code).not.toContain("rootPress");
  });
  it("keeps a fixed height, and gives a text Inter's line height when it has none", () => {
    const r = gen(key(), 2, { name: "KeyLook" });
    expect(r.code).toContain("height: 56");
    expect(r.code).toContain("fontSize: theme.font.title, lineHeight: 29");
  });
  it("lifts with one of the theme's shadows, and refuses any other", () => {
    const shadow = (radius) => [
      {
        type: "dropShadow",
        color: { r: 0, g: 0, b: 0, a: 0.16 },
        offset: [0, 4],
        radius,
        spread: 0,
        visible: true,
      },
    ];
    const opts = { nativeShadows: new Map([["notice", [0, 4, 12, 0, 0.16]]]) };
    const lifted = genWith(key({ effects: shadow(12) }), 2, { name: "KeyLook" }, opts);
    expect(lifted.faults).toEqual([]);
    expect(lifted.code).toContain("boxShadow: theme.shadow.notice");
    const other = genWith(key({ effects: shadow(30) }), 2, { name: "KeyLook" }, opts);
    expect(other.faults.map((f) => f.message).join()).toContain("none of native-base's shadows");
  });
});

describe("a slot on the phone", () => {
  it("stretches what the screen puts in it, where the design fills it across", () => {
    const r = gen(
      [
        {
          id: 2,
          parent: 1,
          type: "component",
          name: "Native / ActionBar",
          width: 390,
          height: 80,
          layout: row({ mode: "vertical", cross_align: "min" }),
          fills: solid(),
          bound: { fill: "V:nbg" },
          component_props: { actions: { type: "slot", preferred: [] } },
        },
        frame(3, 2, {
          name: "actions",
          layout: row({ mode: "vertical", cross_align: "min", padding: [0, 0, 0, 0], gap: 8 }),
          child_layout: { sizing_h: "fill", sizing_v: "hug" },
          prop_refs: { slot: "actions" },
        }),
      ],
      2,
      { name: "ActionBar" },
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("<View style={styles.actions}>{actions}</View>");
    expect(r.code).toMatch(/actions: \{[^}]*alignItems: "stretch"/);
  });
});

describe("padding an instance changes", () => {
  it("is the instance's own, not a part it holds (a Field's Textarea pads itself)", () => {
    const pad = (p) => ({ ...row(), padding: p });
    const layers = [
      { id: 50, parent: 1, type: "component", name: "Inner", layout: pad([0, 0, 0, 0]) },
      { id: 40, parent: 1, type: "component", name: "Box", layout: row() },
      {
        id: 41,
        parent: 40,
        kind: { type: "instance", component: 50, props: {} },
        source: 50,
        name: "Inner",
        layout: pad([0, 0, 0, 0]),
      },
      frame(2, 1, { layout: row() }),
      {
        id: 30,
        parent: 2,
        kind: { type: "instance", component: 40, props: {} },
        source: 40,
        name: "Box",
        layout: row(),
      },
      {
        id: 31,
        parent: 30,
        mirror: true,
        source: 41,
        overrides: ["padding"],
        layout: pad([8, 12, 8, 12]),
      },
    ];
    const link = (name) => ({
      component: name,
      importPath: `./${name.toLowerCase()}`,
      name,
      template: `<${name} />`,
    });
    const r = gen(layers, 2, {}, { connect: [link("Box"), link("Inner")] });
    expect(r.code).not.toMatch(/<Box className="[^"]*px-/);
  });
});

describe("what a part's link leaves to the caller", () => {
  const bar = (template) => ({
    component: "Masthead",
    importPath: "@composable-os/ui/components/masthead",
    name: "Masthead",
    template,
  });
  const layers = [
    frame(2, 1, { type: "component", name: "Masthead", layout: row(), props: {} }),
    frame(3, 2, { name: "search", width: 256, height: 36, child_layout: fixed }),
    text(4, 3, "label", "Search or jump to"),
  ];
  it("is a place of the layer's size, drawn when the caller gives it", () => {
    const r = gen(layers, 2, {}, { connect: [bar("<Masthead search={…} />")] });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("search?: ReactNode;");
    expect(r.code).toContain(
      '{search && (<div className="grid w-64 shrink-0 h-9">{search}</div>)}',
    );
    expect(r.code).not.toContain("Search or jump to");
  });
  it("makes words a link when it gives them somewhere to go", () => {
    const r = gen(
      [
        frame(2, 1, {
          type: "component",
          name: "Masthead",
          layout: row(),
          props: { home: { type: "text", default: "Home" } },
        }),
        text(3, 2, "home", "Home", { prop_refs: { characters: "home" } }),
      ],
      2,
      {},
      { connect: [bar("<Masthead home={home} homeHref={…} />")] },
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("homeHref: string;");
    // The link is the caller's component (the app's router link), an anchor when none is given.
    expect(r.code).toContain('link?: ElementType<ComponentProps<"a">>;');
    expect(r.code).toContain('link: Link = "a"');
    expect(r.code).toContain("<Link href={homeHref}");
    expect(r.code).toContain("{home}</Link>");
  });
  it("is refused when the design has no layer of that name", () => {
    const r = gen(layers, 2, {}, { connect: [bar("<Masthead search={…} bell={…} />")] });
    expect(r.faults).toMatchObject([{ kind: "link-incomplete" }]);
  });
});

describe("words a part's link leaves to the caller with no layer", () => {
  it("pass through to the part it holds that leaves the same attribute (OptionCard's value)", () => {
    const connect = [
      {
        component: "OptionCard",
        importPath: "@composable-os/ui/components/option-card",
        name: "OptionCard",
        template: "<OptionCard title={title} value={…} />",
      },
      {
        component: "RadioGroupItem",
        importPath: "@composable-os/ui/components/radio-group",
        name: "RadioGroupItem",
        template: '<RadioGroupItem value="…" />',
      },
    ];
    const layers = [
      { id: 40, parent: 1, type: "component", name: "RadioGroupItem", width: 16, height: 16 },
      frame(2, 1, {
        type: "component",
        name: "OptionCard",
        layout: row(),
        props: {
          title: { type: "text", default: "Dale" },
          value: { type: "text", default: "usr_dale" },
        },
      }),
      {
        id: 3,
        parent: 2,
        kind: { type: "instance", component: 40, props: {} },
        source: 40,
        name: "RadioGroupItem",
      },
      text(4, 2, "title", "Dale", { prop_refs: { characters: "title" } }),
    ];
    const r = gen(layers, 2, {}, { connect });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("value: string;");
    expect(r.code).toMatch(/<RadioGroupItem[^>]*value=\{value\}/);
    expect(r.code).not.toContain('value="…"');
  });
});

describe("a part written into a block", () => {
  const parts = [
    { id: 40, parent: 1, type: "component", name: "Field", layout: row() },
    { id: 41, parent: 1, type: "component", name: "Input", layout: row() },
    frame(2, 1, { type: "component", name: "Pair", layout: row(), props: {} }),
    {
      id: 3,
      parent: 2,
      kind: { type: "instance", component: 40, props: {} },
      source: 40,
      name: "Field",
    },
  ];
  const connect = [
    {
      component: "Field",
      importPath: "@composable-os/ui/components/field",
      name: "Field",
      template: "<Field><Input /></Field>",
    },
    {
      component: "Input",
      importPath: "@composable-os/ui/components/input",
      name: "Input",
      template: "<Input />",
    },
  ];
  it("imports the base layer's blocks beside it, as a pack's blocks do", () => {
    const r = gen(parts, 2, { out: "packs/jobs/blocks/jobs-parts/pair.tsx" }, { connect });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('import { Field } from "../ui-field/field.tsx";');
    expect(r.code).toContain('import { cn } from "../ui-utils/utils.ts";');
    expect(r.code).not.toContain("@composable-os/ui");
  });
  it("takes an element that is another part from that part's module", () => {
    const r = gen(parts, 2, { out: "packs/jobs/blocks/jobs-parts/pair.tsx" }, { connect });
    expect(r.code).toContain('import { Input } from "../ui-input/input.tsx";');
  });
  it("is refused when it needs a part the base layer does not have", () => {
    const r = gen(
      parts,
      2,
      { out: "packs/jobs/blocks/jobs-parts/pair.tsx" },
      {
        connect: [
          { ...connect[0], importPath: "@composable-os/ui/components/not-a-block" },
          connect[1],
        ],
      },
    );
    expect(r.faults).toMatchObject([{ kind: "not-in-base-layer" }]);
  });
  it("outside a block imports packages/ui", () => {
    const r = gen(parts, 2, {}, { connect });
    expect(r.code).toContain('import { Field } from "@composable-os/ui/components/field";');
    expect(r.code).toContain('import { Input } from "@composable-os/ui/components/input";');
  });
});

describe("a part its hand code presses and types in, on the web", () => {
  const cell = (id, name, fill, extra = {}) => [
    {
      id,
      parent: 2,
      type: "component",
      name,
      layout: row({ strokes_included: false }),
      fills: solid(),
      bound: { fill },
      ...extra,
    },
    text(id + 1, id, "value", "0", { prop_refs: { characters: "value" } }),
  ];
  const set = [
    { id: 2, parent: 1, type: "componentSet", name: "Cell" },
    ...cell(10, "state=rest", "V:bg"),
    ...cell(20, "state=hover", "V:muted"),
    ...cell(30, "state=editing", "V:bg", {
      strokes: solid(0, 0, 0),
      stroke: { weight: 2, align: "inside", sides: null },
      bound: { fill: "V:bg", stroke: "V:fg" },
    }),
  ];
  const r = gen(set, 2, { name: "CellLook", local: true, press: "root", edit: "value" });
  it("is a Pressable that takes its press from a prop (--press)", () => {
    expect(r.faults).toEqual([]);
    expect(r.code).toContain(
      'import { Pressable, type PressProps } from "@composable-os/ui/components/pressable";',
    );
    expect(r.code).toContain("rootPress?: PressProps;");
    expect(r.code).toContain("press={rootPress}>");
  });
  it("shows the field its hand code gives in the words' place (--edit)", () => {
    expect(r.code).toContain("valueEdit?: ReactNode;");
    expect(r.code).toContain("{valueEdit ?? value}");
  });
  it('folds hover into the resting variant, named "rest"', () => {
    expect(r.code).toContain('state?: "rest" | "editing";');
    expect(r.code).toContain('state === "rest" && "hover:bg-muted"');
  });
  it("draws an inside stroke the layout leaves out as an inset ring", () => {
    expect(r.code).toContain('state === "editing" && "inset-ring-2 inset-ring-foreground"');
    expect(r.code).not.toContain("border-2");
  });
});

describe("a part with a phone's design of its own (--phone)", () => {
  it("is one part, drawn by the window's width", () => {
    const item = (id, name, mode) => [
      {
        id,
        parent: 1,
        type: "component",
        name,
        layout: row({ mode }),
        fills: solid(),
        bound: { fill: "V:bg" },
      },
      text(id + 1, id, "{what}", "What"),
    ];
    const r = gen([...item(2, "Item", "horizontal"), ...item(5, "Item / phone", "vertical")], 2, {
      phone: "5",
    });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("export function Item(");
    expect(r.code).toContain("phone:flex-col");
  });
});

describe("a part whose phone's design is a set of its own (--phone joins two sets)", () => {
  it("is one part, each variant at both widths (ProgramLine and ProgramLine / phone, each a tone)", () => {
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "118584",
      name: "ProgramLine",
      literal: true,
      press: "root",
      phone: "118585",
      out: "packs/programs/blocks/programs-parts/program-line.tsx",
    });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("export function ProgramLine(");
    // On a phone, one block of lines; on a desk, the columns at their widths.
    expect(r.code).toContain("phone:flex-col");
    expect(r.code).toMatch(/w-95 shrink-0 phone:hidden/);
    // What only the desk draws need not be given to the phone.
    expect(r.code).toContain("types?: string;");
    expect(r.code).toMatch(/tone === "strong" &&/);
  });
});

describe("a screen drawn only at a desk's width", () => {
  const bank = {
    file: "design/apps/gym.figcraft",
    id: "183619",
    name: "BankView",
    literal: true,
    press: "ProgramLine",
    page: true,
    states: "empty=182997,open=183845",
    out: "packs/programs/blocks/programs-bank/bank-view.tsx",
  };
  it("wraps a row of controls on a phone, each control filling the row", () => {
    const r = generate(bank);
    expect(r.faults).toEqual([]);
    // The search and its filters sit in a PanelRow: its row wraps, and it and they fill the width.
    expect(r.code).toMatch(/<PanelRow\s+className="w-76 max-md:w-full max-md:\*:flex-wrap"/);
    expect(r.code).toContain('className="w-80 shrink-0 max-md:w-full h-9"');
    expect(r.code).toContain('<SelectTrigger className="w-45 shrink-0 max-md:w-full h-9"');
  });
  it("leaves a row that holds no controls as it is (a label and its value)", () => {
    const r = generate(bank);
    expect(r.code).toContain('<PanelText className="w-76 shrink-0" text={measure} />');
  });
  it("is left to the phone's frame where the screen has one", () => {
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "162329",
      name: "ProgramsView",
      literal: true,
      press: "ProgramLine,ProgramLinePhone",
      phone: "177073",
      page: true,
      states: "empty=163685,longName=163911,assistant=171586",
      out: "packs/programs/blocks/programs-builder/programs-view.tsx",
    });
    expect(r.code).not.toContain("max-md:*:flex-wrap");
    expect(r.code).not.toContain("max-md:w-full");
  });
});

describe("a keyed text before the product has its words (--literal, no --words)", () => {
  it("is written as its words, marked, and not refused", () => {
    const r = gen(
      [
        frame(2, 1, { type: "component", name: "Count", layout: row() }),
        text(3, 2, "trade.myDay.visitCount", "Visit 2 of 5"),
      ],
      2,
      { literal: true, words: undefined },
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('{"Visit 2 of 5" /* TODO-words */}');
    expect(r.code).not.toContain('t("');
  });
});

describe("a word key whose words hold values (key: words with {names})", () => {
  const layers = [
    frame(2, 1, { type: "component", name: "Count", layout: row() }),
    text(3, 2, "gym.session.setOf: Set {n} of {total}", "Set 2 of 3"),
  ];
  it("is t(key, values), each value a prop named as the words name it", () => {
    const r = gen(layers, 2);
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('t("gym.session.setOf", { n, total })');
    // A count in the words is a number, as the operation gives it.
    expect(r.code).toMatch(/\bn: number;/);
    expect(r.code).toMatch(/\btotal: number;/);
  });
  it("before the product has its words (--literal), is its words with the values in, marked", () => {
    const r = gen(layers, 2, { literal: true, words: undefined });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("{`Set ${n} of ${total}` /* TODO-words */}");
    expect(r.code).not.toContain('t("');
  });
  it("on a screen, gives each value its sample in the fixture", () => {
    const screen = [
      frame(2, 1, { width: 400, height: 800 }),
      frame(3, 2, { name: "shell", width: 400, height: 800, layout: row() }),
      frame(4, 3, { name: "page", prop_refs: { slot: "page" }, layout: row() }),
      text(5, 4, "gym.session.next: Next: {exerciseName}", "Next: Romanian deadlift"),
    ];
    const spec = {
      page: true,
      literal: true,
      words: undefined,
      name: "NextView",
      out: "x/next-view.tsx",
    };
    const r = gen(screen, 2, spec);
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("{`Next: ${exerciseName}` /* TODO-words */}");
    const fixture = fixtureModule(
      r,
      { ...spec, file: "design/test.figcraft", id: "2" },
      "x/next.ts",
    );
    expect(fixture).toMatch(/"?exerciseName"?: "Romanian deadlift"/);
  });
  it("is refused when its text is not its words with values in", () => {
    const r = gen(
      [
        frame(2, 1, { type: "component", name: "Count", layout: row() }),
        text(3, 2, "gym.session.setOf: Set {n} of {total}", "Two of three"),
      ],
      2,
    );
    expect(r.faults.map((f) => f.kind ?? f.code ?? f)).toContainEqual(
      expect.stringMatching(/word-mismatch/),
    );
  });
  it("finds the values in a sample", () => {
    expect(valuesIn("For {name}", "For Nina Kowalski")).toEqual({ name: "Nina Kowalski" });
    expect(
      valuesIn("Set {n} of {total}. Hold for {seconds} s.", "Set 2 of 3. Hold for 30 s."),
    ).toEqual({
      n: "2",
      total: "3",
      seconds: "30",
    });
    expect(valuesIn("Next: {exercise}", "Up next")).toBeNull();
  });
  it("is a field the structure check matches by its words", () => {
    expect(isField("gym.session.setOf: Set {n} of {total}")).toBe(true);
    expect(isField("gym.session.setOf: Set two")).toBe(false);
  });
});

describe("the proof's words", () => {
  it("fill each {name} from the values given, and keep one with no value", () => {
    expect(proofWords("Set {n} of {total}", { n: 2, total: 3 })).toBe("Set 2 of 3");
    expect(proofWords("For {clientName}", {})).toBe("For {clientName}");
    expect(proofWords("Set {n} of {total}")).toBe("Set {n} of {total}");
  });
});

describe("a base layer's file, from a pack's block", () => {
  it("is beside the block, where a client app and the pack's tsconfig put it", () => {
    expect(
      besideBlock("packs/jobs/blocks/jobs-native-parts/arrival.tsx", "blocks/native-base/text.tsx"),
    ).toBe("../native-base/text.tsx");
  });
  it("is found by its own path from anywhere else", () => {
    expect(besideBlock("blocks/native-base/fact.tsx", "blocks/native-base/text.tsx")).toBeNull();
    expect(besideBlock("packs/jobs/blocks/x/y.tsx", "packages/ui/src/components/a.tsx")).toBeNull();
  });
});

describe("a prop that takes a list of entries (a tab bar's tabs)", () => {
  const tab = {
    component: "Tab",
    importPath: "@composable-os/ui/components/tab-bar",
    name: "TabBar",
    entry: true,
    template: "{ key: {key}, label: {label} }",
  };
  const bar = {
    component: "TabBar",
    importPath: "@composable-os/ui/components/tab-bar",
    name: "TabBar",
    template: "<TabBar tabs={tabs} current={…} />",
  };
  const parts = [
    {
      id: 40,
      parent: 1,
      type: "component",
      name: "Tab",
      layout: row(),
      props: { label: { type: "text", default: "Tab" } },
    },
    {
      id: 50,
      parent: 1,
      type: "component",
      name: "TabBar",
      layout: row(),
      props: { tabs: { type: "slot" } },
    },
    frame(51, 50, { name: "tabs", prop_refs: { slot: "tabs" }, layout: row() }),
  ];
  const entry = (id, parent, name, label) => ({
    id,
    parent,
    kind: { type: "instance", component: 40, props: { label } },
    source: 40,
    name,
  });
  it("is an array of the entries' objects, each mapped through the entry's link", () => {
    const r = gen(
      [
        ...parts,
        frame(2, 1, { type: "component", name: "Shell", layout: row() }),
        {
          id: 3,
          parent: 2,
          kind: { type: "instance", component: 50, props: {} },
          source: 50,
          name: "TabBar",
        },
        { id: 4, parent: 3, mirror: true, source: 51, overrides: ["slot"] },
        entry(5, 4, "app.tab.myDay", "My day"),
        entry(6, 4, "app.tab.vanStock", "Van stock"),
      ],
      2,
      {},
      { connect: [tab, bar] },
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain(
      'tabs={[{ key: "myDay", label: t("app.tab.myDay") }, { key: "vanStock", label: t("app.tab.vanStock") }]}',
    );
  });
  it("an entry's words want a key: its instance is named by it", () => {
    const r = gen(
      [
        ...parts,
        frame(2, 1, { type: "component", name: "App tabs", layout: row() }),
        entry(3, 2, "Tab", "My day"),
      ],
      2,
      {},
      { connect: [tab, bar] },
    );
    expect(r.faults).toMatchObject([{ kind: "text-not-key" }]);
  });
  it("a part that holds only entries is a constant: one list for each value of its property", () => {
    const r = gen(
      [
        ...parts,
        { id: 2, parent: 1, type: "componentSet", name: "App tabs" },
        frame(10, 2, { type: "component", name: "for=crew", layout: row() }),
        entry(11, 10, "app.tab.myDay", "My day"),
        frame(20, 2, { type: "component", name: "for=store", layout: row() }),
        entry(21, 20, "app.tab.stock", "Stock"),
      ],
      2,
      { literal: true, words: undefined },
      { connect: [tab, bar] },
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("export const appTabs = {");
    expect(r.code).toContain('"crew": [{ key: "myDay", label: "My day" /* TODO-words */ }],');
    expect(r.code).toContain('"store": [{ key: "stock", label: "Stock" /* TODO-words */ }],');
    expect(r.code).toContain("} as const;");
  });
});

describe("a layer filled with a picture", () => {
  const picture = [{ type: "image", image: "abc123", scale_mode: "fill", visible: true }];
  const layers = (platformFill) => [
    frame(2, 1, {
      type: "component",
      name: "Hero",
      layout: row(),
      fills: picture,
      ...platformFill,
    }),
    text(3, 2, "title", "Handstands", { prop_refs: { characters: "title" } }),
  ];

  it("takes the picture as a prop and draws it behind what it holds", () => {
    const r = gen(layers(), 2);
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("picture?: string");
    expect(r.code).toContain("bg-cover bg-center");
    expect(r.code).toContain(
      "style={picture ? { backgroundImage: `url(${picture})` } : undefined}",
    );
    expect([...r.pictures]).toEqual([[2, "abc123"]]);
  });

  it("pressed in a native part, is the picture in a Pressable", () => {
    const r = gen(layers(), 2, { native: true, press: "root" });
    expect(r.faults).toEqual([]);
    expect(r.code).toMatch(/<Pressable \{\.\.\.rootPress\}>\s*<ImageBackground/);
    expect(r.code).toContain("source={picture}");
  });

  it("over a Theme role, keeps the role under the picture", () => {
    const r = gen(layers({ fills: [...solid(), ...picture], bound: { fill: "V:muted" } }), 2);
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("bg-muted bg-cover bg-center");
    expect([...r.pictures]).toEqual([[2, "abc123"]]);
  });

  it("is an ImageBackground in a native part", () => {
    const r = gen(layers(), 2, { native: true });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("picture?: ImageSourcePropType");
    expect(r.code).toContain("<ImageBackground");
    expect(r.code).toContain("source={picture}");
  });
});

describe("a text property only some variants draw", () => {
  it("is optional: the other variants have nowhere to show it", () => {
    const variant = (id, name, withNote) => [
      {
        id,
        parent: 2,
        type: "component",
        name,
        layout: row(),
        props: { label: { type: "text", default: "Row" }, note: { type: "text", default: "Note" } },
      },
      text(id + 1, id, "label", "Row", { prop_refs: { characters: "label" } }),
      ...(withNote
        ? [text(id + 2, id, "note", "Note", { prop_refs: { characters: "note" } })]
        : []),
    ];
    const r = gen(
      [
        { id: 2, parent: 1, type: "componentSet", name: "Line" },
        ...variant(10, "kind=plain", false),
        ...variant(20, "kind=noted", true),
      ],
      2,
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("label: string");
    expect(r.code).toContain("note?: string");
  });
});

describe("a block's import of the app's own part", () => {
  it("is refused: a client app has only packages/ui's parts", () => {
    const ctx = { platform: "web", faults: [], opts: {} };
    blockImport(ctx, "#/components/layout/page-layout", {
      id: "7",
      out: "packs/bookings/blocks/bookings-parts/page.tsx",
    });
    expect(ctx.faults.map((f) => f.kind)).toEqual(["not-in-base-layer"]);
    expect(ctx.faults[0].message).toContain("move the part there first");
  });
});

describe("a phone's part one of whose layers fills its height (an app's frame)", () => {
  const part = (fill) => [
    {
      id: 2,
      parent: 1,
      type: "component",
      name: "Native / Frame",
      width: 390,
      height: 844,
      layout: row({ mode: "vertical", cross_align: "min" }),
      child_layout: { sizing_h: "fixed", sizing_v: "fixed" },
      fills: solid(),
      bound: { fill: "V:nbg" },
    },
    frame(3, 2, {
      name: "screen",
      layout: row({ mode: "vertical" }),
      child_layout: { sizing_h: "fill", sizing_v: fill ? "fill" : "hug" },
    }),
  ];
  it("is as tall as its place, not the height it is drawn at", () => {
    const r = gen(part(true), 2, { name: "Frame" });
    expect(r.faults).toEqual([]);
    expect(r.code).toMatch(/root: \{[^}]*flex: 1/);
    expect(r.code).not.toContain("height: 844");
  });
  it("keeps a fixed height when nothing in it fills", () => {
    const r = gen(part(false), 2, { name: "Frame" });
    expect(r.code).toMatch(/root: \{[^}]*height: 844/);
  });
});

describe("what a part's layers are (headings, landmarks, roles, props, links)", () => {
  const HEADING = {
    id: "S:h3",
    name: "Heading 3",
    type: "text",
    style: { ...STYLE, font_size: 18 },
  };
  const styles = [HEADING];
  const section = (notes, extra = []) => ({
    layers: [
      frame(2, 1, {
        type: "component",
        name: "Section",
        layout: row({ mode: "vertical" }),
        props: {
          title: { type: "text", default: "Your tasks" },
          about: { type: "text", default: "Nina" },
          rows: { type: "slot" },
        },
      }),
      frame(3, 2, {
        name: "head",
        layout: row(),
        child_layout: { sizing_h: "fill", sizing_v: "hug" },
      }),
      text(4, 3, "title", "Your tasks", {
        prop_refs: { characters: "title" },
        style: { ...HEADING.style, style_id: "S:h3" },
      }),
      text(5, 3, "about", "Nina", { prop_refs: { characters: "about" } }),
      frame(6, 2, {
        name: "rows",
        layout: row({ mode: "vertical" }),
        prop_refs: { slot: "rows" },
        child_layout: { sizing_h: "fill", sizing_v: "hug" },
      }),
      ...extra,
    ],
    connect: [
      {
        component: "Section",
        importPath: "@composable-os/ui/components/section",
        name: "Section",
        template: "<Section title={title} about={about} rows={rows} />",
        ...(notes ? { notes } : {}),
      },
    ],
  });
  const make = (notes, extra, spec = {}) => {
    const { layers, connect } = section(notes, extra);
    return gen(layers, 2, spec, { connect, styles });
  };

  it("reads a heading text style's level, and the link's Semantics line", () => {
    expect(headingLevel("Heading 3")).toBe(3);
    expect(headingLevel("Body strong")).toBeNull();
    const said = semanticsOf({
      notes:
        "A section of Today.\nSemantics: root=section; title=h2 props; rows=ul; Ask AI=role:status; about=node.",
    });
    expect(Object.fromEntries(said)).toEqual({
      root: { as: "section" },
      title: { as: "h2", props: true },
      rows: { as: "ul" },
      askAI: { role: "status" },
      about: { node: true },
    });
    expect(semanticsOf({ notes: "No such line." }).size).toBe(0);
  });

  it("words in a heading text style are a heading of that level", () => {
    const r = make(null);
    expect(r.faults).toEqual([]);
    expect(r.code).toMatch(/<h3 className="[^"]*">\{title\}<\/h3>/);
    expect(r.code).toMatch(/<span className="[^"]*">\{about\}<\/span>/);
  });

  it("the link's Semantics give a heading another level, or a level the caller chooses", () => {
    const fixedLevel = make("Semantics: title=h2");
    expect(fixedLevel.code).toMatch(/<h2 className="[^"]*">\{title\}<\/h2>/);
    const chosen = make("Semantics: title=heading");
    expect(chosen.faults).toEqual([]);
    expect(chosen.code).toContain("titleLevel?: 1 | 2 | 3 | 4 | 5 | 6;");
    // Left out, the level is the text style's.
    expect(chosen.code).toContain("titleLevel = 3");
    expect(chosen.code).toContain("const TitleLevelTag = `h${titleLevel}` as const;");
    expect(chosen.code).toMatch(/<TitleLevelTag className="[^"]*">\{title\}<\/TitleLevelTag>/);
  });

  it("a layer is the landmark, list or ARIA role the link's Semantics name", () => {
    const r = make("Semantics: root=section; head=header; rows=ul role:list");
    expect(r.faults).toEqual([]);
    expect(r.code).toMatch(/return \(\s*<section /);
    expect(r.code).toMatch(/<header className="[^"]*">/);
    expect(r.code).toMatch(/<ul role="list" className="[^"]*">\{rows\}<\/ul>/);
    const alert = make("Semantics: root=role:alert");
    expect(alert.code).toMatch(/return \(\s*<div role="alert" /);
  });

  it("the part's own element takes the rest of its element's props: an id, a test id", () => {
    const r = make("Semantics: root=section");
    expect(r.code).toContain(
      'interface SectionProps extends Omit<ComponentProps<"section">, "children" | "title" | "about"> {',
    );
    expect(r.code).toContain("className, ...props }: SectionProps");
    expect(r.code).toMatch(/<section className=\{cn\([^)]*className\)\} \{\.\.\.props\}>/);
    // With no Semantics it is a div, and takes a div's.
    expect(make(null).code).toContain('extends Omit<ComponentProps<"div">');
  });

  it("a layer takes its own props where the Semantics say so, and so does a part inside", () => {
    const tick = [
      { id: 40, parent: 1, type: "component", name: "Checkbox", layout: row() },
      {
        id: 7,
        parent: 3,
        kind: { type: "instance", component: 40, props: {} },
        source: 40,
        name: "Checkbox",
      },
    ];
    const { layers, connect } = section(
      "Semantics: title=h2 props; rows=ul props; Checkbox=props",
      tick,
    );
    const r = gen(
      layers,
      2,
      {},
      {
        connect: [
          ...connect,
          {
            component: "Checkbox",
            importPath: "@composable-os/ui/components/checkbox",
            name: "Checkbox",
            template: "<Checkbox />",
          },
        ],
        styles,
      },
    );
    expect(r.faults).toEqual([]);
    // An object of props may hold a test id, as an element's attributes may.
    const data = "{ [key: `data-${string}`]: string | undefined }";
    expect(r.code).toContain(`titleProps?: ComponentProps<"h2"> & ${data};`);
    expect(r.code).toContain(`rowsProps?: ComponentProps<"ul"> & ${data};`);
    expect(r.code).toContain(`checkboxProps?: Partial<ComponentProps<typeof Checkbox>> & ${data};`);
    // The caller's props come first, and its classes after the design's own.
    expect(r.code).toMatch(
      /<h2 \{\.\.\.titleProps\} className=\{cn\("[^"]*", titleProps\?\.className\)\}>/,
    );
    expect(r.code).toMatch(
      /<ul \{\.\.\.rowsProps\} className=\{cn\("[^"]*", rowsProps\?\.className\)\}>/,
    );
    expect(r.code).toContain("<Checkbox {...checkboxProps} />");
  });

  it("a part inside whose link opens with another element takes its props there (SettingSentence's select)", () => {
    const pick = [
      { id: 41, parent: 1, type: "component", name: "SelectTrigger", layout: row() },
      {
        id: 8,
        parent: 3,
        kind: { type: "instance", component: 41, props: {} },
        source: 41,
        name: "SelectTrigger",
      },
    ];
    const { layers, connect } = section("Semantics: SelectTrigger=props", pick);
    const r = gen(
      layers,
      2,
      {},
      {
        connect: [
          ...connect,
          {
            component: "SelectTrigger",
            importPath: "@composable-os/ui/components/select",
            name: "SelectTrigger",
            template:
              "<Select>\n  <SelectTrigger>\n    <SelectValue />\n  </SelectTrigger>\n  <SelectContent>…</SelectContent>\n</Select>",
          },
        ],
        styles,
      },
    );
    expect(r.faults).toEqual([]);
    // The value and its change are the Select's, so the props are a Select's and go on it.
    expect(r.code).toContain("selectTriggerProps?: Partial<ComponentProps<typeof Select>>");
    expect(r.code).toMatch(/<Select \{\.\.\.selectTriggerProps\}>/);
    expect(r.code).not.toMatch(/<SelectTrigger[^>]*selectTriggerProps/);
  });

  it("words the Semantics call a node may be links or marks, not only a string", () => {
    const r = make("Semantics: about=node");
    expect(r.code).toContain("about: ReactNode;");
    expect(make(null).code).toContain("about: string;");
  });

  it("a layer the link gives somewhere to go is the caller's link component", () => {
    const { layers, connect } = section(null);
    const r = gen(
      layers,
      2,
      {},
      {
        connect: [
          {
            ...connect[0],
            template: "<Section title={title} about={about} rows={rows} headHref={…} />",
          },
        ],
        styles,
      },
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("headHref: string;");
    expect(r.code).toContain('link: Link = "a"');
    expect(r.code).toMatch(/<Link href=\{headHref\} className="[^"]*">/);
    // packages/ui stays free of any router: the component is a prop, typed as an anchor's.
    expect(r.code).not.toMatch(/tanstack|react-router/);
  });

  it("is refused when the Semantics name a layer the design lacks, or say what is not known", () => {
    expect(make("Semantics: footer=footer").faults).toMatchObject([{ kind: "link-incomplete" }]);
    expect(make("Semantics: head=banner").faults).toMatchObject([{ kind: "link-incomplete" }]);
  });

  it("a heading inside a pressed layer stays words: a button holds no heading", () => {
    const r = make(null, [], { press: "head", local: true });
    expect(r.faults).toEqual([]);
    expect(r.code).not.toContain("<h3");
  });

  it("a screen's heading words are headings too", () => {
    const r = gen(
      [
        frame(2, 1, { layout: row() }),
        text(3, 2, "trade.today.title", "Today", { style: { ...HEADING.style, style_id: "S:h3" } }),
      ],
      2,
      {},
      { styles },
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toMatch(/<h3 className="[^"]*">\{t\("trade\.today\.title"\)\}<\/h3>/);
  });

  it("words struck through or underlined in the design are so in the code", () => {
    const r = gen(
      [
        frame(2, 1, { layout: row() }),
        text(3, 2, "trade.task.done", "Order the unit", {
          style: { ...STYLE, decoration: "strikethrough" },
        }),
        text(4, 2, "trade.task.more", "More", { style: { ...STYLE, decoration: "underline" } }),
      ],
      2,
    );
    expect(r.faults).toEqual([]);
    expect(r.code).toMatch(/className="[^"]*line-through[^"]*">\{t\("trade\.task\.done"\)\}/);
    expect(r.code).toMatch(/className="[^"]*underline[^"]*">\{t\("trade\.task\.more"\)\}/);
  });
});

// Stage 96: screens from the product files' frames, their rows as lists of records and their
// sample data as the fixture. These read the design files as they are.
describe("a slot's rows", () => {
  const links = [
    { component: "Day", importPath: "./day", name: "Day", template: "<Day content={content} />" },
    { component: "Chip", importPath: "./chip", name: "Chip", template: "<Chip label={label} />" },
  ];
  const parts = [
    {
      id: 60,
      parent: 1,
      type: "component",
      name: "Day",
      layout: row(),
      props: { content: { type: "slot" } },
    },
    frame(61, 60, { name: "content", prop_refs: { slot: "content" }, layout: row() }),
    {
      id: 70,
      parent: 1,
      type: "component",
      name: "Chip",
      layout: row(),
      props: { label: { type: "text", default: "Chip" } },
    },
    text(71, 70, "label", "Chip", { prop_refs: { characters: "label" } }),
  ];
  const day = (id, chips) => [
    {
      id,
      parent: 2,
      kind: { type: "instance", component: 60, props: {} },
      source: 60,
      name: "Day",
    },
    { id: id + 1, parent: id, mirror: true, source: 61, overrides: ["slot"] },
    ...chips.map((label, i) => ({
      id: id + 2 + i,
      parent: id + 1,
      kind: { type: "instance", component: 70, props: { label } },
      source: 70,
      name: "Chip",
    })),
  ];
  it("are a list of one where the slot holds one and a list elsewhere", () => {
    const r = gen(
      [
        ...parts,
        frame(2, 1, { name: "Week", layout: { ...row(), mode: "vertical" } }),
        ...day(10, ["8 am", "9 am"]),
        text(20, 2, "{title}", "Week"),
        ...day(30, ["10 am"]),
      ],
      2,
      { literal: true },
      { connect: links },
    );
    expect(r.faults).toEqual([]);
    // Both days map their chips: the one that holds one chip too.
    expect(r.code.match(/\.map\(\(chip\) =>/g)).toHaveLength(2);
  });
});

describe("a height the design pins on a phone", () => {
  const screen = (id, name, states) =>
    generate({
      file: "design/apps/gym.figcraft",
      id,
      name,
      native: true,
      page: true,
      literal: true,
      states,
      out: `apps/screens/waiting/programs/${name}.tsx`,
    });
  it("holds Compare's photos to the 3:4 the design locks, as wide as their tile", () => {
    const r = screen("192172", "progress-compare", "body=192304");
    expect(r.faults).toEqual([]);
    expect(r.code).toMatch(/alignSelf: "stretch", aspectRatio: 3 \/ 4/);
    expect(r.code).not.toMatch(/height: 198,/);
  });
  it("keeps a locked photo drawn at a size of its own (the delete screen's 171 by 228)", () => {
    const r = screen("192438", "progress-photo", "shared=192546,coachTook=192654,deleting=193425");
    expect(r.faults).toEqual([]);
    expect(r.code).toMatch(/style=\{\{ width: 171, aspectRatio: 3 \/ 4 \}\}>\s*<Photo/);
  });
  it("makes a screen's pinned body fill the screen, not its sample's height ('A photo')", () => {
    const r = screen("192438", "progress-photo", "shared=192546,coachTook=192654,deleting=193425");
    expect(r.faults).toEqual([]);
    expect(r.code).not.toMatch(/height: 515/);
    expect(r.code).toMatch(/body: \{[^}]*flex: 1,\s*minHeight: 0/);
  });
  it("keeps a photo's pinned height in a tile as tall as what it holds (Photos)", () => {
    const r = screen("191486", "progress-photos", "none=191634,one=191732,deleted=195133");
    expect(r.faults).toEqual([]);
    expect(r.code).toMatch(/style=\{\{ alignSelf: "stretch", height: \d+ \}\}>\s*<Photo/);
  });
  it("keeps a part's floor height (a notice's 56, with or without its action)", () => {
    const r = generate({
      file: "design/library.figcraft",
      id: "17235",
      name: "NoticeLook",
      native: true,
      shared: true,
      local: true,
      press: "action",
      out: "blocks/native-base/notice.tsx",
    });
    expect(r.code).toContain("minHeight: 56");
  });
});

describe('a product file\'s native part, named "… / native"', () => {
  it("names a list of it by the part, not by the skin", () => {
    // The member's progress photos (gym 191486) draw rows of "Photo tile / native".
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "191486",
      name: "ProgressPhotosView",
      native: true,
      page: true,
      literal: true,
      states: "none=191634,one=191732,deleted=195133",
      out: "apps/screens/waiting/programs/progress-photos.tsx",
    });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("photoTiles: ");
    expect(r.code).not.toMatch(/\bnatives\b/);
  });
});

describe("a phone or tablet page that fills its place and centres what it holds", () => {
  it("fills its place, so what it holds sits in the middle at the width it is drawn", () => {
    // The kiosk's page (gym 89971) fills the tablet's screen slot and centres its PIN pad.
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "89971",
      name: "KioskView",
      page: true,
      literal: true,
      states: "notFound=89972,off=89973",
      out: "apps/screens/waiting/bookings/kiosk.tsx",
    });
    expect(r.faults).toEqual([]);
    expect(r.code).toMatch(/root: \{[^}]*flex: 1/);
    // Its keypad keeps the width it is drawn at: the page centres it, and does not stretch it.
    expect(r.code).toContain("<View style={{ width: 420 }}>");
  });
});

describe("a part drawn pressable", () => {
  it("is pressed where a screen draws it, named for its label (My day's Phone)", () => {
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "88827",
      name: "MyDayView",
      native: true,
      literal: true,
      page: true,
      draw: "map",
      optional: "trade.myDay.backAbout,trade.myDay.backAt,startPress,finishPress",
      states:
        "onTheWay=88975,arrived=89279,onSite=307828,done=89599,none=89749,noSignal=89867,pulledUp=90023,added=90225",
      out: "packs/jobs/blocks/jobs-native-parts/my-day-view.tsx",
    });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("phonePress?: Partial<ComponentProps<typeof Fact>>;");
    expect(r.code).toMatch(/value=\{clientPhone\}[^>]*\{\.\.\.phonePress\}/);
  });
});

describe("a screen from its frame", () => {
  const roster = {
    file: "design/apps/trade.figcraft",
    id: "229369",
    name: "RosterWeekView",
    page: true,
    literal: true,
    phone: "229945",
    states: "added=255510,added@phone=255995",
    out: "packs/rostering/blocks/rostering-week/week-view.tsx",
  };
  it("draws repeated rows as a map over a list of records, nested as the design nests them", () => {
    // A day's shift drawn with and without its van is one row: the van is optional.
    const r = generate(roster);
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("crewWeeks: RosterWeekViewCrewWeek[];");
    expect(r.code).toContain("{crewWeeks.map((crewWeek) =>");
    expect(r.code).toContain("{crewWeek.weekDays.map((weekDay) =>");
    expect(r.code).toContain("where?: string;");
  });
  it("imports a product file's part written into packages/ui as the base layer's block", () => {
    // The week's parts (Crew week, Week day) are the trade file's, written to packages/ui.
    const r = generate(roster);
    expect(r.code).toContain(
      'import { CrewWeek, WeekDay, WeekDays, WeekHead } from "../ui-week/week.tsx";',
    );
  });
  it("takes a frame's state from a prop and the phone's layout at its width", () => {
    const r = generate(roster);
    expect(r.code).toContain("added?: boolean;");
    expect(r.code).toContain("{added && (");
    expect(r.code).toMatch(/className="[^"]*md:hidden/);
    expect(r.code).toMatch(/className="[^"]*max-md:hidden/);
  });
  it("keeps the toast a state's frame draws over its shell, as a note of when it is raised", () => {
    // Its words are keyed (trade.roster.toast.shiftAdded: Shift added for {name}): their data is
    // the action's to give, so the screen takes no prop for it.
    const r = generate({
      ...roster,
      literal: false,
      words: "@composable-os/pack-rostering/messages",
    });
    expect(r.code).toContain(
      '{/* When added: On the action that raises it: toast.message(t("trade.roster.toast.shiftAdded", { name: name7 })',
    );
    expect(r.code).not.toMatch(/^\s+name7[?]?:/m);
    // The call's object is filled too: its action is the undo the frame draws.
    expect(r.code).toContain("action: undoAction })");
  });
  it("keeps a sheet a state's frame draws over its shell, open, one for each width", () => {
    // A sheet draws itself in a portal, where md:hidden on the screen does not reach.
    const r = generate({ ...roster, states: `${roster.states},adding=249604,adding@phone=251547` });
    // The sheet's field labels are word keys copied from the work order's form (#250180 and the
    // rest, a design fix asked for, 2026-12-10): words, not this rule's.
    expect(r.faults.filter((f) => f.kind !== "word-mismatch")).toEqual([]);
    expect(r.code).toContain('import { AtWidth } from "../ui-at-width/at-width.tsx";');
    expect(r.code).toMatch(/<AtWidth phone=\{false\}>\s*<ItemSheet\s+open\s/);
    expect(r.code).toMatch(/<AtWidth phone>\s*<ItemSheet\s+open\s/);
  });
  it("gives each control a press named for what it does, the same at each width", () => {
    // Previous week is its words' key, trade.roster.week.previous; a list's toggles are the row's.
    const r = generate(roster);
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("previousPress?: Partial<ComponentProps<typeof Button>>;");
    expect(r.code).toContain("{...previousPress}");
    expect(r.code).toContain("{...nextPress}");
    expect(r.code).toMatch(/\{\.\.\.toggleGroupItem\.\w+Press\}/);
  });
  it("gives each input its value and change, named for its Field's label", () => {
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "45652",
      name: "NewPropertyView",
      page: true,
      literal: true,
      out: "apps/screens/waiting/jobs/new-property.tsx",
    });
    expect(r.code).toContain("addressInput?: Partial<ComponentProps<typeof Input>>;");
    expect(r.code).toContain("gettingInTextarea?: Partial<ComponentProps<typeof Textarea>>;");
    // A Select drawn by its trigger takes its value on the Select.
    expect(r.code).toContain("agencySelect?: Partial<ComponentProps<typeof Select>>;");
    // (after the value the design shows, so the export's value wins)
    expect(r.code).toMatch(/<Select\s[^>]*\{\.\.\.agencySelect\}\s*>/);
  });
  it("draws a sample count in a part's words as words", () => {
    // A tile's value is its words ("6"): the count it shows, {workingToday}, is of the type the
    // tile takes, and its sample is "6", not 6.
    const spec = {
      file: "design/apps/trade.figcraft",
      id: "220436",
      name: "TeamHomeView",
      page: true,
      literal: true,
      out: "packs/rostering/blocks/rostering-home/home-view.tsx",
    };
    const r = generate(spec);
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('workingToday: ComponentProps<typeof TodayTile>["value"];');
    expect(r.code).toContain("value={workingToday}");
    expect(r.code).not.toContain("value={6}");
    const fixture = fixtureModule(r, spec, "apps/screens/previews/frames/rostering-home.ts");
    expect(fixture).toMatch(/"?workingToday"?: "6"/);
  });
  it("writes each frame's rows and data as the fixture", () => {
    const r = generate(roster);
    const fixture = fixtureModule(r, roster, "apps/screens/previews/frames/rostering-week.ts");
    expect(fixture).toContain("export const fixture = {");
    for (const state of ["main:", "mainPhone:", "added:", "addedPhone:"])
      expect(fixture).toContain(state);
    expect(fixture).toContain('"name": "Dale Nguyen"');
    expect(fixture).toContain("satisfies Record<string, Partial<RosterWeekViewProps>>");
  });
  it("takes a hole a link names by its prop inside a quoted piece as the hole it was (BackHeader's line)", () => {
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "25553",
      name: "BookingView",
      literal: true,
      page: true,
    });
    expect(r.faults).toEqual([]);
    // The line is data now, its layer named {when}: the value comes from the screen's props.
    expect(r.code).toMatch(/\bwhen: /);
    expect(r.code).toContain("line={when}");
  });

  it("lists a phone screen's groups and their rows, with a count as the part takes it", () => {
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "24219",
      name: "ClassesView",
      page: true,
      literal: true,
      out: "packs/bookings/blocks/bookings-native-timetable/classes-view.tsx",
    });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("groupHeadings: ClassesViewGroupHeading[];");
    expect(r.code).toMatch(
      /count: (NonNullable<)?ComponentProps<typeof GroupHeading>\["count"\]>?;/,
    );
    expect(r.code).toContain("<List>\n");
    expect(r.code).toContain("{groupHeading.itemRows.map((itemRow) =>");
  });

  it("presses every instance of a part pressed by its name under one name, so a list stays one", () => {
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "10150",
      name: "StaffTimetableView",
      page: true,
      literal: true,
      unwrap: true,
      press: "VisitChip",
      out: "packs/bookings/blocks/bookings-staff-timetable/timetable-view.tsx",
    });
    expect(r.faults).toEqual([]);
    // A "No class" chip is a chip of the day's list, not a press of its own.
    expect(r.code).toContain("{...visitChip.visitChipPress}");
    expect(r.code).not.toContain("noClassPress");
    expect(r.code).toContain("crewWeeks.map(");
  });

  it("gives a clock its zone: a prop, and Sydney's in the fixture", () => {
    const levels = {
      file: "design/apps/gym.figcraft",
      id: "106461",
      name: "ClassLevelsView",
      page: true,
      literal: true,
      out: "packs/programs/blocks/programs-native-class-today/class-levels-view.tsx",
    };
    const r = generate(levels);
    expect(r.code).toContain("formatClock(time, timeZone)");
    expect(r.code).not.toMatch(/formatClock\([^,)]*\)/);
    const fixture = fixtureModule(
      r,
      levels,
      "apps/screens/previews/frames/programs-class-levels.ts",
    );
    expect(fixture).toContain('"timeZone": "Australia/Sydney"');
  });

  it("gives a fixture a currency only for money, not for a day drawn through a helper", () => {
    const progress = {
      file: "design/apps/gym.figcraft",
      id: "106466",
      name: "ExerciseProgressView",
      page: true,
      literal: true,
      out: "packs/programs/blocks/programs-native-progress/exercise-progress-view.tsx",
    };
    const r = generate(progress);
    expect(r.code).toContain("formatDay(");
    const fixture = fixtureModule(
      r,
      progress,
      "apps/screens/previews/frames/programs-exercise-progress.ts",
    );
    expect(fixture).not.toContain("currency");
  });

  it("gives each set cell on a screen its value and its change, a person types in it", () => {
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "111236",
      name: "LogSetView",
      page: true,
      literal: true,
      out: "packs/programs/blocks/programs-coach-client/log-set-view.tsx",
    });
    const cells = r.code.match(/<SetCell[^>]*\{\.\.\.\w+\}/g) ?? [];
    expect(cells.length).toBe(3);
    expect(r.code).toMatch(/\w+SetCell\?: Partial<ComponentProps<typeof SetCell>>;/);
  });

  it("names a phone control's press for its words, one per instance, as the part takes it", () => {
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "105373",
      name: "FinishView",
      page: true,
      literal: true,
      out: "packs/programs/blocks/programs-native-session/finish-view.tsx",
    });
    // The part's onPress is required: so is the screen's, and each button has its own.
    expect(r.code).toMatch(/\n {2}keepGoingPress: ComponentProps<typeof Button>\["onPress"\];/);
    expect(r.code).toMatch(/\n {2}finishAnywayPress: ComponentProps<typeof Button>\["onPress"\];/);
    expect(r.code).toContain("onPress={keepGoingPress}");
    expect(r.code).not.toMatch(/nativeButtonOnPress/);
  });

  it("draws a menu or a select's list the frame shows open inside its root, open", () => {
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "160450",
      name: "WeeksView",
      page: true,
      literal: true,
      states: "cellOpen=160902",
      out: "packs/programs/blocks/programs-builder/weeks-view.tsx",
    });
    // DropdownMenuContent's portal needs its menu: drawn alone, it throws.
    expect(r.code).toMatch(/<DropdownMenu open onOpenChange=\{\w+\}>\s*<DropdownMenuContent/);
  });

  it("gives a product part whose link leaves open to the code one onOpenChange (an ItemSheet)", () => {
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "12265",
      name: "WorkOrdersView",
      page: true,
      literal: true,
      states: "newOpen=13228",
    });
    expect(r.code).toMatch(/<ItemSheet\s+open\s+onOpenChange=/);
    expect(r.code).not.toMatch(/onOpenChange=\{\w+\}\s+onOpenChange=/);
  });

  it("draws a part its link places by value (a Tick's at) with the value left to the code", () => {
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "184435",
      name: "TrainingProfileView",
      page: true,
      literal: true,
    });
    // The design places the Tick on a MeasureRow's track; where it lies is the data's.
    expect(r.code).toMatch(/<Tick [^>]*at=\{tickAt\}/);
  });

  it("gives a second instance of a part its own props for the data its link leaves to the code", () => {
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "170230",
      name: "CoverageView",
      page: true,
      literal: true,
    });
    // Two radar charts: each draws its own axes, not the first's.
    expect(r.code).toMatch(/axes=\{radarChartAxes\}/);
    expect(r.code).toMatch(/axes=\{radarChartAxes2\}/);
  });

  it('leaves a variant the link maps to "…" to the code (a radar chart\'s axes)', () => {
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "170230",
      name: "CoverageView",
      page: true,
      literal: true,
      out: "apps/screens/waiting/programs/coverage.tsx",
    });
    expect(r.code).not.toContain('axes="types"');
    expect(r.code).toContain("axes={radarChartAxes}");
  });

  it("draws a sheet a desk opens in one state and a phone in another, each at its width", () => {
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "152300",
      name: "BuilderView",
      page: true,
      literal: true,
      phone: "177074",
      states: "publishCheck=162555,selected=152752,selected@phone=177076",
      out: "packs/programs/blocks/programs-builder/builder-view.tsx",
    });
    expect(r.faults).toEqual([]);
    // Publishing opens a sheet on a desk; an item opens one on a phone (a side panel on a desk).
    expect(r.code).toMatch(/\{publishCheck &&\s*\(\s*<AtWidth phone=\{false\}>\s*<Sheet open\b/);
    expect(r.code).toMatch(/\{selected &&\s*\(\s*<AtWidth phone>\s*<Sheet open\b/);
  });

  it("draws a sheet only one width opens in AtWidth, as a class cannot hide a portal", () => {
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "108210",
      name: "ClientSessionView",
      page: true,
      literal: true,
      phone: "111078",
      states: "log=108664",
      out: "packs/programs/blocks/programs-coach-client/client-session-view.tsx",
    });
    expect(r.code).toMatch(/<AtWidth phone=\{false\}>\s*<Sheet open onOpenChange=\{\w+\}>/);
    expect(r.code).not.toMatch(/<Sheet className=/);
  });

  it("gives each row its own press, picked from the part's props", () => {
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "105365",
      name: "TrainingView",
      page: true,
      literal: true,
      out: "packs/programs/blocks/programs-native-today/training-view.tsx",
    });
    expect(r.faults).toEqual([]);
    // The week's sessions are a list: each row says what pressing it opens, as ItemRow takes it.
    expect(r.code).toMatch(
      /interface TrainingViewItemRow extends Pick<ComponentProps<typeof ItemRow>, "onPress"> \{/,
    );
    expect(r.code).toContain("onPress={itemRow.onPress}");
  });

  it("leaves out an element a part's link gives a prop when the design's boolean of it is off", () => {
    const template =
      "<PageHeader title={title} back={<PageBack href={…}><PageBackMark />{backLabel}</PageBack>} />";
    expect(fill(template, { title: { literal: "Home" }, back: { bool: false } })).toBe(
      '<PageHeader title="Home" />',
    );
    expect(
      fill(template, {
        title: { literal: "Home" },
        back: { bool: true },
        backLabel: { literal: "Jobs" },
      }),
    ).toBe('<PageHeader title="Home" back={<PageBack href={…}><PageBackMark />Jobs</PageBack>} />');
  });

  it("finds a hole's element past a slot filled with elements of its own", () => {
    const jsx =
      '<SessionItem open content={<><View><Step state="done" /></View>{rows.map((r) => (<SetRow set={r.set} onTick={…} />))}</>} onToggle={…} />';
    expect(holes(jsx).map((h) => [h.element, h.attr])).toEqual([
      ["SetRow", "onTick"],
      ["SessionItem", "onToggle"],
    ]);
  });

  it("samples a badge's count from the badge, not a group label of the same prop name", () => {
    // The group's label and its count badge's label are both "label": the badge's layer says 3.
    const today = {
      file: "design/apps/gym.figcraft",
      id: "117220",
      name: "TodayClassesView",
      literal: true,
      unwrap: true,
      states: "owner=117224",
      out: "packs/bookings/blocks/bookings-today/today-classes.tsx",
    };
    const r = generate(today);
    expect(r.faults).toEqual([]);
    expect(r.code).not.toContain("count: string;");
    const fixture = fixtureModule(r, today, "apps/screens/previews/frames/bookings-today.ts");
    expect(fixture).not.toMatch(/"?count"?: "Done"/);
    expect(fixture).toMatch(/"?label"?: "Done",\s+"?count"?: 3/);
  });
  const timetable = {
    file: "design/apps/gym.figcraft",
    id: "10150",
    name: "TimetableView",
    page: true,
    literal: true,
    states: "open=10589,freed=11437",
    out: "packs/bookings/blocks/bookings-staff-timetable/timetable-view.tsx",
  };
  it("draws the sheet and the toast a frame draws over its shell, open over the page", () => {
    const r = generate({ ...timetable, unwrap: true });
    expect(r.faults).toEqual([]);
    // The class sheet (a product part around the library's ItemSheet) is the ItemSheet; the toast
    // is raised in the state that shows it.
    expect(r.code).toContain("<ItemSheet");
    expect(r.code).not.toContain("ClassSheet");
    expect(r.code).toContain("place is cancelled");
    expect(r.code).toContain("{freed && (");
  });
  it("draws the product file's own parts on the page as its layers with --unwrap", () => {
    const wrapped = generate(timetable);
    // The page's body (the gym's BodyDesktopGap0) is a part of the product file's.
    expect(wrapped.code).toContain("BodyDesktopGap0");
    const r = generate({ ...timetable, unwrap: true });
    expect(r.code).not.toContain("BodyDesktopGap0");
    // The timetable's chips are rows the screen maps from its data.
    expect(r.code).toMatch(/\.map\(\(visitChip\) =>/);
    expect(specLine({ ...timetable, unwrap: true })).toContain("--page --unwrap --states");
  });

  it("makes rows a list when a control's true or false only adds an attribute (a ticked checkbox)", () => {
    // Check-in for a class: each row's Checkbox is ticked or not ({checked ? " defaultChecked" : ""}).
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "16631",
      name: "CheckInView",
      page: true,
      literal: true,
      out: "packs/bookings/blocks/bookings-check-in/check-in-view.tsx",
    });
    // Each row is a Field (46f204805): its control and its words are the design's, as laid out.
    // The rows slot's gap and padding are the instance's (bound to the spacing): a box holds them,
    // and the QueueGroup keeps its own.
    expect(r.code).toMatch(
      /rows=\{\s*<div className="flex flex-col gap-2 px-4 py-3 self-stretch">\s*\{fields\.map\(\(field\) =>/,
    );
    expect(r.code).toMatch(/<QueueGroup\s+className="self-stretch"\s/);
    expect(r.code).toContain("defaultChecked={field.checked}");
    expect(r.code).toMatch(/\{\.\.\.field\.\w+\}/);
    expect(r.code).toContain("<FieldLabel>{field.name}</FieldLabel>");
    expect(r.code).not.toContain("{…}");
    expect(r.code).not.toMatch(/checkbox\w*2\b/i);
    expect(r.code).toMatch(/checked: boolean;/);
    // The structure check wants what the Field's frames hold: they are the screen's to draw.
    const doc = readDocument("design/apps/gym.figcraft");
    const [frame] = framesToCheck(["16631"]);
    const names = expected(doc, node(doc, Number(frame.box)), {}).parts.map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(["Checkbox", "FieldLabel", "FieldDescription"]));
  }, 60_000);

  it("takes a website frame's page from below the site's header, a dialog drawn at one width open at both", () => {
    // The gym's member website: SiteHeader (the website's) over the product file's page part; the
    // leave dialog was drawn on the desk only, the late one on both.
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "27770",
      phone: "28332",
      name: "MyBookingsView",
      page: true,
      literal: true,
      states: "leave=27450,late=27290,late@phone=28461",
      out: "packs/bookings/blocks/bookings-timetable/my-bookings-view.tsx",
    });
    expect(r.faults).toEqual([]);
    expect(r.code).not.toContain("SiteHeader");
    expect(r.code).toMatch(/\{\(leave \|\| late\) && \(/);
    // Open as the frame draws it, and closed by its X or Escape through the screen's handler.
    expect(r.code).toMatch(/<Dialog open onOpenChange=\{\w+OnOpenChange\}>/);
  });

  it("opens a desk's dialog and a phone's sheet each at its own width, with the design's words", () => {
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "29265",
      phone: "29809",
      name: "WorkOrderView",
      page: true,
      literal: true,
      states: "askOver=30232,askOver@phone=30785",
      out: "apps/screens/waiting/jobs/work-order.tsx",
    });
    expect(r.code).toMatch(/<AtWidth phone=\{false\}>\s*<Dialog\s+open/);
    expect(r.code).toMatch(/<AtWidth phone>\s*<ItemSheet\s/);
    expect(r.code).not.toMatch(/<Dialog className=/);
    // The footer's buttons and the fields' values are the design's, not the link's sample.
    expect(r.code).toContain('"Ask Marcus to approve" /* TODO-words */');
    expect(r.code).not.toMatch(/>Save</);
    expect(r.code).toMatch(
      /<DialogFooter>[^/]*<Button[\s\S]*?Ask Marcus to approve[\s\S]*?<\/DialogFooter>/,
    );
    expect(r.code).toContain('defaultValue={"$1,840.00" /* TODO-words */}');
  });

  it("names a part's role property for the part, never the ARIA attribute", () => {
    const r = generate({ file: "design/library.figcraft", id: "PartyCard" });
    expect(r.code).toContain("partyRole: string;");
    expect(r.code).not.toMatch(/\brole\d*: string;/);
  });

  it("gives a part the gap its instance changes, and a slot whose gap it changes a box with it (a sheet's fields)", () => {
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "45652",
      name: "NewPropertyView",
      literal: true,
      page: true,
      out: "apps/screens/waiting/jobs/new-property.tsx",
    });
    expect(r.code).toMatch(/<Field className="self-stretch gap-1\.5"/);
    expect(r.code).toMatch(/<div className="flex flex-col gap-3 self-stretch">\s*<Field/);
  });

  it("draws a fill pinned to every side of its box as a layer under what the box holds (a cell's shade)", () => {
    const r = gen(
      [
        frame(2, 1, { layout: row() }),
        frame(3, 2, {
          fills: solid(),
          bound: { fill: "V:muted50" },
          constraints: { horizontal: "leftRight", vertical: "topBottom" },
          child_layout: { ...fixed, absolute: true },
        }),
      ],
      2,
    );
    expect(r.code).toMatch(/<(div|span) className="absolute inset-0 -z-10 bg-[\w/-]+"/);
    expect(r.code).toMatch(/relative isolate/);
  });

  it("draws a part's nested part at each width where its variant differs by width (SettingSentence's touch SelectTrigger and Switch on a phone)", () => {
    const r = generate({
      file: "design/library.figcraft",
      id: "SettingSentence",
      name: "SettingSentence",
      out: "packages/ui/src/components/setting-sentence.tsx",
    });
    expect(r.faults.filter((f) => f.kind === "variant-mismatch")).toEqual([]);
    // A Select draws no element of its own, so a wrapper hides it at the other width.
    expect(r.code).toMatch(
      /<div className="contents phone:hidden">\s*<Select[^>]*>\s*<SelectTrigger[^>]*size="sm"/,
    );
    expect(r.code).toMatch(
      /<div className="contents desk:hidden">\s*<Select[^>]*>\s*<SelectTrigger[^>]*size="touch"/,
    );
    // The phone's copy is the touch Switch (its 44 target around the same track), not the
    // desk's Switch stretched to 44.
    expect(r.code).toMatch(/<Switch\s+className="[^"]*\bh-11\b[^"]*desk:hidden"\s+size="touch"/);
    expect(r.code).toMatch(/<Switch\s+className="[^"]*phone:hidden"\s+defaultChecked/);
  });

  it("refuses a named control drawn at both widths: a form sends a hidden control's value too", () => {
    expect(namedControl('<Select name="remind" defaultValue={value}>')).toBe(true);
    expect(namedControl('<Switch className="desk:hidden" name="card" size="touch" />')).toBe(true);
    expect(namedControl("<Select defaultValue={value}>")).toBe(false);
    // A part's own prop called name is not a form's.
    expect(namedControl("<PersonBand name={name} />")).toBe(false);
  });

  it('draws an empty state\'s description from its words on a screen ({has description ? " description=…"})', () => {
    const timetable = {
      file: "design/apps/gym.figcraft",
      id: "10150",
      name: "StaffTimetableView",
      literal: true,
      press: "VisitChip,WorkRow",
      phone: "16465",
      page: true,
      unwrap: true,
      states: "empty=17536,empty@phone=19153",
      out: "packs/bookings/blocks/bookings-staff-timetable/timetable-view.tsx",
    };
    // The words are keyed (gym.timetable.empty.closed: The gym is closed from {from} to {to}.),
    // so they are the design's, with their data: not a hole the caller fills.
    const r = generate(timetable);
    expect(r.code).not.toMatch(/emptyStateDescription/);
    expect(r.code).toMatch(/description=\{\s*`The gym is closed from \$\{formatDay\(from,/);
    expect(r.code).toMatch(/\bfrom: string;/);
    // --optional: given when its data is, the empty state drawn either way.
    const o = generate({ ...timetable, optional: "gym.timetable.empty.closed" });
    expect(o.code).toMatch(/\bfrom\?: string;/);
    expect(o.code).toMatch(/\bto\?: string;/);
    expect(o.code).toMatch(
      /description=\{\s*from !== undefined && to !== undefined\s*\?\s*`The gym is closed/,
    );
    expect(o.code).toMatch(/\{empty && \(\s*<EmptyState/);
  }, 60_000);

  it("leaves a switched hole to the caller in a part being written (ErrorState's description)", () => {
    const r = generate({
      file: "design/library.figcraft",
      id: "ErrorState",
      name: "ErrorState",
      out: "packages/ui/src/components/error-state.tsx",
    });
    expect(r.code).toMatch(
      /emptyStateDescription\?: ComponentProps<typeof EmptyState>\["description"\];/,
    );
  });

  it("draws a part that pins its own theme in that theme whatever the page's (Paper stays light)", () => {
    const r = generate({
      file: "design/library.figcraft",
      id: "Paper",
      name: "Paper",
      out: "packages/ui/src/components/paper.tsx",
    });
    expect(r.code).toMatch(/className=\{cn\(\s*"[^"]*\blight\b/);
  });

  it("has a part drawn chosen in a state say so on its element (VisitChip's state=selected)", () => {
    const r = generate({
      file: "design/library.figcraft",
      id: "VisitChip",
      name: "VisitChip",
      out: "packages/ui/src/components/schedule.tsx",
    });
    expect(r.code).toMatch(/aria-current=\{state === "selected" \? true : undefined\}/);
  });

  it("has each state a part is drawn chosen in say so (DataTableRow's ticked row and its open one)", () => {
    const r = generate({
      file: "design/library.figcraft",
      id: "DataTableRow",
      name: "DataTableRow",
      out: "packages/ui/src/components/data-table.tsx",
    });
    expect(r.code).toMatch(
      /aria-current=\{state === "selected" \|\| state === "active" \? true : undefined\}/,
    );
  });

  it("draws a table's open row in its state, its name the row's data where the open panel keys it (95056)", () => {
    // The open part's name in its row is keyed as the panel's title that says it too; every other
    // row draws its name as words, so the rows are one list and the open one's state is its own.
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "95056",
      name: "PartOpenView",
      words: "./messages/en",
      page: true,
      out: "apps/screens/waiting/stock/office-stock.tsx",
    });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("state={dataTableRow.state}");
    const rows = (r.fixture ?? []).flatMap((s) => s.props.dataTableRows ?? []);
    expect(rows.map((row) => row.state)).toContain("active");
    expect(rows.find((row) => row.state === "active")?.value).toBe("PVC trap 50 mm");
  });

  it("takes a state's frame drawn at the phone's width as its phone frame (a load list only the phone draws)", () => {
    const doc = readDocument("design/apps/trade.figcraft");
    const frames = screenFrames(doc, node(doc, 101865), {
      phone: "102809",
      states: "noLoadList=102397,loadList=103122",
    });
    expect(frames.find((f) => f.state === "noLoadList").values.breakpoint).toBe("desktop");
    expect(frames.find((f) => f.state === "loadList").values.breakpoint).toBe("phone");
  });

  it("names data apart when a state's desk and phone frames draw it differently (one render holds both)", () => {
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "109861",
      name: "OfficeStocktakesView",
      literal: true,
      phone: "110670",
      page: true,
      states: "noDifferences=115995",
      out: "apps/screens/waiting/stock/office-stocktakes.tsx",
    });
    const rowsOf = (label) =>
      r.code.match(new RegExp(`label=\\{"${label}"[^}]*\\}\\s*rows=\\{(\\w+)\\.map`))?.[1];
    const toCheck = rowsOf("Stocktake differences to check");
    const finished = rowsOf("Stocktakes finished");
    expect(toCheck).toBeTruthy();
    expect(finished).toBeTruthy();
    expect(toCheck).not.toBe(finished);
  });

  it("reads a code part as chosen only by the props its design variants are chosen by", () => {
    // A SettingSentence's switch is checked by a property, not a variant: not chosen.
    const want = {
      parts: [{ name: "SettingSentence", path: "body / SettingSentence" }],
      texts: [],
      axes: new Map([["SettingSentence", new Set(["control"])]]),
    };
    const found = {
      parts: [
        {
          name: "SettingSentence",
          own: true,
          shown: true,
          props: { control: "switch", checked: "true" },
        },
      ],
      texts: [],
    };
    expect(compare(want, found, new Set(["SettingSentence"]))).toEqual([]);
    // Unknown axes: as before, its props say.
    expect(
      compare({ ...want, axes: new Map() }, found, new Set(["SettingSentence"])).join("; "),
    ).toContain("SettingSentence (chosen)");
  });

  it("takes a set's own link over a variant's stale copy, its file from the variant when the set's gives none", () => {
    const doc = { file: "x.figcraft", fromLibrary: new Map(), libraries: new Map() };
    const connect = { get: () => undefined, regions: new Map() };
    const link = (name, template, extra = {}) => ({ language: "react", name, template, ...extra });
    // Dialog: the same code part, the variant's template without size={size} (trade 307737).
    const dialogSet = {
      id: 1,
      name: "Dialog",
      code_links: [
        link("DialogContent", "<DialogContent size={size} />", {
          source: "packages/ui/src/components/dialog.tsx",
        }),
      ],
    };
    const wide = {
      id: 2,
      name: "size=wide",
      code_links: [
        link("DialogContent", "<DialogContent />", {
          source: "packages/ui/src/components/dialog.tsx",
        }),
      ],
    };
    expect(linkOf(doc, wide, dialogSet, connect).template).toBe("<DialogContent size={size} />");
    // Native / Fact: the set's link names NativeFact and no file; the variant's, Fact in its file
    // without pressable={pressable} (trade 310873).
    const factSet = {
      id: 3,
      name: "Native / Fact",
      code_links: [link("NativeFact", "<Fact value={value} pressable={pressable} />")],
    };
    const pressable = {
      id: 4,
      name: "pressable=true",
      code_links: [
        link("Fact", "<Fact value={value} />", {
          source: "blocks/native-base/fact.tsx",
          import_path: "./native-base/fact.tsx",
        }),
      ],
    };
    const fact = linkOf(doc, pressable, factSet, connect);
    expect(fact.template).toBe("<Fact value={value} pressable={pressable} />");
    expect(fact.source).toBe("blocks/native-base/fact.tsx");
    // A variant with no set link keeps its own.
    expect(linkOf(doc, pressable, { id: 5, name: "Bare" }, connect).template).toBe(
      "<Fact value={value} />",
    );
  });

  it("has a group that chooses one over rows take the pressed row's value (a chosen day)", () => {
    const out = "packs/jobs/blocks/jobs-schedule/week-view.tsx";
    const [region] = regionsIn(
      readFileSync(new URL(`../../../${out}`, import.meta.url), "utf8"),
      out,
    );
    const r = generate({ ...region.spec, out });
    expect(r.code).toMatch(
      /value=\{toggleGroupItems\d*\.find\(\(item\) => item\.pressed\)\?\.\w+ \?\? ""\}/,
    );
    expect(r.code).not.toMatch(/<ToggleGroup[^>]*defaultValue=/);
  });

  it("gives an open sheet one close, when its link leaves it to the code too", () => {
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "13228",
      name: "NewOpenView",
      page: true,
      literal: true,
      out: "packs/jobs/blocks/jobs-work-orders/view.tsx",
    });
    expect(r.code).toMatch(/<ItemSheet\s+open\s+onOpenChange=\{\w+\}/);
    expect(r.code).not.toMatch(/onOpenChange=\{\w+\}\s+onOpenChange=/);
  });

  it("draws a field's own parts: its label, its select, its description", () => {
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "13228",
      name: "NewOpenView",
      page: true,
      words: "@composable-os/pack-jobs/messages",
      out: "packs/jobs/blocks/jobs-work-orders/view.tsx",
    });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('<FieldLabel>{t("trade.workOrders.open.offerSecond")}</FieldLabel>');
    expect(r.code).toContain("<SelectTrigger");
    // Its description is words with values: who starts where is the screen's data.
    expect(r.code).toMatch(
      /t\("trade\.workOrders\.crewStarts", \{ person: person3, suburb: suburb2 \}\)/,
    );
    expect(r.code).not.toContain("What members see on the class.");
  });

  it("writes words that look like a number as words", () => {
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "16549",
      name: "TypedView",
      page: true,
      literal: true,
      out: "packs/jobs/blocks/jobs-work-orders/view.tsx",
    });
    expect(r.code).not.toMatch(/=\{0\d+\}/);
  });

  it("draws a record's tab triggers inside a Tabs root and its list", () => {
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "29265",
      phone: "29809",
      name: "WorkOrderView",
      page: true,
      literal: true,
      out: "apps/screens/waiting/jobs/work-order.tsx",
    });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('import { Tabs, TabsList } from "@composable-os/ui/components/tabs";');
    expect(r.code).toMatch(
      /<Tabs\s+className="contents"\s+value=\{recordTabs\.find\(\(tab\) => tab\.active\)\?\.id\}\s*>\s*<TabsList variant="line" className="contents">/,
    );
    // Each trigger is valued by its tab, so the one drawn active shows chosen.
    expect(r.code).toMatch(/<RecordTab\s+tabsTriggerValue=\{recordTab\.id\}/);
  });
});

describe("the frames check's structure check", () => {
  const names = new Set(["Button", "ToggleGroupItem"]);
  const want = {
    parts: [
      { name: "Button", path: "header / Button" },
      { name: "icon Plus", path: "header / Button / icon" },
      { name: "ToggleGroupItem", path: "toggles / ToggleGroupItem" },
      { name: "ToggleGroupItem (chosen)", path: "toggles / ToggleGroupItem" },
    ],
    texts: [
      { text: "mon 7", path: "toggles / {day}", container: 1 },
      { text: "tue 8", path: "toggles / {day}", container: 1 },
    ],
  };
  const drawn = (over = {}) => ({
    parts: [
      { name: "Button", own: true, svg: false, shown: true },
      { name: "Plus", own: false, svg: true, shown: true },
      { name: "ToggleGroupItem", own: true, svg: false, shown: true },
      { name: "ToggleGroupItem", own: true, svg: false, shown: true, chosen: true },
      // A part's own insides, and what a breakpoint hides, are not the page's.
      { name: "Button", own: false, svg: false, shown: true },
      { name: "Button", own: true, svg: false, shown: false },
      ...(over.parts ?? []),
    ],
    texts: over.texts ?? ["Mon 7", "Tue 8"],
  });

  it("passes what the design holds", () => {
    expect(compare(want, drawn(), names)).toEqual([]);
  });

  it("measures only the sheet over a page the region draws as the caller's (Move a visit, --draw PageHeader,body)", () => {
    const [move] = framesToCheck(["78124"]);
    // The sheet alone: the page under it (the week) is the caller's.
    expect(move.areas).toEqual([{ x: move.width - 384, y: 0, width: 384, height: move.height }]);
    // A page of the screen's own is still measured with its sheet (the week, a visit open).
    const [week] = framesToCheck(["67030"]);
    expect(week.areas).toHaveLength(2);
  }, 30_000);

  it("keeps what a part's variant layer holds to the part's code (OptionCard's control and its RadioGroupItem)", () => {
    const doc = readDocument("design/apps/trade.figcraft");
    // The Book a visit sheet over the page (frame 72007), as the frames check places it.
    const find = (n) =>
      n.type === "instance" && n.name === "Sheet"
        ? n
        : children(doc, n).reduce((hit, k) => hit ?? find(k), null);
    const sheet = find(node(doc, 72007));
    const { parts } = expected(doc, sheet, { placed: true });
    expect(parts.some((p) => p.name.startsWith("OptionCard"))).toBe(true);
    expect(parts.some((p) => p.name.startsWith("RadioGroupItem"))).toBe(false);
  });

  it("keeps what a part's picture layer holds to the part's code (Photo's picture and its pick Checkbox)", () => {
    const doc = readDocument("design/apps/trade.figcraft");
    // The job report (frame 55690): each Photo's picture layer is named by its link
    // (picture={picture}) and shows an image fill, so it is the part's picture, not a place the
    // screen fills.
    const [frame] = framesToCheck(["55690"]);
    const { parts } = expected(doc, node(doc, Number(frame.box)), {});
    expect(parts.some((p) => p.name === "Photo")).toBe(true);
    const held = parts.filter((p) => /\/ Photo \/ picture \//.test(p.path ?? ""));
    expect(held.filter((p) => !p.name.startsWith("icon "))).toEqual([]);
  }, 60_000);

  it("names an icon by what its link draws (Native / Icon / close is lucide's X)", () => {
    const doc = readDocument("design/apps/trade.figcraft");
    // Van stock's search with words in it (frame 118044): the field's clear press.
    const { parts } = expected(doc, node(doc, 118044));
    expect(parts.map((p) => p.name)).toContain("icon X");
    expect(parts.map((p) => p.name)).not.toContain("icon Close");
  });

  it("names a missing icon, an unchosen toggle and words out of order by layer path", () => {
    const found = drawn({ texts: ["Tue 8", "Mon 7"] });
    found.parts = found.parts
      .filter((p) => p.name !== "Plus")
      .map((p) => ({ ...p, chosen: false }));
    expect(compare(want, found, names)).toEqual([
      "missing icon Plus: header / Button / icon",
      "missing ToggleGroupItem (chosen): toggles / ToggleGroupItem",
      "extra ToggleGroupItem after toggles / ToggleGroupItem",
      'out of order "tue 8": toggles / {day}',
    ]);
  });

  it("takes a part as chosen when its props draw it so (a VisitChip's state), as the design's", () => {
    const chips = new Set(["VisitChip"]);
    const chipWant = {
      parts: [
        { name: "VisitChip", path: "cell / VisitChip" },
        { name: "VisitChip (chosen)", path: "cell / VisitChip", props: { state: "selected" } },
      ],
      texts: [],
    };
    const part = (state) => ({
      name: "VisitChip",
      own: true,
      shown: true,
      chosen: false,
      props: { state },
    });
    const found = { parts: [part("default"), part("selected")], texts: [] };
    expect(compare(chipWant, found, chips)).toEqual([]);
  });

  it("compares an open menu's content as the menu's own, wherever the code opens it", () => {
    const menuNames = new Set(["OutlineRow", "DropdownMenuContent", "DropdownMenuItem"]);
    // The design draws the menu over the page, after the rows; the code opens it from the first.
    const menuWant = {
      parts: [
        { name: "OutlineRow", path: "rows / OutlineRow" },
        { name: "OutlineRow", path: "rows / OutlineRow" },
        { name: "DropdownMenuContent", path: "DropdownMenu", menu: true },
        { name: "DropdownMenuItem", path: "DropdownMenu / items / DropdownMenuItem", menu: true },
      ],
      texts: [],
    };
    const part = (name, menu = false) => ({ name, own: true, svg: false, shown: true, menu });
    const found = {
      parts: [
        part("OutlineRow"),
        part("DropdownMenuContent", true),
        part("DropdownMenuItem", true),
        part("OutlineRow"),
      ],
      texts: [],
    };
    expect(compare(menuWant, found, menuNames)).toEqual([]);
    found.parts.splice(2, 1);
    expect(compare(menuWant, found, menuNames)).toEqual([
      "missing DropdownMenuItem: DropdownMenu / items / DropdownMenuItem",
    ]);
  });
  it("names a part drawn in another variant than the design's, by the prop its link passes", () => {
    const rows = {
      parts: [
        { name: "WorkRow", path: "rows / WorkRow", props: { state: "open", hasAction: "false" } },
        { name: "WorkRow", path: "rows / WorkRow", props: { state: "default" } },
      ],
      texts: [],
    };
    const found = {
      parts: [
        {
          name: "WorkRow",
          own: true,
          shown: true,
          props: { state: "default", hasAction: "false" },
        },
        // A prop the code leaves to the part's default is not compared.
        { name: "WorkRow", own: true, shown: true, props: {} },
      ],
      texts: [],
    };
    expect(compare(rows, found, new Set(["WorkRow"]))).toEqual([
      "variant WorkRow state: design open, code default: rows / WorkRow",
    ]);
  });

  it("reads the props an instance gives its part through its link", () => {
    const link = {
      template: "<RowAction touch={touch} state={state} label={label} />",
      values: { touch: { false: false, true: true } },
    };
    const info = {
      variant: { touch: "true", state: "done", breakpoint: "phone" },
      comp: { props: { hasUndo: { type: "boolean", default: true } } },
    };
    expect(propsOf({ kind: { props: {} } }, info, link)).toEqual({ touch: "true", state: "done" });
  });
});

describe("a queue's groups (stage 96 step 9)", () => {
  const queue = (states) =>
    generate({
      file: "design/apps/gym.figcraft",
      id: "93947",
      name: "MembershipsQueueView",
      page: true,
      unwrap: true,
      literal: true,
      phone: "97125",
      states,
      out: "packs/memberships/blocks/memberships-queue/queue-view.tsx",
    });

  it("takes a group of one row's words as its data, as a group of two", () => {
    const r = queue(undefined);
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("rows={workRows2.map((workRow) =>");
    expect(r.code).not.toContain("Nora Lindqvist");
    expect(r.code).toMatch(/workRows4: MembershipsQueueViewWorkRow2\[\]/);
  });

  it("keeps a state drawn on the desk only under one condition at both widths", () => {
    const r = queue("empty=96671");
    expect(r.faults).toEqual([]);
    // The groups are drawn at both widths, and hidden when nothing needs anyone.
    expect(r.code).toMatch(/\{!empty && \(\s*<QueueGroup\s+className="self-stretch"/);
  });

  it("gives a sheet drawn at one width in AtWidth no class to hide it as well", () => {
    const r = queue("empty=96671,pause=95309,pauseTooLong=95763");
    expect(r.code).toMatch(/<AtWidth phone=\{false\}>\s*<Sheet open( onOpenChange=\{\w+\})?>/);
    expect(r.code).not.toMatch(/<AtWidth className=/);
  });
});

describe("a part whose link's values name its variants", () => {
  it("takes the hole the values fill as the part's variant, not a place the caller fills", () => {
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "82014",
      name: "PinDots",
      literal: true,
      out: "blocks/native-base/pin-dots.tsx",
    });
    expect(r.faults).toEqual([]);
    expect(r.code).toMatch(/entered\?: "0" \| "2" \| "4" \| "1" \| "3";/);
  });
});

describe("a shape the command names (--draw)", () => {
  it("draws a code's pattern as a place the caller fills, where a shape would be refused", () => {
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "82871",
      name: "MyCodeView",
      page: true,
      unwrap: true,
      literal: true,
      draw: "pattern",
      out: "packs/bookings/blocks/bookings-native-check-in/my-code-view.tsx",
    });
    expect(r.faults).toEqual([]);
    expect(r.code).toMatch(/\n {2}pattern: ReactNode;/);
    expect(r.code).toContain("{pattern}");
  });
});

describe("a website's drawn code (--draw qr)", () => {
  it("draws the Check-in code's QR frame as a place the caller fills, not a refused shape", () => {
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "90146",
      name: "WebsiteMyCodeView",
      page: true,
      unwrap: true,
      literal: true,
      phone: "90147",
      draw: "qr",
      out: "packs/bookings/blocks/bookings-check-in-code/my-code-view.tsx",
    });
    expect(r.faults).toEqual([]);
    expect(r.code).toMatch(/\n {2}qr: ReactNode;/);
    expect(r.code).toContain("{qr}");
  });
});

describe("an icon a part's property shows in a slot frame (stage 96 step 9)", () => {
  it("draws the icon the instance swapped in, not the part's default", () => {
    // gym.figcraft 86724: the Alert's icon-slot frame (visible: icon) holds icon/circle-check.
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "86724",
      name: "ScanCodeView",
      page: true,
      unwrap: true,
      literal: true,
      phone: "87336",
      out: "apps/screens/waiting/bookings/scan.tsx",
    });
    expect(r.code).toContain("<CircleCheckIcon />");
  });
});

describe("a variant that counts what is entered (stage 96 step 9)", () => {
  it("is the screen's data when the link maps it by number: PinDots' entered", () => {
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "82875",
      name: "CheckInPinView",
      page: true,
      literal: true,
      out: "packs/bookings/blocks/bookings-native-check-in/pin-view.tsx",
    });
    expect(r.code).toContain("<PinDots entered={pinDotsEntered} />");
  });
});

describe("the frames check's measure of a sparse picture", () => {
  it("counts a sparse picture's changes against what it draws, a full one's against the picture", () => {
    // The kiosk (89971): its words and keypad ink 0.65% of the tablet; drawn elsewhere, 0.94% differs.
    expect(weighted(0.94, 0.65)).toBeGreaterThan(5);
    // A screen that fills its picture is measured as before.
    expect(weighted(1.2, 40)).toBe(1.2);
    expect(weighted(1.2, SPARSE)).toBe(1.2);
    // A blank picture is not divided by nothing.
    expect(Number.isFinite(weighted(0, 0))).toBe(true);
  });
});

describe("a pressed part's handler", () => {
  it("goes after the opening tag's own props, past an arrow inside them", () => {
    const jsx =
      '<WorkRow key={w.id} action={w.rows.map((r) => (<RowAction label="Book" />))} divider />';
    const end = openTagEnd(jsx, 0);
    expect(jsx.slice(end)).toBe("/>");
    expect(openTagEnd('<Button label="a > b">x</Button>', 0)).toBe('<Button label="a > b"'.length);
  });
});

describe("a day and time drawn as its sample is", () => {
  it("names the weekday and leaves the year out when the sample does (Cancel Bodyweight, Wed 9 Dec, 5:30 pm?)", () => {
    const dayTime = DATA.find((d) => d.kind === "day and time");
    expect(dayTime.call("when", "Wed 9 Dec, 5:30 pm")).toBe(
      'formatDayTime(when, { weekday: "short", year: false, zone: timeZone })',
    );
    expect(dayTime.call("when", "9 Dec 2026, 5:30 pm")).toBe(
      "formatDayTime(when, { zone: timeZone })",
    );
  });

  it("keeps a field drawn as words in one state apart from one drawn as a day and time in another", () => {
    // 10150's states: "From the waitlist, today 2:12 pm" (11437) and "Cancel Bodyweight, Wed 9 Dec,
    // 5:30 pm?" (13816) both name {when}: one prop would be given words in one and a moment in the other.
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "10150",
      name: "StaffTimetableView",
      literal: true,
      page: true,
      unwrap: true,
      press: "VisitChip,WorkRow",
      phone: "16465",
      states: "freed=11437,cancelClass=13816",
      out: "packs/bookings/blocks/bookings-staff-timetable/timetable-view.tsx",
    });
    // The freed row's "From the waitlist, …" is the row's data now ({fact2}), so no prop of the
    // screen is given words; the cancel's moment is still a day and time.
    const moment = r.code.match(/formatDayTime\((\w+), \{ weekday: "short", year: false/)?.[1];
    expect(r.code).not.toContain("From the waitlist");
    expect(moment).toBeDefined();
    expect(r.code).not.toMatch(new RegExp(`\\$\\{${moment}\\}`));
  }, 60_000);
});

describe("the frames check's frames", () => {
  it("pictures a dialog frame's shell without its page and what is drawn over it, the overlay too", () => {
    // 12271: the gym's shell, the class's sheet, the dialog's overlay and the AlertDialog.
    const [late] = framesToCheck(["12271"]);
    expect(late.page).toBeDefined();
    const doc = readDocument(late.file);
    const names = late.hide.map((id) => node(doc, Number(id)).name);
    expect(names).toEqual(["page", "ItemSheet", "DialogOverlay", "AlertDialog"]);
    const commands = shellCommands([late], "/out");
    expect(commands.map((c) => c.command)).toEqual(["node.set", "file.export", "edit.undo"]);
    // Unseen rather than hidden, so an auto layout frame (a website's) keeps its shape.
    expect(commands[0].params).toEqual({ ids: late.hide, props: { opacity: 0 } });
    expect(commands[1].params).toMatchObject({
      ids: [late.shot],
      path: "/out/design/12271.shell.png",
    });
    // A website's header, drawn beside its page, is the shell's: it stays in the picture.
    const [late2] = framesToCheck(["27290"]);
    const site = readDocument(late2.file);
    expect(late2.hide.map((id) => node(site, Number(id)).name)).toEqual([
      "Website bookings / desktop",
      "DialogOverlay",
      "Dialog",
    ]);
    // A frame pictured as its page alone has no shell to picture.
    expect(shellCommands(framesToCheck(["10150"]))).toEqual([]);
  }, 60_000);

  it("names a frame the design no longer has as a failure of its own, and keeps the others", () => {
    const config = {
      screens: {
        "waiting-jobs-invoices": {
          file: "design/apps/trade.figcraft",
          view: "apps/screens/waiting/jobs/invoices.tsx#InvoicesView",
          fixture: "apps/screens/waiting/jobs/invoices.fixture.ts",
        },
      },
      frames: [
        // 209593 was the dark invoices before the design redrew them as 305412.
        { id: "209593", screen: "waiting-jobs-invoices", state: "main", theme: "dark" },
        { id: "305412", screen: "waiting-jobs-invoices", state: "main", theme: "dark" },
      ],
    };
    const frames = framesToCheck([], config);
    expect(frames).toHaveLength(2);
    expect(frames[0].missing).toMatch(/has no frame 209593/);
    expect(frames[1].missing).toBeUndefined();
    expect(frames[1].width).toBeGreaterThan(0);
  }, 60_000);
  it("sets a screen's page width (pageWidth) as PageLayout sets it, and refuses one it lacks", () => {
    const screen = (pageWidth) => ({
      screens: {
        "programs-weeks": {
          file: "design/apps/gym.figcraft",
          view: "packs/programs/blocks/programs-builder/weeks-view.tsx#WeeksView",
          fixture: "apps/screens/previews/frames/programs-weeks.ts",
          ...(pageWidth ? { pageWidth } : {}),
        },
      },
      frames: [{ id: "160676", screen: "programs-weeks", state: "main" }],
    });
    expect(framesToCheck([], screen("fluid"))[0].pageMax).toBe("100%");
    expect(framesToCheck([], screen())[0].pageMax).toBeUndefined();
    expect(() => framesToCheck([], screen("wide"))).toThrow(/pageWidth "wide"/);
    // The same value PageLayout gives its fluid width, and the builder screen sets.
    const read = (path) => readFileSync(new URL(`../../../${path}`, import.meta.url), "utf8");
    expect(read("packages/ui/src/components/page-layout.tsx")).toContain(
      `fluid: "${PAGE_MAX.fluid}"`,
    );
    expect(read("packs/programs/blocks/programs-builder/program-editor.tsx")).toContain(
      `"--page-max": "${PAGE_MAX.fluid}"`,
    );
  }, 60_000);
});

describe("a brand's button corner (the library's button-radius), web and phone alike", () => {
  const root = new URL("../../../", import.meta.url);
  const read = (path) => readFileSync(new URL(path, root), "utf8");
  it("is a class packages/ui has: the theme sets --button-radius and Button reads it", () => {
    expect(read("packages/ui/src/styles/globals.css")).toMatch(
      /--button-radius: calc\(var\(--radius\) - 2px\);/,
    );
    const button = read("packages/ui/src/components/button.tsx");
    expect(button).toContain("rounded-[var(--button-radius,var(--radius-md))]");
    expect(button).not.toMatch(/\brounded-md\b/);
    const doc = {
      variables: new Map([
        ["V:br", { id: "V:br", name: "button-radius", collectionName: "Theme", values: {} }],
      ]),
    };
    expect(corner(doc, 0, "V:br").fault).toBeUndefined();
    expect(corner(doc, 0, "V:br").cls).toBe("[var(--button-radius,var(--radius-md))]");
  });
  it("is each brand's on the phone: the Gym's round, the default's 8", () => {
    const css = read("design/tokens/tokens.css");
    const module = brandsModule(css);
    const brands = JSON.parse(
      module.slice(module.indexOf("{"), module.lastIndexOf("} as const") + 1),
    );
    expect(brands.Gym.light.buttonRadius).toBe(999);
    expect(brands["Composable OS"].light.buttonRadius).toBe(8);
    expect(read("blocks/native-base/button.tsx")).toContain("borderRadius: theme.buttonRadius");
  });
});

describe("a part pinned to one width (WorkRow's phone rows in a desk's sheet)", () => {
  it("draws its width classes as the pinnable variants and says its pin on its element", () => {
    const body = pinnable(
      '<div className="flex md:gap-4 max-md:flex-col md:max-lg:px-2"><span className="md:hidden" /></div>',
    );
    expect(body).toBe(
      '<div data-breakpoint={breakpoint} className="flex desk:gap-4 phone:flex-col md:max-lg:px-2"><span className="desk:hidden" /></div>',
    );
  });

  it("is pinned only where the frame's width would pick the other", () => {
    const info = { name: "WorkRow", variant: { breakpoint: "phone", state: "default" } };
    const desk = { mode: "screen", frameWidths: ["desktop", "phone"], variantAt: 0 };
    expect(pinned(desk, info).variant).toEqual({ breakpoint: "phone", state: "default" });
    expect(pinned({ ...desk, variantAt: 1 }, info).variant).toEqual({ state: "default" });
    // Inside a part, the part's own width decides.
    expect(pinned({ mode: "component" }, info).variant).toEqual({ state: "default" });
  });

  it("is the visits to arrange, phone rows in the desk's narrow column (207010)", () => {
    const view = readFileSync(
      new URL("../../../apps/screens/waiting/jobs/visits-to-arrange.tsx", import.meta.url),
      "utf8",
    );
    expect(view).toContain('breakpoint="phone"');
  });
});

describe("a part a link's hole holds, shown by a boolean of its name", () => {
  it("draws PageHeader's count as the PageCount it holds, its number the screen's data", () => {
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "36812",
      name: "VisitsNotContactedView",
      page: true,
      literal: true,
      out: "apps/screens/waiting/jobs/visits-not-contacted.tsx",
    });
    // count={…} is the PageCount in the header's title row, not the boolean that shows it.
    expect(r.code).toContain("count={<PageCount value={pageCount} />}");
    expect(r.code).not.toMatch(/<PageHeader[^>]*\scount\s/);
    // PageCount's code takes its value as a number: the drawn 8 is the screen's, of that type.
    expect(r.code).toContain('pageCount: ComponentProps<typeof PageCount>["value"];');
    // The structure check wants it too: the PageCount is the screen's to draw.
    const doc = readDocument("design/apps/trade.figcraft");
    const [frame] = framesToCheck(["36812"]);
    const want = expected(doc, node(doc, Number(frame.box)), {});
    expect(want.parts.map((p) => p.name)).toContain("PageCount");
  }, 60_000);

  it("leaves the count out when the boolean is off", () => {
    const r = generate({
      file: "design/apps/gym.figcraft",
      id: "171360",
      name: "CoachesView",
      page: true,
      literal: true,
      out: "apps/screens/waiting/programs/coaches.tsx",
    });
    expect(r.code).not.toContain("PageCount");
  }, 60_000);
});

describe("a sample day in a fixture, from the words the design draws", () => {
  it("is in the year its weekday falls on, the nearest to the story's", () => {
    // Tue 5 Jan is 2027 (5 Jan 2026 is a Monday).
    expect(sampleDay("Bookings after Tue 5 Jan")).toBe("2027-01-05");
    expect(sampleDay("Tue 8 Dec")).toBe("2026-12-08");
    expect(sampleDay("Mon 21 Dec")).toBe("2026-12-21");
    expect(sampleDay("Thursday 10 December")).toBe("2026-12-10");
  });
  it("keeps a year the words name, and the story's year without a weekday", () => {
    expect(sampleDay("Tue 5 Jan 2027")).toBe("2027-01-05");
    expect(sampleDay("5 Jan")).toBe("2026-01-05");
    expect(sampleDay("Due 4 Nov")).toBe("2026-11-04");
    expect(sampleDay("no date here")).toBeNull();
  });
});

describe("a nested part the part exposes (an exposed instance)", () => {
  it("gives its words and its checked to the part, as the part's own props", () => {
    // SettingSentence's select and switch are exposed: their value and checked are the part's.
    const r = generate({
      file: "design/library.figcraft",
      id: "SettingSentence",
      out: "packages/ui/src/components/setting-sentence.tsx",
    });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("value?: string;");
    expect(r.code).toContain("checked?: boolean;");
    expect(r.code).toContain("checked = true,");
    expect(r.code).toContain("defaultChecked={checked}");
    // The caller's value, change and options go on the select and the switch (Semantics).
    expect(r.code).toContain("<Select defaultValue={value} {...selectTriggerProps}>");
    expect(r.code).toContain("{...switchProps}");
    expect(r.code).toContain("<SelectValue>{value}</SelectValue>");
    expect(r.code).not.toContain("TODO-words");
  });
  it("is one prop in every variant, and a second of one kind is numbered", () => {
    // A letterhead's desktop and phone PaperHead give one title, which it must be given.
    const head = generate({
      file: "design/apps/trade.figcraft",
      id: "204391",
      name: "Letterhead",
      literal: true,
      out: "packs/jobs/blocks/jobs-parts/letterhead.tsx",
    });
    expect(head.code).toContain("title: string;");
    expect(head.code).not.toContain("title2");
    expect(head.code).not.toContain("Tax invoice");
    // A field pair's two fields: label and value, then label2 and value2.
    const pair = generate({
      file: "design/apps/trade.figcraft",
      id: "139170",
      name: "FieldPair",
      literal: true,
      out: "packs/jobs/blocks/jobs-parts/field-pair.tsx",
    });
    expect(pair.code).toContain("<FieldLabel>{label}</FieldLabel>");
    expect(pair.code).toContain("<FieldLabel>{label2}</FieldLabel>");
    expect(pair.code).toContain("<Select defaultValue={value2}>");
    // Hidden by the part's hasDescription, its description need not be given.
    expect(pair.code).toContain("description?: string;");
  });
  it("is given on a screen what the nested part draws there", () => {
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "219525",
      name: "JobsSettingsView",
      words: "@composable-os/pack-jobs/messages",
      phone: "220037",
      page: true,
      out: "apps/screens/waiting/jobs/settings.tsx",
    });
    expect(r.faults).toEqual([]);
    // Each sentence's words are its own keys, so the sentences are drawn one by one; the value a
    // pick shows is the screen's data.
    expect(r.code).toMatch(/value=\{value2\}/);
    const data = JSON.stringify(r.fixture);
    expect(data).toContain('"value2":"2 tries"');
    // A switch is on or off as the business chose: its checked is the screen's data, the design's
    // value only the fixture's sample (never one choice drawn for every business).
    expect(r.code).toMatch(/^\s+checked=\{checked\}$/m);
    expect(r.code).toMatch(/^\s+checked: boolean;$/m);
    expect(r.code).not.toMatch(/^\s+checked$/m);
    expect(data).toContain('"checked":true');
  });
});

describe("children merged across states", () => {
  const el = (...keys) => ({
    key: "root",
    tokens: [],
    children: keys.map((key) => ({ key, tokens: [], children: [] })),
  });
  it("are written in an order every state agrees with: a sheet before the dialog drawn over it", () => {
    // The week (S, T), the late cancel's dialog alone (D), the in-time cancel's sheet then dialog.
    const m = merge(
      new Map([
        [0, el("S", "T")],
        [1, el("D")],
        [2, el("S", "D")],
      ]),
    );
    expect(m.children.map((c) => [...c.per.values()][0].key)).toEqual(["S", "D", "T"]);
  });
  it("keep the first-seen order where the states disagree", () => {
    const m = merge(
      new Map([
        [0, el("A", "B")],
        [1, el("B", "A")],
      ]),
    );
    expect(m.children.map((c) => [...c.per.values()][0].key)).toEqual(["A", "B"]);
  });
});

describe("words with values on a screen (stage 96 step 13)", () => {
  it("gives a nested part the zone its clock is read in, and the values its words hold", () => {
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "139958",
      name: "NextVisit",
      native: true,
      words: "@composable-os/pack-jobs/messages",
      out: "packs/jobs/blocks/jobs-native-parts/next-visit.tsx",
    });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain('{t("trade.myDay.visitCount", { n, total })}');
    expect(r.code).toMatch(/n: number;/);
    expect(r.code).toContain("<Arrival minutes={minutes} time={time} timeZone={timeZone} />");
    // The part formats its own clock: it is given the moment, not words.
    expect(r.code).not.toContain("formatClock");
  });

  it("draws a row's words with values only when the row gives them (a chip's window ends)", () => {
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "66282",
      name: "WeekByPersonView",
      press: "VisitChip,PersonBand",
      phone: "66829",
      page: true,
      words: "@composable-os/pack-jobs/messages",
      out: "packs/jobs/blocks/jobs-schedule/week-view.tsx",
    });
    expect(r.faults).toEqual([]);
    expect(r.code).toMatch(/visitChip\.ends\s*\?\s*t\("trade\.schedule\.chip\.windowEnds", \{/);
    expect(r.code).toMatch(/ends\?: string;/);
  });

  it("takes an option's value as data, not words (an OptionCard's person)", () => {
    const r = generate({
      file: "design/apps/trade.figcraft",
      id: "72007",
      name: "BookVisitView",
      press: "OptionCard",
      page: true,
      unwrap: true,
      draw: "PageHeader,body",
      words: "@composable-os/pack-jobs/messages",
      out: "packs/jobs/blocks/jobs-schedule/book-view.tsx",
    });
    expect(r.faults).toEqual([]);
    expect(r.code).toContain("value={optionCard.value}");
  });
  it("keeps a word key whole in a row whose field shares its last name (a panel's Levels)", () => {
    const r = generate({
      ...parseSpec(
        "design/apps/gym.figcraft#152300 --name BuilderView --phone 177074 --page --states selected=152752,eachSet=152978,noSets=153656,notInBank=153882,phaseBegins=157709,adding=157935,rowMenu=158161,nothingToCheck=158387,publishCheck=162555,published=162781,assign=163007,notSaved=166044,unreadable=166270,longNames=166496,newProgram=165818,selected@phone=177076 --words @composable-os/pack-programs/messages",
      ),
      out: "packs/programs/blocks/programs-builder/builder-view.tsx",
    });
    expect(r.code).toContain("{sidePanel.levels}");
    expect(r.code).toContain('t("gym.programs.levels")');
    expect(r.code).not.toContain("gym.programs.sidePanel.");
  });
});
