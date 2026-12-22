// Feedback (stage 105 step 2; ADRs 1331 and 1332): review comments on the running app. A person
// reviewing a screen points at what is wrong and says so; the comment keeps the element's names
// (its chain from the screen down, ADR 1331), the screen's address, width, theme and platform, who
// made it, the console errors and failed requests just before, and a picture of the screen. An
// agent reads it through the tools (over MCP, or `cos review`), replies, may ask a question, and
// moves it on; the person marks it done or reopens it.
//
// It is general: any business's product can be reviewed with it, and it knows nothing of what the
// screens are about. It is for building the product, so every tool runs only on a test
// environment (local development, a staging client): the host refuses each on a live one
// (`testOnly`, ADR 1332).
//
// Everything that is a rule is the host's (ADR 0404):
//   - a comment is open, seen, working on it, fixed or done (`states`, ADR 0425); fixed needs
//     what changed; done is a person's own act, only through `commentDone` (`humanOnly`, ADR
//     0512): the assistant and an MCP client are refused by the host, and no record write makes
//     the move (ADR 0513). Reopening sends any comment back to open;
//   - what a comment and a reply say, and the facts beside them, are written by the tools only
//     (`readOnly`): nobody edits what the reviewer saw after the fact;
//   - the picture is a record file the comment holds (`type: "file"`, ADR 0834): the host
//     attaches the reviewer's own upload, refuses anyone else's or one attached elsewhere, serves
//     it to the comment's readers only and deletes it with the comment; an agent reads its bytes
//     on a test environment only (`agentReads`, `file.read`);
//   - every tool needs `feedback:review`, a restricted permission (ADR 0625): admins hold it, and
//     staff an admin grants it to. Staff only (ADR 0402).
// The tools in tools.ts compose the host's record operations and add no rule of their own.
import { defineExtension } from "@composable-os/sdk";
import {
  type COMMENT_STATES,
  commentAdd,
  commentDone,
  commentGet,
  commentList,
  commentMove,
  commentWait,
  REVIEW,
  replyAdd,
} from "./tools.ts";

/** The states a comment is in, with the words a person reads. */
const STATE_OPTIONS = [
  { value: "open", label: "Open", color: "orange" },
  { value: "seen", label: "Seen", color: "blue" },
  { value: "working", label: "Working on it", color: "purple" },
  { value: "fixed", label: "Fixed", color: "green" },
  { value: "done", label: "Done", color: "gray" },
] as const satisfies readonly {
  value: (typeof COMMENT_STATES)[number];
  label: string;
  color: string;
}[];

/** What the last change to a comment was, for whoever waits on the review. */
const CHANGE_OPTIONS = [
  { value: "added", label: "Added" },
  { value: "moved", label: "Moved" },
  { value: "replied", label: "Replied to" },
  { value: "answered", label: "Answered" },
];

/** At most this many of each: element names, console errors, failed requests (decision 8). */
const RECENT = 20;

export default defineExtension({
  id: "feedback",
  version: "0.1.0",
  contractVersion: 1,
  tier: "general",
  label: "Feedback",
  description:
    "Review comments pinned to what is wrong on a screen of the running app, with the element's " +
    "names, the screen's address, width, theme and platform, recent errors and a picture; " +
    "replies, questions that wait for an answer, and states from open to done. On a test " +
    "environment only.",
  permissions: { modules: ["ops"] },
  // Reviewing is restricted (ADR 0625): admins hold it, and staff an admin grants it to.
  grantable: [REVIEW],
  restricted: [REVIEW],
  grantableLabels: {
    [REVIEW]:
      "Feedback: review the app on local development and staging, leave comments on its " +
      "screens, and answer the questions about them",
  },
  objects: {
    comment: {
      label: "Review comment",
      plural: "Review comments",
      icon: "message-square",
      titleField: "title",
      description:
        "What a reviewer said is wrong with one element of a screen, with the element's names, " +
        "the screen's address, width, theme and platform, who made it, recent errors and a " +
        "picture. Open, seen, working on it, fixed or done; replies thread under it.",
      // In no menu: review mode on the screen itself is where comments are made and read.
      fields: {
        number: {
          type: "number",
          label: "Number",
          readOnly: true,
          description:
            "The comment's number, 1 up in the order comments are made: its pin's, and how the " +
            "reviewer and the agent name it.",
        },
        title: {
          type: "text",
          label: "Comment",
          readOnly: true,
          description: "The first line of what was said, set when the comment is made.",
        },
        words: {
          type: "longText",
          label: "What is wrong",
          readOnly: true,
          description: "What the reviewer said, as they wrote it.",
        },
        state: {
          type: "select",
          label: "State",
          default: "open",
          track: "timeline",
          options: [...STATE_OPTIONS],
        },
        screen: {
          type: "text",
          label: "Screen",
          readOnly: true,
          description: "The screen's name (screen:<slice>/<place>), the first of the chain.",
        },
        element: {
          type: "text",
          label: "Element",
          readOnly: true,
          description: "The pinned element's own name (field:bookings.series.staffMember).",
        },
        context: {
          type: "document",
          label: "What was on the screen",
          readOnly: true,
          description:
            "The element's chain of names from the screen down, where on it the pin is, and the " +
            "console errors and failed requests just before the comment.",
          schema: {
            root: {
              type: "object",
              fields: {
                chain: {
                  type: "array",
                  min: 1,
                  max: RECENT,
                  of: { type: "text", min: 1, max: 200 },
                  description: "The names from the screen down to the pinned element (ADR 1331).",
                },
                pin: {
                  type: "object",
                  optional: true,
                  description: "Where on the element the pin is, from its top left (0 to 1).",
                  fields: {
                    x: { type: "number", min: 0, max: 1 },
                    y: { type: "number", min: 0, max: 1 },
                  },
                },
                consoleErrors: {
                  type: "array",
                  max: RECENT,
                  of: {
                    type: "object",
                    fields: {
                      message: { type: "text", max: 2000, multiline: true },
                      at: { type: "text", max: 40, optional: true },
                    },
                  },
                },
                failedRequests: {
                  type: "array",
                  max: RECENT,
                  of: {
                    type: "object",
                    fields: {
                      method: { type: "text", max: 10 },
                      url: { type: "text", max: 2000 },
                      status: { type: "number", min: 0, max: 999, integer: true },
                      at: { type: "text", max: 40, optional: true },
                    },
                  },
                },
              },
            },
          },
          maxBytes: 131_072,
        },
        address: {
          type: "text",
          label: "Address",
          readOnly: true,
          description: "The screen's URL when the comment was made.",
        },
        width: {
          type: "number",
          label: "Width",
          readOnly: true,
          min: 0,
          max: 10_000,
          step: 1,
          description: "How wide the screen was, in CSS pixels.",
        },
        theme: {
          type: "select",
          label: "Theme",
          readOnly: true,
          options: [
            { value: "light", label: "Light" },
            { value: "dark", label: "Dark" },
          ],
        },
        platform: {
          type: "select",
          label: "Platform",
          readOnly: true,
          default: "web",
          options: [
            { value: "web", label: "Web" },
            { value: "phone", label: "Phone" },
          ],
        },
        role: {
          type: "text",
          label: "Signed in as",
          readOnly: true,
          description: "The role the reviewer was signed in with (admin, member, a pack role).",
        },
        madeBy: {
          type: "user",
          label: "Made by",
          readOnly: true,
          description: "The staff account that made the comment, set by the host's caller.",
        },
        madeByName: { type: "text", label: "Made by", snapshotOf: "madeBy", readOnly: true },
        // A record file (ADR 0834, amended 2026-12-16): the host attaches the reviewer's upload to
        // the comment when commentAdd writes its id, serves it to whoever may read the comment,
        // and deletes it with the comment. An agent reads it on a test environment only
        // (`file.read`): it is a picture of the product being built, never of a client.
        // (`screenshot`, not `picture`: a text field of that name held the id before.)
        screenshot: {
          type: "file",
          label: "Picture",
          readOnly: true,
          internal: true,
          agentReads: "testEnvironment",
          description:
            "The picture of the screen with the pin, kept with the comment: served to whoever " +
            "may read the comment, and read by an agent on a test environment only.",
        },
        // Not read-only: the move to fixed requires it, and whoever fixes says it (ADR 0425).
        whatChanged: {
          type: "longText",
          label: "What changed",
          description: "What the fix changed, said when the comment is moved to fixed.",
        },
        lastReplyAt: { type: "datetime", label: "Last reply", readOnly: true },
        lastReplyAsks: {
          type: "boolean",
          label: "Last reply asks",
          readOnly: true,
          default: false,
          description: "The latest reply is a question for the reviewer.",
        },
        waiting: {
          type: "formula",
          label: "Waiting for you",
          description:
            "The latest reply asks a question, and nobody has answered it yet: the comment " +
            "waits for the reviewer.",
          expression: 'coalesce(lastReplyAsks, false) == true && coalesce(state, "open") != "done"',
        },
        changedAt: {
          type: "datetime",
          label: "Last change",
          readOnly: true,
          description: "When it was added, moved or replied to last.",
        },
        lastChange: {
          type: "select",
          label: "What changed last",
          readOnly: true,
          options: CHANGE_OPTIONS,
        },
        changedByAgent: {
          type: "boolean",
          label: "Changed last by an agent",
          readOnly: true,
          default: false,
          description: "The last change was an agent's (the assistant or an MCP client).",
        },
      },
      indexes: [
        ["number"],
        ["state", "changedAt"],
        ["screen", "state"],
        ["changedAt"],
        ["lastReplyAsks"],
      ],
      states: {
        field: "state",
        initial: "open",
        create: { requires: ["words"] },
        moves: [
          { from: "open", to: "seen", by: ["staff"] },
          { from: ["open", "seen"], to: "working", by: ["staff"] },
          {
            from: ["open", "seen", "working"],
            to: "fixed",
            by: ["staff"],
            requires: ["whatChanged"],
          },
          // Done is the reviewer's own say-so (decision 10): only commentDone, a person's tool.
          {
            from: ["open", "seen", "working", "fixed"],
            to: "done",
            by: ["host"],
            tools: ["commentDone"],
          },
          // Reopening sends it back to open, from anywhere.
          { from: ["seen", "working", "fixed", "done"], to: "open", by: ["staff"] },
        ],
      },
    },
    reply: {
      label: "Reply",
      plural: "Replies",
      icon: "message-circle",
      titleField: "title",
      description:
        "One reply in a review comment's thread: what was said, by whom, whether it asks the " +
        "reviewer a question or answers one, and the move it made.",
      fields: {
        title: { type: "text", label: "Reply", readOnly: true },
        comment: {
          type: "relation",
          label: "Comment",
          to: "feedback.comment",
          readOnly: true,
          description: "The review comment it belongs to, set when it is made.",
        },
        words: { type: "longText", label: "What was said", readOnly: true },
        asks: {
          type: "boolean",
          label: "Asks",
          readOnly: true,
          default: false,
          description: "It is a question the reviewer is asked to answer.",
        },
        answers: {
          type: "boolean",
          label: "Answers",
          readOnly: true,
          default: false,
          description: "A person's reply to a comment that was waiting for them.",
        },
        byAgent: {
          type: "boolean",
          label: "From an agent",
          readOnly: true,
          default: false,
          description: "Said by an agent (the assistant or an MCP client), not a person.",
        },
        author: { type: "user", label: "By", readOnly: true },
        authorName: { type: "text", label: "By", snapshotOf: "author", readOnly: true },
        moved: {
          type: "select",
          label: "Moved it to",
          readOnly: true,
          options: STATE_OPTIONS.map(({ value, label }) => ({ value, label })),
        },
        at: { type: "datetime", label: "When", readOnly: true },
      },
      indexes: [["comment", "at"]],
    },
  },
  tools: {
    commentAdd,
    commentList,
    commentGet,
    commentMove,
    commentDone,
    replyAdd,
    commentWait,
  },
});
