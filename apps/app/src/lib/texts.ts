// The texts hooks for the admin's own pages (stage 98, ADR 1320): the same headless entry a
// pack's conversation block is given, over the browser's staff client. The host decides every
// call.
import { createTextsHooks, TEXTS_HOOKS_CALL, type TextsClient } from "@composable-os/client";
import { useMutation, useQuery } from "@tanstack/react-query";
import { staffClient } from "./staff-client.ts";

/** A client holding every operation the texts hooks call. */
type Holding = TextsClient & { operations: Record<(typeof ALL)[number], unknown> };
const ALL = [
  "text.thread",
  "text.send",
  "text.blanks",
  "text.people",
  "text.preview",
  "text.saved.list",
  "text.saved.save",
  "text.saved.remove",
  "text.saved.restore",
] as const;

const client = staffClient<Holding>(TEXTS_HOOKS_CALL, "texts");

/** The hooks, made once: they close over the app's own React Query. */
export const textsHooks = createTextsHooks(
  { useQuery: useQuery as never, useMutation: useMutation as never },
  client,
);
