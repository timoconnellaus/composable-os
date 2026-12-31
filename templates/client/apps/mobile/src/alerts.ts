// The business's alerts on this phone (stage 148): whether they are on here, the phone's own
// question asked when an alert would first help, and where a pressed one goes.
//
// - The phone's token goes to the host once its owner has allowed alerts, and again whenever the
//   phone platform gives a new one. The host ties it to this device's sign-in (`me.phone.register`),
//   so signing out ends it; `signedOut` ends it on the phone too, for a sign-out with no signal.
// - Nobody is asked as the app opens: only after they book or join a waitlist, once. The phone
//   remembers a no, and Account then shows how to turn alerts on.
//
// No framework and no native module in here: src/phone.ts passes in the phone's notifications, and
// the tests run this file against a phone of their own.
import type { AppLink } from "./blocks/native-app/app-shell.tsx";
import type { HostSession } from "./host.ts";

/** Whether the phone's owner lets the app show alerts: not asked yet, yes or no. */
export type Permission = "unasked" | "granted" | "denied";

/** What the alerts need of the phone (src/phone.ts, over expo-notifications). */
export interface PhoneNotifications {
  permission(): Promise<Permission>;
  /** The phone's own question. Answers without one when it has been asked before. */
  ask(): Promise<Permission>;
  /** The phone platform's token for this app on this phone. */
  token(): Promise<{ platform: "ios" | "android"; token: string }>;
  /** Calls back when the platform gives another one; answers how to stop. */
  onNewToken(changed: () => void): () => void;
  /** Gives the token up, so that nothing sent to it arrives here again. */
  forget(): Promise<void>;
}

/**
 * Alerts on this phone: `none` when the business sends none (or this build takes none), `on`, `off`
 * when they can be turned on here, `blocked` when only the phone's settings can.
 */
export type AlertsState = "none" | "on" | "off" | "blocked";

export interface PhoneAlerts {
  state(): AlertsState;
  /** Calls back when the state changes; answers how to stop. */
  subscribe(changed: () => void): () => void;
  /** Reads where things stand, and tells the host this phone's token when it may. */
  refresh(): Promise<void>;
  /** After a booking or a place on a waitlist: asks, the first time only. */
  placeTaken(): Promise<void>;
  /** The person's own "Turn on". */
  turnOn(): Promise<void>;
  signedOut(): Promise<void>;
}

export function phoneAlerts({
  session,
  phone,
  appVersion,
}: {
  session: Pick<HostSession, "api" | "signedIn">;
  /** Null for a build that takes no alerts (`mobile.app.alerts` in product.ts). */
  phone: PhoneNotifications | null;
  appVersion?: string;
}): PhoneAlerts {
  let state: AlertsState = "none";
  /** The token the host was given in this sign-in: not sent again while it is the same. */
  let told: string | null = null;
  let listening = false;
  const changed = new Set<() => void>();
  const become = (next: AlertsState) => {
    if (next === state) return;
    state = next;
    for (const tell of changed) tell();
  };

  async function look(device: PhoneNotifications, mayAsk: boolean): Promise<void> {
    if (!(await session.signedIn())) return become("none");
    const host = await session.api.call("me.phone.alerts", {});
    if (!host.available) return become("none");
    let permission = await device.permission();
    if (permission === "unasked" && mayAsk) permission = await device.ask();
    if (permission !== "granted") {
      told = null;
      // Turned off in the phone's settings since: the host stops sending here.
      if (host.registered) await session.api.call("me.phone.remove", {});
      return become(permission === "denied" ? "blocked" : "off");
    }
    if (!listening) {
      listening = true;
      device.onNewToken(() => void run(false));
    }
    const { platform, token } = await device.token();
    if (!host.registered || told !== token) {
      await session.api.call("me.phone.register", {
        platform,
        token,
        ...(appVersion ? { appVersion } : {}),
      });
      told = token;
    }
    become("on");
  }

  // One at a time: two at once would ask twice.
  let last: Promise<void> = Promise.resolve();
  function run(mayAsk: boolean): Promise<void> {
    if (!phone) return Promise.resolve();
    // Offline, an older host, or a phone with no push service: as it was, and tried again next time.
    last = last.then(() => look(phone, mayAsk)).catch(() => undefined);
    return last;
  }

  return {
    state: () => state,
    subscribe(fn) {
      changed.add(fn);
      return () => void changed.delete(fn);
    },
    refresh: () => run(false),
    placeTaken: () => (state === "on" ? Promise.resolve() : run(true)),
    turnOn: () => run(true),
    signedOut() {
      told = null;
      become("none");
      last = last.then(() => phone?.forget()).catch(() => undefined);
      return last;
    },
  };
}

/** Whether a call's answer says a place was booked or waited for, as every booking operation does. */
export function tookAPlace(answer: unknown): boolean {
  const result = (answer as { result?: unknown } | null | undefined)?.result;
  return result === "booked" || result === "waiting";
}

/** What an alert is about, as the host sent it. */
export interface AlertOpen {
  screen: string;
  object: string;
  id: string;
}

function openIn(value: unknown): AlertOpen | null {
  let data = value;
  if (typeof data === "string") {
    try {
      data = JSON.parse(data);
    } catch {
      return null;
    }
  }
  if (!data || typeof data !== "object") return null;
  const { open, body } = data as { open?: unknown; body?: unknown };
  const o = open as Partial<AlertOpen> | undefined;
  if (
    o &&
    typeof o.screen === "string" &&
    typeof o.object === "string" &&
    typeof o.id === "string" &&
    /^[\w-]{1,80}$/.test(o.id)
  ) {
    return { screen: o.screen, object: o.object, id: o.id };
  }
  // Both platforms carry it in `body` too: an object from Apple, JSON from Google.
  return body === undefined ? null : openIn(body);
}

/** What a pressed alert is about, wherever its platform keeps it; null for one that says nothing. */
export function openOf(response: unknown): AlertOpen | null {
  const request = (
    response as {
      notification?: {
        request?: {
          content?: { data?: unknown };
          trigger?: { payload?: unknown; remoteMessage?: { data?: unknown } | null } | null;
        };
      };
    } | null
  )?.notification?.request;
  return (
    openIn(request?.content?.data) ??
    openIn(request?.trigger?.payload) ??
    openIn(request?.trigger?.remoteMessage?.data)
  );
}

/**
 * The tab that shows a record an alert is about, and what opens it there. Add your own packs'
 * records. The calendar takes a class booking by its id alone and any other entry as `kind:id`;
 * Home opens a group's chat and a private one over itself.
 */
const TAB_OF: Readonly<Record<string, { tab: string; at: (id: string) => string }>> = {
  "bookings.booking": { tab: "calendar", at: (id) => id },
  "bookings.appointment": { tab: "calendar", at: (id) => `bookings.appointment:${id}` },
  // The bell a member has on a full class: Book opens the class it is on.
  "bookings.placebell": { tab: "book", at: (id) => id },
  // The update a coach asks for is at the top of Training.
  "programs.updatedue": { tab: "training", at: (id) => id },
  // What the business told them has changed (stage 188), which Account keeps.
  notice: { tab: "account", at: (id) => `changes:${id}` },
  "bookings.roombooking": { tab: "calendar", at: (id) => `bookings.roombooking:${id}` },
  "levels.invitation": { tab: "training", at: (id) => id },
  "levels.result": { tab: "training", at: (id) => id },
  "community.group": { tab: "home", at: (id) => `group:${id}` },
  conversation: { tab: "home", at: (id) => `chat:${id}` },
};

/** Where a pressed alert goes among the app's tabs; null for one with no screen here. */
export function alertLink<K extends string>(
  open: AlertOpen | null,
  tabs: readonly K[],
): AppLink<K> | null {
  const shown = open ? TAB_OF[open.object] : undefined;
  const tab = tabs.find((key) => key === shown?.tab);
  return open && shown && tab ? { tab, at: shown.at(open.id) } : null;
}
