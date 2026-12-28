// The sample data of the Community mock-ups: the app's feed with each of its sheets, a new post,
// the house rules, the groups, and what staff check and set. The people and posts are the docs
// picture's (previews/data/community.ts).
import { reasonLabel } from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { createElement } from "react";
import type {
  CheckItemViewProps,
  CheckRow,
  PhotoViewProps,
} from "../../../../packs/community/blocks/community-check/check-view.tsx";
import {
  type FeedSheet,
  FeedTitle,
  type FeedViewProps,
} from "../../../../packs/community/blocks/community-native-feed/feed-view.tsx";
import { photoIds } from "../../../../packs/community/blocks/community-native-feed/photos.tsx";
import type { SettingsViewProps } from "../../../../packs/community/blocks/community-settings/settings-view.tsx";
import { checkItem, comments, feed, groups, toCheck } from "../data/community.ts";
import { pictureUrl } from "../data/content.ts";

const none = () => undefined;
const TIMES: Record<string, string> = {
  pst_1: "9:12 am",
  pst_2: "8:10 am",
  "sauna-open": "Sun 6 Dec, 8:15 pm",
  pst_3: "Sun 6 Dec, 6:40 pm",
  pst_4: "Sat 5 Dec, 5:05 pm",
  pst_5: "Fri 4 Dec, 7:00 am",
};
const read = feed({});
const shown = photoIds(read.posts);

const home: FeedViewProps = {
  above: createElement(FeedTitle, { title: t("community.app.title") }),
  chips: [
    { key: "all", label: t("community.app.all") },
    { key: "news", label: t("community.app.news") },
    { key: "grp_hand", label: "Handstands" },
    { key: "grp_run", label: "Run Club" },
  ],
  chip: "all",
  onChip: none,
  onGroups: none,
  onShare: none,
  removed: [],
  onAskAgain: none,
  loading: false,
  you: { name: read.you.name },
  mayAddPhotos: true,
  rows: read.posts.map((post) => ({
    post,
    when: TIMES[post.id] ?? "",
    together: shown.get(post.id) ?? [],
  })),
  actions: { onLike: none, onComments: none, onMore: none, onNews: none, onPhoto: none },
  coverUrl: (media) => pictureUrl(media, 800),
  sheet: null,
  onCloseSheet: none,
  comments: comments.comments.map((comment, i) => ({
    comment,
    when: ["9:15 am", "9:18 am", "9:26 am"][i] ?? "",
  })),
  mayComment: true,
  onMoreComment: none,
  draft: "",
  onDraft: none,
  onSend: none,
  busy: false,
  onReport: none,
  onReason: none,
  onBlock: none,
  onDelete: none,
};
const withSheet = (sheet: FeedSheet): FeedViewProps => ({ ...home, sheet });

const newPost = {
  words: "Easy 5 km on Saturday, then coffee.",
  onWords: none,
  audiences: [
    { key: "all", label: t("community.app.everyone"), line: t("community.app.everyoneLine") },
    { key: "grp_run", label: "Run Club", line: t("community.app.groupLine", { name: "Run Club" }) },
  ],
  to: "grp_run",
  onTo: none,
  busy: false,
  onPost: none,
  onClose: none,
};

const rows: CheckRow[] = [
  {
    key: "comment-cmt_9",
    name: "Dean Harrow",
    why: reasonLabel("unkind"),
    line: "Dean Harrow · Run Club · 20 minutes ago · 2 reports",
  },
  {
    key: "photo-mfl_1",
    name: "Tom Ferreira",
    why: t("community.check.inPhoto"),
    line: "Tom Ferreira · Today, 8:20 am",
  },
  {
    key: "post-pst_9",
    name: "Tess Walker",
    why: reasonLabel("spam"),
    line: "Tess Walker · Everyone · Yesterday, 5:45 pm",
  },
  {
    key: "post-pst_8",
    name: "Jarrah Simmons",
    why: t("community.check.askedAgain"),
    line: "Jarrah Simmons · Handstands · Sat 5 Dec, 8:30 am",
  },
];

const settings: SettingsViewProps = {
  on: true,
  switches: { likeAndComment: true, postToHome: true, sharePhotos: true, holders: true },
  hideAfter: 2,
  added: 3,
  contact: "hello@example.com",
  onOn: none,
  onSwitch: none,
  onHideAfter: none,
  onWho: none,
  onEdit: none,
  childPhotos: {
    on: false,
    // The host's own words (CHILDREN_SHARE_WARNING, packages/core/src/operations/photo.ts).
    warning:
      "Ask a lawyer before you turn this on. The law on children's photos is different from place to " +
      "place, and you may need a parent's written yes for every child.",
  },
  onChildPhotos: none,
  chats: { on: true, childrenPhotos: false, clear: false, months: 24 },
  onChats: none,
  onChildrenChatPhotos: none,
  onClear: none,
  onMonths: none,
  onGroups: none,
  onMessages: none,
};

const opened: CheckItemViewProps = {
  onBack: none,
  where: "Run Club",
  why: ["Mei Zhou", "Tom Ferreira"].map((name) =>
    t("community.check.reportedBy", { name, reason: reasonLabel("unkind") }),
  ),
  around: checkItem.around.map((one, i) => ({
    id: one.id,
    name: one.name,
    when: ["Yesterday, 6:40 pm", "Today, 8:55 am", "Today, 9:02 am"][i] ?? "",
    words: one.words,
    reported: one.this,
  })),
  author: {
    name: "Dean Harrow",
    first: "Dean",
    before: t("community.check.removedBefore", { count: 1 }),
    paused: null,
  },
  onPerson: none,
  removed: false,
  busy: null,
  onRemove: none,
  onPutBack: none,
  onPause: none,
};

const photo: PhotoViewProps = {
  onBack: none,
  picture: pictureUrl("mfl_1", 1600),
  broken: false,
  onBroken: none,
  onReload: none,
  why: [
    t("community.check.photoAsked", { name: "Ava Moreno", when: "today, 8:20 am" }),
    t("community.check.photoHidden"),
  ],
  addedBy: { name: "Tom Ferreira", first: "Tom" },
  onPerson: none,
  onWhere: none,
  asking: false,
  onAsk: none,
  busy: null,
  onRemove: none,
  onPutBack: none,
};

export const fixture = {
  home,
  comments: withSheet({ step: "comments" }),
  options: withSheet({ step: "menu", of: "post", name: "Tom F", yours: false, business: false }),
  reasons: withSheet({ step: "reasons", of: "post" }),
  notOpen: {
    ...home,
    chips: [],
    onShare: undefined,
    rows: [],
    notice: { title: t("community.app.age"), line: t("community.app.ageLine") },
  } satisfies FeedViewProps,
  newPost,
  newPostRefused: { ...newPost, refused: "Change this before you post it" },
  rules: {
    rules: ["Be kind.", "Ask before you post a photo of someone.", "No selling."],
    busy: false,
    onAgree: none,
    onClose: none,
  },
  groups: {
    back: "Kestrel Lane",
    onBack: none,
    groups: groups.groups,
    blocked: [{ blockId: "blk_1", name: "Jarrah S" }],
    contact: "hello@example.com",
    onJoin: none,
    onLeave: none,
    onUnblock: none,
  },
  toCheck: { rows, more: toCheck.more, onOpen: none },
  opened,
  photo,
  settings,
  settingsOff: { ...settings, on: false, chats: { ...settings.chats, on: false } },
};
