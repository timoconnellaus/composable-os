// More than one location (stage 168), as a client app says it: the locations to choose between,
// one location's page, the member's home, and when a time needs its zone said. With one location
// nothing here is shown. What works where, and what it costs there, is the host's.
import {
  formatClock,
  formatDay,
  formatMinor,
  sameWallClock,
  viewerTimeZone,
} from "@composable-os/sdk/display";
import {
  type ClientHolding,
  type PackClient,
  packHooks,
  type UseMutation,
  type UseQuery,
} from "./hooks.ts";
import { type OpeningNow, openLine, openNowWord, staffedLine } from "./hours.ts";

/** A location to choose. */
export interface ShownLocation {
  id: string;
  name: string;
  shortName: string | null;
  address: string | null;
  timezone: string;
}

/** What a location's own page says. */
export interface LocationPage extends ShownLocation {
  phone: string | null;
  mapUrl: string | null;
  photo: string | null;
  gettingThere: string | null;
  has: { id: string; label: string }[];
}

/** One payment as it is now and as it would be with another home. */
export interface HomePrice {
  subscriptionId: string;
  title: string;
  was: number;
  amount: number;
  currency: string;
  every: { interval: "week" | "month" | "year"; count: number };
  from: string;
}
export interface HomeLocation {
  location: string | null;
  chosen: boolean;
  prices: HomePrice[];
  canChange: boolean;
  from: string | null;
}

/** "$32 a week now, $27 a week from 3 Mar 2027": one payment, before moving home. */
export function homePriceLine(p: HomePrice): string {
  const { interval, count } = p.every;
  const every = count === 1 ? `a ${interval}` : `every ${count} ${interval}s`;
  return (
    `${formatMinor(p.was, p.currency)} ${every} now, ` +
    `${formatMinor(p.amount, p.currency)} ${every} from ${formatDay(p.from)}`
  );
}

/** A phone number as a link a phone can call. */
export const callUrl = (phone: string): string => `tel:${phone.replace(/[^\d+]/g, "")}`;

/** The locations worth showing: none while there is one, so nothing needs to ask again. */
export const locationsToPick = (items: readonly ShownLocation[] | undefined): ShownLocation[] =>
  items && items.length > 1 ? [...items] : [];

/**
 * The location a screen opens on: the one last looked at on this phone while it is still there,
 * else the member's home, else the first. Null with one location: nothing is chosen.
 */
export function locationOn(
  items: readonly ShownLocation[] | undefined,
  kept: string | null | undefined,
  home: string | null | undefined,
): string | null {
  const pick = locationsToPick(items);
  if (!pick.length) return null;
  const there = (id: string | null | undefined) => pick.find((l) => l.id === id)?.id;
  return there(kept) ?? there(home) ?? (pick[0] as ShownLocation).id;
}

/** A zone's name at a moment, as people there say it: "AEST", "GMT+8". */
export function zoneWord(iso: string, zone: string, locale = "en-AU"): string {
  const parts = new Intl.DateTimeFormat(locale, {
    timeZone: zone,
    timeZoneName: "short",
  }).formatToParts(new Date(iso));
  return parts.find((p) => p.type === "timeZoneName")?.value ?? zone;
}

/** A time on the location's own clock, with the zone's name when this device's clock differs. */
export function clockAt(iso: string, zone: string, viewer: string = viewerTimeZone()): string {
  const clock = formatClock(iso, zone);
  return sameWallClock(iso, zone, viewer) ? clock : `${clock} ${zoneWord(iso, zone)}`;
}

/**
 * The location a member last looked at, kept on their phone and the same on every tab. The app
 * gives it where to keep it: `read` as the app opens, `write` when they pick another.
 */
export interface KeptLocation {
  get: () => string | null;
  set: (id: string) => void;
  subscribe: (changed: () => void) => () => void;
}
export function keptLocation(store: {
  read: () => string | null;
  write: (id: string) => void;
}): KeptLocation {
  let id: string | null | undefined;
  const heard = new Set<() => void>();
  return {
    get: () => {
      if (id === undefined) id = store.read();
      return id;
    },
    set: (next) => {
      if (next === id) return;
      id = next;
      store.write(next);
      for (const changed of heard) changed();
    },
    subscribe: (changed) => {
      heard.add(changed);
      return () => heard.delete(changed);
    },
  };
}

/** "Harbour Road is open now, staffed until 7:30 pm" without its name: the line under it. */
export function locationNowLine(now: OpeningNow | undefined): string {
  if (!now) return "";
  const zone = now.location.timezone;
  const open = now.open.now ? openNowWord(now.open) : openLine(now.open, now.at, zone);
  const staffed = now.open.now === false ? "" : staffedLine(now.staffed, now.at, zone);
  if (!open || !staffed) return open || staffed;
  return `${open}, ${staffed.charAt(0).toLowerCase()}${staffed.slice(1)}`;
}

/** The operations this entry calls, as the generated client types them. */
export type LocationOperations = {
  "location.shown": {
    kind: "query";
    input: Record<string, never>;
    output: { items: ShownLocation[]; home: string | null };
  };
  "location.page": { kind: "query"; input: { id: string }; output: LocationPage };
  "me.location.get": {
    kind: "query";
    input: { personId?: string; to?: string };
    output: HomeLocation;
  };
  "me.location.set": {
    kind: "mutation";
    input: {
      location: string;
      personId?: string;
      prices?: { subscriptionId: string; amount: number }[];
    };
    output: Omit<HomeLocation, "canChange" | "from">;
  };
};

export const LOCATION_HOOKS_CALL = {
  useLocations: ["location.shown"],
  useLocationPage: ["location.page"],
  useHome: ["me.location.get"],
  useSetHome: ["me.location.set"],
} as const;

/** Hooks for a React or React Native app: `const places = createLocationHooks(react, api)`. */
export function createLocationHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  client: C,
) {
  return packHooks(client, LOCATION_HOOKS_CALL, (api: PackClient<LocationOperations>) => ({
    /** The locations to choose between, and the signed-in member's home. */
    useLocations: () => react.useQuery(api.query("location.shown", {})),
    /** One location's page. */
    useLocationPage: (id: string) => react.useQuery(api.query("location.page", { id })),
    /** The member's home, or a child's; with `to`, what moving there would change. */
    useHome: (options: { personId?: string; to?: string } = {}) =>
      react.useQuery(api.query("me.location.get", options)),
    /** Move it: pass the prices `useHome({ to })` showed. */
    useSetHome: () => react.useMutation(api.mutation("me.location.set")),
  }));
}
export type LocationHooks = ReturnType<
  typeof createLocationHooks<{ operations: LocationOperations }>
>;
