// Community (stage 149, ADR 2090): people and the business post, comment and like, to everyone or
// a group, and a group's people chat (stage 159, ADR 2190). A general pack: any business with people who come back can turn it on, and it needs no
// other pack (a group for a class type waits for Bookings, one for an event for Ticketing: `parts`).
//
// Everything that is a rule is the host's, declared here as one circle (`circle`, ADR 2090):
//   - only a person with a live plan or pass (where the business asks for one) and not marked as a
//     child reads what others made, by any tool, address, search or AI;
//   - a post in a group is its people's alone; a comment is read by whoever reads its post;
//   - others see a first name and a last initial, which the host writes (`shownName`), and never
//     whose record it is: `author` is in no `circle.read`;
//   - reported, it is hidden from the reporter at once and from everyone at the business's number
//     of reports, until someone on the staff answers; blocked, neither sees the other's;
//   - one like per person per post, one report, one block (`unique`): the database refuses a second.
//
// What the tools add is the words: the blocked words and the house rules (tools.ts), and answering
// what was reported (check.ts). Every field a person or the business writes is `readOnly`, so the
// tools are the only way in and nobody edits another's words.
//
// Members' posts start switched off for every business (`on`): the age rule and who answers for
// what people post wait for a lawyer (docs/overview.md, "Before you turn it on").
import { defineExtension } from "@composable-os/sdk";
import {
  addBooked,
  clearOld,
  commentAskedAgain,
  commentDeleted,
  fillGroup,
  messageAskedAgain,
  messageDeleted,
  postAskedAgain,
  postDeleted,
  tellChat,
  tellOfReport,
} from "./automations.ts";
import { challengeEntered, fillChallengeGroup, giveProgram } from "./challenge-automations.ts";
import {
  CHALLENGE_OBJECTS,
  CLASS_FIELDS,
  PLAN_FIELDS,
  PROGRAM_FIELDS,
} from "./challenge-objects.ts";
import {
  addToChallenge,
  callOffChallenge,
  challengeList,
  challengePeople,
  givePrizes,
  messageChallenge,
  putCountRight,
  saveChallenge,
  shoutOutChallenge,
  takeOutOfChallenge,
  undoPrize,
} from "./challenge-staff.ts";
import {
  challenge,
  challenges,
  joinChallenge,
  leaveChallenge,
  logNumber,
  takeOffNumber,
} from "./challenge-tools.ts";
import {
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
} from "./chat.ts";
import {
  checkItem,
  endPause,
  putBack,
  removeAndPause,
  removeIt,
  starterWords,
  toCheck,
} from "./check.ts";
import { closeEventGroups, eventGoing, fillEventGroup } from "./event-groups.ts";
import { feed } from "./feed.ts";
import { changeGymPost, gymPost, gymPosts, takeDownGymPost } from "./gym-posts.ts";
import { CHATS, CHECK, COMMENT, GROUP, MESSAGE, PHOTOS, POST, REASONS, REPORT } from "./names.ts";
import { addPerson, findPeople, groupPeople, takeOut } from "./people.ts";
import { shoutOut } from "./shout-outs.ts";
import {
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
} from "./tools.ts";

const HOUSE_RULES = [
  "Be kind. Talk to people here as you would in the room.",
  "Only post photos of people who said yes.",
  "No selling.",
  "The {term:business}'s team can read the group chats.",
].join("\n");

/** What a post and a comment share: the words, who wrote them, and where they stand. */
const SAID = {
  words: { type: "longText", label: "Words", readOnly: true },
  author: {
    type: "relation",
    label: "Written by",
    to: "person",
    readOnly: true,
    description: "Never shown to other {term:customers}. Empty on the {term:business}'s own.",
  },
  shownName: {
    type: "text",
    label: "Name shown",
    readOnly: true,
    description: "First name and last initial, as others see them, set when it was posted.",
  },
  state: {
    type: "select",
    label: "State",
    default: "shown",
    readOnly: true,
    options: [
      { value: "shown", label: "Shown", color: "green" },
      { value: "removed", label: "Removed", color: "red" },
    ],
  },
  askedAgainAt: {
    type: "datetime",
    label: "Asked for another look",
    description: "When its author asked the {term:business} to look again after it was removed.",
  },
  lookedAgainAt: { type: "datetime", label: "Looked at again", readOnly: true },
} as const;

export default defineExtension({
  id: "community",
  version: "0.1.0",
  contractVersion: 1,
  tier: "general",
  label: "Community",
  description:
    "Your {term:customers} and your {term:business} post, comment and like, to everyone or " +
    "a group. Anything reported is hidden until someone on your team looks.",
  permissions: {
    // person: the names of who wrote and who reported, for whoever checks. circle.*: whether the
    // caller takes part, the pictures beside posts, their chats, who joins for a child, and who a
    // new message alerts. settings.get: the business's name and time zone, for its own posts.
    // content.list and public.list: the news in the feed, as the public reads it, where the Content
    // pack is on; without it there is none. me.family: the children a parent is in a chat for.
    // extensionSettings.list: whether chats are on, for the staff's own screen. tally.*: how people
    // are doing in a challenge; order.*: a place in one paid for in the app; credit.give: its prize,
    // when a person on the staff gives it. reward.shoutOut: whose milestone to post on Home.
    read: ["person"],
    operations: [
      "circle.chats",
      "circle.pictures",
      "circle.replies",
      "circle.standing",
      "circle.tell",
      "circle.whoJoins",
      "content.list",
      "credit.giveForTool",
      "extensionSettings.list",
      "me.family",
      "notification.send",
      "order.letGo",
      "order.startHeld",
      "person.find",
      "public.list",
      "reward.shoutOut",
      "settings.get",
      "settings.timezone",
      "tally.board",
      "tally.list",
      "tally.mine",
    ],
    modules: ["ops"],
  },
  grantable: [CHECK],
  restricted: [CHECK],
  grantableLabels: { [CHECK]: "Community: look at what was reported, remove it or put it back" },
  settingsPlace: "community",
  settings: {
    on: {
      type: "boolean",
      label: "{Term:customers}' posts",
      description:
        "People post, comment and like. Off, only the {term:business}'s news shows. Before you " +
        "turn it on, have a lawyer look at your age rule and at who answers for what people post.",
      default: false,
      personApproves: true,
    },
    chats: {
      type: "boolean",
      label: "Chat in groups",
      description:
        "You make the groups. Turn a chat on in each group that should have one. Off, every chat " +
        "is closed, and nothing in them is deleted. Before you turn it on, have a lawyer look at " +
        "your age rule.",
      default: false,
      personApproves: true,
    },
    childrenPhotos: {
      type: "boolean",
      label: "Photos in children's chats",
      description:
        "Parents and {term:staffmembers} can send photos in the chat of a children's " +
        "{term:class}. Before you turn it on, have a lawyer look at photos of children.",
      default: false,
      personApproves: true,
    },
    clearOldChats: {
      type: "boolean",
      label: "Delete old chat messages",
      description:
        "Deletes what was said in a group chat after the number of months below. A reported " +
        "message stays until you answer the report. It can't be undone. Before you turn it on, " +
        "have a lawyer look at how long you must keep messages.",
      default: false,
      personApproves: true,
    },
    keepChatsMonths: {
      type: "number",
      label: "Keep chat messages for this many months",
      default: 24,
      min: 1,
      max: 120,
      personApproves: true,
    },
    likeAndComment: {
      type: "boolean",
      label: "Like and comment",
      description: "People like and comment on posts.",
      default: true,
    },
    postToHome: {
      type: "boolean",
      label: "Post to everyone",
      description: "People post to everyone. Off, they post in their groups only.",
      default: true,
    },
    sharePhotos: {
      type: "boolean",
      label: "Share photos",
      description: "People add photos to their posts. Off, only the {term:business} does.",
      default: true,
      personApproves: true,
    },
    holders: {
      type: "boolean",
      label: "Only people with a plan or pass",
      description: "Only someone with a plan or pass that is running reads and posts.",
      default: true,
      personApproves: true,
    },
    hideAfter: {
      type: "number",
      label: "Hide a post for everyone after this many reports",
      description: "It stays hidden until one of you looks.",
      default: 2,
      min: 1,
      max: 3,
      personApproves: true,
    },
    blockedWords: {
      type: "text",
      label: "Words you added to the blocked list",
      description: "Words or phrases with commas between them, refused beside the starter list.",
      personApproves: true,
    },
    allowedWords: {
      type: "text",
      label: "Words you allow from the starter list",
      description: "Words or phrases with commas between them.",
      personApproves: true,
    },
    houseRules: {
      type: "text",
      label: "House rules",
      description: "Shown once, the first time someone posts. One rule on each line.",
      default: HOUSE_RULES,
      personApproves: true,
    },
    contact: {
      type: "text",
      label: "How people reach you",
      description:
        "An email address or a phone number, shown under Community for anyone worried about a post.",
    },
  },
  objects: {
    group: {
      label: "Community group",
      plural: "Community groups",
      icon: "users",
      titleField: "name",
      byHand: { label: "New group", fields: ["name", "lead", "people", "posts", "chat"] },
      description:
        "People who read and post to each other: everyone, the people who book a class type or an " +
        "event, or whoever joins.",
      place: { key: "community", order: 30 },
      fields: {
        name: { type: "text", label: "Name", required: true },
        lead: {
          type: "text",
          label: "Who runs it",
          description: "A first name people know, such as the {term:staffmember} who runs it.",
        },
        people: {
          type: "select",
          label: "Who is in it",
          default: "join",
          options: [
            { value: "everyone", label: "Everyone" },
            { value: "rule", label: "People you add, or who book a class type or an event" },
            { value: "join", label: "Anyone who joins" },
          ],
        },
        posts: {
          type: "boolean",
          label: "{Term:customers} post in it",
          description: "Off, only the {term:business} posts and people comment.",
          default: true,
        },
        chat: {
          type: "boolean",
          label: "Chat",
          description:
            "The people in it chat together. It also needs Chat in groups, in Community settings.",
          default: false,
        },
        chatOpen: {
          type: "boolean",
          label: "Everyone in it writes in the chat",
          description: "Off, only the {term:business} writes in it.",
          default: true,
        },
        children: {
          type: "boolean",
          label: "For a children's {term:class}",
          description:
            "Its chat is for parents and {term:staffmembers}. Children are never in it, whatever " +
            "this says.",
          default: false,
        },
        state: {
          type: "select",
          label: "State",
          default: "active",
          options: [
            { value: "active", label: "Open", color: "green" },
            { value: "archived", label: "Closed", color: "gray" },
          ],
        },
      },
      circle: {
        role: "group",
        read: ["name", "lead", "people", "posts", "chat", "chatOpen", "children"],
        when: { field: "state", in: ["active"] },
        everyone: { field: "people", in: ["everyone"] },
        open: { field: "people", in: ["join"] },
        posting: "posts",
        chat: { on: "chat", writing: "chatOpen" },
      },
      indexes: [["state"], ["people"]],
    },
    member: {
      label: "Person in a group",
      plural: "People in groups",
      icon: "user",
      titleField: "state",
      // Added on the group's own page (People), which never offers a child.
      description:
        "One person's place in one group, kept when they leave so nothing adds them back.",
      fields: {
        group: { type: "relation", label: "Group", to: GROUP, required: true },
        person: { type: "relation", label: "Person", to: "person", required: true },
        forChild: {
          type: "relation",
          label: "Here for",
          to: "person",
          many: true,
          readOnly: true,
          description:
            "The children they are in the group for. Empty: themselves. A child is never in it.",
        },
        state: {
          type: "select",
          label: "State",
          default: "in",
          options: [
            { value: "in", label: "In it" },
            { value: "left", label: "Left" },
            // Their ticket to the group's event was given up: going after all, they are back in it.
            { value: "gone", label: "Not going any more" },
          ],
        },
      },
      unique: [{ fields: ["group", "person"] }],
      customer: { field: "person", read: ["group", "forChild", "state"], write: [] },
      circle: {
        role: "member",
        of: "group",
        in: { field: "state", in: ["in"] },
        for: "forChild",
      },
      indexes: [["person"], ["group"]],
    },
    post: {
      label: "Community post",
      plural: "Community posts",
      icon: "message-circle",
      titleField: "shownName",
      description: "What someone, or the {term:business}, posted to everyone or a group.",
      place: { key: "community", order: 20 },
      fields: {
        ...SAID,
        group: {
          type: "relation",
          label: "Group",
          to: GROUP,
          readOnly: true,
          description: "Empty: everyone.",
        },
        kind: {
          type: "select",
          label: "Posted by",
          default: "member",
          readOnly: true,
          options: [
            { value: "member", label: "{Term:customer}" },
            { value: "business", label: "The {term:business}" },
          ],
        },
        at: {
          type: "datetime",
          label: "Shows from",
          readOnly: true,
          description: "When it was posted, or when it will be: nobody else reads it before then.",
        },
        pinnedUntil: {
          type: "datetime",
          label: "Pinned until",
          readOnly: true,
          description: "On top of Home until then. Only the {term:business}'s own posts.",
        },
        ...Object.fromEntries(
          PHOTOS.map((name, i) => [
            name,
            { type: "file", label: `Photo ${i + 1}`, members: "shared", readOnly: true },
          ]),
        ),
      },
      customer: {
        field: "author",
        read: [
          "words",
          "author",
          "shownName",
          "group",
          "kind",
          "state",
          "askedAgainAt",
          "lookedAgainAt",
          "at",
          "pinnedUntil",
          ...PHOTOS,
          "createdAt",
        ],
        write: [],
        delete: true,
      },
      circle: {
        role: "post",
        read: [
          "words",
          "shownName",
          "group",
          "kind",
          "state",
          "at",
          "pinnedUntil",
          ...PHOTOS,
          "createdAt",
        ],
        name: "shownName",
        when: { field: "state", in: ["shown"] },
        from: "at",
        photos: { fields: [...PHOTOS], on: "sharePhotos" },
        rules: {
          on: "on",
          always: { field: "kind", in: ["business"] },
          holders: "holders",
          hideAfter: "hideAfter",
          tell: ["houseRules", "blockedWords", "allowedWords", "contact", "childrenPhotos"],
        },
        group: { field: "group", everyone: "postToHome" },
      },
      indexes: [["author"], ["group"], ["state"], ["at"]],
    },
    comment: {
      label: "Community comment",
      plural: "Community comments",
      icon: "message-square",
      titleField: "shownName",
      description: "What someone wrote under a post.",
      fields: {
        ...SAID,
        post: { type: "relation", label: "Post", to: POST, readOnly: true },
      },
      customer: {
        field: "author",
        read: [
          "words",
          "author",
          "shownName",
          "post",
          "state",
          "askedAgainAt",
          "lookedAgainAt",
          "createdAt",
        ],
        write: [],
        delete: true,
      },
      circle: {
        role: "reply",
        to: "post",
        read: ["words", "shownName", "post", "state", "createdAt"],
        name: "shownName",
        when: { field: "state", in: ["shown"] },
        on: "likeAndComment",
      },
      indexes: [["post"], ["author"], ["state"]],
    },
    like: {
      label: "Community like",
      plural: "Community likes",
      icon: "heart",
      titleField: "kind",
      description: "One person's like of one post.",
      fields: {
        kind: {
          type: "select",
          label: "Kind",
          default: "like",
          readOnly: true,
          options: [{ value: "like", label: "Like" }],
        },
        post: { type: "relation", label: "Post", to: POST, readOnly: true },
        person: { type: "relation", label: "Liked by", to: "person", readOnly: true },
      },
      unique: [{ fields: ["post", "person"] }],
      customer: { field: "person", read: ["post"], write: [], delete: true },
      circle: { role: "reply", to: "post", on: "likeAndComment" },
      indexes: [["post"], ["person"]],
    },
    message: {
      label: "Chat message",
      plural: "Chat messages",
      icon: "message-circle",
      titleField: "shownName",
      description: "What someone said in a group's chat.",
      fields: {
        ...SAID,
        state: {
          type: "select",
          label: "State",
          default: "shown",
          readOnly: true,
          options: [
            { value: "shown", label: "Shown", color: "green" },
            { value: "gone", label: "Deleted by whoever wrote it", color: "gray" },
            { value: "removed", label: "Removed", color: "red" },
            { value: "cleared", label: "Cleared after its time", color: "gray" },
          ],
        },
        photo: { type: "file", label: "Photo", members: "shared", readOnly: true },
        group: { type: "relation", label: "Group", to: GROUP, readOnly: true },
        answers: { type: "relation", label: "Answers", to: MESSAGE, readOnly: true },
        kind: {
          type: "select",
          label: "Written by",
          default: "member",
          readOnly: true,
          options: [
            { value: "member", label: "{Term:customer}" },
            { value: "staff", label: "Staff" },
          ],
        },
        key: {
          type: "text",
          label: "Sent as",
          readOnly: true,
          description: "The phone's own name for it, so one sent twice is kept once.",
        },
      },
      unique: [{ fields: ["group", "key"] }],
      customer: {
        field: "author",
        read: [
          "words",
          "photo",
          "author",
          "shownName",
          "group",
          "answers",
          "kind",
          "key",
          "state",
          "askedAgainAt",
          "lookedAgainAt",
          "createdAt",
        ],
        write: [],
      },
      circle: {
        role: "message",
        to: "group",
        read: ["words", "photo", "shownName", "group", "answers", "kind", "state", "createdAt"],
        name: "shownName",
        when: { field: "state", in: ["shown", "gone"] },
        gone: { field: "state", in: ["gone"] },
        always: { field: "kind", in: ["staff"] },
        on: "chats",
        answers: "answers",
        said: ["words", "photo"],
      },
      indexes: [["group"], ["author"], ["state"]],
    },
    messagelike: {
      label: "Chat like",
      plural: "Chat likes",
      icon: "heart",
      titleField: "kind",
      description: "One person's like of one message.",
      fields: {
        kind: {
          type: "select",
          label: "Kind",
          default: "like",
          readOnly: true,
          options: [{ value: "like", label: "Like" }],
        },
        message: { type: "relation", label: "Message", to: MESSAGE, readOnly: true },
        person: { type: "relation", label: "Liked by", to: "person", readOnly: true },
      },
      unique: [{ fields: ["message", "person"] }],
      customer: { field: "person", read: ["message"], write: [], delete: true },
      circle: { role: "reply", to: "message" },
      indexes: [["message"], ["person"]],
    },
    chatmark: {
      label: "Chat read mark",
      plural: "Chat read marks",
      icon: "check",
      titleField: "alerts",
      description: "When one person last read one chat, and which of its messages alert them.",
      fields: {
        group: { type: "relation", label: "Group", to: GROUP, readOnly: true },
        person: { type: "relation", label: "Person", to: "person", readOnly: true },
        readAt: { type: "datetime", label: "Read up to" },
        alerts: {
          type: "select",
          label: "Alerts",
          default: "all",
          options: [
            { value: "all", label: "Every message" },
            { value: "replies", label: "Only replies to them" },
            { value: "none", label: "None" },
          ],
        },
      },
      unique: [{ fields: ["group", "person"] }],
      customer: { field: "person", read: ["group", "readAt", "alerts"], write: [] },
      indexes: [["group"], ["person"]],
    },
    report: {
      label: "Community report",
      plural: "Community reports",
      icon: "flag",
      titleField: "reason",
      description:
        "One person's report of a post, a comment or a message, open until someone answers it.",
      fields: {
        reason: { type: "select", label: "Why", readOnly: true, options: [...REASONS] },
        post: { type: "relation", label: "Post", to: POST, readOnly: true },
        comment: { type: "relation", label: "Comment", to: COMMENT, readOnly: true },
        message: { type: "relation", label: "Message", to: MESSAGE, readOnly: true },
        said: {
          type: "longText",
          label: "What it said",
          readOnly: true,
          description: "A message's words when it was reported: its writer can delete it after.",
        },
        person: { type: "relation", label: "Reported by", to: "person", readOnly: true },
        who: { type: "relation", label: "Written by", to: "person", readOnly: true },
        state: {
          type: "select",
          label: "State",
          default: "open",
          readOnly: true,
          options: [
            { value: "open", label: "To check", color: "orange" },
            { value: "kept", label: "Put back", color: "green" },
            { value: "removed", label: "Removed", color: "red" },
          ],
        },
      },
      unique: [
        { fields: ["person", "post"] },
        { fields: ["person", "comment"] },
        { fields: ["person", "message"] },
      ],
      customer: {
        field: "person",
        read: ["reason", "post", "comment", "message", "createdAt"],
        write: [],
      },
      circle: {
        role: "report",
        of: ["post", "comment", "message"],
        who: "who",
        open: { field: "state", in: ["open"] },
        said: ["said"],
      },
      indexes: [["state"], ["post"], ["comment"], ["message"], ["person"]],
    },
    block: {
      label: "Community block",
      plural: "Community blocks",
      icon: "user-x",
      titleField: "shownName",
      description: "One person who chose not to see another, or be seen by them, in Community.",
      fields: {
        person: { type: "relation", label: "Blocked by", to: "person", readOnly: true },
        who: { type: "relation", label: "Blocked", to: "person", readOnly: true },
        shownName: { type: "text", label: "Name shown", readOnly: true },
        post: { type: "relation", label: "From a post", to: POST, readOnly: true },
        comment: { type: "relation", label: "From a comment", to: COMMENT, readOnly: true },
        message: { type: "relation", label: "From a message", to: MESSAGE, readOnly: true },
        report: { type: "relation", label: "From a report", to: REPORT, readOnly: true },
      },
      unique: [{ fields: ["person", "who"] }],
      customer: {
        field: "person",
        read: ["shownName", "post", "comment", "message", "report"],
        write: [],
        delete: true,
      },
      circle: {
        role: "block",
        of: ["post", "comment", "message", "report"],
        who: "who",
        name: "shownName",
      },
      indexes: [["person"], ["who"]],
    },
    profile: {
      label: "Community standing",
      plural: "Community standings",
      icon: "user-check",
      titleField: "state",
      description:
        "That a person read the house rules, until when they are paused, and where they chose to be shown to others.",
      fields: {
        state: {
          type: "select",
          label: "State",
          default: "in",
          readOnly: true,
          options: [{ value: "in", label: "Takes part" }],
        },
        person: { type: "relation", label: "Person", to: "person", readOnly: true },
        rulesSeenAt: {
          type: "datetime",
          label: "Read the house rules",
        },
        pausedUntil: {
          type: "datetime",
          label: "Paused until",
          readOnly: true,
          description: "Until then they read, and can't post, comment or chat.",
        },
        // Their own choices, off until they make them (ADR 2160): the host shows no child.
        onClassLists: {
          type: "boolean",
          label: "Shown on class lists",
          description: "They chose to be shown among who is going to a class.",
        },
        onChallengeBoards: {
          type: "boolean",
          label: "Shown on challenge boards",
        },
        inShoutOuts: { type: "boolean", label: "Shown in shout-outs" },
      },
      unique: [{ fields: ["person"] }],
      customer: {
        field: "person",
        read: ["rulesSeenAt", "pausedUntil", "onClassLists", "onChallengeBoards", "inShoutOuts"],
        write: [],
      },
      circle: {
        role: "pause",
        until: "pausedUntil",
        shows: {
          classLists: "onClassLists",
          boards: "onChallengeBoards",
          shoutOuts: "inShoutOuts",
        },
      },
      indexes: [["person"]],
    },
    // Challenges (stage 184): on whether or not people's posts are.
    ...CHALLENGE_OBJECTS,
  },
  parts: {
    classGroups: {
      label: "Groups for a class type",
      description: "A group whose people are whoever books a class type, added as they book.",
      needs: ["bookings"],
      fields: {
        group: {
          classType: {
            type: "relation",
            label: "Class type",
            to: "bookings.classtype",
            description: "Whoever books one is added to the group.",
          },
        },
      },
      permissions: { read: ["bookings.booking", "bookings.classtype"] },
      automations: { addBooked, fillGroup },
    },
    // What a challenge counts or is given from other packs (stage 184), each while that pack is on.
    challengeClasses: {
      label: "Challenges for some classes",
      description: "A challenge can count only the class types you pick.",
      needs: ["bookings"],
      fields: CLASS_FIELDS,
      permissions: { read: ["bookings.classtype"] },
    },
    challengePrograms: {
      label: "Challenges with a test or a program",
      description:
        "A challenge can count the best result in a test, and give whoever joins a program.",
      needs: ["programs"],
      fields: PROGRAM_FIELDS,
      permissions: {
        // Not the assignments: they are Programs' to read and make (a coach sees only their own
        // clients'), and its tool makes this one.
        read: ["programs.program", "programs.test"],
        operations: ["x.programs.assign"],
      },
      automations: { giveProgram },
    },
    challengePlans: {
      label: "Challenges for people on some plans",
      description: "A challenge can be only for people on the plans you pick.",
      needs: ["memberships"],
      fields: PLAN_FIELDS,
      permissions: { read: ["memberships.plan"] },
    },
    eventGroups: {
      label: "Groups for an event",
      description:
        "A group whose people are whoever has a ticket to an event, until the event is over.",
      needs: ["ticketing"],
      fields: {
        group: {
          event: {
            type: "relation",
            label: "Event",
            to: "ticketing.event",
            description: "Whoever has a ticket is added to the group. It closes once it is over.",
          },
        },
      },
      permissions: { read: ["ticketing.ticket", "ticketing.event"] },
      automations: { eventGoing, fillEventGroup, closeEventGroups },
    },
  },
  views: {
    postsShown: {
      label: "Posts",
      object: POST,
      filter: { field: "state", op: "eq", value: "shown" },
      sort: { field: "at", direction: "desc" },
      columns: ["shownName", "words", "group", "at", "pinnedUntil"],
    },
    postsRemoved: {
      label: "Removed",
      object: POST,
      filter: { field: "state", op: "eq", value: "removed" },
      sort: { field: "createdAt", direction: "desc" },
      columns: ["shownName", "words", "group", "createdAt"],
    },
  },
  tools: {
    feed,
    comments,
    groups,
    write,
    comment,
    like,
    takeBack,
    report,
    block,
    blocked,
    unblock,
    join,
    leave,
    rulesRead,
    askAgain,
    whatOthersSee,
    showMe,
    chats,
    chat,
    say,
    unsend,
    likeMessage,
    readChat,
    chatAlerts,
    staffChats,
    staffChatOpen,
    staffSay,
    groupPeople,
    findPeople,
    addPerson,
    takeOut,
    gymPost,
    gymPosts,
    changeGymPost,
    takeDownGymPost,
    toCheck,
    checkItem,
    removeIt,
    putBack,
    removeAndPause,
    endPause,
    starterWords,
    challenges,
    challenge,
    joinChallenge,
    leaveChallenge,
    logNumber,
    takeOffNumber,
    challengeList,
    challengePeople,
    saveChallenge,
    callOffChallenge,
    addToChallenge,
    takeOutOfChallenge,
    putCountRight,
    messageChallenge,
    givePrizes,
    undoPrize,
    shoutOutChallenge,
  },
  roles: {
    staffmember: {
      label: "{Term:staffmember}",
      description:
        "Community: reads the group chats, a children's {term:class} chat too, and writes in " +
        "them under their first name, marked Staff; no reports, posts or settings.",
      permissions: [CHATS],
      read: [],
    },
  },
  automations: {
    tellOfReport,
    postAskedAgain,
    commentAskedAgain,
    messageAskedAgain,
    postDeleted,
    commentDeleted,
    messageDeleted,
    tellChat,
    clearOld,
    shoutOut,
    challengeEntered,
    fillChallengeGroup,
  },
  screens: {
    check: {
      label: "To check",
      block: "community-check",
      export: "ToCheckScreen",
      width: "standard",
      skeleton: "list",
      place: { key: "community", order: 10 },
      opens: ["toCheck", "putBack"],
    },
    chats: {
      label: "Chats",
      block: "community-chats",
      export: "GroupChats",
      width: "wide",
      skeleton: "list",
      place: { key: "community", order: 20 },
      opens: ["staffChats", "staffChatOpen", "staffSay"],
    },
    people: {
      label: "People in it",
      block: "community-people",
      export: "GroupPeople",
      width: "standard",
      skeleton: "list",
      record: { object: GROUP, as: "groupId", tab: "overview" },
      opens: ["groupPeople", "findPeople", "addPerson", "takeOut"],
    },
    // The same as To check, on Today: only for those who look at reports, and only when something waits.
    today: {
      label: "To check in Community",
      block: "community-check",
      export: "ToCheckToday",
      width: "standard",
      skeleton: "list",
      onToday: { order: 40 },
      opens: ["toCheck"],
    },
    // Challenges (stage 184): the list, one being set up, and who is in it.
    challenges: {
      label: "Challenges",
      block: "community-challenges",
      export: "ChallengesScreen",
      width: "standard",
      skeleton: "list",
      place: { key: "community", order: 12 },
      opens: [
        "challengeList",
        "challengePeople",
        "saveChallenge",
        "callOffChallenge",
        "addToChallenge",
        "takeOutOfChallenge",
        "putCountRight",
        "messageChallenge",
        "givePrizes",
        "shoutOutChallenge",
      ],
    },
    // The business posts to Home (stage 156).
    posts: {
      label: "Your posts",
      block: "community-posts",
      export: "PostsScreen",
      width: "standard",
      skeleton: "list",
      place: { key: "community", order: 15 },
      opens: ["gymPosts", "gymPost", "changeGymPost", "takeDownGymPost"],
    },
    settings: {
      label: "Community settings",
      block: "community-settings",
      export: "CommunitySettings",
      width: "narrow",
      skeleton: "form",
      place: { key: "community", order: 90 },
      opens: ["starterWords"],
    },
  },
});
