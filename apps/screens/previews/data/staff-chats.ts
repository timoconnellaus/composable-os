// Dummy data for the staff side of the chats: every group's chat, and a coach's own private ones.
import type { CommunityOperations } from "@composable-os/pack-community/client";
import { type Answers, at, dayAfter } from "../../src/fake.ts";
import { kids, run } from "./chats.ts";

const about = { lead: null, people: 24, parents: false, peopleWrite: true };
const chats = [
  { ...about, id: "grp_run", name: "Run Club", lead: "Kai Mercer", last: run[0] ?? null },
  { ...about, id: "grp_kids", name: "Little Movers", people: 9, parents: true, last: kids[1] },
  { ...about, id: "grp_hand", name: "Handstands", people: 11, last: null },
].map((chat) => ({ ...chat, last: chat.last ?? null }));

export const staffChats: Answers<CommunityOperations> = {
  "x.community.staffChats": { on: true, chats },
  "x.community.staffChatOpen": ({ chatId }) => ({
    chat: chats.find((chat) => chat.id === chatId) ?? (chats[0] as (typeof chats)[number]),
    messages: chatId === "grp_kids" ? kids : chatId === "grp_run" ? run : [],
    nextCursor: null,
  }),
  "x.community.staffSay": { sent: true },
  "photo.open": { items: [] },
  "chat.list": {
    chats: [
      {
        chatId: "cnv_priya",
        personId: "per_priya",
        name: "Priya Nair",
        unread: 1,
        last: {
          words: "Thanks. I'll film it on Thursday.",
          at: at("09:10"),
          yours: false,
        },
      },
    ],
  },
  "chat.get": {
    kind: "private",
    name: "Priya Nair",
    personId: "per_priya",
    canWrite: true,
    messages: [
      {
        id: "m2",
        words: "Heels are lifting early. Try the plates under them for a week.",
        at: at("08:55"),
        yours: true,
        name: "Tess",
        key: null,
      },
      {
        id: "m1",
        words: "Here's how the squats felt: fine up to 60, then my back rounds.",
        at: at("19:20", dayAfter(-1)),
        yours: false,
        name: "Priya",
        key: null,
      },
    ],
    openings: [],
    nextCursor: null,
  },
  "chat.markRead": { read: true },
};
