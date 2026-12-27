// The `circle` declaration (stage 149, ADR 2090): records people make for each other to read. A
// member's post, the comments and likes on it, the groups it can be put in, the reports that hide
// it and the blocks between two people are one circle: one extension's objects, each with its
// part (`role`). Its manifest schema and the contract checks live here; who may read and write what
// is the host's alone (packages/core/src/visibility/circle.ts), at the visibility seam.
import { z } from "zod";
import type { ExtensionManifest, FieldManifest, ObjectManifest } from "./manifest.ts";

/** Records counted while a select field of theirs holds one of `in`. */
export interface CircleWhen {
  field: string;
  in: readonly string[];
}

/**
 * One object's part in its extension's circle (ADR 2090). Every part but a group is a record its
 * maker owns (`customer`); a circle has one `post`, any number of `reply` objects and at most one of
 * each other part. A group's people may also chat (`message`, ADR 2190): the same rules hold for a
 * message as for a post in that group.
 *
 * What the host holds for every caller outside the business, on every read (a list, a count, a
 * record by its id, a tool, an AI) and every write:
 * - only a person who takes part reads what others made: someone with a live plan or pass (where
 *   the business asks for one), who is not a child;
 * - a post in a group is read by that group's people alone;
 * - a post or comment is hidden from the person who reported it at once, and from everyone but its
 *   maker at the business's number of open reports; answering the reports shows it again;
 * - two people where either blocked the other read nothing of each other's;
 * - a comment is read only by whoever reads its post.
 * Others see `read` and never who made it: the maker is the object's `customer.field`, which `read`
 * may not list. They see `name`, the first name and the first letter of the last, which the host
 * copies when the record is made.
 */
export type CircleSpec =
  | {
      role: "post";
      /** What others read, beside their own (a subset of `customer.read`). */
      read: readonly string[];
      /** A read-only text field: the host writes the maker's first name and last initial. */
      name: string;
      /** Others read it only while this holds (it was not removed). */
      when: CircleWhen;
      /**
       * A datetime: others read the post only once it has passed (a post the business wrote for
       * later, ADR 2161). Empty: at once.
       */
      from?: string;
      /** The post's photos: `members: "shared"` file fields, which a post may fill while `on` holds. */
      photos?: {
        fields: readonly string[];
        /** A boolean setting: off, nobody but the business adds a photo. */
        on: string;
      };
      rules: {
        /** A boolean setting: off, others' posts and every reply are gone, and none is made. */
        on: string;
        /** Posts read whatever `on` says and never hidden by a count of reports: the business's own. */
        always?: CircleWhen;
        /** A boolean setting: only a person with a live plan or pass takes part. */
        holders: string;
        /** A number setting: open reports that hide a member's post or comment for everyone. */
        hideAfter: string;
        /**
         * Settings this extension's own tools are told on a customer's call, by `circle.standing`:
         * house rules, words that are refused. A customer reads no setting any other way.
         */
        tell?: readonly string[];
      };
      /** A relation to the circle's group. Empty: for everyone who takes part. */
      group?: {
        field: string;
        /** A boolean setting a post with no group needs. */
        everyone?: string;
      };
    }
  | {
      role: "message";
      /** The relation to the group whose chat it is in. */
      to: string;
      read: readonly string[];
      /** As a post's: the host writes the maker's first name and last initial. */
      name: string;
      /** Others read it only while this holds. */
      when: CircleWhen;
      /** Taken back by its maker: a change to one of these is theirs to make at any time. */
      gone: CircleWhen;
      /** Said by the business's own people: never hidden by a count of reports. */
      always?: CircleWhen;
      /** A boolean setting: off, every chat is closed and nothing is said in one. */
      on: string;
      /** A relation to the message it answers, which must be in the same chat. */
      answers?: string;
      /**
       * The fields that hold what was said. No audit row keeps one: a message taken back, or
       * deleted after its time, is in no log either.
       */
      said: readonly string[];
    }
  | {
      role: "reply";
      /** The relation to the post, or to the message in a chat. */
      to: string;
      /** Left out, nobody reads another's (a like): it is counted, never listed. */
      read?: readonly string[];
      name?: string;
      when?: CircleWhen;
      /** A boolean setting replies need. */
      on?: string;
    }
  | {
      role: "report";
      /** Relations to what can be reported, one of them set on each report. */
      of: readonly string[];
      /** A read-only relation to a person: the host writes who made what is reported. */
      who: string;
      /** The report still counts towards hiding while this holds. */
      open: CircleWhen;
      /** Fields that copy what was reported: as a message's `said`, no audit row keeps one. */
      said?: readonly string[];
    }
  | {
      role: "block";
      /**
       * Relations to something the person to block made, or to the caller's own report of it: a
       * blocked person's id is never told.
       */
      of: readonly string[];
      /** A read-only relation to a person: the host writes who is blocked. */
      who: string;
      /** A read-only text field: their first name and last initial, for the person's own list. */
      name: string;
    }
  | {
      role: "pause";
      /** A datetime: until then the person reads, and makes nothing but reports and blocks. */
      until: string;
      /**
       * Boolean fields a person turns on to be shown to others, by picture and short name
       * (ADR 2160): among who is going to a class, on challenge boards, in shout-outs. Off until
       * they say so. The host shows no child, whatever one holds, and refuses a child's yes.
       */
      shows?: { [K in CircleShown]?: string };
    }
  | {
      role: "group";
      read: readonly string[];
      when: CircleWhen;
      /** Groups everyone who takes part is in. */
      everyone: CircleWhen;
      /** Groups people can see and join themselves. */
      open: CircleWhen;
      /** A boolean field: members may post in it. */
      posting: string;
      /**
       * Its people chat (ADR 2190). Two boolean fields: whether it has a chat, and whether its
       * people write in it (off: only the business does).
       */
      chat?: { on: string; writing: string };
    }
  | {
      role: "member";
      /** The relation to the group. */
      of: string;
      /** In the group while this holds. */
      in: CircleWhen;
      /**
       * A relation to many people: the children this member is there for (ADR 2191). Such a place
       * counts only while one of them is a live dependant of theirs and, where the business asks for
       * a plan, holds one; the member needs none of their own to read the chat. Empty: themselves.
       */
      for?: string;
    };

/** Where a person can choose to be shown (ADR 2160). */
export const CIRCLE_SHOWN = ["classLists", "boards", "shoutOuts"] as const;
export type CircleShown = (typeof CIRCLE_SHOWN)[number];

export type CircleRole = CircleSpec["role"];

const name = z.string().min(1).max(40);
const names = z.array(name).max(40);
const when = z.object({ field: name, in: z.array(z.string().min(1).max(100)).min(1).max(20) });
const whenSchema = when.strict();

export const circleManifestSchema = z.discriminatedUnion("role", [
  z
    .object({
      role: z.literal("post"),
      read: names.min(1),
      name,
      when: whenSchema,
      from: name.optional(),
      photos: z
        .object({ fields: z.array(name).min(1).max(10), on: name })
        .strict()
        .optional(),
      rules: z
        .object({
          on: name,
          always: whenSchema.optional(),
          holders: name,
          hideAfter: name,
          tell: names.optional(),
        })
        .strict(),
      group: z.object({ field: name, everyone: name.optional() }).strict().optional(),
    })
    .strict(),
  z
    .object({
      role: z.literal("message"),
      to: name,
      read: names.min(1),
      name,
      when: whenSchema,
      gone: whenSchema,
      always: whenSchema.optional(),
      on: name,
      answers: name.optional(),
      said: names.min(1),
    })
    .strict(),
  z
    .object({
      role: z.literal("reply"),
      to: name,
      read: names.min(1).optional(),
      name: name.optional(),
      when: whenSchema.optional(),
      on: name.optional(),
    })
    .strict(),
  z
    .object({
      role: z.literal("report"),
      of: z.array(name).min(1).max(4),
      who: name,
      open: whenSchema,
      said: names.optional(),
    })
    .strict(),
  z.object({ role: z.literal("block"), of: z.array(name).min(1).max(4), who: name, name }).strict(),
  z
    .object({
      role: z.literal("pause"),
      until: name,
      shows: z
        .object({
          classLists: name.optional(),
          boards: name.optional(),
          shoutOuts: name.optional(),
        })
        .strict()
        .optional(),
    })
    .strict(),
  z
    .object({
      role: z.literal("group"),
      read: names.min(1),
      when: whenSchema,
      everyone: whenSchema,
      open: whenSchema,
      posting: name,
      chat: z.object({ on: name, writing: name }).strict().optional(),
    })
    .strict(),
  z.object({ role: z.literal("member"), of: name, in: whenSchema, for: name.optional() }).strict(),
]);
export type CircleManifest = z.infer<typeof circleManifestSchema>;

/** The host's own times, which others may read of a record beside its fields. */
const HOST_TIMES: ReadonlySet<string> = new Set(["createdAt"]);

/** Reports problems with `objects.<name>.circle` through `contract`. */
export function checkObjectCircle(
  m: ExtensionManifest,
  objectName: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const circle = object.circle;
  if (!circle) return;
  const at = `objects.${objectName}.circle`;
  const partOf = (to: string | undefined): { local: string; role?: CircleRole } | null => {
    const local = to?.startsWith(`${m.id}.`) ? to.slice(m.id.length + 1) : undefined;
    const target = local && Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
    return local && target
      ? { local, ...(target.circle ? { role: target.circle.role } : {}) }
      : null;
  };
  const field = (key: string): FieldManifest | undefined =>
    Object.hasOwn(object.fields, key) ? object.fields[key] : undefined;

  const checkWhen = (key: string, w: { field: string; in: readonly string[] }) => {
    const f = field(w.field);
    if (f?.type !== "select") {
      contract(`${at}.${key}.field`, `"${w.field}" must be a select field of ${objectName}`);
      return;
    }
    const values = new Set((f.options ?? []).map((o) => o.value));
    for (const value of w.in) {
      if (!values.has(value)) contract(`${at}.${key}.in`, `"${value}" is not one of ${w.field}`);
    }
  };
  const checkSetting = (key: string, setting: string, type: "boolean" | "number") => {
    if (m.settings[setting]?.type !== type) {
      contract(`${at}.${key}`, `"${setting}" must be a ${type} setting of this extension`);
    }
  };
  /** What others read of the record: never whose it is, nor any person at all. */
  const checkRead = (read: readonly string[]) => {
    if (new Set(read).size !== read.length)
      contract(`${at}.read`, "circle.read lists a field twice");
    for (const key of read) {
      if (HOST_TIMES.has(key)) continue;
      const f = field(key);
      if (!f) contract(`${at}.read`, `"${key}" is not a field of ${objectName}`);
      else if (f.type === "relation" && partOf(f.to)?.role === undefined) {
        contract(
          `${at}.read`,
          `"${key}" points outside the circle: others never learn whose record this is`,
        );
      } else if (f.type === "user") {
        contract(`${at}.read`, `"${key}" names a member of staff's account`);
      }
      if (object.customer && !object.customer.read.includes(key)) {
        contract(`${at}.read`, `circle.read lists "${key}", which customer.read does not`);
      }
    }
  };
  /** A field the host writes and nobody else: read-only, and never in customer.write. */
  const checkHostField = (key: string, value: string, type: "text" | "person") => {
    const f = field(value);
    const right =
      type === "text" ? f?.type === "text" : f?.type === "relation" && f.to === "person" && !f.many;
    if (!right) {
      contract(
        `${at}.${key}`,
        `"${value}" must be ${type === "text" ? "a text field" : "a relation to one person"} of ${objectName}`,
      );
    } else if (!f?.readOnly) {
      contract(`${at}.${key}`, `"${value}" must be read-only: the host writes it`);
    }
    if (object.customer?.write.includes(value)) {
      contract(`${at}.${key}`, `"${value}" is the host's to write: customer.write may not list it`);
    }
    if (type === "person" && object.customer?.read.includes(value)) {
      contract(`${at}.${key}`, `"${value}" names another person: customer.read may not list it`);
    }
  };
  const checkSaid = (said: readonly string[]) => {
    for (const key of said) {
      if (!field(key)) contract(`${at}.said`, `"${key}" is not a field of ${objectName}`);
    }
  };
  const checkRelation = (key: string, value: string, roles: readonly CircleRole[]) => {
    const f = field(value);
    const role = f?.type === "relation" && !f.many ? partOf(f.to)?.role : undefined;
    if (!role || !roles.includes(role)) {
      contract(
        `${at}.${key}`,
        `"${value}" must be a relation to one record of this circle's ${roles.join(" or ")}`,
      );
    }
  };

  if (circle.role === "group") {
    if (object.customer) contract(at, "A group is the business's: it declares no customer");
  } else if (!object.customer) {
    contract(at, `${objectName} must declare a customer: the person who made it`);
  } else if (object.customer.guardians) {
    contract(at, "A circle's records are their maker's alone: customer.guardians is not allowed");
  }
  if (object.public || object.signedIn || object.customerVia) {
    contract(at, "A circle says who reads its records: no public, signedIn or customerVia");
  }
  const posts = Object.values(m.objects).filter((o) => o.circle?.role === "post").length;
  if (posts !== 1) contract(at, "A circle has one object with the role post");
  if (circle.role !== "reply") {
    const same = Object.values(m.objects).filter((o) => o.circle?.role === circle.role).length;
    if (same > 1 && circle.role !== "post") {
      contract(at, `A circle has at most one object with the role ${circle.role}`);
    }
  }

  switch (circle.role) {
    case "post":
      checkRead(circle.read);
      checkHostField("name", circle.name, "text");
      checkWhen("when", circle.when);
      if (circle.from && field(circle.from)?.type !== "datetime") {
        contract(`${at}.from`, `"${circle.from}" must be a datetime field of ${objectName}`);
      }
      if (circle.from && object.customer?.write.includes(circle.from)) {
        contract(
          `${at}.from`,
          "Its extension says when a post shows: customer.write may not list it",
        );
      }
      for (const photo of circle.photos?.fields ?? []) {
        const f = field(photo);
        if (f?.type !== "file" || f.members !== "shared") {
          contract(`${at}.photos.fields`, `"${photo}" must be a file field customers share`);
        }
      }
      if (circle.photos) checkSetting("photos.on", circle.photos.on, "boolean");
      if (circle.rules.always) checkWhen("rules.always", circle.rules.always);
      checkSetting("rules.on", circle.rules.on, "boolean");
      checkSetting("rules.holders", circle.rules.holders, "boolean");
      checkSetting("rules.hideAfter", circle.rules.hideAfter, "number");
      for (const setting of circle.rules.tell ?? []) {
        if (!Object.hasOwn(m.settings, setting)) {
          contract(`${at}.rules.tell`, `"${setting}" is not a setting of this extension`);
        }
      }
      if (circle.group) {
        checkRelation("group.field", circle.group.field, ["group"]);
        if (circle.group.everyone) checkSetting("group.everyone", circle.group.everyone, "boolean");
      }
      break;
    case "message":
      checkRelation("to", circle.to, ["group"]);
      if (!Object.values(m.objects).some((o) => o.circle?.role === "group" && o.circle.chat)) {
        contract(`${at}.to`, "Its group declares no chat");
      }
      checkRead(circle.read);
      checkHostField("name", circle.name, "text");
      checkWhen("when", circle.when);
      checkWhen("gone", circle.gone);
      if (circle.always) checkWhen("always", circle.always);
      checkSetting("on", circle.on, "boolean");
      if (circle.answers) checkRelation("answers", circle.answers, ["message"]);
      checkSaid(circle.said);
      break;
    case "reply":
      checkRelation("to", circle.to, ["post", "message"]);
      if (circle.read) {
        checkRead(circle.read);
        if (!circle.name) contract(`${at}.name`, "A reply others read names who made it");
      }
      if (circle.name) checkHostField("name", circle.name, "text");
      if (circle.when) checkWhen("when", circle.when);
      if (circle.on) checkSetting("on", circle.on, "boolean");
      break;
    case "report":
      for (const key of circle.of) checkRelation("of", key, ["post", "reply", "message"]);
      checkHostField("who", circle.who, "person");
      checkWhen("open", circle.open);
      checkSaid(circle.said ?? []);
      break;
    case "block":
      for (const key of circle.of) checkRelation("of", key, ["post", "reply", "message", "report"]);
      checkHostField("who", circle.who, "person");
      checkHostField("name", circle.name, "text");
      break;
    case "pause":
      if (field(circle.until)?.type !== "datetime") {
        contract(`${at}.until`, `"${circle.until}" must be a datetime field of ${objectName}`);
      }
      if (object.customer?.write.includes(circle.until)) {
        contract(`${at}.until`, "Staff pause a person: customer.write may not list it");
      }
      for (const [where, key] of Object.entries(circle.shows ?? {})) {
        const f = field(key);
        if (f?.type !== "boolean") {
          contract(`${at}.shows.${where}`, `"${key}" must be a boolean field of ${objectName}`);
        } else if (f.default === true) {
          contract(`${at}.shows.${where}`, `"${key}" starts off: a person says yes to being shown`);
        }
      }
      break;
    case "group":
      checkRead(circle.read);
      checkWhen("when", circle.when);
      checkWhen("everyone", circle.everyone);
      checkWhen("open", circle.open);
      if (field(circle.posting)?.type !== "boolean") {
        contract(`${at}.posting`, `"${circle.posting}" must be a boolean field of ${objectName}`);
      }
      for (const [key, value] of Object.entries(circle.chat ?? {})) {
        if (field(value)?.type !== "boolean") {
          contract(`${at}.chat.${key}`, `"${value}" must be a boolean field of ${objectName}`);
        }
      }
      break;
    case "member":
      checkRelation("of", circle.of, ["group"]);
      checkWhen("in", circle.in);
      if (circle.for) {
        const child = field(circle.for);
        if (child?.type !== "relation" || child.to !== "person" || !child.many) {
          contract(`${at}.for`, `"${circle.for}" must be a relation to many people`);
        }
        if (object.customer?.write.includes(circle.for)) {
          contract(`${at}.for`, `The business says who someone is there for: not customer.write`);
        }
      }
      break;
  }
}
