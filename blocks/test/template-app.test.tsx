// What the client template's phone app does before and around its screens
// (templates/client/apps/mobile/src): where a link into it and a pressed alert go, when it asks to
// show alerts, and which of its two looks it wears.
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  alertLink,
  openOf,
  type Permission,
  phoneAlerts,
  tookAPlace,
} from "../../templates/client/apps/mobile/src/alerts.ts";
import { linkOf } from "../../templates/client/apps/mobile/src/link.ts";

// The phone's own parts, which src/phone.ts passes in: these tests have a phone of their own.
vi.mock("../../templates/client/apps/mobile/src/phone.ts", () => ({
  phone: null,
  firstPressed: () => null,
  onPressed: () => () => undefined,
}));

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

describe("alerts on this phone", () => {
  /** A phone whose owner answers `answer` when asked, and a host that knows what it was told. */
  function aPhone(options: { answer?: Permission; permission?: Permission; available?: boolean }) {
    const at = {
      permission: options.permission ?? ("unasked" as Permission),
      asked: 0,
      token: "token-1",
      forgotten: 0,
      signedIn: true,
      offline: false,
      registered: null as string | null,
      calls: [] as string[],
    };
    let newToken = () => {};
    const alerts = phoneAlerts({
      appVersion: "1.2.0",
      session: {
        signedIn: async () => at.signedIn,
        api: {
          call: async (name: string, input: { token?: string }) => {
            if (at.offline) throw new Error("offline");
            at.calls.push(name);
            if (name === "me.phone.register") at.registered = input.token ?? null;
            if (name === "me.phone.remove") at.registered = null;
            return { available: options.available ?? true, registered: at.registered !== null };
          },
        },
      } as never,
      phone: {
        permission: async () => at.permission,
        ask: async () => {
          at.asked += 1;
          at.permission = options.answer ?? "granted";
          return at.permission;
        },
        token: async () => ({ platform: "ios", token: at.token }),
        onNewToken: (changed) => {
          newToken = changed;
          return () => undefined;
        },
        forget: async () => {
          at.forgotten += 1;
        },
      },
    });
    return { at, alerts, newToken: () => newToken() };
  }

  it("asks nothing as the app opens, and asks once a place is taken", async () => {
    const { at, alerts } = aPhone({});
    await alerts.refresh();
    expect([at.asked, at.registered, alerts.state()]).toEqual([0, null, "off"]);
    await Promise.all([alerts.placeTaken(), alerts.placeTaken()]);
    expect([at.asked, at.registered, alerts.state()]).toEqual([1, "token-1", "on"]);
  });

  it("remembers a no: it never asks again, and Account sends them to the phone's settings", async () => {
    const { at, alerts } = aPhone({ answer: "denied" });
    await alerts.placeTaken();
    await alerts.placeTaken();
    await alerts.turnOn();
    expect([at.asked, at.registered, alerts.state()]).toEqual([1, null, "blocked"]);
    // Allowed in the phone's settings since: on, with no question.
    at.permission = "granted";
    await alerts.refresh();
    expect([at.asked, at.registered, alerts.state()]).toEqual([1, "token-1", "on"]);
    // And turned off there again: the host is told to stop.
    at.permission = "denied";
    await alerts.refresh();
    expect([at.registered, alerts.state()]).toEqual([null, "blocked"]);
  });

  it("asks nobody for a business that sends no alerts, or while signed out", async () => {
    const none = aPhone({ available: false });
    await none.alerts.placeTaken();
    expect([none.at.asked, none.alerts.state()]).toEqual([0, "none"]);
    const out = aPhone({});
    out.at.signedIn = false;
    await out.alerts.placeTaken();
    expect([out.at.asked, out.at.calls]).toEqual([0, []]);
  });

  it("tells the host a token once, and again when it changes or a new sign-in needs it", async () => {
    const { at, alerts, newToken } = aPhone({ permission: "granted" });
    const told = () => at.calls.filter((c) => c === "me.phone.register").length;
    await alerts.refresh();
    await alerts.refresh();
    expect(told()).toBe(1);
    at.token = "token-2";
    newToken();
    await alerts.refresh();
    expect([told(), at.registered]).toEqual([2, "token-2"]);
    // Signing in again in place ended the sign-in the phone was tied to.
    at.registered = null;
    await alerts.refresh();
    expect(told()).toBe(3);
  });

  it("signing out gives the token up on the phone too, with or without a signal", async () => {
    const { at, alerts } = aPhone({ permission: "granted" });
    await alerts.refresh();
    at.offline = true;
    await alerts.refresh();
    expect(alerts.state()).toBe("on");
    await alerts.signedOut();
    expect([at.forgotten, alerts.state()]).toEqual([1, "none"]);
  });

  it("a place taken is what a booking operation answers", () => {
    expect(tookAPlace({ result: "booked", bookingId: "bk_1" })).toBe(true);
    expect(tookAPlace({ result: "waiting", position: 2 })).toBe(true);
    for (const answer of [{ result: "refused" }, { result: "cancelled" }, null, undefined, "ok"]) {
      expect(tookAPlace(answer)).toBe(false);
    }
  });
});

describe("a pressed alert", () => {
  const tabs = ["home", "calendar", "account"] as const;
  const open = { screen: "timetable", object: "bookings.booking", id: "bk_9f-2" };
  const pressed = (request: object) => ({ notification: { request } });

  it("opens the booking it is about, wherever the platform keeps it", () => {
    for (const request of [
      // Expo's own place for it, on either platform.
      { content: { data: { open } } },
      // Apple's payload as it came.
      { content: { data: null }, trigger: { type: "push", payload: { aps: {}, open } } },
      { trigger: { payload: { aps: {}, body: { open } } } },
      // Google's data, whose values are strings.
      { trigger: { remoteMessage: { data: { title: "…", body: JSON.stringify({ open }) } } } },
    ]) {
      expect(alertLink(openOf(pressed(request)), tabs)).toEqual({ tab: "calendar", at: "bk_9f-2" });
    }
  });

  it("opens a one to one and a booked room by what they are", () => {
    for (const object of ["bookings.appointment", "bookings.roombooking"]) {
      const request = { content: { data: { open: { ...open, object } } } };
      expect(alertLink(openOf(pressed(request)), tabs)).toEqual({
        tab: "calendar",
        at: `${object}:bk_9f-2`,
      });
    }
  });

  it("opens what the business said has changed, in Account", () => {
    const request = {
      content: { data: { open: { screen: "notice", object: "notice", id: "ntc_1" } } },
    };
    expect(alertLink(openOf(pressed(request)), tabs)).toEqual({
      tab: "account",
      at: "changes:ntc_1",
    });
  });

  it("opens Training for an invitation to a grading and how it went", () => {
    for (const object of ["levels.invitation", "levels.result"]) {
      expect(alertLink({ ...open, object }, ["home", "training"] as const)).toEqual({
        tab: "training",
        at: "bk_9f-2",
      });
    }
  });

  it("opens the app and no more for anything else", () => {
    for (const request of [
      {},
      { content: { data: { body: "not JSON" } } },
      { content: { data: { open: { ...open, id: "../settings" } } } },
      { content: { data: { open: { ...open, object: "rooms.booking" } } } },
    ]) {
      expect(alertLink(openOf(pressed(request)), tabs)).toBeNull();
    }
    expect(alertLink(openOf(null), tabs)).toBeNull();
    // An app without that tab.
    expect(alertLink(open, ["home", "account"] as const)).toBeNull();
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
