// The doors gatekeeper as a module of the connections process (stage 190, ADR 2500): the business's
// own doors, through its lock company. One resource (`doors://site`), and only the host's own queue
// (`doors`) may use its session: every other caller is refused, not reviewed, so no extension,
// automation or AI ever opens a door. Who may come in, and when, is the host's to decide before it
// comes here (packages/core/src/door/list.ts).
//
// The number of a card, a fob or a code is kept here, sealed with the connection's other secrets, and
// is in no answer, error or log. A person is an id: the company is told no name.
//
// The provider code (the interface, the made-up company) is packages/gatekeeper-doors'.

import { clientOf } from "@composable-os/db/client-environment";
import {
  entriesIn,
  idIn,
  placeIn,
  valueIn,
} from "../../../../../packages/gatekeeper-doors/src/message.ts";
import {
  type DoorsEnv,
  providerFor,
  providerModule,
} from "../../../../../packages/gatekeeper-doors/src/provider.ts";
import { isHostDoors, REFUSED } from "../../../../../packages/gatekeeper-doors/src/queue-class.ts";
import type {
  DoorsSession,
  PersonEntry,
} from "../../../../../packages/gatekeeper-doors/src/types.js";
import TYPES_CODE from "../../../../../packages/gatekeeper-doors/src/types.txt";
import type { AccountContext, Gatekeeper, Session, SessionContext } from "../gatekeeper.ts";

/** The one resource, matching `DOORS_URL` in packages/core/src/door/link.ts. */
const DOORS_URL = "doors://site";

/** As the alerts' settings: a host of many clients has none, so no door opens on the operator's key. */
function doorsEnv(account: AccountContext): DoorsEnv {
  const vars = clientOf(account.vars) === null ? account.vars : {};
  return {
    DOORS_PROVIDER: vars.DOORS_PROVIDER,
    DOORS_FAKE_SECRET: vars.DOORS_FAKE_SECRET,
    BASE_URL: account.baseUrl,
  };
}

const secretOf = (id: string) => `key:${id}`;

/** Someone's entry with the numbers of their keys. */
async function keyed(context: SessionContext, entry: PersonEntry, missing: string[]) {
  const keys: { id: string; kind: "card" | "code"; value: string }[] = [];
  for (const key of entry.keys) {
    const value = await context.secrets.get(secretOf(key.id));
    if (value) keys.push({ ...key, value });
    else missing.push(key.id);
  }
  return { person: entry.person, keys, doors: entry.doors };
}

export const doorsGatekeeper: Gatekeeper = {
  vendor: "doors",

  describe() {
    return { displayName: "Doors", autoProvisionsAccount: true };
  },

  types() {
    return TYPES_CODE;
  },

  async provision() {
    // Nothing to make: the company and its key are the deployment's settings.
  },

  async describeAccount() {
    return { label: "Doors" };
  },

  /** Nothing to revoke here: the key belongs to the deployment. */
  async revoke() {},

  async supportedResources() {
    return [
      {
        urlPattern: DOORS_URL,
        title: "The doors",
        description:
          "The business's own doors, with its own key to its lock company. Only the host opens one " +
          "or says who may: never an extension, an automation or an AI.",
        grantable: false,
      },
    ];
  },

  /** The doors, once this deployment names a lock company and has its key. */
  async bind(account, url) {
    if (url !== DOORS_URL) throw new Error(`Not a doors resource: ${String(url).slice(0, 200)}`);
    const found = providerModule(doorsEnv(account));
    if ("problem" in found) throw new Error(found.problem);
    return {
      url: DOORS_URL,
      pattern: DOORS_URL,
      title: found.module.title,
      tsType: "DoorsSession",
      bindingName: "DOORS",
    };
  },

  session(context) {
    /** Runs `work` for the host alone. Every method below starts here. */
    const asHost = async <T>(
      work: (provider: ReturnType<typeof providerFor>) => Promise<T>,
    ): Promise<T> => {
      if (!(await isHostDoors(context.queue))) throw new Error(REFUSED);
      return work(providerFor(doorsEnv(context)));
    };
    const session: DoorsSession = {
      doors: () => asHost((provider) => provider.state()),
      keepKey: (key) =>
        asHost(async () => {
          await context.secrets.put(secretOf(idIn(key?.id, "a key's id")), valueIn(key?.value));
          return { kept: true as const };
        }),
      dropKey: (key) =>
        asHost(async (provider) => {
          const id = idIn(key?.id, "a key's id");
          // Forgotten first: if the company does not answer, no later list has it either.
          await context.secrets.delete(secretOf(id));
          await provider.dropKey(id);
          return { dropped: true as const };
        }),
      put: (input) =>
        asHost(async (provider) => {
          const missing: string[] = [];
          const entries = entriesIn(input);
          const older: { person: string; rev: number }[] = [];
          const list = [];
          for (const entry of entries) {
            const last = await context.state.get<number>(`rev:${entry.person}`);
            if (last !== null && last > entry.rev) older.push({ person: entry.person, rev: last });
            else list.push(await keyed(context, entry, missing));
          }
          if (list.length) await provider.put(list);
          for (const entry of entries) {
            const slot = `rev:${entry.person}`;
            if (!list.some((l) => l.person === entry.person)) continue;
            if (entry.keys.length || entry.doors.length) await context.state.put(slot, entry.rev);
            else await context.state.delete(slot);
          }
          return { taken: list.length, older, missing };
        }),
      open: (input) =>
        asHost(async (provider) => {
          const door = idIn(input?.door, "a door");
          const { doors } = await provider.state();
          // A way out is the lock's own: nothing here touches it.
          if (!doors.some((d) => d.id === door && !d.out)) throw new Error("No such door");
          await provider.open(door, idIn(input?.ref, "a reference"));
          return { opened: true as const };
        }),
      events: (input) =>
        asHost((provider) => provider.events(input?.after == null ? null : placeIn(input.after))),
    };
    return session as unknown as Session;
  },

  /** A door is never queued for a person, so there is nothing to apply. */
  async apply(_context, action) {
    throw new Error(`Unknown pending action: ${action}`);
  },

  async reject() {
    return undefined;
  },
};
