// A person's own chats: the one with the business, and those with members of staff who look after
// them (stage 85 as amended by stage 159; ADRs 1070, 2193 and 2194). Who may read and write in
// which is decided here alone, on every call.
//
// The business's chat (`kind` `app`) is a conversation of the shared inbox: staff read and answer
// it there. A private chat (`direct`) is read by its person and its one staff account, and is left
// out of every other read (inbox/index.ts, migration 2390). It is open while:
//   - that account looks after the person now (a carer row, or a live record of a pack's team),
//   - the account may hold chats and is not switched off, and
//   - the person is not a child: nobody is ever one to one with one.
// Shut, the person still reads what was said, the account reads nothing, and it opens again if
// the account looks after them again. Nothing here is cached.
import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import { type Compilable, type CompiledQuery, type Kysely, type RawBuilder, sql } from "kysely";
import { isMinor, personFacts } from "../agreements/due.ts";
import { getObject } from "../fields/index.ts";
import { newId } from "../ids.ts";
import {
  type ConversationRow,
  messageStatements,
  newConversationStatement,
} from "../inbox/index.ts";
import { loadInboxSettings } from "../inbox/settings.ts";
import { notifyStatements } from "../notifications/send.ts";
import type { LooksAfterTeam } from "../pack-role-looks-after.ts";
import { chatsAsStaff, loadStaffRights, loadTeams } from "../pack-roles.ts";
import { type Role, roleHasPermission } from "../principals.ts";
import { viewColumnOf } from "../records/columns.ts";
import { loadGeneralSettings } from "../settings.ts";

type Db = Kysely<CoreDatabase>;

/** The longest message, and the most one person sends in a minute. */
export const CHAT_MAX_CHARS = 4000;
export const CHAT_PER_MINUTE = 20;

/** How a name is shown in a chat: the first word of it. */
export const firstName = (name: string | null | undefined): string =>
  name?.trim().split(/\s+/)[0] || "Someone";

/** What the business is called in its own chat. */
export const businessName = async (db: Db): Promise<string> =>
  (await loadGeneralSettings(db)).orgName ?? "Us";

// --- Who looks after whom -------------------------------------------------------------------------

/** Who looks after whom now, from both places it is kept, narrowed to one person or account. */
function looksAfterNow(
  teams: readonly LooksAfterTeam[],
  only: { personId?: string; userId?: string },
): RawBuilder<unknown> {
  const narrowed = (person: RawBuilder<unknown>, user: RawBuilder<unknown>) =>
    sql`${only.personId ? sql` AND ${person} = ${only.personId}` : sql``}${only.userId ? sql` AND ${user} = ${only.userId}` : sql``}`;
  const parts: RawBuilder<unknown>[] = [
    sql`SELECT c.person_id, c.user_id FROM core_person_carer c WHERE c.ended_at IS NULL${narrowed(sql.ref("c.person_id"), sql.ref("c.user_id"))}`,
  ];
  for (const team of teams) {
    const object = getObject(team.object);
    const column = (name: string) => {
      const field = object?.fields.find((f) => f.name === name);
      const found = field ? viewColumnOf(field) : null;
      return found ? sql.ref(`t.${found}`) : null;
    };
    const person = column(team.person);
    const state = team.live ? column(team.live.field) : null;
    // A team that can't be read whole counts for nobody.
    if (!object || !person || (team.live && !state)) continue;
    const live =
      team.live && state
        ? sql` AND ${state} IN (${sql.join(team.live.states.map((s) => sql`${s}`))})`
        : sql``;
    for (const name of team.staff) {
      const user = column(name);
      if (!user) continue;
      parts.push(
        sql`SELECT ${person} AS person_id, ${user} AS user_id FROM ${sql.table(object.source)} AS t WHERE ${person} IS NOT NULL AND ${user} IS NOT NULL${live}${narrowed(person, user)}`,
      );
    }
  }
  return sql.join(parts, sql` UNION `);
}

export interface Pair {
  personId: string;
  userId: string;
  userName: string;
}

/** The pairs that may chat now: the account looks after the person and may hold chats. */
async function openPairs(db: Db, only: { personId?: string; userId?: string }): Promise<Pair[]> {
  if (!(await loadInboxSettings(db)).coachChats) return [];
  const { rows } = await sql<{
    person_id: string;
    user_id: string;
    name: string;
    role: Role;
    pack_role: string | null;
  }>`SELECT p.person_id, p.user_id, u.name, u.role, u.pack_role
    FROM (${looksAfterNow(await loadTeams(db), only)}) p
    JOIN core_user u ON u.id = p.user_id AND u.kind = 'human' AND u.deactivated_at IS NULL
      AND u.support_grant_id IS NULL
    ORDER BY u.name, u.id`.execute(db);
  const may = new Map<string, boolean>();
  for (const row of rows) {
    if (may.has(row.user_id)) continue;
    if (!row.pack_role) may.set(row.user_id, roleHasPermission(row.role, "chat:private"));
    else {
      const { packRole } = await loadStaffRights(db, row.user_id);
      may.set(row.user_id, packRole !== null && chatsAsStaff(packRole));
    }
  }
  return rows
    .filter((row) => may.get(row.user_id))
    .map((row) => ({ personId: row.person_id, userId: row.user_id, userName: row.name }));
}

/** The staff a person may write to now. None for a child. */
export async function staffFor(db: Db, personId: string): Promise<Pair[]> {
  if (!(await mayChatAlone(db, personId))) return [];
  return openPairs(db, { personId });
}

/** Whether this account may chat with this person now. */
export async function pairIsOpen(db: Db, personId: string, userId: string): Promise<boolean> {
  if (!(await mayChatAlone(db, personId))) return false;
  return (await openPairs(db, { personId, userId })).length > 0;
}

/** The people this account may chat with now, children left out. */
export async function peopleFor(db: Db, userId: string): Promise<Set<string>> {
  const pairs = await openPairs(db, { userId });
  const out = new Set<string>();
  for (const { personId } of pairs) if (await mayChatAlone(db, personId)) out.add(personId);
  return out;
}

/** A live person who is not a child: the one kind anyone writes to one to one. */
export async function mayChatAlone(db: Db, personId: string): Promise<boolean> {
  const facts = await personFacts(db, personId);
  return facts.exists && !facts.inTrash && !isMinor(facts);
}

// --- The chats ------------------------------------------------------------------------------------

/** The person's one chat with the business, or with one account. */
export function chatRow(
  db: Db,
  personId: string,
  userId: string | null,
): Promise<ConversationRow | undefined> {
  return db
    .selectFrom("core_conversation")
    .selectAll()
    .where("person_id", "=", personId)
    .where("kind", "=", userId ? "direct" : "app")
    .where((eb) => (userId ? eb("with_user_id", "=", userId) : eb("with_user_id", "is", null)))
    .executeTakeFirst();
}

export interface ChatState {
  unread: number;
  last: { words: string; at: string; by: "person" | "staff" } | null;
}

/** For each chat, its last message and how many are new to one side. */
export async function chatStates(
  db: Db,
  ids: readonly string[],
  side: "person" | "staff",
): Promise<Map<string, ChatState>> {
  if (!ids.length) return new Map();
  const mark = sql.ref(side === "person" ? "c.person_read_at" : "c.staff_read_at");
  const theirs = side === "person" ? "outbound" : "inbound";
  const { rows } = await sql<{
    id: string;
    unread: number | string;
    body: string | null;
    at: string | null;
    direction: string | null;
  }>`SELECT c.id,
      (SELECT count(*) FROM core_activity a WHERE a.conversation_id = c.id AND a.type = 'chat'
        AND a.deleted_at IS NULL AND a.payload ->> 'direction' = ${theirs}
        AND a.occurred_at > coalesce(${mark}, '-infinity')) AS unread,
      l.body, l.occurred_at AS at, l.direction
    FROM core_conversation c
    LEFT JOIN LATERAL (SELECT a.body, a.occurred_at, a.payload ->> 'direction' AS direction
      FROM core_activity a WHERE a.conversation_id = c.id AND a.type = 'chat' AND a.deleted_at IS NULL
      ORDER BY a.occurred_at DESC, a.id DESC LIMIT 1) l ON true
    WHERE c.id IN (${sql.join(ids.map((id) => sql`${id}`))})`.execute(db);
  return new Map(
    rows.map((row) => [
      row.id,
      {
        unread: Number(row.unread),
        last:
          row.at === null
            ? null
            : {
                words: (row.body ?? "").slice(0, 140),
                at: new Date(row.at).toISOString(),
                by: row.direction === "outbound" ? "staff" : "person",
              },
      },
    ]),
  );
}

export interface ChatMessage {
  id: string;
  words: string;
  at: string;
  by: "person" | "staff";
  /** The account that wrote it, for the business's side. */
  userId: string | null;
  userName: string | null;
  /** The app's own name for one it sent. */
  key: string | null;
}

/** A page of a chat's messages, newest first. Only a caller found to be allowed them asks. */
export async function chatMessages(
  db: Db,
  chatId: string,
  input: { before?: { at: string; id: string }; limit: number },
): Promise<ChatMessage[]> {
  const { rows } = await sql<{
    id: string;
    body: string | null;
    at: string;
    payload: unknown;
    user_id: string | null;
    user_name: string | null;
  }>`SELECT a.id, a.body, a.occurred_at AS at, a.payload, a.author_user_id AS user_id, u.name AS user_name
    FROM core_activity a LEFT JOIN core_user u ON u.id = a.author_user_id
    WHERE a.conversation_id = ${chatId} AND a.type = 'chat' AND a.deleted_at IS NULL${
      input.before
        ? sql` AND (a.occurred_at, a.id) < (CAST(${input.before.at} AS timestamptz), ${input.before.id})`
        : sql``
    }
    ORDER BY a.occurred_at DESC, a.id DESC LIMIT ${input.limit}`.execute(db);
  return rows.map((row) => {
    const payload = jsonColumn(row.payload) as { direction?: string; key?: string };
    return {
      id: row.id,
      words: row.body ?? "",
      at: new Date(row.at).toISOString(),
      by: payload.direction === "outbound" ? "staff" : "person",
      userId: row.user_id,
      userName: row.user_name,
      key: payload.key ?? null,
    };
  });
}

// --- Writing --------------------------------------------------------------------------------------

/** One message, kept once: the same key from the same side names the same message. */
const externalKey = (
  chat: { personId: string; userId: string | null },
  side: string,
  key: string,
) => `chat:${chat.personId}:${chat.userId ?? "business"}:${side}:${key}`;

export interface Sending {
  personId: string;
  /** The staff account of a private chat; null for the business's. */
  userId: string | null;
  from: { side: "person"; name: string } | { side: "staff"; userId: string };
  words: string;
  key: string;
  now: string;
}

/**
 * Whether it was sent before, and else the statements that send it: the chat, made with its first
 * message, the message, and a notice to staff. A second first message at the same moment, or the
 * same key twice at once, is refused by the database; sent again, it finds what is there.
 */
export async function sendStatements(
  db: Db,
  input: Sending,
): Promise<
  | { sent: string; chatId: string }
  | { id: string; chatId: string; first: boolean; statements: Compilable[] }
> {
  const { personId, userId, from, now } = input;
  const external = externalKey(input, from.side, input.key);
  const before = await db
    .selectFrom("core_activity")
    .select(["id", "conversation_id"])
    .where("external_key", "=", external)
    .executeTakeFirst();
  if (before) return { sent: before.id, chatId: before.conversation_id as string };
  const statements: Compilable[] = [];
  let row = await chatRow(db, personId, userId);
  const first = !row;
  if (!row) {
    const made = await newConversationStatement(db, {
      channel: "chat",
      personId,
      kind: userId ? "direct" : "app",
      withUserId: userId,
      now,
    });
    statements.push(made.statement);
    row = { ...EMPTY, id: made.id, person_id: personId, with_user_id: userId } as ConversationRow;
  }
  const direction = from.side === "person" ? ("inbound" as const) : ("outbound" as const);
  const payload = { key: input.key };
  const mark = { [from.side === "person" ? "person_read_at" : "staff_read_at"]: now };
  let id: string;
  if (!userId) {
    const written = await messageStatements(db, {
      conversation: row,
      type: "chat",
      direction,
      body: input.words,
      payload,
      externalKey: external,
      authorUserId: from.side === "staff" ? from.userId : null,
      senderName: from.side === "person" ? from.name : null,
      atOnce: true,
      set: from.side === "person" ? mark : {},
      now,
    });
    id = written.activityId;
    statements.push(...written.statements);
    if (from.side === "person" && !row.assignee_id) {
      statements.push(...(await tellInbox(db, row, from.name, now)));
    }
  } else {
    id = newId("activity");
    statements.push(
      db.insertInto("core_activity").values({
        id,
        type: "chat",
        subject: null,
        body: input.words,
        payload: JSON.stringify({ ...payload, direction }),
        occurred_at: now,
        author_user_id: from.side === "staff" ? from.userId : null,
        author_actor: from.side === "staff" ? "human" : "system",
        created_at: now,
        updated_at: now,
        external_key: external,
        conversation_id: row.id,
        private_to: userId,
      }),
      db
        .updateTable("core_conversation")
        .set({
          [direction === "inbound" ? "last_inbound_at" : "last_reply_at"]: now,
          ...mark,
          updated_at: now,
          version: sql<number>`version + 1`,
        })
        .where("id", "=", row.id),
    );
    if (from.side === "person") {
      const notice = await notifyStatements(
        db,
        {
          to: [{ userId }],
          type: "chat.message",
          title: `New message from ${firstName(from.name)}`,
          link: { kind: "record", object: "chat", id: personId },
          // One until they have read it, however many messages come.
          dedupeKey: `chat.message:${row.id}:${row.staff_read_at ?? "new"}`,
          humanOnly: true,
          source: { actor: "system" },
        },
        now,
      );
      statements.push(...notice.statements);
    }
  }
  return { id, chatId: row.id, first, statements };
}

const EMPTY = {
  version: 0,
  assignee_id: null,
  status: "open",
  last_reply_at: null,
  staff_read_at: null,
};

/** Nobody has the conversation: whoever works the inbox hears of it once, until someone answers. */
async function tellInbox(
  db: Db,
  row: Pick<ConversationRow, "id" | "last_reply_at">,
  name: string,
  now: string,
): Promise<readonly Compilable[]> {
  const workers = await db
    .selectFrom("core_user")
    .select(["id", "role"])
    .where("kind", "=", "human")
    .where("pack_role", "is", null)
    .where("support_grant_id", "is", null)
    .where("deactivated_at", "is", null)
    .execute();
  const to = workers
    .filter((user) => roleHasPermission(user.role, "inbox:work"))
    .slice(0, 50)
    .map((user) => ({ userId: user.id }));
  if (!to.length) return [];
  const notice = await notifyStatements(
    db,
    {
      to,
      type: "inbox.new",
      title: `New message from ${name}`,
      link: { kind: "record", object: "conversation", id: row.id },
      dedupeKey: `inbox.new:${row.id}:${row.last_reply_at ?? "new"}`,
      source: { actor: "system" },
    },
    now,
  );
  return notice.statements;
}

/** How many messages this side sent in the last minute, over all its chats. */
export async function sentLately(
  db: Db,
  by: { personId: string } | { userId: string },
  now: string,
): Promise<number> {
  const since = new Date(Date.parse(now) - 60_000).toISOString();
  const mine =
    "userId" in by
      ? sql`a.author_user_id = ${by.userId}`
      : sql`a.author_user_id IS NULL AND c.person_id = ${by.personId}`;
  const { rows } = await sql<{ n: number | string }>`SELECT count(*) AS n FROM core_activity a
    JOIN core_conversation c ON c.id = a.conversation_id AND c.kind <> 'inbox'
    WHERE a.type = 'chat' AND a.occurred_at > ${since} AND ${mine}`.execute(db);
  return Number(rows[0]?.n ?? 0);
}

// --- Two people merged ----------------------------------------------------------------------------

/**
 * Two records of one person: where both had a chat with the same side, the merged one's messages,
 * openings and reports move into the survivor's and the empty chat goes. The rest follow the
 * person with their other conversations (operations/person.ts).
 */
export function mergeChatStatements(db: Db, survivorId: string, mergedId: string): CompiledQuery[] {
  const both = sql`core_conversation m JOIN core_conversation s ON s.person_id = ${survivorId}
    AND s.kind = m.kind AND s.with_user_id IS NOT DISTINCT FROM m.with_user_id
    WHERE m.person_id = ${mergedId} AND m.kind <> 'inbox'`;
  const move = (table: string) =>
    sql`UPDATE ${sql.table(table)} x SET conversation_id = s.id FROM ${both} AND x.conversation_id = m.id`.compile(
      db,
    );
  return [
    move("core_activity"),
    move("core_chat_opening"),
    move("core_chat_report"),
    sql`UPDATE core_conversation x SET version = x.version + 1,
      status = CASE WHEN m.status = 'open' THEN 'open' ELSE x.status END,
      last_inbound_at = greatest(x.last_inbound_at, m.last_inbound_at),
      last_reply_at = greatest(x.last_reply_at, m.last_reply_at),
      person_read_at = greatest(x.person_read_at, m.person_read_at),
      staff_read_at = greatest(x.staff_read_at, m.staff_read_at)
      FROM core_conversation m WHERE x.person_id = ${survivorId} AND m.person_id = ${mergedId}
        AND m.kind <> 'inbox' AND x.kind = m.kind AND x.with_user_id IS NOT DISTINCT FROM m.with_user_id`.compile(
      db,
    ),
    sql`DELETE FROM core_conversation d USING ${both} AND d.id = m.id`.compile(db),
    sql`UPDATE core_chat_report SET person_id = ${survivorId} WHERE person_id = ${mergedId}`.compile(
      db,
    ),
  ];
}
