// A block's words (stage 86 Part H, ADR 1083): a block of a pack reads the pack's English message
// file (`messages` from `@composable-os/pack-<id>/client`), the client app's own words over it
// (`../../messages/<pack>.ts`, which `cos add` writes once, empty), and the product's glossary
// from the host (`glossary.get`), so `{term:person}` says "member" in a gym's app. A pack's hooks
// give it as `useWords(own)`; `packWords` is the same without React, for a test or a server.
//
//   import own from "../../messages/bookings.ts";
//   function Timetable({ bookings }: { bookings: Pick<BookingsHooks, "useWords" | …> }) {
//     const { t, errorText } = bookings.useWords(own);
//     return <h1>{t("timetable.title")}</h1>;   // an error: errorText(mutation.error)
//   }

import {
  DEFAULT_GLOSSARY,
  type Glossary,
  type MessageParams,
  type Translate,
  type Translation,
  translator,
} from "@composable-os/sdk/messages";
import type { PackClient, UseQuery } from "./hooks.ts";

/** The host's operation that answers the product's glossary, open to every audience. */
export const GLOSSARY_OPERATION = "glossary.get" as const;

/** `glossary.get`, as a pack's client types it. */
export type GlossaryOperations = {
  "glossary.get": {
    kind: "query";
    input: Record<string, never>;
    output: { glossary: Record<string, { one: string; other: string }> };
  };
};

/** A pack's words for a block: `t` over its file, and an error's words. */
export interface PackWords<M extends Record<string, string>> {
  /** A key's words: the app's own when it set the key, else the pack's English. */
  t: Translate<M>;
  /**
   * The words a person reads for a failed call: the pack's words for a refusal's key (the host
   * names it `<pack>.<key>`), else the error's English message.
   */
  errorText(error: unknown): string;
  /** The glossary the words are in. */
  glossary: Glossary;
}

export interface PackWordsOptions<M extends Record<string, string>> {
  /** The product's glossary (`glossary.get`'s answer); the platform's neutral words without it. */
  glossary?: Glossary;
  /** The client app's own words over the pack's, then any later ones (a later file wins). */
  overrides?: Translation<M> | ReadonlyArray<Translation<M>>;
  locale?: string;
}

/** The glossary a host answered, read defensively: a term without both forms is left out. */
export function glossaryFrom(answer: unknown): Glossary {
  const raw =
    answer && typeof answer === "object" ? (answer as { glossary?: unknown }).glossary : undefined;
  const out: Record<string, { one: string; other: string }> = { ...DEFAULT_GLOSSARY };
  if (!raw || typeof raw !== "object") return out;
  for (const [term, forms] of Object.entries(raw as Record<string, unknown>)) {
    const f = forms as { one?: unknown; other?: unknown } | null;
    if (f && typeof f.one === "string" && typeof f.other === "string") {
      out[term] = { one: f.one, other: f.other };
    }
  }
  return out;
}

/** A failed call's words: its key and parameters, from an `ApiError` (`words`) or a key it holds. */
function wordsOfError(
  error: unknown,
): { key: string; params?: Readonly<Record<string, string | number>> } | null {
  if (!error || typeof error !== "object") return null;
  const e = error as {
    words?: { key?: unknown; params?: unknown };
    key?: unknown;
    params?: unknown;
  };
  const from = e.words && typeof e.words.key === "string" ? e.words : e;
  if (typeof from.key !== "string") return null;
  return {
    key: from.key,
    ...(from.params && typeof from.params === "object"
      ? { params: from.params as Readonly<Record<string, string | number>> }
      : {}),
  };
}

/** A pack's words, given its English file, the app's own words and the product's glossary. */
export function packWords<M extends Record<string, string>>(
  pack: string,
  messages: M,
  options: PackWordsOptions<M> = {},
): PackWords<M> {
  const glossary = options.glossary ?? DEFAULT_GLOSSARY;
  const t = translator(messages, {
    glossary,
    ...(options.overrides ? { overrides: options.overrides } : {}),
    ...(options.locale ? { locale: options.locale } : {}),
  });
  const layers = (
    Array.isArray(options.overrides)
      ? options.overrides
      : options.overrides
        ? [options.overrides]
        : []
  ) as ReadonlyArray<Readonly<Record<string, string | undefined>>>;
  const knows = (key: string) => key in messages || layers.some((l) => l[key] !== undefined);
  return {
    t,
    glossary,
    errorText(error) {
      const words = wordsOfError(error);
      const prefix = `${pack}.`;
      if (words?.key.startsWith(prefix)) {
        const key = words.key.slice(prefix.length);
        if (knows(key)) return t(key as keyof M & string, words.params as MessageParams);
      }
      if (error instanceof Error) return error.message;
      const message = (error as { message?: unknown } | null)?.message;
      return typeof message === "string" ? message : "";
    },
  };
}

/**
 * The hook a pack's client gives its blocks (`useWords`): its words in the product's glossary,
 * read once per client from `glossary.get` when the client holds it (the neutral words until it
 * answers, and on a client without it). `holds` is `packHooks`' own.
 */
export function wordsHook<M extends Record<string, string>>(
  pack: string,
  messages: M,
  useQuery: UseQuery,
  api: PackClient<GlossaryOperations> | object,
  holds: (operation: typeof GLOSSARY_OPERATION) => boolean,
): (overrides?: Translation<M> | ReadonlyArray<Translation<M>>) => PackWords<M> {
  const held = holds(GLOSSARY_OPERATION);
  const read = held
    ? (api as PackClient<GlossaryOperations>).query("glossary.get", {})
    : { queryKey: [GLOSSARY_OPERATION, "not held"] as const, queryFn: async () => null };
  return (overrides) => {
    // Called on every render, as a hook must be: the query is the same, and cached.
    const answer = useQuery<unknown>({ ...read, enabled: held, gcTime: 24 * 60 * 60 * 1000 });
    return packWords(pack, messages, {
      glossary: glossaryFrom(answer.data),
      ...(overrides ? { overrides } : {}),
    });
  };
}
