// What `cos review` prints (stage 105 step 4): plain text an agent reads in a terminal or in a hook's
// added context. Every comment line starts with its id, so the agent can name it in the next
// command. The shapes are the Feedback pack's tool outputs (packs/feedback/tools.ts).

export const COMMENT_STATES = ["open", "seen", "working", "fixed", "done"] as const;
export type CommentState = (typeof COMMENT_STATES)[number];
/** The moves an agent may make; done is the reviewer's alone. */
export const AGENT_MOVES = ["seen", "working", "fixed", "open"] as const;

export interface Comment {
  id: string;
  title: string | null;
  words: string | null;
  state: CommentState;
  screen: string | null;
  element: string | null;
  chain: string[];
  pin: { x: number; y: number } | null;
  address: string | null;
  width: number | null;
  theme: "light" | "dark" | null;
  platform: "web" | "phone" | null;
  role: string | null;
  madeBy: string | null;
  madeByName: string | null;
  picture: string | null;
  whatChanged: string | null;
  waiting: boolean;
  lastReplyAt: string | null;
  changedAt: string | null;
  lastChange: "added" | "moved" | "replied" | "answered" | null;
  changedByAgent: boolean;
}

export interface Reply {
  id: string;
  words: string | null;
  asks: boolean;
  answers: boolean;
  byAgent: boolean;
  author: string | null;
  authorName: string | null;
  moved: CommentState | null;
  at: string | null;
}

export interface CommentWithThread extends Comment {
  consoleErrors: { message: string; at: string | null }[];
  failedRequests: { method: string; url: string; status: number; at: string | null }[];
  replies: Reply[];
}

const STATE_WORDS: Record<CommentState, string> = {
  open: "open",
  seen: "seen",
  working: "working on it",
  fixed: "fixed",
  done: "done",
};

/** The picture's address on the host (record files are served at /api/files/<id>). */
export const pictureUrl = (host: string, id: string) => `${host}/api/files/${id}`;

const indent = (text: string, by = "    ") =>
  text
    .split("\n")
    .map((line) => `${by}${line}`)
    .join("\n");

const quoted = (words: string | null) => (words ? indent(words.trim()) : "    (no words)");

/** Width, theme, platform and role on one line. */
function screenLine(c: Comment): string {
  const parts = [
    c.width !== null ? `${c.width} px wide` : null,
    c.theme,
    c.platform,
    c.role ? `signed in as ${c.role}` : null,
    c.madeByName ? `by ${c.madeByName}` : null,
  ].filter(Boolean);
  return parts.join(", ");
}

/** Saved pictures by their id (pictures.ts): a path the agent opens. */
export type PictureFiles = ReadonlyMap<string, string>;

const NO_PICTURES: PictureFiles = new Map();

/**
 * A comment's details: what was said, where, and on what screen. Its picture is the saved file
 * when there is one, else its address on the host.
 */
export function commentDetails(c: Comment, host: string, pictures = NO_PICTURES): string {
  const lines = [quoted(c.words)];
  if (c.chain.length) lines.push(`  element: ${c.chain.join(" › ")}`);
  if (c.address) lines.push(`  url: ${c.address}`);
  const screen = screenLine(c);
  if (screen) lines.push(`  screen: ${screen}`);
  const saved = c.picture ? pictures.get(c.picture) : undefined;
  if (saved) lines.push(`  picture: ${saved}`);
  else if (c.picture) lines.push(`  picture: ${c.picture} (${pictureUrl(host, c.picture)})`);
  if (c.whatChanged && c.state === "fixed") lines.push(`  what changed: ${c.whatChanged}`);
  return lines.join("\n");
}

/** One line per comment, for `cos review list`. */
export function listLine(c: Comment): string {
  const waiting = c.waiting ? "  [waiting for the reviewer's answer]" : "";
  return `${c.id}  ${STATE_WORDS[c.state].padEnd(13)} ${c.element ?? c.screen ?? ""}  ${c.title ?? ""}${waiting}`;
}

/** What one change from commentWait says happened, with the reply that made it when it matters. */
export function changeText(
  c: Comment,
  host: string,
  reply: Reply | null,
  pictures = NO_PICTURES,
): string {
  const head = (what: string) => `${what} ${c.id} (${STATE_WORDS[c.state]})`;
  switch (c.lastChange) {
    case "answered":
    case "replied": {
      const who = reply?.authorName ?? "The reviewer";
      const lead =
        c.lastChange === "answered" ? `${who} answered your question on` : `${who} replied on`;
      return [
        head(lead),
        quoted(reply?.words ?? null),
        `  about: ${c.title ?? ""}`,
        ...(c.element ? [`  element: ${c.chain.join(" › ")}`] : []),
      ].join("\n");
    }
    case "moved":
      if (c.state === "open") return `${head("Reopened")}\n${commentDetails(c, host, pictures)}`;
      if (c.state === "done") return `${head("Marked done by the reviewer:")} ${c.title ?? ""}`;
      return `${head("Moved")} ${c.title ?? ""}`;
    default:
      return `${head("New comment")}\n${commentDetails(c, host, pictures)}`;
  }
}

/** Everything new, for `cos review wait` and the hooks. */
export function changesText(
  changes: Comment[],
  host: string,
  replies: ReadonlyMap<string, Reply | null>,
  pictures = NO_PICTURES,
): string {
  const count = changes.length === 1 ? "1 change" : `${changes.length} changes`;
  return [
    `Review (${host}): ${count}.`,
    ...changes.map((c) => changeText(c, host, replies.get(c.id) ?? null, pictures)),
    'Read one with `cos review show <id>`; move it with `cos review move <id> seen|working|fixed`; ask with `cos review ask <id> "<question>"`.',
  ].join("\n\n");
}

/** A comment with its thread, console errors and failed requests, for `cos review show`. */
export function showText(c: CommentWithThread, host: string, pictures = NO_PICTURES): string {
  const lines = [
    `${c.id} (${STATE_WORDS[c.state]})${c.waiting ? ", waiting for the reviewer's answer" : ""}`,
    commentDetails(c, host, pictures),
  ];
  if (c.pin)
    lines.push(
      `  pin: ${Math.round(c.pin.x * 100)}% across, ${Math.round(c.pin.y * 100)}% down the element`,
    );
  if (c.consoleErrors.length) {
    lines.push("", "Console errors, oldest first:");
    for (const e of c.consoleErrors) lines.push(`  ${e.at ? `${e.at} ` : ""}${e.message}`);
  }
  if (c.failedRequests.length) {
    lines.push("", "Failed requests, oldest first:");
    for (const r of c.failedRequests) {
      lines.push(`  ${r.at ? `${r.at} ` : ""}${r.method} ${r.url} ${r.status || "no answer"}`);
    }
  }
  if (c.replies.length) {
    lines.push("", "Thread, oldest first:");
    for (const r of c.replies) {
      const who = r.byAgent ? "agent" : (r.authorName ?? "reviewer");
      const marks = [
        r.asks ? "asks" : null,
        r.answers ? "answers" : null,
        r.moved ? `moved it to ${STATE_WORDS[r.moved]}` : null,
      ].filter(Boolean);
      lines.push(`  ${r.at ?? ""} ${who}${marks.length ? ` (${marks.join(", ")})` : ""}:`);
      lines.push(indent((r.words ?? "").trim(), "    "));
    }
  }
  return lines.join("\n");
}
