// Stage 87 step 6 (ADR 1090 decision 12 and item 29, Part I): pointing at something in Build's
// preview. The names a page marks are read back as the chip's words and the parts' names, outermost
// first; Build takes what the frame sends only from the frame's window at its origin, in our shape;
// and the names reach the turn's tail: the scripted builder (AI_FAKE_MODEL) answers "what am I
// pointing at?" from its <context> block, and the chat keeps the chips over the message.
import { env } from "cloudflare:workers";
import type { Principal } from "@composable-os/auth";
import { type AssistantEvent, invoke, resolveActingUser } from "@composable-os/core";
import { createCrmDb } from "@composable-os/db";
import { beforeEach, describe, expect, it } from "vitest";
import { fromFrame, PREVIEW_MESSAGE } from "../src/components/build/build-preview.tsx";
import {
  POINT_ATTRIBUTE,
  type Pointed,
  pointAt,
  pointedAt,
  pointedContext,
} from "../src/lib/point.ts";
import type { BuildChatState } from "../src/server/build/agent.ts";
import { type BuilderHttpEnv, handleBuildChat, handleBuildTurn } from "../src/server/build/http.ts";
import { rawSql } from "./database.ts";

/** Just enough of an element for `pointedAt`: an attribute, its parent, its text, `closest`. */
class FakeElement {
  attributes = new Map<string, string>();
  constructor(
    readonly parentElement: FakeElement | null,
    attrs: Record<string, string> = {},
    readonly textContent = "",
  ) {
    for (const [k, v] of Object.entries(attrs)) this.attributes.set(k, v);
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  closest(selector: string): FakeElement | null {
    const attr = /^\[([a-z-]+)\]$/.exec(selector)?.[1];
    let at: FakeElement | null = this;
    while (at) {
      if (attr && at.attributes.has(attr)) return at;
      at = at.parentElement;
    }
    return null;
  }
}
const el = (parent: FakeElement | null, attrs: Record<string, string> = {}, text = "") =>
  new FakeElement(parent, attrs, text);
const at = (e: FakeElement) => pointedAt(e as unknown as Element);

describe("the names a page marks", () => {
  it("keep only what is given", () => {
    const mark = pointAt({ kind: "list", object: "project", label: "Projects board", view: "" });
    expect(JSON.parse(mark[POINT_ATTRIBUTE])).toEqual({
      kind: "list",
      object: "project",
      label: "Projects board",
    });
  });

  it("read back as the part and the parts it sits in, outermost first", () => {
    const page = el(
      null,
      pointAt({ kind: "page", label: "Sales · Projects", place: "sales", tab: "projects" }),
    );
    const board = el(page, pointAt({ kind: "list", object: "project", label: "Projects board" }));
    const column = el(
      board,
      pointAt({ kind: "column", field: "status", column: "active", label: "column Active" }),
    );
    const heading = el(el(column), {}, "Active");
    const pointed = at(heading);
    expect(pointed?.label).toBe("Projects board · column Active");
    expect(pointed?.names.map((n) => n.kind)).toEqual(["page", "list", "column"]);
    expect(pointed?.names[0]).toMatchObject({ place: "sales", tab: "projects" });
    expect(pointed?.names[2]).toMatchObject({ field: "status", column: "active" });
  });

  it("name a row by its record's title, never the text of its cells, and a page by its own", () => {
    const page = el(null, pointAt({ kind: "page", label: "People", path: "/people" }));
    const table = el(page, pointAt({ kind: "list", object: "person", label: "People table" }));
    const row = el(
      table,
      pointAt({ kind: "record", object: "person", record: "per_1", label: "Ada Lovelace" }),
      "AL Ada Lovelace — — 3 Dec 2026, 11:00",
    );
    const cell = el(row, {}, "AL");
    expect(at(cell)?.label).toBe("People table · Ada Lovelace");
    expect(at(page)?.label).toBe("People");
  });

  it("name a mark with no label (not one of ours) by its kind, not its text", () => {
    const page = el(null, pointAt({ kind: "page", label: "People", path: "/people" }));
    const row = el(page, { [POINT_ATTRIBUTE]: '{"kind":"record"}' }, "SC Sample Customer — —");
    expect(at(row)?.label).toBe("record");
  });

  it("skip a mark that is not ours, and point at nothing outside a marked part", () => {
    const page = el(null, pointAt({ kind: "page", label: "Home" }));
    const forged = el(page, { [POINT_ATTRIBUTE]: '{"kind":"script","label":"x"}' });
    const broken = el(forged, { [POINT_ATTRIBUTE]: "{not json" });
    expect(at(broken)?.names.map((n) => n.kind)).toEqual(["page"]);
    expect(at(el(null))).toBeNull();
  });

  it("go to the model as lines it can find them by", () => {
    const pointed: Pointed = {
      label: "Projects board · column Active",
      names: [
        { kind: "page", label: "Sales · Projects", place: "sales", tab: "projects" },
        { kind: "list", label: "Projects board", object: "project" },
        { kind: "column", label: "column Active", field: "status", column: "active" },
      ],
    };
    expect(pointedContext([pointed])).toBe(
      [
        "Pointed at in the preview:",
        '1. Projects board · column Active: page "Sales · Projects" (place sales, tab projects) > list "Projects board" (object project) > column "column Active" (field status, column active)',
      ].join("\n"),
    );
    expect(pointedContext([])).toBe("");
  });
});

describe("what Build takes from the frame (criterion 2)", () => {
  const frame = {} as MessageEventSource;
  const origin = "https://acme-preview.example.com";
  const pointed: Pointed = { label: "Budget", names: [{ kind: "field", field: "budget" }] };
  const message = (over: Partial<Pick<MessageEvent, "source" | "origin" | "data">> = {}) => ({
    source: frame,
    origin,
    data: { type: PREVIEW_MESSAGE, pointed },
    ...over,
  });

  it("takes what was pointed at from the frame's window at the frame's origin", () => {
    expect(fromFrame(message(), frame, origin)).toEqual({ pointed });
    expect(
      fromFrame(message({ data: { type: PREVIEW_MESSAGE, pointing: false } }), frame, origin),
    ).toEqual({ pointing: false });
    expect(
      fromFrame(message({ data: { type: PREVIEW_MESSAGE, ready: true } }), frame, origin),
    ).toEqual({ ready: true });
  });

  it("ignores another origin, another window, another kind of message or another shape", () => {
    expect(fromFrame(message({ origin: "https://evil.example" }), frame, origin)).toBeNull();
    expect(fromFrame(message({ origin: "https://acme.example.com" }), frame, origin)).toBeNull();
    expect(fromFrame(message({ source: {} as MessageEventSource }), frame, origin)).toBeNull();
    expect(fromFrame(message({ data: { type: "other", pointed } }), frame, origin)).toBeNull();
    expect(
      fromFrame(
        message({
          data: { type: PREVIEW_MESSAGE, pointed: { label: "x", names: [{ kind: "x" }] } },
        }),
        frame,
        origin,
      ),
    ).toBeNull();
    expect(fromFrame(message(), frame, null)).toBeNull();
    expect(fromFrame(message(), null, origin)).toBeNull();
  });
});

const ORIGIN = "https://crm.test";
const appEnv = env as unknown as BuilderHttpEnv;
const db = createCrmDb(env.DB);

let n = 0;
async function admin() {
  n += 1;
  const principal: Principal = {
    userId: `auth-point-${Date.now()}-${n}`,
    email: `point-${Date.now()}-${n}@example.com`,
    name: `Pointer ${n}`,
    roles: [],
  };
  const user = await resolveActingUser(db, principal);
  await rawSql.run("UPDATE core_user SET role = 'admin' WHERE id = ?", user.id);
  return { principal, user: { ...user, role: "admin" as const } };
}

async function send(principal: Principal, body: Record<string, unknown>) {
  const response = await handleBuildTurn(
    new Request(`${ORIGIN}/api/build/turn`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN },
      body: JSON.stringify(body),
    }),
    appEnv,
    principal,
  );
  if (response.status !== 200) return { status: response.status, reply: "" };
  const reply = (await response.text())
    .split("\n\n")
    .map((frame) => frame.split("\n").find((l) => l.startsWith("data: ")))
    .filter((l): l is string => Boolean(l))
    .map((l) => JSON.parse(l.slice(6)) as AssistantEvent)
    .filter((e): e is Extract<AssistantEvent, { type: "text" }> => e.type === "text")
    .map((e) => e.delta)
    .join("");
  return { status: 200, reply };
}

beforeEach(async () => {
  const someone = await admin();
  await invoke(
    "build.discard",
    {},
    { actor: "human", user: someone.user, origin: { surface: "ui" }, db },
  );
});

describe("the names reach the turn's tail (criterion 1)", () => {
  it("sends what was pointed at with the message, and the chat keeps its chips", async () => {
    const owner = await admin();
    const pointed: Pointed = {
      label: "Projects board · column Active",
      names: [
        { kind: "page", label: "Sales · Projects", place: "sales", tab: "projects", view: "vw_1" },
        { kind: "list", label: "Projects board", object: "project" },
        { kind: "column", label: "column Active", field: "status", column: "active" },
      ],
    };
    const { status, reply } = await send(owner.principal, {
      text: "What am I pointing at?",
      pointed: [pointed],
    });
    expect(status).toBe(200);
    expect(reply).toContain("You pointed at:");
    expect(reply).toContain(
      '1. Projects board · column Active: page "Sales · Projects" (place sales, tab projects, view vw_1)',
    );
    expect(reply).toContain('column "column Active" (field status, column active)');

    const response = await handleBuildChat(appEnv, owner.principal);
    const state = (await response.json()) as BuildChatState;
    const asked = state.items.filter((i) => i.kind === "user").at(-1);
    expect(asked).toMatchObject({ text: "What am I pointing at?" });
    expect(asked?.pointed).toEqual(["Projects board · column Active"]);
  });

  it("sends nothing when nothing was pointed at", async () => {
    const owner = await admin();
    const { reply } = await send(owner.principal, { text: "What am I pointing at?" });
    expect(reply).toContain("You have not pointed at anything");
  });

  it("refuses names that are not in our shape", async () => {
    const owner = await admin();
    const bad = await send(owner.principal, {
      text: "this",
      pointed: [{ label: "x", names: [{ kind: "page", script: "alert(1)" }] }],
    });
    expect(bad.status).toBe(400);
    const many = await send(owner.principal, {
      text: "this",
      pointed: Array.from({ length: 6 }, (_, i) => ({
        label: `Part ${i}`,
        names: [{ kind: "field", field: `f${i}` }],
      })),
    });
    expect(many.status).toBe(400);
  });
});
