// Every shared module, on one product (stage 78): run in workerd for a gym and for a trades
// business by `products/test/workerd/modules-*.test.ts`, so a change to a module, or to what they
// all stand on, is tried in both kinds of business before it merges. A product repository calls
// `modulesTest` with its own product in a test file of its own.
//
// The host has every general pack in the release, whether or not the product lists it: a module must
// work for a business that adds it later. A pack that is one kind of business's own (Programs is a
// gym's) is there only when the product lists it, so on a trades business the modules are tried
// without it. Each general pack's journey (./modules/<id>.ts) does a small
// piece of its real work through operations, as the people who would do it. Everything the host
// answers on the way, and what it says of itself (its packs, objects, roles, settings), is read
// for two faults of wording: a term left unfilled ("{term:customer}"), and a word that belongs to
// another trade (ADR 1400).
import { beforeAll, describe, expect, it } from "vitest";
import type { Product } from "../product.ts";
import { type Actor, type ProductHost, productHost } from "./index.ts";
import { JOURNEYS } from "./modules/index.ts";

/** The packs that are one kind of business's own: installed where the product lists them, not run. */
export const DOMAIN_PACKS: readonly string[] = ["programs"];

/** What `product`'s host has: every general pack, and the domain packs it lists. */
export const packsTried = (product: Pick<Product, "packs">): string[] =>
  [...Object.keys(JOURNEYS), ...DOMAIN_PACKS.filter((id) => product.packs.includes(id))].sort();

/** What the host says of itself, on any screen: read as the admin, each taking no input. */
const HOST_READS = [
  "agreement.points",
  "automation.list",
  "checklist.whoChoices",
  "dashboard.list",
  "extension.list",
  "extensionSettings.list",
  "journey.signals",
  "note.kinds.list",
  "notification.routes",
  "outbound.kinds",
  "places.mine",
  "schema.objects",
  "today.get",
  "user.grantablePermissions",
  "user.packRoles",
  "user.places",
];

/** Not read: a manifest is given as its pack wrote it. */
const UNREAD = "manifest";

/**
 * Read for an unfilled term only: a description is written for the model in the platform's own
 * words (ADR 1400 decision 7), though some screens show one.
 */
const DESCRIPTION = "description";

/** A key or an id, not words: "coach", "bookings.coach", "/s/coach". */
const isKey = (text: string) => /^[\w@$#.:/*-]*$/.test(text) && !/^[A-Z][a-z]+$/.test(text);

/** What a person reads whatever it looks like: a label "coach" is a word, not a key. */
const SHOWN = new Set(["label", "title", "text", "message", "unit", "placeholder", "help"]);

/** The keys that say what a thing is. Any other may only point at another pack's thing. */
const IDENTITY = ["id", "name", "key", "object", "extension", "extensionId", "pack", "from"];

/** Whether `value` is something of one of `packs` (its object, tool, role or the pack itself). */
const ofPack = (value: object, packs: readonly string[]) =>
  IDENTITY.map((key) => (value as Record<string, unknown>)[key]).some(
    (v) => typeof v === "string" && packs.some((id) => v === id || v.startsWith(`${id}.`)),
  );

/** The words a kind of business must never be told, and the packs that are about them. */
export interface Foreign {
  /** The start of each word ("coach" on a trades business), or a pattern where that is too much. */
  words: readonly (string | RegExp)[];
  /** The packs that may say them: Jobs lists the trades, whoever installs it. */
  except?: readonly string[];
}

/** The faults of wording in an answer: where each is, and the text. */
export function wordFaults(answer: unknown, foreign: Foreign, at = "", field = ""): string[] {
  if (typeof answer === "string") {
    if (/\{term:/i.test(answer)) return [`${at}: a term is not filled in: "${answer}"`];
    if (field === DESCRIPTION || (isKey(answer) && !SHOWN.has(field))) return [];
    const word = foreign.words.find((w) =>
      (typeof w === "string" ? new RegExp(`\\b${w}`, "i") : w).test(answer),
    );
    return word ? [`${at}: another trade's word, "${word}": "${answer}"`] : [];
  }
  if (Array.isArray(answer))
    return answer.flatMap((v, i) => wordFaults(v, foreign, `${at}[${i}]`, field));
  if (!answer || typeof answer !== "object") return [];
  const own = ofPack(answer, [...DOMAIN_PACKS, ...(foreign.except ?? [])]);
  return Object.entries(answer).flatMap(([key, v]) =>
    key === UNREAD
      ? []
      : wordFaults(v, own ? { words: [] } : foreign, at ? `${at}.${key}` : key, key),
  );
}

/** Registers a test of every shared module on `product`, which is never told a `foreign` word. */
export function modulesTest(product: Product, foreign: Foreign): void {
  describe(`every shared module, on ${product.label}`, () => {
    let host: ProductHost;
    const faults: string[] = [];

    /** `who`, with every answer they are given read for its words. */
    const read = <A extends Actor>(who: A): A => ({
      ...who,
      call: async <T>(...args: Parameters<Actor["call"]>) => {
        const answer = await who.call<T>(...args);
        faults.push(...wordFaults(answer, foreign).map((f) => `${args[0]} as ${who.name}: ${f}`));
        return answer;
      },
    });

    beforeAll(async () => {
      const made = await productHost({ ...product, packs: packsTried(product) });
      host = {
        ...made,
        admin: read(made.admin),
        staff: read(made.staff),
        roles: Object.fromEntries(Object.entries(made.roles).map(([key, a]) => [key, read(a)])),
        customer: async (label) => read(await made.customer(label)),
      };
    }, 600_000);

    it.each(Object.entries(JOURNEYS))(
      "%s",
      async (_id, journey) => {
        faults.length = 0;
        await journey(host);
        expect(faults).toEqual([]);
      },
      120_000,
    );

    it.each(HOST_READS)("%s says it in this business's words", async (op) => {
      faults.length = 0;
      await host.admin.call(op, {});
      expect(faults).toEqual([]);
    });
  });
}
