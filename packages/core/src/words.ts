// The host's own words (stage 86 Part H): `coreWords()` is `t` over core's message file
// (`packages/core/messages/en.ts`) with the product's glossary, read per request, so a client's
// mail and notifications say "member" where its product does. Server side only.
import type { CoreDatabase } from "@composable-os/db";
import {
  DEFAULT_GLOSSARY,
  type Glossary,
  type MessageParams,
  type Translate,
  translator,
} from "@composable-os/sdk";
import type { Kysely } from "kysely";
import en from "../messages/en.ts";
import { currentProduct } from "./product.ts";

/** Core's English message file. */
export const CORE_MESSAGES = en;

/**
 * The product's glossary for the code running now: its terms over the platform's neutral ones.
 * Read defensively: a product written before stage 86 has none.
 */
export function productGlossary(): Glossary {
  const glossary = (currentProduct() as { glossary?: Glossary } | null)?.glossary;
  return glossary ? { ...DEFAULT_GLOSSARY, ...glossary } : DEFAULT_GLOSSARY;
}

/** `t` over core's words, in the current product's glossary. */
export function coreWords(): Translate<typeof en> {
  return translator(en, { glossary: productGlossary() });
}

/**
 * An installed pack's English message file, from its manifest (`messages: en` in
 * `defineExtension`), or undefined when it declared none: the words of the mail and notifications
 * it sends by key.
 */
export async function extensionMessages(
  db: Kysely<CoreDatabase>,
  extensionId: string,
): Promise<Readonly<Record<string, string>> | undefined> {
  const row = await db
    .selectFrom("core_extensions")
    .select("manifest")
    .where("id", "=", extensionId)
    .executeTakeFirst();
  if (!row) return undefined;
  try {
    const messages = (JSON.parse(row.manifest) as { messages?: unknown }).messages;
    return messages && typeof messages === "object"
      ? (messages as Record<string, string>)
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * A pack's words on the host, in the current product's glossary: the key's words, or undefined
 * when the file lacks the key (the caller keeps its English).
 */
export function packWords(
  messages: Readonly<Record<string, string>> | undefined,
  key: string,
  params?: MessageParams,
): string | undefined {
  if (!messages || messages[key] === undefined) return undefined;
  return translator(messages, { glossary: productGlossary() })(key, params);
}
