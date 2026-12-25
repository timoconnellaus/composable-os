// What the client template's phone app does before and around its screens
// (templates/client/apps/mobile/src): where a link into it goes, and which of its two looks it wears.
import { afterEach, describe, expect, it, vi } from "vitest";
import { linkOf } from "../../templates/client/apps/mobile/src/link.ts";

const kept = new Map<string, string>();
let locked = false;
vi.mock("../../templates/client/apps/mobile/node_modules/expo-secure-store", () => ({
  getItem: (key: string) => {
    if (locked) throw new Error("The secure store is locked");
    return kept.get(key) ?? null;
  },
  setItemAsync: async (key: string, value: string) => void kept.set(key, value),
  deleteItemAsync: async (key: string) => void kept.delete(key),
}));
afterEach(() => {
  kept.clear();
  locked = false;
});

describe("a link into the app", () => {
  const tabs = ["home", "calendar"] as const;

  it("opens a tab, and there the thing it names", () => {
    expect(linkOf("kestrel://calendar/bk_9f-2", tabs)).toEqual({ tab: "calendar", at: "bk_9f-2" });
    expect(linkOf("kestrel://calendar/", tabs)).toEqual({ tab: "calendar" });
    expect(linkOf("kestrel-staging://home?from=email", tabs)).toEqual({ tab: "home" });
  });

  it("opens nothing for an address that is not one of the app's", () => {
    for (const url of [
      "kestrel://staff-sign-in?code=1",
      "kestrel://rooms/1",
      "kestrel://calendar/bk/1",
      "kestrel://calendar/%2e%2e",
      "https://gym.example/calendar/bk_1",
      "",
    ]) {
      expect(linkOf(url, tabs), url).toBeNull();
    }
  });
});

describe("the look the business chose", () => {
  /** The app opened afresh: what src/look.ts told the theme to wear, and its question to the host. */
  async function opened() {
    vi.resetModules();
    const { keepLook } = await import("../../templates/client/apps/mobile/src/look.ts");
    const { chosenMode } = await import("../native-base/mode.ts");
    return { wears: chosenMode(), keepLook };
  }
  const host = (answer: unknown, signedIn = true) =>
    ({
      signedIn: async () => signedIn,
      api: {
        call: async () => {
          if (answer instanceof Error) throw answer;
          return answer;
        },
      },
    }) as never;

  it("is worn from the next time the app opens", async () => {
    const first = await opened();
    expect(first.wears).toBeNull();
    await first.keepLook(host({ mode: "dark", offered: true }));
    const second = await opened();
    expect(second.wears).toBe("dark");
    // Offline, and signed out: what the phone kept stands.
    await second.keepLook(host(new Error("offline")));
    await second.keepLook(host({ mode: "light", offered: true }, false));
    expect((await opened()).wears).toBe("dark");
    // Nobody has chosen one: the look the app was built with.
    await second.keepLook(host({ mode: null, offered: true }));
    expect((await opened()).wears).toBeNull();
  });

  it("a store that cannot be read, or holds something else, opens in the built look", async () => {
    await (await opened()).keepLook(host({ mode: "dark", offered: true }));
    locked = true;
    expect((await opened()).wears).toBeNull();
    locked = false;
    for (const key of kept.keys()) kept.set(key, "navy");
    expect((await opened()).wears).toBeNull();
  });
});
