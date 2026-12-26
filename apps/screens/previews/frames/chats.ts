// The sample data of the chat mock-ups (stage 159): a member's list and each kind of chat in the
// app, and what staff see. The people and messages are the previews' (previews/data/chats.ts).
import { t } from "@composable-os/pack-community/messages";
import type { OpenChat } from "../../../../packs/community/blocks/community-chats/chats-view.tsx";
import type { ChatsScreen } from "../../../../packs/community/blocks/community-native-chats/chats-screen.tsx";
import type { GroupPeople } from "../../../../packs/community/blocks/community-people/group-people.tsx";
import { chatsProps, groups, kids, lasts, mine, privateChat, run, you } from "../data/chats.ts";

const none = () => undefined;
const read = <T>(data: T) => ({ data, error: null, isPending: false });
const act = { mutateAsync: async () => ({}) as never, isPending: false };

const app = {
  ...chatsProps,
  photos: undefined,
  back: "Home",
  onBack: none,
  chats: {
    ...chatsProps.chats,
    useGroupChats: () =>
      read({ you, chats: groups.map((g, i) => ({ ...g, last: lasts[i] ?? null })) }),
    useGroupChat: (id: string | null) =>
      read({
        you,
        chat: groups.find((g) => g.id === id) ?? (groups[0] as (typeof groups)[number]),
        messages: id === "grp_kids" ? kids : run.filter((m) => !m.photo),
        nextCursor: null,
      }),
    useReadGroupChat: () => act,
    useLikeMessage: () => act,
    useUnsend: () => act,
    useChatAlerts: () => act,
    useLeave: () => act,
    useReport: () => act,
    useBlock: () => act,
    useRulesRead: () => act,
  },
  own: {
    ...chatsProps.own,
    useMyChats: () => read(mine),
    useChat: (chatId: string | null) => read(privateChat({ chatId: chatId ?? "cnv_tess" })),
    useReadChat: () => act,
    useReportChat: () => act,
  },
} satisfies Parameters<typeof ChatsScreen>[0];

const rows = [
  { key: "group-grp_run", name: "Run Club", line: "Kai: Route's here", when: "9 minutes ago" },
  {
    key: "group-grp_kids",
    name: "Little Movers",
    line: "Tess: No class on Monday.",
    when: "8:02 am",
  },
  { key: "group-grp_hand", name: "Handstands", line: t("community.chats.quiet"), when: "" },
];
const open: OpenChat = {
  name: "Run Club",
  detail: "24 people",
  texts: [
    {
      id: "msg_2",
      from: "them",
      name: "Mei Z",
      text: "Easy 5 km on Saturday, then coffee?",
      day: "Sun 1 Mar",
      time: "6:40 pm",
      note: "6 likes",
    },
    {
      id: "msg_5",
      from: "them",
      name: "Priya N",
      text: "I'm in. Can we go past the lake?",
      answers: { name: "Mei Z", text: "Easy 5 km on Saturday, then coffee?" },
      day: "Mon 2 Mar",
      time: "9:12 am",
    },
    {
      id: "msg_6",
      from: "them",
      name: "Mei Z",
      text: "",
      instead: t("community.chat.gone", { name: "Mei" }),
      day: "Mon 2 Mar",
      time: "9:14 am",
    },
    {
      id: "msg_7",
      from: "us",
      text: "Route's here: kestrel-lane.example/saturday",
      day: "Mon 2 Mar",
      time: "9:21 am",
      sentBy: { kind: "person", name: t("community.chats.staff", { name: "Kai" }) },
    },
  ],
  loading: false,
  words: "",
  onWords: none,
  onSend: none,
  sending: false,
  closed: null,
  refused: null,
  open: { label: t("community.chats.group"), onPress: none },
};
const staff = {
  groups: rows,
  own: [
    {
      key: "person-per_priya",
      name: "Priya Nair",
      line: "Thanks. I'll film it on Thursday.",
      when: "9:10 am",
      unread: 1,
    },
  ],
  off: false,
  refused: null,
  chosen: null as string | null,
  onChoose: none,
  chat: null as OpenChat | null,
};

const people: Parameters<typeof GroupPeople>[0] = {
  groupId: "grp_kids",
  community: {
    useGroupPeople: () =>
      read({
        everyone: false,
        people: [
          {
            memberId: "m1",
            personId: "p1",
            name: "Dana Whitlock",
            forChild: "Leo Whitlock",
            childIds: ["p3"],
          },
          {
            memberId: "m2",
            personId: "p2",
            name: "Tom Ferreira",
            forChild: "Ivy Ferreira",
            childIds: ["p4"],
          },
        ],
        nextCursor: null,
      }),
    useFindPeople: () => read({ people: [], noParent: [] }),
    useAddPerson: () => act,
    useTakeOut: () => act,
  },
};

export const fixture = {
  list: app,
  run: { ...app, at: "group:grp_run" },
  kids: { ...app, at: "group:grp_kids" },
  gym: { ...app, at: "chat:cnv_gym" },
  coach: { ...app, at: "chat:cnv_tess" },
  staff,
  staffOpen: { ...staff, chosen: "group-grp_run", chat: open },
  people,
};
