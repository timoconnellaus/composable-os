// The tab a record page opens on is the one its loader reads for.
import { expect, it } from "vitest";
import { tabHolding } from "../src/components/record/record-tab-values.ts";

const tabs = [
  { key: "overview", sections: [{ kind: "core", id: "attention" }] },
  { key: "training", sections: [{ kind: "screen", id: "programs.person" }] },
  { key: "money", sections: [{ kind: "view", id: "memberships.personMemberships" }] },
];

it("opens the tab a link names, by its name or by a section it holds", () => {
  expect(tabHolding(tabs, "training")?.key).toBe("training");
  expect(tabHolding(tabs, "x:memberships.personMemberships")?.key).toBe("money");
  expect(tabHolding(tabs, "s:programs.person")?.key).toBe("training");
  expect(tabHolding(tabs, "tasks")?.key).toBe("overview");
});

it("opens the first tab for no name, or one that is gone", () => {
  expect(tabHolding(tabs, undefined)?.key).toBe("overview");
  expect(tabHolding(tabs, "x:gone.list")?.key).toBe("overview");
  expect(tabHolding([], "training")).toBeUndefined();
});
