// Every area's words in the app (stage 86 Part H): the app's, core's and each pack's English
// message file, by the name `useMessages` takes (src/lib/messages.ts), and the pure helpers the
// hook and the operation errors share. No React here, so an error thrown outside a component and
// a test read the same words.
import { DEFAULT_GLOSSARY, type Glossary, translator } from "@composable-os/client";
import core from "../../../packages/core/messages/en.ts";
import bookings from "../../../packs/bookings/messages/en.ts";
import content from "../../../packs/content/messages/en.ts";
import courses from "../../../packs/courses/messages/en.ts";
import dailychecks from "../../../packs/dailychecks/messages/en.ts";
import deals from "../../../packs/deals/messages/en.ts";
import equipment from "../../../packs/equipment/messages/en.ts";
import forms from "../../../packs/forms/messages/en.ts";
import jobs from "../../../packs/jobs/messages/en.ts";
import knowledge from "../../../packs/knowledge/messages/en.ts";
import leads from "../../../packs/leads/messages/en.ts";
import lifecycle from "../../../packs/lifecycle/messages/en.ts";
import memberships from "../../../packs/memberships/messages/en.ts";
import offers from "../../../packs/offers/messages/en.ts";
import programs from "../../../packs/programs/messages/en.ts";
import rostering from "../../../packs/rostering/messages/en.ts";
import shop from "../../../packs/shop/messages/en.ts";
import ticketing from "../../../packs/ticketing/messages/en.ts";
import app from "./en.ts";

/** Every area's English file, by the name `useMessages` takes: the app, core and each pack id. */
export const MESSAGES = {
  app,
  core,
  bookings,
  content,
  courses,
  dailychecks,
  deals,
  equipment,
  forms,
  jobs,
  knowledge,
  leads,
  lifecycle,
  memberships,
  offers,
  programs,
  rostering,
  shop,
  ticketing,
} as const;

export type MessageArea = keyof typeof MESSAGES;

/**
 * The product's glossary from a `places.mine` answer, read defensively: a host older than stage
 * 86 sends none, and a term without both forms is left to the default.
 */
export function glossaryOf(answer: unknown): Glossary {
  const raw =
    answer && typeof answer === "object" ? (answer as { glossary?: unknown }).glossary : undefined;
  if (!raw || typeof raw !== "object") return DEFAULT_GLOSSARY;
  const out: Record<string, { one: string; other: string }> = { ...DEFAULT_GLOSSARY };
  for (const [term, forms] of Object.entries(raw as Record<string, unknown>)) {
    const f = forms as { one?: unknown; other?: unknown } | null;
    if (f && typeof f.one === "string" && typeof f.other === "string") {
      out[term] = { one: f.one, other: f.other };
    }
  }
  return out;
}

/** The glossary of the last `places.mine` a screen read: for words said outside a component. */
let latestGlossary: Glossary = DEFAULT_GLOSSARY;

/** The product's glossary as last read, else the platform's neutral words (an error's words). */
export function currentGlossary(): Glossary {
  return latestGlossary;
}

/** Called by `useMessages` with the glossary it read. */
export function rememberGlossary(glossary: Glossary): void {
  latestGlossary = glossary;
}

/**
 * An error's words when the app knows its key (`errors.notFound` in core's file, or
 * `<pack>.<key>` in a pack's), else null: the caller shows the English `message`.
 */
export function errorWords(
  key: string | undefined,
  params: Readonly<Record<string, string | number>> | undefined,
  glossary: Glossary = DEFAULT_GLOSSARY,
): string | null {
  if (!key) return null;
  const dot = key.indexOf(".");
  const area = key.slice(0, dot) as MessageArea;
  const own = dot > 0 && area in MESSAGES ? (MESSAGES[area] as Record<string, string>) : null;
  if (own && key.slice(dot + 1) in own) {
    return translator(own, { glossary })(key.slice(dot + 1), params);
  }
  const fromCore = MESSAGES.core as Record<string, string>;
  if (key in fromCore) return translator(fromCore, { glossary })(key, params);
  // A pack's tool that let the host's own refusal escape: the host names it with the pack's id
  // (`bookings.errors.notFound`), and the words are core's.
  if (own && key.slice(dot + 1) in fromCore) {
    return translator(fromCore, { glossary })(key.slice(dot + 1), params);
  }
  return null;
}
