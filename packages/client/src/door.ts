// Getting in (stage 169): what `me.getIn` and `me.getIn.code` answer, and their hooks, for a
// customer's app. The host decides who may come in and says why not in one sentence; nothing here
// works that out, and nothing here keeps the door code: it is a mutation's answer, held by the
// screen that shows it and forgotten with it.
import { type ClientHolding, type PackClient, packHooks, type UseMutation } from "./hooks.ts";

/** What puts a reason right. `wait`: nothing but the time. */
export type DoorStep = "message" | "pay" | "sign" | "birth_date" | "book" | "plans" | "wait";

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
  /** `code`: one door code. `tablet`: hold your own code up to it. Null: staff let you in. */
  way: "code" | "tablet" | null;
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

/** The operations this entry calls, as the generated client types them. */
export type DoorOperations = {
  "me.getIn": { kind: "query"; input: { location?: string }; output: GetIn };
  "me.getIn.code": { kind: "mutation"; input: { location?: string }; output: DoorCode };
};

export const DOOR_HOOKS_CALL = {
  useGetIn: ["me.getIn"],
  useDoorCode: ["me.getIn.code"],
} as const;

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
  }));
}

export type DoorHooks = ReturnType<typeof createDoorHooks<{ operations: DoorOperations }>>;
