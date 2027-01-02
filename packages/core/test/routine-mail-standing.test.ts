// Who stands behind what a tool run writes (ADR 0590, the fourth review): the rules the runner
// applies to a tool's run and carries into a tool it calls, and the marks they give.
import { describe, expect, it } from "vitest";
import {
  callerMarks,
  givenValues,
  type MarkedChange,
  markStatements,
  toolRunStanding,
} from "../src/routine-mail/marks.ts";
import { db } from "./helpers.ts";

describe("a tool's run (the fourth review, M1 and L1)", () => {
  it("a runtime extension's tool a person clicks writes as an AI, keeping no given values (the fifth review)", () => {
    expect(toolRunStanding({ actor: "human" }, "runtime", { name: "Ada", ok: true })).toEqual({
      standing: "ai",
    });
    const shipped = toolRunStanding({ actor: "human" }, "shipped", { name: "Ada" });
    expect(shipped.standing).toBe("host");
    expect(shipped.given?.has("Ada")).toBe(true);
  });

  it("an AI's call writes as an AI with no given values; a person's approval of it gives them", () => {
    expect(toolRunStanding({ actor: "mcp" }, "shipped", { name: "Ada" })).toEqual({
      standing: "ai",
    });
    expect(
      toolRunStanding({ actor: "assistant", approvedBy: "adjudicator" }, "shipped", {}),
    ).toEqual({ standing: "ai" });
    const approved = toolRunStanding({ actor: "mcp", approvedBy: "usr_1" }, "shipped", {
      name: "Ada",
    });
    expect(approved.standing).toBe("host");
    expect(approved.given?.has("Ada")).toBe(true);
  });

  it("a tool called by a run writes no better than that run, with that run's person's values", () => {
    // An AI's run (a runtime tool's) carries no given values into a tool it calls.
    const ai = callerMarks({ actor: "extension", markStanding: "ai", markGiven: new Set(["Ada"]) });
    expect(ai).toEqual({ markStanding: "ai" });
    expect(toolRunStanding({ actor: "extension", ...ai }, "shipped", { name: "Ada" })).toEqual({
      standing: "ai",
    });
    // A shipped pack's run carries its person's values; the called tool's own input is never theirs.
    const host = callerMarks({
      actor: "extension",
      markStanding: "host",
      markGiven: new Set(["Ada"]),
    });
    const inner = toolRunStanding({ actor: "extension", ...host }, "shipped", { name: "Other" });
    expect(inner.standing).toBe("host");
    expect(inner.given?.has("Ada")).toBe(true);
    expect(inner.given?.has("Other")).toBe(false);
    const automation = toolRunStanding(
      { actor: "automation", ...callerMarks({ actor: "automation", markStanding: "host" }) },
      "shipped",
      { name: "Other" },
    );
    expect(automation).toEqual({ standing: "host" });
    // A person's or an AI's own call carries nothing: the pipeline decides its standing.
    expect(callerMarks({ actor: "human" })).toEqual({});
  });
});

describe("the marks a run's writes leave", () => {
  const change = (id: string, after: Record<string, unknown>): MarkedChange => ({
    object: "x.item",
    id,
    action: "create",
    after,
  });
  const standings = async (
    changes: MarkedChange[],
    standing: "host" | "ai",
    given?: ReadonlySet<string>,
  ) => {
    const statements = await markStatements(db.query, changes, standing, null, "now", given);
    // A marks statement is a raw query (no compile); a delete is a builder.
    const sql = statements.map((s) =>
      "compile" in s && typeof s.compile === "function" ? s.compile() : s,
    ) as unknown as { parameters: readonly unknown[] }[];
    const rows = sql.flatMap((c) => {
      const json = c.parameters.find((p) => typeof p === "string" && p.startsWith("["));
      return json ? (JSON.parse(json as string) as { f: string; s: string }[]) : [];
    });
    return Object.fromEntries(rows.map((r) => [r.f, r.s]));
  };

  it("an AI's run: nothing is a person's, even a value equal to their input (the fifth review)", async () => {
    const marks = await standings(
      [change("rec_a", { name: "Ada", ok: true, note: "Made by the code" })],
      "ai",
      givenValues({ name: "Ada", ok: true }),
    );
    expect(marks).toMatchObject({ name: "ai", ok: "ai", note: "ai", $created: "ai" });
  });

  it("a shipped pack's run: a value equal to the person's input is theirs", async () => {
    const marks = await standings(
      [change("rec_c", { name: "Ada", note: "Made by the code" })],
      "host",
      givenValues({ name: "Ada" }),
    );
    expect(marks).toMatchObject({ name: "person", note: "host", $created: "host" });
  });

  // A new enquiry's first text: staff type the number as people write it (issue #1489).
  const withPhone = (number: string): MarkedChange => ({
    ...change("rec_p", { phones: [{ number, primary: true }] }),
    object: "person",
  });

  it("a shipped pack's run: a number the person typed with spaces is theirs", async () => {
    for (const typed of ["0491 571 804", "(04) 9157-1804", "0491571804"]) {
      const marks = await standings(
        [withPhone(typed)],
        "host",
        givenValues({ person: { firstName: "Ada", mobile: typed } }),
      );
      expect(marks).toMatchObject({
        "phones:0491571804": "person",
        "phones:$primary": "person",
      });
    }
  });

  it("a number the person did not give as a number stays the host's", async () => {
    for (const given of [
      { note: "Call her on 0491 571 804 after five" },
      { mobile: "0491 571 805" },
      { id: "rec_x" },
    ]) {
      const marks = await standings([withPhone("0491 571 804")], "host", givenValues(given));
      expect(marks).toMatchObject({ "phones:0491571804": "host", "phones:$primary": "host" });
    }
  });

  it("an AI's run: a number equal to its input stays the AI's", async () => {
    const marks = await standings(
      [withPhone("0491 571 804")],
      "ai",
      givenValues({ mobile: "0491 571 804" }),
    );
    expect(marks).toMatchObject({ "phones:0491571804": "ai", "phones:$primary": "ai" });
  });

  it("a value a run read back from its storage is the host's at best, never a person's", async () => {
    // The run's person gave nothing that equals it: what the code stored earlier is the code's.
    const marks = await standings(
      [change("rec_b", { name: "Stored earlier" })],
      "host",
      givenValues({ id: "rec_x" }),
    );
    expect(marks.name).toBe("host");
  });
});
