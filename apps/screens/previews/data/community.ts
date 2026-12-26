// Dummy data the Community previews share: one studio's feed, its groups, and what was reported.
import type { CommunityOperations } from "@composable-os/pack-community/client";
import { at, dayAfter } from "../../src/fake.ts";
import { pictureUrl } from "./content.ts";

type Out<K extends keyof CommunityOperations> = CommunityOperations[K]["output"];
type Post = Out<"x.community.feed">["posts"][number];

const RUN = { id: "grp_run", name: "Run Club" };
const HANDSTANDS = { id: "grp_hand", name: "Handstands" };
const likes = (count: number, mine = false) => ({ count, mine });

function post(id: string, name: string, words: string, when: string, more: Partial<Post>): Post {
  return {
    id,
    name,
    words,
    at: when,
    business: false,
    group: null,
    yours: false,
    likes: likes(0),
    comments: likes(0),
    ...more,
  };
}

const posts: Post[] = [
  post(
    "pst_1",
    "Tom F",
    "Six o'clock crew, that was a good one. Who's in for Thursday?",
    at("09:12"),
    { likes: likes(12, true), comments: likes(3) },
  ),
  post(
    "pst_2",
    "Kestrel Lane",
    "Track night is back. Thursdays, 6:30 pm, all paces.",
    at("08:10"),
    { business: true, likes: likes(31), comments: likes(2) },
  ),
  post("pst_3", "Mei Z", "Easy 5 km on Saturday, then coffee.", at("18:40", dayAfter(-1)), {
    group: RUN,
    likes: likes(6),
    comments: likes(1),
  }),
  post("pst_4", "Priya N", "First ten seconds away from the wall!", at("17:05", dayAfter(-2)), {
    group: HANDSTANDS,
    yours: true,
    likes: likes(18),
    comments: likes(5),
  }),
];

export const feed = (input: { only?: unknown }): Out<"x.community.feed"> => ({
  you: {
    on: true,
    refusal: null,
    pausedUntil: null,
    toEveryone: true,
    replies: true,
    houseRules: null,
    contact: "hello@example.com",
  },
  posts: posts.filter((one) => {
    const only = input.only as { news?: true; group?: string } | undefined;
    return only?.news ? one.business : only?.group ? one.group?.id === only.group : true;
  }),
  removed: [],
  nextCursor: null,
});

export const comments: Out<"x.community.comments"> = {
  comments: [
    { id: "cmt_1", name: "Aroha N", words: "In!", at: at("09:15"), yours: false },
    { id: "cmt_2", name: "Kai M", words: "Same time as today?", at: at("09:18"), yours: false },
    { id: "cmt_3", name: "Priya N", words: "I'll bring the band.", at: at("09:26"), yours: true },
  ],
  nextCursor: null,
};

export const groups: Out<"x.community.groups"> = {
  groups: [
    {
      ...HANDSTANDS,
      lead: "Dana",
      people: "join",
      youPost: true,
      youAreIn: true,
      memberId: "mem_1",
    },
    { ...RUN, lead: "Mei", people: "join", youPost: true, youAreIn: true, memberId: "mem_2" },
    {
      id: "grp_early",
      name: "Early risers",
      lead: null,
      people: "join",
      youPost: false,
      youAreIn: false,
      memberId: null,
    },
  ],
};

export const blocked: Out<"x.community.blocked"> = {
  people: [{ blockId: "blk_1", name: "Jarrah S" }],
};

const dean: Out<"x.community.toCheck">["items"][number] = {
  kind: "comment",
  id: "cmt_9",
  words: "Anyone slow should stay home this time.",
  author: { id: "per_dean", name: "Dean Harrow" },
  group: RUN.name,
  at: at("09:02"),
  reports: [
    { reason: "unkind", by: "Mei Zhou", at: at("09:10") },
    { reason: "unkind", by: "Tom Ferreira", at: at("09:06") },
  ],
  askedAgainAt: null,
  photo: null,
  deleted: false,
  since: at("09:10"),
};

export const toCheck: Out<"x.community.toCheck"> = {
  items: [
    dean,
    {
      kind: "post",
      id: "pst_9",
      words: "Selling two tickets for Friday, message me.",
      author: { id: "per_tess", name: "Tess Walker" },
      group: null,
      at: at("16:20", dayAfter(-1)),
      reports: [{ reason: "spam", by: "Kai Mercer", at: at("17:45", dayAfter(-1)) }],
      askedAgainAt: null,
      photo: null,
      deleted: false,
      since: at("17:45", dayAfter(-1)),
    },
    {
      kind: "post",
      id: "pst_8",
      words: "That coach never listens.",
      author: { id: "per_jarrah", name: "Jarrah Simmons" },
      group: HANDSTANDS.name,
      at: at("12:00", dayAfter(-3)),
      reports: [],
      askedAgainAt: at("08:30", dayAfter(-2)),
      photo: null,
      deleted: false,
      since: at("08:30", dayAfter(-2)),
    },
  ],
  more: false,
};

export const checkItem: Out<"x.community.checkItem"> = {
  item: dean,
  around: [
    {
      id: "pst_7",
      name: "Mei Z",
      words: "Easy 5 km on Saturday, then coffee.",
      at: at("18:40", dayAfter(-1)),
      this: false,
    },
    { id: "cmt_8", name: "Tom F", words: "I'm in.", at: at("08:55"), this: false },
    { id: "cmt_9", name: "Dean H", words: dean.words, at: at("09:02"), this: true },
  ],
  removedBefore: 1,
  pausedUntil: null,
};

export const settings: Out<"extensionSettings.list"> = {
  items: [
    {
      extension: "community",
      values: {
        on: true,
        likeAndComment: true,
        postToHome: true,
        holders: true,
        hideAfter: 2,
        blockedWords: null,
        allowedWords: null,
        houseRules: "Be kind.\nAsk before you post a photo of someone.\nNo selling.",
        contact: "hello@example.com",
      },
    },
  ],
};

export const photosToCheck: Out<"photo.toCheck"> = {
  items: [
    {
      id: "mfl_1",
      url: pictureUrl("mfl_1", 1600),
      smallUrl: null,
      object: "community.post",
      record: "pst_7",
      askedAt: at("08:20"),
      askedByName: "Ava Moreno",
      addedBy: { id: "per_tom", name: "Tom Ferreira" },
      hidden: true,
    },
  ],
};

export const photoSettings: Out<"photo.settings.get"> = {
  childrenMayShare: false,
  warning:
    "Ask a lawyer before you turn this on. The law on children's photos is different from place to " +
    "place, and you may need a parent's written yes for every child.",
};
