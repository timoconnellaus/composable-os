// A circle for tests (stage 149, ADR 2090): the shape Community declares, with fields a customer
// writes through the fixtures' generic writes, and staff-only fields nobody else may learn.
import type { ExtensionManifest } from "@composable-os/sdk";
import { type ActingUser, invoke } from "../src/index.ts";
import type { Customer } from "./customer-fixtures.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, unique } from "./helpers.ts";

export const CLUB = extId("club");
export const CLUB_POST = `${CLUB}.post`;
export const CLUB_COMMENT = `${CLUB}.comment`;
export const CLUB_LIKE = `${CLUB}.like`;
export const CLUB_REPORT = `${CLUB}.report`;
export const CLUB_BLOCK = `${CLUB}.block`;
export const CLUB_PROFILE = `${CLUB}.profile`;
export const CLUB_GROUP = `${CLUB}.group`;
export const CLUB_MEMBER = `${CLUB}.member`;
export const CLUB_MESSAGE = `${CLUB}.message`;
export const CLUB_CHEER = `${CLUB}.cheer`;
export const CLUB_CHALLENGE = `${CLUB}.challenge`;
export const CLUB_ENTRY = `${CLUB}.entry`;
export const CLUB_LOG = `${CLUB}.log`;

const choices = (label: string, values: readonly string[], initial?: string) => ({
  type: "select" as const,
  label,
  options: values.map((value) => ({ value, label: value })),
  ...(initial ? { default: initial } : {}),
});
const person = (label: string, readOnly = false) => ({
  type: "relation" as const,
  label,
  to: "person",
  ...(readOnly ? { readOnly } : {}),
});
const to = (label: string, object: string) => ({ type: "relation" as const, label, to: object });
const date = (label: string) => ({ type: "date" as const, label });
const text = (label: string, readOnly = false) => ({
  type: "text" as const,
  label,
  ...(readOnly ? { readOnly } : {}),
});

/** The objects, so a test can break one. */
export function clubObjects(id = CLUB): NonNullable<ExtensionManifest["objects"]> {
  const own = (name: string) => `${id}.${name}`;
  return manifest(id, {
    settings: clubSettings,
    objects: {
      group: {
        label: "Group",
        plural: "Groups",
        titleField: "name",
        fields: {
          name: { ...text("Name"), required: true },
          people: choices("Who is in it", ["everyone", "rule", "join"], "join"),
          state: choices("State", ["active", "archived"], "active"),
          posts: { type: "boolean", label: "Members post", default: true },
          chat: { type: "boolean", label: "Chat", default: true },
          writing: { type: "boolean", label: "Members write", default: true },
          staffNote: text("Staff note"),
        },
        circle: {
          role: "group",
          read: ["name", "people", "posts"],
          when: { field: "state", in: ["active"] },
          everyone: { field: "people", in: ["everyone"] },
          open: { field: "people", in: ["join"] },
          posting: "posts",
          chat: { on: "chat", writing: "writing" },
        },
      },
      member: {
        label: "Group member",
        plural: "Group members",
        titleField: "state",
        fields: {
          group: to("Group", own("group")),
          person: person("Person"),
          forChild: { ...person("There for"), many: true },
          state: choices("State", ["in", "left"], "in"),
        },
        unique: [{ fields: ["group", "person"] }],
        customer: { field: "person", read: ["group", "state"], write: ["group", "state"] },
        circle: {
          role: "member",
          of: "group",
          in: { field: "state", in: ["in"] },
          for: "forChild",
        },
      },
      message: {
        label: "Message",
        plural: "Messages",
        titleField: "words",
        fields: {
          words: text("Words"),
          group: to("Group", own("group")),
          author: person("Author", true),
          shownName: text("Shown name", true),
          answers: to("Answers", own("message")),
          kind: choices("Kind", ["member", "staff"], "member"),
          state: choices("State", ["shown", "gone", "removed"], "shown"),
          staffNote: text("Staff note"),
        },
        customer: {
          field: "author",
          read: ["words", "group", "author", "shownName", "answers", "kind", "state", "createdAt"],
          write: ["words", "group", "answers", "state"],
        },
        circle: {
          role: "message",
          to: "group",
          read: ["words", "group", "shownName", "answers", "kind", "state", "createdAt"],
          name: "shownName",
          when: { field: "state", in: ["shown", "gone"] },
          gone: { field: "state", in: ["gone"] },
          always: { field: "kind", in: ["staff"] },
          on: "chats",
          answers: "answers",
          said: ["words"],
        },
      },
      cheer: {
        label: "Cheer",
        plural: "Cheers",
        titleField: "mark",
        fields: {
          mark: text("Mark"),
          message: to("Message", own("message")),
          person: person("Person"),
        },
        unique: [{ fields: ["message", "person"] }],
        customer: { field: "person", read: ["message"], write: ["message"], delete: true },
        circle: { role: "reply", to: "message", on: "replies" },
      },
      post: {
        label: "Post",
        plural: "Posts",
        titleField: "words",
        fields: {
          words: text("Words"),
          group: to("Group", own("group")),
          author: person("Author", true),
          shownName: text("Shown name", true),
          kind: choices("Kind", ["member", "business"], "member"),
          state: choices("State", ["shown", "removed"], "shown"),
          at: { type: "datetime", label: "Shows from" },
          staffNote: text("Staff note"),
        },
        customer: {
          field: "author",
          read: ["words", "group", "author", "shownName", "kind", "state", "at", "createdAt"],
          write: ["words", "group"],
          delete: true,
        },
        circle: {
          role: "post",
          read: ["words", "group", "shownName", "kind", "at", "createdAt"],
          name: "shownName",
          when: { field: "state", in: ["shown"] },
          from: "at",
          rules: {
            on: "on",
            always: { field: "kind", in: ["business"] },
            holders: "holders",
            hideAfter: "hideAfter",
            tell: ["houseRules"],
          },
          group: { field: "group", everyone: "toEveryone" },
        },
      },
      comment: {
        label: "Comment",
        plural: "Comments",
        titleField: "words",
        fields: {
          words: text("Words"),
          post: to("Post", own("post")),
          author: person("Author"),
          shownName: text("Shown name", true),
          state: choices("State", ["shown", "removed"], "shown"),
        },
        customer: {
          field: "author",
          read: ["words", "post", "author", "shownName", "state"],
          write: ["words", "post"],
          delete: true,
        },
        circle: {
          role: "reply",
          to: "post",
          read: ["words", "post", "shownName"],
          name: "shownName",
          when: { field: "state", in: ["shown"] },
          on: "replies",
        },
      },
      like: {
        label: "Like",
        plural: "Likes",
        titleField: "mark",
        fields: {
          // Filled by its default when the like is made: a customer never chooses it (ADR 2090).
          sort: { ...choices("Sort", ["like"], "like"), readOnly: true },
          mark: text("Mark"),
          post: to("Post", own("post")),
          person: person("Person"),
        },
        unique: [{ fields: ["post", "person"] }],
        customer: { field: "person", read: ["post"], write: ["post"], delete: true },
        circle: { role: "reply", to: "post", on: "replies" },
      },
      report: {
        label: "Report",
        plural: "Reports",
        titleField: "why",
        fields: {
          why: text("Why"),
          post: to("Post", own("post")),
          comment: to("Comment", own("comment")),
          message: to("Message", own("message")),
          person: person("Person"),
          who: person("Made by", true),
          said: text("What it said", true),
          state: choices("State", ["open", "kept"], "open"),
        },
        customer: {
          field: "person",
          read: ["why", "post", "comment", "message"],
          write: ["why", "post", "comment", "message"],
        },
        circle: {
          role: "report",
          of: ["post", "comment", "message"],
          who: "who",
          open: { field: "state", in: ["open"] },
          said: ["said"],
        },
      },
      block: {
        label: "Block",
        plural: "Blocks",
        titleField: "shownName",
        fields: {
          person: person("Person"),
          who: person("Blocked", true),
          shownName: text("Shown name", true),
          post: to("Post", own("post")),
          report: to("Report", own("report")),
          message: to("Message", own("message")),
        },
        unique: [{ fields: ["person", "who"] }],
        customer: {
          field: "person",
          read: ["shownName", "post", "report", "message"],
          write: ["post", "report", "message"],
          delete: true,
        },
        circle: { role: "block", of: ["post", "report", "message"], who: "who", name: "shownName" },
      },
      profile: {
        label: "Profile",
        plural: "Profiles",
        titleField: "note",
        fields: {
          note: text("Note"),
          person: person("Person"),
          pausedUntil: { type: "datetime", label: "Paused until" },
          onLists: { type: "boolean", label: "On class lists" },
        },
        unique: [{ fields: ["person"] }],
        customer: { field: "person", read: ["pausedUntil", "onLists"], write: ["onLists"] },
        circle: { role: "pause", until: "pausedUntil", shows: { classLists: "onLists" } },
      },
      // A challenge everybody signed in reads, and each one's own place and numbers (ADR 2440).
      challenge: {
        label: "Challenge",
        plural: "Challenges",
        titleField: "name",
        fields: {
          name: text("Name"),
          counts: choices("Counts", ["visits", "number"], "number"),
          from: date("From"),
          until: date("Until"),
          target: { type: "number", label: "Target" },
          staffNote: text("Staff note"),
        },
        signedIn: { read: ["name", "counts", "from", "until", "target"] },
      },
      entry: {
        label: "Entry",
        plural: "Entries",
        titleField: "note",
        fields: {
          note: text("Note"),
          challenge: to("Challenge", own("challenge")),
          person: person("Person"),
          state: choices("State", ["in", "left"], "in"),
        },
        customer: { field: "person", read: ["challenge", "state"], write: ["challenge"] },
        tally: {
          of: "challenge",
          in: { field: "state", in: ["in"] },
          from: "from",
          until: "until",
          by: "counts",
          ways: { visits: { visits: true }, number: { added: true } },
          target: "target",
          added: { object: "log", of: "challenge", amount: "amount", date: "date" },
        },
      },
      log: {
        label: "Log",
        plural: "Logs",
        titleField: "note",
        fields: {
          note: text("Note"),
          challenge: to("Challenge", own("challenge")),
          person: person("Person"),
          amount: { type: "number", label: "Amount" },
          date: date("Date"),
        },
        customer: { field: "person", read: ["note", "amount", "date"], write: ["note"] },
      },
    },
  }).objects;
}

export const clubSettings: ExtensionManifest["settings"] = {
  on: { type: "boolean", label: "On", default: true },
  replies: { type: "boolean", label: "Like and comment", default: true },
  toEveryone: { type: "boolean", label: "Post to everyone", default: true },
  chats: { type: "boolean", label: "Chats", default: true },
  holders: { type: "boolean", label: "Only people with a plan", default: true },
  hideAfter: { type: "number", label: "Hide after", default: 2 },
  houseRules: { type: "text", label: "House rules", default: "Be kind." },
};

export const clubManifest = (id = CLUB): ExtensionManifest =>
  manifest(id, { settings: clubSettings, objects: clubObjects(id) });

/** The club installed and on, with its settings at their defaults. */
export async function installClub(admin: ActingUser): Promise<void> {
  const m = clubManifest();
  await reconcile(m);
  const now = new Date().toISOString();
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', ?, ?, ?, ?)",
    CLUB,
    JSON.stringify(m),
    admin.id,
    now,
    now,
  );
}

/**
 * Everything of a circle that is a customer's alone (ADR 2090), made by staff as the host leaves it:
 * a post in a group nobody else is in, one that was removed, a comment and a like on the first, a
 * report, a block, their pause and their place in the group. Beside them, a post for everyone,
 * which others read without ever learning whose it is: its maker's id is a secret already.
 */
export async function giveClub(admin: ActingUser, customer: Customer): Promise<void> {
  const person = customer.principal.personId;
  const now = new Date().toISOString();
  const secret = (what: string) => {
    const words = `${what}-${unique(customer.label)}`;
    customer.secrets.push(words);
    return words;
  };
  const make = async (object: string, values: Record<string, unknown>) => {
    const { id } = await invoke("record.create", { object, values }, context(admin));
    customer.records[object] = [...(customer.records[object] ?? []), id];
    customer.values[object] ??= values;
    return id;
  };
  /** What only the host writes: whose a record is. */
  const own = (object: string, column: string, id: string) =>
    rawSql.run(
      `UPDATE x_${object.replace(".", "_")} SET ${column} = ?, updated_at = ? WHERE id = ?`,
      person,
      now,
      id,
    );
  const group = await make(CLUB_GROUP, { name: secret("Group"), people: "rule" });
  await make(CLUB_MEMBER, { group, person });
  const post = await make(CLUB_POST, { words: secret("Hidden post"), group });
  await own(CLUB_POST, "author", post);
  const said = await make(CLUB_MESSAGE, { words: secret("Said in the chat"), group });
  await own(CLUB_MESSAGE, "author", said);
  await make(CLUB_CHEER, { mark: secret("Cheer"), message: said, person });
  const removed = await make(CLUB_POST, { words: secret("Removed post"), state: "removed" });
  await own(CLUB_POST, "author", removed);
  await make(CLUB_COMMENT, { words: secret("Comment"), post, author: person });
  await make(CLUB_LIKE, { mark: secret("Like"), post, person });
  const report = await make(CLUB_REPORT, { why: secret("Why"), post, person });
  await make(CLUB_BLOCK, { person, report });
  await make(CLUB_PROFILE, { note: secret("Pause note"), person });
  // In a challenge everybody may read, all but staff's note; their place and number are theirs.
  const { id: challenge } = await invoke(
    "record.create",
    { object: CLUB_CHALLENGE, values: { name: "Walk", staffNote: secret("Plan") } },
    context(admin),
  );
  await make(CLUB_ENTRY, { note: secret("Entry"), challenge, person });
  await make(CLUB_LOG, { note: secret("Walked"), challenge, person, amount: 7 });
  const open = await invoke(
    "record.create",
    { object: CLUB_POST, values: { words: `Read by all ${unique("post")}` } },
    context(admin),
  );
  await own(CLUB_POST, "author", open.id);
}
