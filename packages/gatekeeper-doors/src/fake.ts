// A made-up lock company, for development and tests (ADR 2500). It opens nothing. Like a real one it
// has two parts: the company, which the host talks to, and a controller at each door, which keeps
// the list itself and goes on by it with the link down. Tests move its clock, take the link down and
// hold a card up to it. It is refused off localhost without DOORS_FAKE_SECRET and by `cos deploy` in
// a live environment.
import type { DoorsProvider, KeyedEntry } from "./provider.js";
import type { DoorEvent, LinkedDoor } from "./types.js";

/** How many events one read answers, and how many the company keeps. */
const EVENTS_READ = 200;
const EVENTS_KEPT = 5000;

interface Controller {
  door: Omit<LinkedDoor, "reached">;
  up: boolean;
  /** Its own list, by person: as last heard from the company. */
  list: Map<string, KeyedEntry>;
  /** What happened while the company could not be reached. */
  waiting: DoorEvent[];
  light: "none" | "green" | "red";
}

const DOORS: Omit<LinkedDoor, "reached">[] = [
  { id: "front", name: "Front door", out: false, counts: true },
  { id: "studio", name: "Studio door", out: false, counts: false },
  { id: "lockers", name: "Lockers", out: false, counts: false },
  { id: "back", name: "Back way out", out: true, counts: false },
];

export class FakeDoors {
  /** The time its doors go by. */
  clock: () => Date = () => new Date();
  readonly #controllers = new Map<string, Controller>();
  readonly #list = new Map<string, KeyedEntry>();
  #log: DoorEvent[] = [];
  #from = 0;
  #count = 0;
  #marks = 0;
  #down = false;

  constructor(doors = DOORS) {
    this.#build(doors);
  }

  #build(doors: Omit<LinkedDoor, "reached">[]) {
    this.#controllers.clear();
    for (const door of doors) {
      this.#controllers.set(door.id, {
        door,
        up: true,
        list: new Map(),
        waiting: [],
        light: "none",
      });
    }
  }

  // --- What the host's side sees ------------------------------------------------------------------

  readonly provider: DoorsProvider = {
    name: "fake",
    state: async () => {
      this.#reach();
      return {
        company: "Made-up doors",
        mark: `list-${this.#marks}`,
        doors: [...this.#controllers.values()].map((c) => ({ ...c.door, reached: c.up })),
      };
    },
    put: async (entries) => {
      this.#reach();
      for (const entry of entries) {
        const some = entry.doors.length || entry.keys.length;
        if (some) this.#list.set(entry.person, structuredClone(entry) as KeyedEntry);
        else this.#list.delete(entry.person);
      }
      this.#spread();
    },
    dropKey: async (id) => {
      this.#reach();
      for (const [person, entry] of this.#list) {
        this.#list.set(person, { ...entry, keys: entry.keys.filter((k) => k.id !== id) });
      }
      this.#spread();
    },
    open: async (door, ref) => {
      this.#reach();
      const at = this.#at(door);
      if (!at.up) throw new Error("The door can't be reached");
      this.#happened(at, { what: "opened", person: null, key: null, ref, people: null });
    },
    events: async (after) => {
      this.#reach();
      const start = Math.max(0, Number(after ?? 0) - this.#from);
      const events = this.#log.slice(start, start + EVENTS_READ);
      return { events, after: String(this.#from + start + events.length) };
    },
  };

  #reach() {
    if (this.#down) throw new Error("The lock company did not answer");
  }

  #at(door: string): Controller {
    const at = this.#controllers.get(door);
    if (!at) throw new Error("No such door");
    return at;
  }

  /** Each controller the company can reach has the company's list. */
  #spread() {
    for (const c of this.#controllers.values()) if (c.up) c.list = new Map(this.#list);
  }

  #happened(at: Controller, event: Omit<DoorEvent, "id" | "at" | "door">) {
    at.light = event.what === "opened" ? "green" : "red";
    this.#count++;
    at.waiting.push({
      id: `fake-${this.#marks}-${this.#count}`,
      door: at.door.id,
      at: this.clock().toISOString(),
      ...event,
    });
    if (at.up) this.#hear([at]);
  }

  /** The company hears what doors kept, in the order it happened. */
  #hear(from: Controller[]) {
    const kept = from.flatMap((c) => c.waiting.splice(0));
    this.#log.push(...kept.sort((a, b) => a.at.localeCompare(b.at)));
    if (this.#log.length > EVENTS_KEPT) {
      const over = this.#log.length - EVENTS_KEPT;
      this.#log = this.#log.slice(over);
      this.#from += over;
    }
  }

  // --- What a test does at the door ---------------------------------------------------------------

  /** Holds a card up, or types a code. Answers as the light does: true for green. */
  use(door: string, value: string, more: { people?: number } = {}): boolean {
    const at = this.#at(door);
    const now = this.clock().getTime();
    for (const entry of at.list.values()) {
      const key = entry.keys.find((k) => k.value === value);
      if (!key) continue;
      const opens = entry.doors
        .filter((d) => d.door === door && d.kinds.includes(key.kind))
        .some((d) => d.times.some((t) => Date.parse(t.from) <= now && now < Date.parse(t.until)));
      this.#happened(at, {
        what: opens ? "opened" : "refused",
        person: entry.person,
        key: key.id,
        ref: null,
        people: opens && at.door.counts ? (more.people ?? 1) : null,
      });
      return opens;
    }
    this.#happened(at, { what: "refused", person: null, key: null, ref: null, people: null });
    return false;
  }

  /** Whether whoever is inside can leave by this door: always, whatever is up or down. */
  leave(door: string): true {
    this.#at(door);
    return true;
  }

  /** The door's light after the last try: all it ever shows. */
  light(door: string): "none" | "green" | "red" {
    return this.#at(door).light;
  }

  /** Takes the link to one door, or to every door, down or up again. */
  link(up: boolean, door?: string) {
    const these = [...this.#controllers.values()].filter((c) => !door || c.door.id === door);
    for (const c of these) c.up = up;
    if (!up) return;
    this.#hear(these);
    this.#spread();
  }

  /** The lock company itself answers nothing. */
  down(down: boolean) {
    this.#down = down;
  }

  /** What a door's own controller has for a person, or null. */
  has(door: string, person: string): KeyedEntry | null {
    return structuredClone(this.#at(door).list.get(person) ?? null);
  }

  /** The company's list is started again, empty, as when a controller is replaced. */
  reset(doors = DOORS) {
    this.#list.clear();
    this.#log = [];
    this.#from = 0;
    this.#down = false;
    this.#marks++;
    this.clock = () => new Date();
    this.#build(doors);
  }
}

/** The made-up doors in this process: development and tests only. */
const doors = new FakeDoors();

export const fakeDoors = (): FakeDoors => doors;

export const fakeDoorsProvider = (): DoorsProvider => doors.provider;
