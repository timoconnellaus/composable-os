// The group chats of the Community pack, headless (stage 159, ADR 2190): hooks over the typed
// client and what sends a kept message. An open chat is read again every few seconds. As
// client/index.ts, it holds no rules: who is in a chat, what they read and what is refused are the
// host's.
import {
  CHAT_POLL_MS,
  CHATS_POLL_MS,
  type ClientHolding,
  type PackClient,
  type PhotosOperations,
  packHooks,
  type SendChat,
  type UseMutation,
  type UseQuery,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import type {
  chat,
  chatAlerts,
  chats,
  likeMessage,
  readChat,
  say,
  staffChatOpen,
  staffChats,
  staffSay,
  unsend,
} from "../chat.ts";
import type { addPerson, findPeople, groupPeople, takeOut } from "../people.ts";

type Io<T extends { input: z.ZodType; output: z.ZodType }> = {
  input: z.input<T["input"]>;
  output: z.output<T["output"]>;
};
type Read<T extends { input: z.ZodType; output: z.ZodType }> = { kind: "query" } & Io<T>;
type Write<T extends { input: z.ZodType; output: z.ZodType }> = { kind: "mutation" } & Io<T>;

/** The chats' operations, as the generated client types them. */
export type GroupChatOperations = {
  "x.community.chats": Read<typeof chats>;
  "x.community.chat": Read<typeof chat>;
  "x.community.say": Write<typeof say>;
  "x.community.unsend": Write<typeof unsend>;
  "x.community.likeMessage": Write<typeof likeMessage>;
  "x.community.readChat": Write<typeof readChat>;
  "x.community.chatAlerts": Write<typeof chatAlerts>;
};
/** The business's side of them, which only staff hold. */
export type StaffChatOperations = {
  "x.community.staffChats": Read<typeof staffChats>;
  "x.community.staffChatOpen": Read<typeof staffChatOpen>;
  "x.community.staffSay": Write<typeof staffSay>;
  "x.community.groupPeople": Read<typeof groupPeople>;
  "x.community.findPeople": Read<typeof findPeople>;
  "x.community.addPerson": Write<typeof addPerson>;
  "x.community.takeOut": Write<typeof takeOut>;
  "photo.open": PhotosOperations["photo.open"];
};
type Out<N extends keyof GroupChatOperations> = GroupChatOperations[N]["output"];

export type GroupChats = Out<"x.community.chats">;
export type GroupChatRow = GroupChats["chats"][number];
export type GroupChat = Out<"x.community.chat">;
export type GroupMessage = GroupChat["messages"][number];
export type ChatAlertsChoice = Out<"x.community.chatAlerts">["alerts"];
export type StaffGroupChats = StaffChatOperations["x.community.staffChats"]["output"];
export type StaffGroupChat = StaffChatOperations["x.community.staffChatOpen"]["output"];

/** A photo's address lapses a minute after this. */
const PHOTOS_FRESH_MS = 4 * 60_000;

/** The longest message in a group; the host says so too. */
export const GROUP_MESSAGE_MAX = 2000;

/** Who is in a group, for staff. */
export type GroupPeopleRead = StaffChatOperations["x.community.groupPeople"]["output"];

/** The operations each hook calls (ADR 0453). */
export const GROUP_CHAT_HOOKS_CALL = {
  useGroupChats: ["x.community.chats"],
  useGroupChat: ["x.community.chat"],
  useSay: ["x.community.say"],
  useUnsend: ["x.community.unsend"],
  useLikeMessage: ["x.community.likeMessage"],
  useReadGroupChat: ["x.community.readChat"],
  useChatAlerts: ["x.community.chatAlerts"],
} as const;
/** Staff's, which `createCommunityHooks` holds with the rest of their screens'. */
export const STAFF_CHAT_HOOKS_CALL = {
  useStaffGroupChats: ["x.community.staffChats"],
  useStaffGroupChat: ["x.community.staffChatOpen"],
  useStaffSay: ["x.community.staffSay"],
  useStaffChatPhotos: ["photo.open"],
  useGroupPeople: ["x.community.groupPeople"],
  useFindPeople: ["x.community.findPeople"],
  useAddPerson: ["x.community.addPerson"],
  useTakeOut: ["x.community.takeOut"],
} as const;

/** `const chats = createGroupChatHooks({ useQuery, useMutation }, api)`. */
export function createGroupChatHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  client: C,
) {
  return packHooks(client, GROUP_CHAT_HOOKS_CALL, (api: PackClient<GroupChatOperations>) =>
    allHooks(react, api),
  );
}

function allHooks(
  { useQuery, useMutation }: { useQuery: UseQuery; useMutation: UseMutation },
  api: PackClient<GroupChatOperations>,
) {
  return {
    useGroupChats: () =>
      useQuery({ ...api.query("x.community.chats", {}), refetchInterval: CHATS_POLL_MS }),
    /** A page of a chat (`null`: none is open); only the newest page is read again. */
    useGroupChat: (chatId: string | null, cursor?: string) =>
      useQuery({
        ...api.query("x.community.chat", { chatId: chatId ?? "", ...(cursor ? { cursor } : {}) }),
        enabled: chatId !== null,
        refetchInterval: cursor ? false : CHAT_POLL_MS,
      }),
    useSay: () => useMutation(api.mutation("x.community.say")),
    useUnsend: () => useMutation(api.mutation("x.community.unsend")),
    useLikeMessage: () => useMutation(api.mutation("x.community.likeMessage")),
    useReadGroupChat: () => useMutation(api.mutation("x.community.readChat")),
    useChatAlerts: () => useMutation(api.mutation("x.community.chatAlerts")),
  };
}
export type GroupChatHooks = ReturnType<typeof allHooks>;

export function staffChatHooks(
  { useQuery, useMutation }: { useQuery: UseQuery; useMutation: UseMutation },
  api: PackClient<StaffChatOperations>,
) {
  return {
    useStaffGroupChats: () =>
      useQuery({ ...api.query("x.community.staffChats", {}), refetchInterval: CHATS_POLL_MS }),
    useStaffGroupChat: (chatId: string | null, cursor?: string) =>
      useQuery({
        ...api.query("x.community.staffChatOpen", {
          chatId: chatId ?? "",
          ...(cursor ? { cursor } : {}),
        }),
        enabled: chatId !== null,
        refetchInterval: cursor ? false : CHAT_POLL_MS,
      }),
    useStaffSay: () => useMutation(api.mutation("x.community.staffSay")),
    useGroupPeople: (groupId: string, cursor?: string) =>
      useQuery(api.query("x.community.groupPeople", { groupId, ...(cursor ? { cursor } : {}) })),
    /** People to add, by name: at least two letters. */
    useFindPeople: (groupId: string, find: string) =>
      useQuery({
        ...api.query("x.community.findPeople", { groupId, find }),
        enabled: find.length > 1,
      }),
    useAddPerson: () => useMutation(api.mutation("x.community.addPerson")),
    useTakeOut: () => useMutation(api.mutation("x.community.takeOut")),
    /** The address of each photo the reader may see now, for a few minutes, by its id. */
    useStaffChatPhotos(ids: readonly string[]) {
      const call = api.query("photo.open", { ids: [...ids] });
      return useQuery({
        ...call,
        queryFn: async () =>
          new Map((await call.queryFn()).items.map((photo) => [photo.id, photo.url])),
        enabled: ids.length > 0,
        refetchInterval: PHOTOS_FRESH_MS,
      });
    },
  };
}

/** Sends a group's message from the phone's list of them: `createChatOutbox`'s `group`. */
export const sendToGroup =
  (
    client: ClientHolding & { readonly operations: { readonly "x.community.say": unknown } },
  ): SendChat =>
  ({ chat: chatId, key, words, photo, answers }) =>
    (client as unknown as PackClient<GroupChatOperations>).mutation("x.community.say").mutationFn({
      chatId,
      key,
      ...(words ? { words } : {}),
      ...(photo ? { photo } : {}),
      ...(answers ? { answers } : {}),
    });
