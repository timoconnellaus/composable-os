// Counts kept on the phone (stage 105 step 5): what a stocktake shows while counts wait, which
// failed counts are the host's refusal, and what one person's phone keeps.

import { ApiError, type KeptWrite, NetworkError } from "@composable-os/client";
import { describe, expect, it } from "vitest";
import {
  countRefused,
  createKeptCounts,
  type KeptCount,
  rememberedStocktake,
  rememberStocktake,
  type StocktakeDetail,
  withKeptCounts,
} from "../client/index.ts";

const line = (partId: string, counted: number, extra: Record<string, unknown> = {}) => ({
  id: `line_${partId}`,
  partId,
  name: partId,
  code: null,
  unit: null,
  counted,
  recorded: 10,
  moved: 0,
  final: counted,
  difference: counted - 10,
  countedBy: "usr_a",
  countedByName: "A",
  countedAt: "2026-12-22T01:00:00.000Z",
  firstCountedByName: null,
  ...extra,
});
const take = (lines: ReturnType<typeof line>[]) =>
  ({
    id: "take_1",
    state: "counting",
    place: { id: "van", name: "Van 2" },
    lines,
    notCounted: [{ partId: "tape", name: "Tape", code: null, unit: null, onHand: 4 }],
    partsCounted: lines.length,
    partsLeft: 1,
  }) as unknown as StocktakeDetail;
const kept = (partId: string, counted: number, countedAt: string): KeptWrite<KeptCount> => ({
  id: `c_${partId}_${counted}`,
  kind: "count",
  at: countedAt,
  refusal: null,
  input: {
    stocktakeId: "take_1",
    partId,
    counted,
    countId: `c_${partId}_${counted}`,
    countedAt,
    name: partId,
    unit: null,
  },
});

describe("a stocktake with counts kept on the phone", () => {
  it("works out what finishing would set from the kept count and what moved since", () => {
    const shown = withKeptCounts(take([line("hose", 6, { moved: -2, final: 4 })]), [
      kept("hose", 9, "2026-12-22T02:00:00.000Z"),
    ]);
    expect(shown.detail.lines[0]).toMatchObject({ counted: 9, final: 7, difference: -1 });
    expect([...shown.notSent]).toEqual(["hose"]);
  });

  it("leaves a count the host holds from later than the kept one", () => {
    const shown = withKeptCounts(take([line("hose", 6)]), [
      kept("hose", 9, "2026-12-22T00:30:00.000Z"),
    ]);
    expect(shown.detail.lines[0]).toMatchObject({ counted: 6 });
    expect(shown.notSent.size).toBe(0);
  });

  it("draws a part not yet counted at the host as counted", () => {
    const shown = withKeptCounts(take([]), [kept("tape", 3, "2026-12-22T02:00:00.000Z")]);
    expect(shown.detail.lines[0]).toMatchObject({ partId: "tape", counted: 3, recorded: 4 });
    expect(shown.detail.notCounted).toEqual([]);
    expect(shown.detail).toMatchObject({ partsCounted: 1, partsLeft: 0 });
  });
});

describe("a count that failed", () => {
  const tool = (code: string) => new ApiError("extension_error", "No", 502, { code });
  it("is refused when the tool or the host judged it", () => {
    expect(countRefused(tool("conflict"))).toBe(true);
    expect(countRefused(tool("forbidden"))).toBe(true);
    expect(countRefused(new ApiError("forbidden", "No", 403))).toBe(true);
  });
  it("waits when it did not get through or the tool did not run", () => {
    expect(countRefused(new NetworkError("No signal"))).toBe(false);
    expect(countRefused(tool("crashed"))).toBe(false);
    expect(countRefused(tool("timeout"))).toBe(false);
    expect(countRefused(new ApiError("extension_error", "No", 502))).toBe(false);
    expect(countRefused(new ApiError("sign_in_again", "No", 401))).toBe(false);
    expect(countRefused(new ApiError("internal", "No", 500))).toBe(false);
    expect(countRefused(new TypeError("bug"))).toBe(false);
  });
});

describe("what one person's phone keeps", () => {
  const phone = () => {
    const text = new Map<string, string>();
    return {
      text,
      storage: {
        getItem: async (key: string) => text.get(key) ?? null,
        setItem: async (key: string, value: string) => void text.set(key, value),
      },
    };
  };
  const count = async () => undefined;

  it("is kept apart for each person, and forgotten on signing out", async () => {
    const { storage } = phone();
    const a = createKeptCounts({ storage, owner: "host.a", count });
    const b = createKeptCounts({ storage, owner: "host.b", count });
    await rememberStocktake(a.storage, take([line("hose", 6)]));
    expect(await rememberedStocktake(a.storage, { placeId: "van" })).toMatchObject({
      id: "take_1",
    });
    expect(await rememberedStocktake(b.storage, { placeId: "van" })).toBeNull();
    expect(await rememberedStocktake(b.storage, { stocktakeId: "take_1" })).toBeNull();
    await a.forget();
    expect(await rememberedStocktake(a.storage, { stocktakeId: "take_1" })).toBeNull();
  });

  it("lets the oldest answers go", async () => {
    const { storage, text } = phone();
    const a = createKeptCounts({ storage, owner: "host.a", count });
    for (let i = 0; i < 45; i++) await a.storage.setItem(`read.${i}`, "x");
    expect(await a.storage.getItem("read.0")).toBe("");
    expect(await a.storage.getItem("read.44")).toBe("x");
    expect([...text.values()].filter((v) => v === "x")).toHaveLength(40);
  });

  it("shows nothing for text it did not write", async () => {
    const { storage } = phone();
    const a = createKeptCounts({ storage, owner: "host.a", count });
    await a.storage.setItem("open.van", "take_1");
    await a.storage.setItem("stocktake.take_1", JSON.stringify({ id: "take_1", lines: "no" }));
    expect(await rememberedStocktake(a.storage, { placeId: "van" })).toBeNull();
  });
});
