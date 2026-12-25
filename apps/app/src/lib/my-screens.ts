// The pack screens the host lets the signed-in person open (`screens.mine`), and the ones that
// open on the record the page is about (ADR 2071): a class's list beside another pack's view of
// that class.
import type { CoreOutput } from "@composable-os/core";
import { type QueryClient, queryOptions, useQuery } from "@tanstack/react-query";
import { useRouteContext, useRouterState } from "@tanstack/react-router";
import { callOp } from "./operations.ts";
import { readCached } from "./query.ts";

type MyScreens = CoreOutput<"screens.mine">["screens"];
export type MyScreen = MyScreens[number];

/** Every account's `screens.mine` (the key's prefix). */
export const MY_SCREENS_KEY = ["op", "screens.mine"] as const;

/**
 * The screens the host lets the signed-in person open, keyed by the account, so another account
 * signed in on the same page never sees this one's list. Kept for minutes and asked again after a
 * write that can change it (SHELL_WRITES, lib/query.ts) or a refusal (a screen's error,
 * components/screens/screens.tsx).
 */
export function myScreensQuery(userId: string) {
  return queryOptions({
    queryKey: [...MY_SCREENS_KEY, userId],
    queryFn: () => callOp("screens.mine", {}),
    staleTime: 5 * 60_000,
  });
}

/** The cached `screens.mine`, else the call (refreshed in the background once stale). */
export function readMyScreens(client: QueryClient, userId: string) {
  return readCached(client, myScreensQuery(userId));
}

export function useMyScreens() {
  const { user } = useRouteContext({ from: "/_app" });
  return useQuery(myScreensQuery(user.id));
}

/** A pack screen's address, without the record it is opened on. */
export const screenPath = (screen: Pick<MyScreen, "pack" | "key">) =>
  `/s/${screen.pack}/${screen.key}`;

export interface RecordScreens {
  /** The record's id. */
  record: string;
  open: MyScreen;
  /** Every screen on this kind of record, the open one among them: two or more. */
  screens: MyScreen[];
}

/**
 * The screens on the record a page shows, when that page is one of them and there is more than
 * one. Null on every other page, so a pack alone on its record reads as it always did.
 */
export function recordScreensAt(
  mine: readonly MyScreen[],
  pathname: string,
  record: unknown,
): RecordScreens | null {
  if (typeof record !== "string" || !record) return null;
  const path = pathname.replace(/\/$/, "");
  const open = mine.find((s) => screenPath(s) === path);
  if (!open?.record || open.record.at === "header") return null;
  const { object } = open.record;
  const screens = mine.filter((s) => s.record?.object === object && s.record.at !== "header");
  return screens.length < 2 ? null : { record, open, screens };
}

export function useRecordScreens(): RecordScreens | null {
  const mine = useMyScreens();
  const { pathname, search } = useRouterState({ select: (s) => s.location });
  return recordScreensAt(
    mine.data?.screens ?? [],
    pathname,
    (search as { record?: unknown }).record,
  );
}
