// `build.extension` (stage 87 step 3, ADR 1090 Parts A, B and H): the builder's way to put a
// business's own extension in the draft, in place of `extension.propose`. It commits the working
// copy the builder wrote (`extension.write`), checks the commit (`extension.check`: on the preview
// copy when the draft has one, else against live), and records one `extension` change. A change
// that passes is installed on the copy at once; one that fails is recorded failed, with the
// check's issues in its answer (the builder fixes them in the chat) and in the draft's checks, so
// Publish stays disabled until a later commit of the same extension passes and takes its place.
// The check includes the checks sandbox (step 4, ADR 1092): its tests and the screen rules, run on
// the commit's files in a container with no network; a tool no test names or a failing test fails
// the change the same way.
// At Publish the change is applied on live with `extension.apply`, never queued.
import { EXTENSION_ID_RE, type ExtensionManifest } from "@composable-os/sdk";
import { z } from "zod";
import { applyExtensionToCopy, asOnCopy } from "../build/copy.ts";
import {
  type BuildChangeRow,
  type BuildChecks,
  type ChangeResult,
  changeViews,
  checksOf,
  dependenciesOf,
  dryRunDraft,
  extensionIdOf,
  loadDraftChanges,
} from "../build/draft.ts";
import {
  type ExtensionChangeInput,
  extensionChangeInput,
  extensionLive,
  extensionNames,
  extensionWords,
} from "../build/extension.ts";
import { keptSandbox, sandboxFor, sandboxIssueLine } from "../build/sandbox.ts";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "../errors.ts";
import { type CheckIssue, checkExtension, requireHost } from "../extensions/install.ts";
import type { SchemaChange } from "../extensions/reconciler.ts";
import { newId } from "../ids.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import {
  changeSchema,
  checksSchema,
  ensureDraft,
  failedStatements,
  installedOnLive,
  lockedBy,
} from "./build.ts";
import { builderShippedRefusal } from "./extension-authoring.ts";

/** How many of a failed check's issues the change's error line names. */
const ERROR_ISSUES = 5;

const issueSchema = z.object({
  stage: z.string(),
  code: z.string(),
  path: z.string(),
  message: z.string(),
  suggestion: z.string().optional(),
});

type Issue = z.infer<typeof issueSchema>;

/** What a check answered, from `extension.check` on the copy or `checkExtension` on live. */
interface Checked {
  ok: boolean;
  issues: readonly (Issue | CheckIssue)[];
  manifest: ExtensionManifest | null;
  plan: { changes: SchemaChange[] } | null;
}

function issueLine(issue: Issue): string {
  return `${issue.path ? `${issue.path}: ` : ""}${issue.message}`;
}

/** The commit's check: on the preview copy, where earlier changes are installed, else on live. */
async function checkCommit(
  ctx: HandlerContext,
  draft: { id: string; copy_state: string },
  id: string,
  commit: string,
): Promise<Checked> {
  const preview = ctx.buildPreview;
  if (preview && draft.copy_state === "filled") {
    return (await preview.invoke(
      "extension.check",
      { id, commit },
      asOnCopy(ctx, draft.id),
    )) as Checked;
  }
  return checkExtension(ctx, { id, commit });
}

export const buildExtension = defineOperation({
  name: "build.extension",
  description:
    "Put a business's own extension in the builder's draft (the builder's turns only), in " +
    "place of extension.propose: commits the working copy written with extension.write, checks " +
    "it as extension.check does, runs its tests and the screen rules in the checks sandbox " +
    "(every tool and automation must be named in a test, and the tests must pass), and " +
    "records ONE change in the draft. When the check passes the " +
    "change is installed on the preview copy at once (the business sees it beside the chat) and " +
    "reaches live data only when a person presses Publish. When it fails, the answer is " +
    "status 'check_failed' with the issues, and the change is recorded as needing a fix: fix " +
    "the files with extension.write and call build.extension again, which replaces it. A " +
    "standard pack's id is refused: write your own extension that adds to it. `words` is the " +
    'plain-words line people see ("New record: Project, linked to Organisation"). Bump ' +
    "`version` in defineExtension for each change.",
  input: z.object({
    id: z.string().regex(EXTENSION_ID_RE).describe("The extension's id, as written"),
    words: z.string().trim().max(300).optional().describe("The change's plain-words line"),
  }),
  output: z.discriminatedUnion("status", [
    z.object({
      status: z.literal("recorded"),
      change: changeSchema,
      commit: z.string(),
      version: z.string(),
      checks: checksSchema,
      message: z.string(),
    }),
    z.object({
      status: z.literal("check_failed"),
      change: changeSchema,
      commit: z.string(),
      issues: z.array(issueSchema),
      checks: checksSchema,
      message: z.string(),
    }),
    z.object({ status: z.literal("unchanged"), commit: z.string(), message: z.string() }),
  ]),
  permission: "extensions:manage",
  risk: "write",
  // The builder's turns only: it changes the draft, never live data (Publish is the review).
  actors: ["assistant"],
  bookkeeping: true,
  mcp: { expose: false },
  async handler(input, ctx) {
    if (ctx.origin.surface !== "build") {
      throw new ForbiddenError("build.extension is the builder's: call it from Build.", {
        rule: "builder_tool",
      });
    }
    const host = requireHost(ctx);
    if ((await host.shipped()).some((s) => s.id === input.id)) {
      throw new ForbiddenError(builderShippedRefusal(input.id), { id: input.id });
    }
    const wc = await host.workingCopy(input.id, { status: false });
    if (!wc.exists || !Object.keys(wc.files).length) {
      throw new NotFoundError("extension in the workspace (write its files first)", input.id);
    }
    const draft = await ensureDraft(ctx);
    if (lockedBy(draft, ctx.now)) {
      throw new ConflictError("The draft is being published. Try again in a moment.");
    }
    const rows = await loadDraftChanges(ctx.db, draft.id);
    const words = input.words || ctx.reason?.trim().slice(0, 300) || null;
    const { commit } = await host.commitWorkingCopy({
      id: input.id,
      message: words ?? `Build ${input.id}`,
      author: { name: ctx.user.name, email: ctx.user.email },
    });
    // The same extension's earlier changes in the draft: one that failed its check is replaced.
    const same = rows.filter((r) => r.kind === "extension" && extensionIdOf(r) === input.id);
    const replaced = same.filter((r) => r.state === "failed");
    const kept = rows.filter((r) => !replaced.includes(r));
    const lastKept = same.filter((r) => r.state === "draft").at(-1);
    const live = await installedOnLive(ctx, input.id);
    const current = lastKept ? extensionChangeInput(lastKept.input) : null;
    if (
      (current && "commit" in current ? current.commit : (live?.commit ?? null)) === commit &&
      !replaced.length
    ) {
      return {
        status: "unchanged" as const,
        commit,
        message: `Nothing changed in ${input.id} since it was last put in the draft.`,
      };
    }

    const checked = await checkCommit(ctx, draft, input.id, commit);
    const issues: Issue[] = checked.issues.map(({ stage, code, path, message, suggestion }) => ({
      stage,
      code,
      path,
      message,
      ...(suggestion ? { suggestion } : {}),
    }));
    const manifest = checked.manifest;
    const version = manifest?.version ?? "";
    const changeInput: ExtensionChangeInput = { id: input.id, commit, version };
    const rowId = newId("buildChange");
    const checkPassed = checked.ok && manifest !== null && checked.plan !== null;

    // The checks sandbox (stage 87 step 4, ADR 1092): its tests (every tool and automation named
    // in a test, and passing) and the screen rules, on the draft's extensions with this commit in
    // place of the one before. An issue in this extension fails the change, as the check does.
    const keptAnswer = keptSandbox(draft.checks);
    const probe = {
      id: rowId,
      kind: "extension",
      state: "draft",
      input: JSON.stringify(changeInput),
    } as BuildChangeRow;
    let sandbox = await sandboxFor(ctx, checkPassed ? [...kept, probe] : kept, keptAnswer);
    const sandboxIssues = checkPassed ? sandbox.issues.filter((i) => i.change === rowId) : [];
    if (sandboxIssues.length) {
      // Said once, on the change: the checks run the sandbox again once a later commit replaces it.
      sandbox = { ...sandbox, key: null, issues: sandbox.issues.filter((i) => i.change !== rowId) };
      issues.push(
        ...sandboxIssues.map((i) => ({
          stage: i.check,
          code: i.check === "tests" ? "test" : "screen_rule",
          path: i.file ? `${i.file}${i.line ? `:${i.line}` : ""}` : "",
          message: sandboxIssueLine(i),
        })),
      );
    }
    const passed = checkPassed && sandboxIssues.length === 0;
    const result: ChangeResult & { issues?: Issue[] } = {
      output: { id: input.id, commit, version },
      made: [],
      writes: [],
      ...(manifest ? { names: extensionNames(manifest) } : {}),
      ...(passed && manifest
        ? { live: extensionLive(manifest, checked.plan?.changes ?? []) }
        : { issues }),
    };
    const seq = (rows.at(-1)?.seq ?? 0) + 1;
    const row: BuildChangeRow = {
      id: rowId,
      seq,
      kind: "extension",
      operation: "extension.apply",
      input: JSON.stringify(changeInput),
      result: JSON.stringify(result),
      words:
        words ??
        (manifest
          ? extensionWords(manifest, Boolean(live || lastKept), checked.plan?.changes ?? [])
          : `Extension: ${input.id}`),
      label: "Record",
      asked_by: ctx.user.id,
      made_at: ctx.now,
      depends_on: JSON.stringify(dependenciesOf(manifest ?? {}, kept, input.id).filter(Boolean)),
      state: passed ? "draft" : "failed",
      error: passed
        ? null
        : `${sandboxIssues.length ? "The tests or the screen rules failed" : "The check failed"}: ${
            issues.slice(0, ERROR_ISSUES).map(issueLine).join("; ") || "no issue was named"
          }${issues.length > ERROR_ISSUES ? ` (and ${issues.length - ERROR_ISSUES} more)` : ""}`,
      version_id: null,
      reverse: null,
    };

    // Installed on the preview copy as it is made (ADR 1090 decision 19), when the draft has one.
    if (passed && ctx.buildPreview && draft.copy_state === "filled") {
      const applied = await applyExtensionToCopy(ctx, ctx.buildPreview, draft.id, changeInput);
      if (!applied.ok) {
        throw new ValidationError(
          `${input.id} does not install on the preview: ${applied.message}`,
          { rule: "copy" },
        );
      }
    }

    // The checks over the list as it now stands: the draft's other changes dry-run, and this one.
    const outcome = await dryRunDraft(ctx, draft.id, kept);
    const listed = [...kept, row];
    const checks: BuildChecks = checksOf(
      {
        ...outcome,
        earlier: [
          ...outcome.earlier,
          passed ? { id: row.id, ok: true } : { id: row.id, ok: false, message: row.error ?? "" },
        ],
      },
      listed,
      seq,
      ctx.now,
      sandbox,
    );
    ctx.write(
      ...replaced.map((r) =>
        ctx.db
          .updateTable("core_build_change")
          .set({ state: "undone", error: "Replaced by a later version of the same extension." })
          .where("id", "=", r.id),
      ),
      ctx.db.insertInto("core_build_change").values({
        ...row,
        draft_id: draft.id,
        extension_id: input.id,
        extension_commit: commit,
      }),
      ctx.db
        .updateTable("core_build_draft")
        .set({ checks: JSON.stringify(checks) })
        .where("id", "=", draft.id),
      ...failedStatements(ctx, outcome.earlier),
    );
    const [view] = await changeViews(ctx.db, [row]);
    if (!view) throw new ValidationError("The change could not be shown.");
    if (!passed) {
      return {
        status: "check_failed" as const,
        change: view,
        commit,
        issues,
        checks,
        message:
          `${sandboxIssues.length ? "Its tests or the screen rules failed" : "The check failed"}, ` +
          "so this change needs fixing before anyone can publish: fix the issues with " +
          "extension.write (a tool or automation no test names needs a test in index.test.ts) " +
          "and call build.extension again. Tell the person in one sentence what you are fixing.",
      };
    }
    return {
      status: "recorded" as const,
      change: view,
      commit,
      version,
      checks,
      message:
        `In the draft: ${row.words}. It is installed on the preview copy, and reaches live data ` +
        "only when a person presses Publish.",
    };
  },
});

export const buildExtensionOperations = [buildExtension] as const;
