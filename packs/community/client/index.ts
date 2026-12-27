// The Community pack's headless entry (stage 149; ADR 0418): functions and hooks over the typed
// client, no markup. A client app imports it as `@composable-os/pack-community/client` and hands
// it its client; the blocks (web and native) render what it returns.
//
// It holds no rules: who takes part, what is hidden and what a person may read are the host's. A
// screen shows its answer and its refusals, and never works one out.
import {
  CHATS_HOOKS_CALL,
  type ChatsOperations,
  type ClientHolding,
  chatsHooksOver,
  createPhotoUpload,
  type DeviceKeep,
  dateIn,
  formatClock,
  formatDay,
  type PackClient,
  type PhotosOperations,
  type PhotoUpload,
  packHooks,
  plural,
  readKeeping,
  say,
  type UseMutation,
  type UseQuery,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import type {
  checkItem,
  putBack,
  removeAndPause,
  removeIt,
  starterWords,
  toCheck,
} from "../check.ts";
import type { feed } from "../feed.ts";
import type { changeGymPost, gymPost, gymPosts, takeDownGymPost } from "../gym-posts.ts";
import { PHOTOS, REASONS, type Reason } from "../names.ts";
import type {
  askAgain,
  block,
  blocked,
  comment,
  comments,
  groups,
  join,
  leave,
  like,
  report,
  rulesRead,
  showMe,
  takeBack,
  unblock,
  whatOthersSee,
  write,
} from "../tools.ts";
import { STAFF_CHAT_HOOKS_CALL, type StaffChatOperations, staffChatHooks } from "./chats.ts";

type Io<T extends { input: z.ZodType; output: z.ZodType }> = {
  input: z.input<T["input"]>;
  output: z.output<T["output"]>;
};
type Read<T extends { input: z.ZodType; output: z.ZodType }> = { kind: "query" } & Io<T>;
type Write<T extends { input: z.ZodType; output: z.ZodType }> = { kind: "mutation" } & Io<T>;

/** What a setting holds, and the pack's settings as core's `extensionSettings` answers them. */
export type SettingValue = string | number | boolean | null;
export interface ExtensionSettings {
  extension: string;
  values: Record<string, SettingValue>;
}

/** A photo someone in it asked to be taken down, as core's `photo.toCheck` answers it. */
export interface PhotoToCheck {
  id: string;
  /** Its addresses on the host, for whoever is looking and only for a few minutes. */
  url: string;
  smallUrl: string | null;
  /** The record it is on. */
  object: string;
  record: string;
  askedAt: string;
  askedByName: string | null;
  /** Null: the business added it. */
  addedBy: { id: string; name: string | null } | null;
  hidden: boolean;
}
/** Whether children's accounts may share photos, and what is said beside the switch. */
export interface PhotoSettings {
  childrenMayShare: boolean;
  warning: string;
}

/** The operations this entry calls, as the generated client types them. */
export type CommunityOperations = StaffChatOperations &
  Pick<ChatsOperations, "chat.list" | "chat.get" | "chat.send" | "chat.markRead"> & {
    "x.community.feed": Read<typeof feed>;
    "x.community.comments": Read<typeof comments>;
    "x.community.groups": Read<typeof groups>;
    "x.community.blocked": Read<typeof blocked>;
    "x.community.write": Write<typeof write>;
    "x.community.comment": Write<typeof comment>;
    "x.community.like": Write<typeof like>;
    "x.community.takeBack": Write<typeof takeBack>;
    "x.community.report": Write<typeof report>;
    "x.community.block": Write<typeof block>;
    "x.community.unblock": Write<typeof unblock>;
    "x.community.join": Write<typeof join>;
    "x.community.leave": Write<typeof leave>;
    "x.community.rulesRead": Write<typeof rulesRead>;
    "x.community.askAgain": Write<typeof askAgain>;
    "x.community.toCheck": Read<typeof toCheck>;
    "x.community.checkItem": Read<typeof checkItem>;
    "x.community.starterWords": Read<typeof starterWords>;
    "x.community.removeIt": Write<typeof removeIt>;
    "x.community.putBack": Write<typeof putBack>;
    "x.community.removeAndPause": Write<typeof removeAndPause>;
    "x.community.whatOthersSee": Read<typeof whatOthersSee>;
    "x.community.showMe": Write<typeof showMe>;
    "x.community.gymPost": Write<typeof gymPost>;
    "x.community.gymPosts": Read<typeof gymPosts>;
    "x.community.changeGymPost": Write<typeof changeGymPost>;
    "x.community.takeDownGymPost": Write<typeof takeDownGymPost>;
    "photo.checkUpload": PhotosOperations["photo.checkUpload"];
    "extensionSettings.list": {
      kind: "query";
      input: { extension?: string };
      output: { items: ExtensionSettings[] };
    };
    "extensionSettings.update": {
      kind: "mutation";
      input: { extension: string; values: Record<string, SettingValue> };
      output: ExtensionSettings;
    };
    "photo.toCheck": {
      kind: "query";
      input: Record<string, never>;
      output: { items: PhotoToCheck[] };
    };
    "photo.putBack": { kind: "mutation"; input: { id: string }; output: { id: string } };
    "photo.remove": { kind: "mutation"; input: { id: string }; output: { id: string } };
    "photo.settings.get": { kind: "query"; input: Record<string, never>; output: PhotoSettings };
    "photo.settings.set": {
      kind: "mutation";
      input: { childrenMayShare: boolean };
      output: PhotoSettings;
    };
  };

type Name = keyof CommunityOperations & string;
type In<N extends Name> = CommunityOperations[N]["input"];
type Out<N extends Name> = CommunityOperations[N]["output"];

export type Feed = Out<"x.community.feed">;
export type You = Feed["you"];
export type Post = Feed["posts"][number];
export type Removed = Feed["removed"][number];
export type Comment = Out<"x.community.comments">["comments"][number];
export type Group = Out<"x.community.groups">["groups"][number];
export type FeedInput = In<"x.community.feed">;
export type WhatOthersSee = Out<"x.community.whatOthersSee">;
/** One place someone can choose to be shown. */
export type ShownWhere = keyof In<"x.community.showMe">;
export type GymPosts = Out<"x.community.gymPosts">;
export type GymPost = GymPosts["posts"][number];
export type CheckItem = Out<"x.community.toCheck">["items"][number];
export type CheckDetail = Out<"x.community.checkItem">;
export type Kind = CheckItem["kind"];
export type { Reason };

export type CommunityClient = PackClient<CommunityOperations>;

// --- Plain functions (display only) --------------------------------------------------------------

export { initials } from "@composable-os/client";

/** The most photos on one post. */
export const MOST_PHOTOS = PHOTOS.length;

/** The reasons offered on a report of someone's words, in order. */
export const OFFERED_REASONS = REASONS.filter((reason) => reason.value !== "in_photo");

export const reasonLabel = (reason: Reason): string =>
  REASONS.find((r) => r.value === reason)?.label ?? reason;

const MINUTE = 60_000;

/** When something was said: "Just now", "20 minutes ago", "8:10 am" today, else "Sun 6 Dec, 8:10 am". */
export function whenSaid(
  iso: string | null,
  { zone, now = new Date(), locale }: { zone?: string | null; now?: Date; locale?: string } = {},
): string {
  if (!iso) return "";
  const minutes = Math.floor((now.getTime() - Date.parse(iso)) / MINUTE);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${plural(minutes, "minute")} ago`;
  if (dateIn(iso, zone) === dateIn(now, zone)) return formatClock(iso, zone);
  const day = formatDay(iso, {
    weekday: "short",
    year: dateIn(iso, zone).slice(0, 4) !== dateIn(now, zone).slice(0, 4),
    ...(zone ? { zone } : {}),
    ...(locale ? { locale } : {}),
  });
  return `${day}, ${formatClock(iso, zone)}`;
}

/** The first name alone: "Tom F" is "Tom", as the block and its notice say it. */
export const firstName = (name: string): string => name.trim().split(/\s+/)[0] || name;

/** The days a pause has left, as someone paused reads it: until when. */
export const pausedLine = (until: string, zone?: string | null): string =>
  say(
    `You can post and comment again from ${formatDay(until, { weekday: "short", year: false, ...(zone ? { zone } : {}) })}.`,
  );

// --- Refusals -----------------------------------------------------------------------------------

const REFUSALS = [
  "age",
  "no_plan",
  "off",
  "paused",
  "everyone_off",
  "posts_off",
  "business",
  "blocked_word",
  "house_rules",
  "children_photos",
  "chat_off",
  "photos_off",
  "child_no_sharing",
  "empty",
] as const;
export type RefusalKind =
  | (typeof REFUSALS)[number]
  | "not_found"
  | "forbidden"
  | "network"
  | "other";

export interface Refusal {
  kind: RefusalKind;
  message: string;
  /** blocked_word: which one. */
  word?: string;
}

const record = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : null;
const isRefusal = (value: unknown): value is (typeof REFUSALS)[number] =>
  (REFUSALS as readonly unknown[]).includes(value);

/** What went wrong, for the screen's own words. A tool's refusal carries the host's inside it. */
export function refusalOf(error: unknown): Refusal {
  const e = record(error);
  if (e?.name === "NetworkError") {
    return { kind: "network", message: "We couldn't reach your {term:business}. Try again." };
  }
  const outer = record(e?.details);
  const inner = record(outer?.details) ?? outer;
  const why = inner?.rule ?? inner?.reason;
  const message =
    typeof e?.message === "string" && e.message ? e.message : "That didn't work. Try again.";
  if (isRefusal(why)) {
    return {
      kind: why,
      message,
      ...(typeof inner?.word === "string" ? { word: inner.word } : {}),
    };
  }
  const code = outer?.code ?? e?.code;
  if (code === "not_found") return { kind: "not_found", message: "This isn't there any more." };
  if (code === "forbidden") return { kind: "forbidden", message };
  return { kind: "other", message };
}

// --- Hooks ---------------------------------------------------------------------------------------

export type { UseMutation, UseQuery } from "@composable-os/client";

/** The operations each hook calls (ADR 0453). */
export const COMMUNITY_HOOKS_CALL = {
  useFeed: ["x.community.feed"],
  useComments: ["x.community.comments"],
  useGroups: ["x.community.groups"],
  useBlocked: ["x.community.blocked"],
  useWrite: ["x.community.write"],
  useComment: ["x.community.comment"],
  useLike: ["x.community.like"],
  useTakeBack: ["x.community.takeBack"],
  useReport: ["x.community.report"],
  useBlock: ["x.community.block"],
  useUnblock: ["x.community.unblock"],
  useJoin: ["x.community.join"],
  useLeave: ["x.community.leave"],
  useRulesRead: ["x.community.rulesRead"],
  useAskAgain: ["x.community.askAgain"],
  useToCheck: ["x.community.toCheck"],
  useCheckItem: ["x.community.checkItem"],
  useStarterWords: ["x.community.starterWords"],
  useRemoveIt: ["x.community.removeIt"],
  usePutBack: ["x.community.putBack"],
  useRemoveAndPause: ["x.community.removeAndPause"],
  useWhatOthersSee: ["x.community.whatOthersSee"],
  useShowMe: ["x.community.showMe"],
  useGymPost: ["x.community.gymPost"],
  useGymPosts: ["x.community.gymPosts"],
  useChangeGymPost: ["x.community.changeGymPost"],
  useTakeDownGymPost: ["x.community.takeDownGymPost"],
  // With gymPost, which only staff hold: a member's app sends with its own session's headers.
  useSendPhoto: ["photo.checkUpload", "x.community.gymPost"],
  useSettings: ["extensionSettings.list"],
  useSaveSettings: ["extensionSettings.update"],
  usePhotosToCheck: ["photo.toCheck"],
  usePutPhotoBack: ["photo.putBack"],
  useRemovePhoto: ["photo.remove"],
  usePhotoSettings: ["photo.settings.get"],
  useSavePhotoSettings: ["photo.settings.set"],
  ...STAFF_CHAT_HOOKS_CALL,
  // Their own private chats, on the same page (core's, ADR 2194).
  useStaffChats: CHATS_HOOKS_CALL.useStaffChats,
  useChat: CHATS_HOOKS_CALL.useChat,
  useSendChat: CHATS_HOOKS_CALL.useSendChat,
  useReadChat: CHATS_HOOKS_CALL.useReadChat,
} as const;

/**
 * `const community = createCommunityHooks({ useQuery, useMutation }, api, keep)`: with `keep`, an
 * app opens on the last posts it read when there is no signal, and takes them off the phone when
 * the person signs out.
 */
export function createCommunityHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  client: C,
  keep?: DeviceKeep,
) {
  return packHooks(client, COMMUNITY_HOOKS_CALL, (api: CommunityClient) =>
    allHooks(react, api, keep, () =>
      createPhotoUpload(client as Parameters<typeof createPhotoUpload>[0], {
        baseUrl: api.baseUrl ?? "",
      }),
    ),
  );
}

function allHooks(
  { useQuery, useMutation }: { useQuery: UseQuery; useMutation: UseMutation },
  api: CommunityClient,
  keep: DeviceKeep | undefined,
  upload: () => PhotoUpload,
) {
  const own = chatsHooksOver(
    { useQuery, useMutation },
    api as unknown as PackClient<ChatsOperations>,
  );
  return {
    /**
     * A page of the feed; `null` asks for none. `keptAt` is since when, on the first page of
     * everything kept on the device from before the signal went.
     */
    useFeed(input: FeedInput | null = {}) {
      const call = api.query("x.community.feed", input ?? {});
      const kept = input && !input.cursor && !input.only ? keep : undefined;
      return useQuery({
        ...call,
        queryFn: async (): Promise<Feed & { keptAt?: string | null }> =>
          kept ? readKeeping(call.queryFn, kept) : call.queryFn(),
        enabled: input !== null,
      });
    },
    useStaffChats: own.useStaffChats,
    useChat: own.useChat,
    useSendChat: own.useSendChat,
    useReadChat: own.useReadChat,
    /** The comments on a post, while it is open (`null`: none is). */
    useComments: (postId: string | null) =>
      useQuery({
        ...api.query("x.community.comments", { postId: postId ?? "" }),
        enabled: postId !== null,
      }),
    useGroups: () => useQuery(api.query("x.community.groups", {})),
    useBlocked: () => useQuery(api.query("x.community.blocked", {})),
    useWrite: () => useMutation(api.mutation("x.community.write")),
    useComment: () => useMutation(api.mutation("x.community.comment")),
    useLike: () => useMutation(api.mutation("x.community.like")),
    useTakeBack: () => useMutation(api.mutation("x.community.takeBack")),
    useReport: () => useMutation(api.mutation("x.community.report")),
    useBlock: () => useMutation(api.mutation("x.community.block")),
    useUnblock: () => useMutation(api.mutation("x.community.unblock")),
    useJoin: () => useMutation(api.mutation("x.community.join")),
    useLeave: () => useMutation(api.mutation("x.community.leave")),
    useRulesRead: () => useMutation(api.mutation("x.community.rulesRead")),
    useAskAgain: () => useMutation(api.mutation("x.community.askAgain")),
    useToCheck: () => useQuery(api.query("x.community.toCheck", {})),
    useCheckItem: (of: { kind: Kind; id: string } | null) =>
      useQuery({
        ...api.query("x.community.checkItem", of ?? { kind: "post", id: "" }),
        enabled: of !== null,
      }),
    useStarterWords: (enabled = true) =>
      useQuery({ ...api.query("x.community.starterWords", {}), enabled }),
    useRemoveIt: () => useMutation(api.mutation("x.community.removeIt")),
    usePutBack: () => useMutation(api.mutation("x.community.putBack")),
    useRemoveAndPause: () => useMutation(api.mutation("x.community.removeAndPause")),
    useWhatOthersSee: () => useQuery(api.query("x.community.whatOthersSee", {})),
    useShowMe: () => useMutation(api.mutation("x.community.showMe")),
    useGymPost: () => useMutation(api.mutation("x.community.gymPost")),
    useGymPosts: () => useQuery(api.query("x.community.gymPosts", {})),
    useChangeGymPost: () => useMutation(api.mutation("x.community.changeGymPost")),
    useTakeDownGymPost: () => useMutation(api.mutation("x.community.takeDownGymPost")),
    /** Sends a photo for a post of the business's, from a page on the host's own site. */
    useSendPhoto: upload,
    useSettings: () => useQuery(api.query("extensionSettings.list", { extension: "community" })),
    useSaveSettings: () => useMutation(api.mutation("extensionSettings.update")),
    /** Photos someone in them asked to be taken down, whichever record each is on. */
    usePhotosToCheck: () => useQuery(api.query("photo.toCheck", {})),
    usePutPhotoBack: () => useMutation(api.mutation("photo.putBack")),
    useRemovePhoto: () => useMutation(api.mutation("photo.remove")),
    usePhotoSettings: () => useQuery(api.query("photo.settings.get", {})),
    useSavePhotoSettings: () => useMutation(api.mutation("photo.settings.set")),
    ...staffChatHooks({ useQuery, useMutation }, api as unknown as PackClient<StaffChatOperations>),
  };
}

export type CommunityHooks = ReturnType<typeof allHooks>;

export * from "./chats.ts";
