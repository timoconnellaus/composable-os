// Dummy data the chat previews share: one member's groups, the gym's chat and a coach's.
import {
  CHATS_HOOKS_CALL,
  type ChatsOperations,
  createChatOutbox,
  createChatsHooks,
  createPhotosHooks,
  createPhotoUpload,
  type MyChats,
  memoryStorage,
  type OpenPhoto,
  PHOTOS_HOOKS_CALL,
  type PhotosOperations,
  type PrivateChat,
  sendPrivate,
} from "@composable-os/client";
import {
  COMMUNITY_HOOKS_CALL,
  type CommunityOperations,
  createCommunityHooks,
  createGroupChatHooks,
  GROUP_CHAT_HOOKS_CALL,
  type GroupChatOperations,
  type GroupMessage,
} from "@composable-os/pack-community/client";
import picture from "../../../../packs/bookings/blocks/bookings-native-parts/assets/bee9d0edb11b05b0.png";
import type { ChatPhotos } from "../../../../packs/community/blocks/community-native-chats/chats-screen.tsx";
import { at, dayAfter, fakeClient, react } from "../../src/fake.ts";

const message = (
  id: string,
  name: string,
  words: string | null,
  when: string,
  more: Partial<GroupMessage> = {},
): GroupMessage => ({
  id,
  key: null,
  name,
  words,
  photo: null,
  staff: false,
  yours: false,
  gone: false,
  removed: false,
  answers: null,
  likes: { count: 0, mine: false },
  at: when,
  ...more,
});

const last = (m: GroupMessage | undefined) => m ?? null;
/** Newest first, as the host answers. */
export const run: GroupMessage[] = [
  message("msg_7", "Kai", "Route's here: kestrel-lane.example/saturday", at("09:21"), {
    staff: true,
    likes: { count: 3, mine: false },
  }),
  message("msg_6", "Mei Z", null, at("09:14"), { gone: true }),
  message("msg_5", "Priya N", "I'm in. Can we go past the lake?", at("09:12"), {
    yours: true,
    answers: { id: "msg_2", name: "Mei Z", words: "Easy 5 km on Saturday, then coffee?" },
    likes: { count: 1, mine: false },
  }),
  message("msg_4", "Tom F", "Same loop as last week?", at("09:05")),
  message("msg_3", "Tom F", null, at("09:04"), { photo: "mfl_lake" }),
  message("msg_2", "Mei Z", "Easy 5 km on Saturday, then coffee?", at("18:40", dayAfter(-1)), {
    likes: { count: 6, mine: true },
  }),
];
export const kids: GroupMessage[] = [
  message("msg_k2", "Dana Whitlock", "Leo's coming. Ava has a cold.", at("08:20"), { yours: true }),
  message("msg_k1", "Tess", "No class on Monday. Back on Wednesday.", at("08:02"), {
    staff: true,
  }),
];

const about = {
  lead: null,
  people: 24,
  forChild: null,
  parents: false,
  youWrite: true,
  photos: true,
  youMayLeave: true,
  alerts: "all" as const,
  unread: 0,
};
export const groups = [
  { ...about, id: "grp_run", name: "Run Club", lead: "Kai Mercer", unread: 2 },
  { ...about, id: "grp_hand", name: "Handstands", people: 11 },
  {
    ...about,
    id: "grp_kids",
    name: "Little Movers",
    people: 9,
    forChild: "Leo",
    parents: true,
    photos: false,
    youMayLeave: false,
  },
];
export const lasts = [
  run[0],
  message("msg_h", "Tom F", "Wrists are sore today.", at("08:40")),
  kids[1],
];
export const you = { on: true, refusal: null, pausedUntil: null, houseRules: null, contact: null };

const chats = createGroupChatHooks(
  react,
  fakeClient<GroupChatOperations>(GROUP_CHAT_HOOKS_CALL, {
    "x.community.chats": {
      you,
      chats: groups.map((chat, i) => ({ ...chat, last: last(lasts[i]) })),
    },
    "x.community.chat": ({ chatId }) => ({
      you,
      chat: groups.find((chat) => chat.id === chatId) ?? (groups[0] as (typeof groups)[number]),
      messages: chatId === "grp_kids" ? kids : run,
      nextCursor: null,
    }),
    "x.community.readChat": { read: true },
  }),
);
const community = createCommunityHooks(
  react,
  fakeClient<CommunityOperations>(COMMUNITY_HOOKS_CALL, {}),
);

export const TESS = [
  { id: "m3", words: "Thanks. I'll film it on Thursday.", at: at("09:10"), yours: true },
  {
    id: "m2",
    words: "Heels are lifting early. Try the plates under them for a week.",
    at: at("08:55"),
    yours: false,
  },
  {
    id: "m1",
    words: "Here's how the squats felt: fine up to 60, then my back rounds.",
    at: at("19:20", dayAfter(-1)),
    yours: true,
  },
];
export const mine: MyChats = {
  refusal: null,
  business: {
    chatId: "cnv_gym",
    name: "Kestrel Lane",
    canWrite: true,
    unread: 1,
    last: { words: "Yes, your plan covers it.", at: at("08:30"), yours: false },
  },
  people: [
    {
      userId: "usr_tess",
      chatId: "cnv_tess",
      name: "Tess",
      canWrite: true,
      unread: 0,
      last: { words: "Thanks. I'll film it on Thursday.", at: at("09:10"), yours: true },
    },
  ],
};
export const privateChat = ({ chatId }: { chatId: string }): PrivateChat => ({
  kind: chatId === "cnv_gym" ? "business" : "private",
  name: chatId === "cnv_gym" ? "Kestrel Lane" : "Tess",
  personId: null,
  canWrite: true,
  messages:
    chatId === "cnv_gym"
      ? [
          {
            id: "g1",
            words: "Yes, your plan covers it.",
            at: at("08:30"),
            yours: false,
            name: "Jo",
            key: null,
          },
        ]
      : TESS.map((m) => ({ ...m, name: m.yours ? "Priya" : "Tess", key: null })),
  openings: [],
  nextCursor: null,
});
const privateClient = fakeClient<ChatsOperations>(CHATS_HOOKS_CALL, {
  "chat.mine": mine,
  "chat.get": privateChat,
  "chat.markRead": { read: true },
});

const photo = (id: string): OpenPhoto => ({
  id,
  type: "image/jpeg",
  width: 1600,
  height: 1200,
  url: picture,
  smallUrl: picture,
  until: at("09:35"),
});
const photoClient = fakeClient<PhotosOperations>(
  { ...PHOTOS_HOOKS_CALL, send: ["photo.checkUpload"] },
  {
    "photo.checkUpload": { ok: true },
    "photo.open": ({ ids }) => ({ items: ids.map(photo) }),
  },
);
const nothing = async () => null;
const photos: ChatPhotos = {
  // The picture is the preview's own, so its address needs no host before it.
  hooks: createPhotosHooks(react, photoClient, { baseUrl: "" }),
  device: { take: nothing, choose: nothing, chooseFile: nothing },
  upload: createPhotoUpload(photoClient, { baseUrl: "" }),
};

/** What `ChatsScreen` takes, for one signed-in member. */
export const chatsProps = {
  chats: { ...chats, ...community },
  own: createChatsHooks(react, privateClient),
  outbox: createChatOutbox({
    person: "per_priya",
    storage: memoryStorage(),
    send: { private: sendPrivate(privateClient), group: async () => ({ sent: true }) },
  }),
  photos,
  zone: "Europe/London",
  locale: "en-GB",
};
