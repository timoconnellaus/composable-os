// What is new in the review since the agent last looked (stage 105 step 4): x.feedback.commentWait
// from the checkout's cursor, every page of it, with the reply behind each answer. Shared by
// `cos review wait` and both hooks, so whichever looks first hands a change over and the others
// do not repeat it. The cursor is saved by the caller, once the change has been handed over.
import type { AgentHost } from "./connection.ts";
import type { Comment, CommentWithThread, Reply } from "./format.ts";

export const WAIT = "x.feedback.commentWait";
export const LIST = "x.feedback.commentList";
export const GET = "x.feedback.commentGet";
export const MOVE = "x.feedback.commentMove";
export const REPLY = "x.feedback.replyAdd";

/** The longest one commentWait call waits (the host's limit, ADR 1332). */
export const WAIT_SECONDS = 60;
/** At most this many pages in one look: a backlog bigger than this comes on the next look. */
const PAGES = 10;

export interface Changes {
  changes: Comment[];
  cursor: string;
  /** For a reply or an answer, the person's latest reply in its thread. */
  replies: Map<string, Reply | null>;
}

interface WaitAnswer {
  changes: Comment[];
  cursor: string;
  more: boolean;
}

/**
 * What a person changed since `cursor` (all comments not done when there is none). Waits up to
 * `waitSeconds` for the first change; then reads at once while the host says there is more.
 */
export async function changesSince(
  host: AgentHost,
  cursor: string | undefined,
  waitSeconds: number,
): Promise<Changes> {
  const changes: Comment[] = [];
  let next = cursor;
  let wait = Math.max(0, Math.min(WAIT_SECONDS, waitSeconds));
  for (let page = 0; page < PAGES; page++) {
    const answer = await host.call<WaitAnswer>(WAIT, {
      ...(next ? { cursor: next } : {}),
      waitSeconds: wait,
    });
    next = answer.cursor;
    // The same comment changed twice is shown once, as it is now.
    for (const c of answer.changes) {
      const at = changes.findIndex((seen) => seen.id === c.id);
      if (at >= 0) changes.splice(at, 1);
      changes.push(c);
    }
    if (!answer.more) break;
    wait = 0;
  }
  const replies = new Map<string, Reply | null>();
  await Promise.all(
    changes
      .filter((c) => c.lastChange === "replied" || c.lastChange === "answered")
      .map(async (c) => {
        const full = await host.call<CommentWithThread>(GET, { commentId: c.id });
        replies.set(c.id, full.replies.filter((r) => !r.byAgent).at(-1) ?? null);
      }),
  );
  return { changes, cursor: next ?? "", replies };
}

/** Comments the agent has not moved to fixed and that wait for nothing from the reviewer. */
export async function notFixed(host: AgentHost): Promise<Comment[]> {
  const { comments } = await host.call<{ comments: Comment[] }>(LIST, {});
  return comments.filter(
    (c) => (c.state === "open" || c.state === "seen" || c.state === "working") && !c.waiting,
  );
}
