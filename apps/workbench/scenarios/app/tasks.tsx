import type { TaskItem } from "#/components/record/adapters";
import { TaskList, TasksCard } from "#/components/record/tasks";
import { OperationCallError } from "#/lib/operations";
import { definePart } from "../../src/define.ts";

const task = (id: string, over: Partial<TaskItem>): TaskItem => ({
  id,
  title: "Call about the Easter pause",
  notes: null,
  dueAt: null,
  status: "open",
  assigneeId: "user-grace",
  assigneeName: "Grace Hopper",
  links: [{ object: "person", id: "per-jordan", title: "Jordan Lee" }],
  ...over,
});

const SOME: TaskItem[] = [
  task("t1", { title: "Call about the Easter pause", dueAt: "2026-02-27" }),
  task("t2", { title: "Book a physio check-in", dueAt: "2026-03-02T14:00:00.000Z" }),
  task("t3", {
    title: "Send the handstand programme",
    dueAt: "2026-03-10",
    assigneeName: "Katherine Johnson",
  }),
  task("t4", { title: "Take the induction", status: "done", dueAt: "2026-01-12" }),
];

const LONG = [
  task("l1", {
    title:
      "Ring Jordan before Friday about moving from the 6:30am Strength class to the Saturday open gym during school holidays, and check whether the pass covers it",
    dueAt: "2026-02-20",
    assigneeName: "Maximiliana Alexandra Featherstonehaugh-Wolfeschlegelsteinhausen",
  }),
];

const MANY = Array.from({ length: 50 }, (_, i) =>
  task(`m${i}`, {
    title: `Follow up with member ${i + 1}`,
    dueAt: `2026-03-${String((i % 28) + 1).padStart(2, "0")}`,
    status: i % 4 === 3 ? "done" : "open",
  }),
);

const toggle = async () => {};
const card = (props: Partial<React.ComponentProps<typeof TasksCard>>) => (
  <div className="max-w-sm p-4">
    <TasksCard tasks={SOME} onToggle={toggle} onAdd={() => {}} {...props} />
  </div>
);
const list = (props: Partial<React.ComponentProps<typeof TaskList>>) => (
  <div className="max-w-2xl p-4">
    <TaskList tasks={SOME} onToggle={toggle} {...props} />
  </div>
);

export default definePart({
  name: "TasksCard / TaskList",
  source: "apps/app/src/components/record/tasks.tsx",
  category: "Frames and record pages",
  scenarios: {
    "Card: open tasks, one overdue": () => card({}),
    "Card: none open": () => card({ tasks: [SOME[3] as TaskItem] }),
    "Card: read-only": () => card({ onToggle: null, onAdd: null }),
    "Card: loading": () => card({ isPending: true }),
    "Card: failed to load": () =>
      card({
        error: new OperationCallError({
          code: "internal",
          message: "D1_ERROR: database is locked",
        }),
      }),
    "Card: a long title": () => card({ tasks: LONG, showAssignee: true }),
    "Tab: all, done included": () => list({ showAssignee: true }),
    "Tab: fifty": () => list({ tasks: MANY, showAssignee: true }),
    "Tasks page: links and touch rows": () =>
      list({ showLinks: true, showAssignee: true, touch: true }),
    "Tab: none": () =>
      list({
        tasks: [],
        emptyTitle: "No tasks",
        emptyDescription: "Tasks about Jordan show here.",
      }),
  },
});
