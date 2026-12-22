// The Programs automations (stage 101, ADR 1360): an online program started and followed without
// staff. They run as the extension, a few seconds after the write that starts them.
//
//   startOnDate     a date is kept for a person (by staff, or by the person themselves): anyone
//                   who waited for it to start an online program is started.
//   afterTheLast    a person finishes the last session of a program: whoever of them waited for
//                   that program to be finished is started, and where the program names one to go
//                   on to, they are given it.
//
// Both use the pack's own tools as code (a pack's automation does not call its pack's tools as
// operations), so the rules are the tools': `onlineStart` decides the day, `assign` makes the
// sessions.
import { defineAutomation } from "@composable-os/sdk";
import { onlineStartWaiting } from "./online-tools.ts";
import { all, and, assign, type Filter, gymToday, type RecordShape, text } from "./tools.ts";

const PROGRAM = "programs.program";
const ASSIGNMENT = "programs.assignment";
const SESSION = "programs.session";
const KEYDATE = "programs.keydate";

/** What `assign` and `onlineStartWaiting` read and write. */
const STARTS = {
  reads: [ASSIGNMENT, PROGRAM, SESSION, KEYDATE, "person"],
  writes: [{ object: ASSIGNMENT }, { object: SESSION }],
  calls: [
    "record.list",
    "record.get",
    "record.version",
    "record.create",
    "record.createMany",
    "record.update",
    "person.get",
    "settings.timezone",
  ],
} as const;

export const startOnDate = defineAutomation({
  label: "Start a program when its date is known",
  description:
    "When a date is kept for a person (a competition), starts the online programs they were " +
    "waiting to start from it, on the day each program's start rule gives.",
  trigger: { type: "record", object: KEYDATE, on: ["created", "updated"] },
  steps: [{ name: "start", label: "Start the programs that waited for the date", ...STARTS }],
  async run(event, step, ctx) {
    const dateId = event.record?.id;
    if (!dateId) return { skipped: "no date" };
    const out = await step.do("start", async () => {
      const kept = await ctx.ops.call<RecordShape>("record.get", { object: KEYDATE, id: dateId });
      const personId = text(kept.values.person);
      if (!personId) return { started: 0, waiting: 0 };
      const started = await onlineStartWaiting.handler({ personId }, ctx);
      return { started: started.started.length, waiting: started.waiting };
    });
    return out;
  },
});

export const afterTheLast = defineAutomation({
  label: "After a program's last session",
  description:
    "When a person finishes the last session of a program, starts the online programs they " +
    "were waiting to start once it was finished, and gives them the program it names to go on " +
    "to, from the day that program's start rule gives.",
  trigger: { type: "fieldChanged", object: SESSION, field: "state" },
  conditions: { field: "state", op: "in", value: ["done", "skipped"] },
  steps: [
    {
      name: "finished",
      label: "See whether that was the program's last session",
      reads: [SESSION, ASSIGNMENT, PROGRAM],
      calls: ["record.list", "record.get"],
    },
    { name: "start", label: "Start what waited for it", ...STARTS },
    { name: "next", label: "Give them the next program", ...STARTS },
  ],
  async run(event, step, ctx) {
    const sessionId = event.record?.id;
    if (!sessionId) return { skipped: "no session" };
    const found = await step.do("finished", async () => {
      const none = { finished: false, next: null as string | null, personId: "" };
      const session = await ctx.ops.call<RecordShape>("record.get", {
        object: SESSION,
        id: sessionId,
      });
      const personId = text(session.values.person);
      const assignmentId = text(session.values.assignment);
      const programId = text(session.values.program);
      // A class's session, or one of a program since removed: nothing follows it.
      if (!personId || !assignmentId || !programId) return none;
      const left = await ctx.ops.call<{ items: RecordShape[] }>("record.list", {
        object: SESSION,
        filter: and(
          { field: "assignment", op: "eq", value: assignmentId },
          { field: "state", op: "eq", value: "planned" },
        ) as Filter,
        limit: 1,
      });
      if (left.items.length) return none;
      const program = await ctx.ops.call<RecordShape>("record.get", {
        object: PROGRAM,
        id: programId,
      });
      const next = text(program.values.kind) === "course" ? text(program.values.after) : null;
      if (!next) return { finished: true, next: null, personId };
      // Someone who has had the next program, in any state, is not given it again.
      const had = await all(
        ctx,
        ASSIGNMENT,
        and(
          { field: "person", op: "eq", value: personId },
          { field: "program", op: "eq", value: next },
        ) as Filter,
        { field: "startDate", direction: "desc" },
        1,
      );
      return { finished: true, next: had.items.length ? null : next, personId };
    });
    if (!found.finished) return { finished: false };
    const personId = found.personId;
    const started = await step.do("start", () => onlineStartWaiting.handler({ personId }, ctx));
    let next: string | null = null;
    if (found.next) {
      const given = await step.do("next", async () =>
        assign.handler(
          { programId: found.next as string, personId, startDate: await gymToday(ctx) },
          ctx,
        ),
      );
      next = given.assignmentId;
    }
    return { finished: true, started: started.started.length, next };
  },
});

export const programsAutomations = { startOnDate, afterTheLast };
