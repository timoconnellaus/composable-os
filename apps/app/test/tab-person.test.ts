// What a tab kept is there for the same person after signing in again, and gone for another
// (src/lib/tab-person.ts).
import { expect, it } from "vitest";
import { keepTabFor } from "../src/lib/tab-person.ts";

function tab(): Storage {
  const kept = new Map<string, string>();
  return {
    get length() {
      return kept.size;
    },
    key: (i) => [...kept.keys()][i] ?? null,
    getItem: (k) => kept.get(k) ?? null,
    setItem: (k, v) => void kept.set(k, v),
    removeItem: (k) => void kept.delete(k),
    clear: () => kept.clear(),
  };
}

it("keeps a tab's unsaved work for the person whose it is, and for nobody else", () => {
  const storage = tab();
  storage.setItem("before", "kept");
  keepTabFor("usr_a", storage);
  expect(storage.getItem("before")).toBe("kept");
  storage.setItem("work", "a's");
  keepTabFor("usr_a", storage);
  expect(storage.getItem("work")).toBe("a's");
  keepTabFor("usr_b", storage);
  expect(storage.getItem("work")).toBeNull();
  storage.setItem("work", "b's");
  keepTabFor("usr_b", storage);
  expect(storage.getItem("work")).toBe("b's");
});
