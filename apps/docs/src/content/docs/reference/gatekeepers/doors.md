---
title: "doors"
description: "The business's own doors: the interface a lock company's module fills in, and a made-up company with a clock, run as a module of the connections process."
editUrl: false
---

The business's own doors: the interface a lock company's module fills in, and a made-up company with a clock, run as a module of the connections process.

|  |  |
| --- | --- |
| Package | `@composable-os/gatekeeper-doors` |
| Host module | none: a library or contract other gatekeepers use |
| Deployed as a Worker | no |
| Source | [packages/gatekeeper-doors](https://github.com/timoconnellaus/composable-os/tree/main/packages/gatekeeper-doors) |

## The contract

The types extension code sees (`packages/gatekeeper-doors/src/types.d.ts`):

```ts
// The doors gatekeeper's session (ADR 2500). Only the host's own step and the few operations that
// open a door use it, once the host has decided who may. Every other caller (an extension, an
// automation's own call, the assistant, MCP, Code Mode) is refused, not reviewed: an AI can never
// open a door. There is no way to lock one: getting out is the lock's own job, always.

/** One door the lock company knows. */
export interface LinkedDoor {
  /** The company's own id for it. */
  id: string;
  name: string;
  /** Whether the company can reach its controller now. What the controller knows it keeps. */
  reached: boolean;
  /** It is only a way out: nobody is ever given entry to it. */
  out: boolean;
  /** It can tell how many people came in for one entry. */
  counts: boolean;
}

export interface DoorsState {
  company: string;
  /** Another mark than before: the company's list was started again, so everybody is told anew. */
  mark: string;
  doors: LinkedDoor[];
}

/** A card, a fob or a code of one person's, by the host's id for it. */
export interface DoorKeyRef {
  id: string;
  kind: "card" | "code";
}

/** From a moment until another (ISO times). The controller closes by itself at `until`. */
export interface DoorTime {
  from: string;
  until: string;
}

/**
 * What one person may open, whole: it replaces what was said of them before. Someone stopped keeps
 * their keys with no times, so a try is known as theirs; no doors and no keys takes them off.
 */
export interface PersonEntry {
  /** The host's id for the person. Their name is never sent. */
  person: string;
  /** Counts up. An older one than was last taken is left aside. */
  rev: number;
  keys: DoorKeyRef[];
  /** `kinds`: which of their keys open it. */
  doors: { door: string; kinds: DoorKeyRef["kind"][]; times: DoorTime[] }[];
}

export interface PutResult {
  taken: number;
  /** People left aside, because a newer entry was taken already, and which one that was. */
  older: { person: string; rev: number }[];
  /** Keys whose number this connection does not have: to be given out again. */
  missing: string[];
}

export interface DoorEvent {
  /** The company's id for it. The same event always has the same one. */
  id: string;
  door: string;
  at: string;
  what: "opened" | "refused";
  person: string | null;
  key: string | null;
  /** The host's own id for it, when the host opened the door. */
  ref: string | null;
  /** How many came in for this one entry, when the door can tell. */
  people: number | null;
}

export interface DoorsSession {
  doors(): Promise<DoorsState>;
  /** Keeps a card's or a code's number, sealed. The host does not keep it. */
  keepKey(key: DoorKeyRef & { value: string }): Promise<{ kept: true }>;
  /** Forgets it, and every door stops taking it at once. */
  dropKey(key: { id: string }): Promise<{ dropped: true }>;
  put(entries: PersonEntry[]): Promise<PutResult>;
  /** Opens one door now, for someone at it. */
  open(input: { door: string; ref: string }): Promise<{ opened: true }>;
  /** What happened since, in the order it happened. */
  events(input: { after: string | null }): Promise<{ events: DoorEvent[]; after: string | null }>;
}
```
