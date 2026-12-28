// Getting in (stage 169): what `me.getIn` and `me.getIn.code` answer, and their hooks, for a
// customer's app. The host decides who may come in and says why not in one sentence; nothing here
// works that out, and nothing here keeps the door code: it is a mutation's answer, held by the
// screen that shows it and forgotten with it.
import { type ClientHolding, type PackClient, packHooks, type UseMutation } from "./hooks.ts";

/** What puts a reason right. `wait`: nothing but the time. `health`: Your health, in the account. */
export type DoorStep =
  | "message"
  | "pay"
  | "sign"
  | "birth_date"
  | "book"
  | "plans"
  | "wait"
  | "health";

/** Why they may not come in now: the host's one sentence, and the step that fixes it. */
export interface DoorReason {
  code: string;
  words: string;
  step: DoorStep;
  /** When it ends by itself, when that is known. */
  from: string | null;
  documentIds: string[];
}

/** What to know when nobody is on. */
export interface DoorHelp {
  emergency: string | null;
  phone: string | null;
  defibrillator: string | null;
  firstAid: string | null;
  address: string | null;
}

/** What `me.getIn` answers. */
export interface GetIn {
  location: { id: string; name: string; timezone: string };
  /**
   * `door`: doors that open by themselves. `code`: one door code. `tablet`: hold your own code up
   * to it. Null: staff let you in.
   */
  way: "door" | "code" | "tablet" | null;
  /** The doors they may open from the app now, when they are at them. */
  doors: { id: string; name: string }[];
  /** They can have a code of their own for the doors. */
  ownCode: boolean;
  /** Their cards that were stopped lately, by the end of the number. */
  stopped: { label: string; at: string }[];
  /** Whether to show Get in at all. */
  button: boolean;
  comeIn: boolean;
  reason: DoorReason | null;
  at: string;
  open: boolean | null;
  nobodyOn: boolean;
  staffFrom: string | null;
  help: DoorHelp | null;
}

/** What `me.getIn.code` answers. */
export interface DoorCode {
  code: string | null;
  /** How many seconds it may stay on the screen without asking again. */
  showFor: number | null;
  /** Said the first time this person sees it: what bringing someone in leads to. */
  warning: string | null;
  reason: DoorReason | null;
}

/** Where a phone is, as it says itself: metres of accuracy. */
export interface PhonePlace {
  lat: number;
  lng: number;
  accuracy: number;
}

/**
 * Asks the phone where it is, for the one press that opens a door: `refused` when its owner said
 * the app may not know, null when the phone can't say.
 */
export type AskWhere = () => Promise<PhonePlace | "refused" | null>;

/** What `me.door.open` answers. `far`: not at the door. */
export interface DoorOpened {
  result: "open" | "no" | "far";
  reason: DoorReason | null;
}

/** What `me.door.code` answers: a code of their own. */
export interface OwnDoorCode {
  code: string | null;
  /** Just made: the doors know it within a minute. */
  fresh: boolean;
  showFor: number | null;
  reason: DoorReason | null;
}

/** The operations this entry calls, as the generated client types them. */
export type DoorOperations = {
  "me.getIn": { kind: "query"; input: { location?: string }; output: GetIn };
  "me.getIn.code": { kind: "mutation"; input: { location?: string }; output: DoorCode };
  "me.door.open": {
    kind: "mutation";
    input: { door: string; at: PhonePlace };
    output: DoorOpened;
  };
  "me.door.code": {
    kind: "mutation";
    input: { location?: string; another?: boolean };
    output: OwnDoorCode;
  };
};

export const DOOR_HOOKS_CALL = {
  useGetIn: ["me.getIn"],
  useDoorCode: ["me.getIn.code"],
  useOpenDoor: ["me.door.open"],
  useOwnDoorCode: ["me.door.code"],
} as const;

/** Why a door didn't open or a code didn't come: the host's sentence, or that it did not go. */
export function doorErrorWords(error: unknown): string {
  const e = error !== null && typeof error === "object" ? (error as Record<string, unknown>) : null;
  if (e?.code === "conflict" && typeof e.message === "string" && e.message) return e.message;
  return "We could not reach the door. Check your connection and try again.";
}

/** The app's `useQuery`, as far as these hooks use it. */
export type DoorUseQuery = <T>(options: {
  queryKey: readonly unknown[];
  queryFn: () => Promise<T>;
  refetchInterval?: number;
}) => { data: T | undefined; isPending: boolean; error: unknown; refetch?: () => unknown };

/** How often an open app asks again, so the button comes and goes with a booking and the hours. */
const ASK_AGAIN_MS = 60_000;

/** Hooks for a React or React Native app: `const door = createDoorHooks(react, api)`. */
export function createDoorHooks<C extends ClientHolding>(
  react: { useQuery: DoorUseQuery; useMutation: UseMutation },
  client: C,
) {
  return packHooks(client, DOOR_HOOKS_CALL, (api: PackClient<DoorOperations>) => ({
    /** Whether you may come in now, at a location or at your own, and if not the first reason. */
    useGetIn: (location?: string) =>
      react.useQuery({
        ...api.query("me.getIn", location ? { location } : {}),
        refetchInterval: ASK_AGAIN_MS,
      }),
    /** The door code, asked for afresh each time: never kept in the app's cache. */
    useDoorCode: () => react.useMutation({ ...api.mutation("me.getIn.code"), gcTime: 0 }),
    /** Opens a door they are at. Where the phone was goes with the call and is kept nowhere. */
    useOpenDoor: () => react.useMutation({ ...api.mutation("me.door.open"), gcTime: 0 }),
    /** A code of their own, asked for afresh each time like the door code. */
    useOwnDoorCode: () => react.useMutation({ ...api.mutation("me.door.code"), gcTime: 0 }),
  }));
}

export type DoorHooks = ReturnType<typeof createDoorHooks<{ operations: DoorOperations }>>;
