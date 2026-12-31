// The sample data of the screens of tests, body scans, goals and a whole workout's result (stage
// 172), in light and dark: each tab as a member has it, one of each opened, and each form.
import type {
  GoalShown,
  ProgramsHooks,
  ResultShown,
  ScanShown,
} from "@composable-os/pack-programs/client";
import { Segments } from "../../../../blocks/native-base/segments.tsx";
import { TODAY } from "../../src/fake.ts";
import { goalsOut, NUMBERS, row2k, scansOut, testsOut, workoutResultOut } from "../data/results.ts";

const nothing = () => undefined;
const never = async () => {
  throw new Error("a drawn screen saves nothing");
};
/** The hooks the tabs read, answered at once: a drawn screen has no host. */
const answers = (data: unknown) => () => ({ data, error: null, isPending: false });
const writes = () => ({ add: never, save: never, remove: never, isPending: false });
const programs = {
  useTests: answers(testsOut),
  useSaveResult: () => ({ mutateAsync: never, isPending: false }),
  useRemoveResult: () => ({ mutateAsync: never, isPending: false }),
  useScans: answers(scansOut),
  useScanWrites: writes,
  useGoals: answers(goalsOut),
  useGoalWrites: writes,
} as unknown as ProgramsHooks;

const TABS = [
  { key: "lifts", label: "Lifts" },
  { key: "tests", label: "Tests" },
  { key: "scans", label: "Scans" },
  { key: "goals", label: "Goals" },
];
const tab = (current: string) => ({
  back: "Training",
  onBack: nothing,
  tabs: <Segments segments={TABS} current={current} onChange={nothing} />,
  programs,
  today: TODAY,
});
const latestScan = scansOut.scans.at(-1) as ScanShown;
const formOf = { back: "Session", onBack: nothing, busy: false, problem: null, onSave: nothing };

export const fixture = {
  tests: tab("tests"),
  scans: tab("scans"),
  goals: { ...tab("goals"), aims: [] },
  test: {
    back: "Progress",
    onBack: nothing,
    of: row2k,
    line: "Lower is better · Again every 12 weeks",
    next: "Next test, week of 30 Mar",
    today: TODAY,
    add: { label: "Add a result", onPress: nothing },
    onOpen: nothing,
    notice: null,
  },
  scan: {
    scan: { ...latestScan, file: null },
    today: TODAY,
    mine: true,
    busy: false,
    problem: null,
    onBack: nothing,
    onDelete: nothing,
  },
  addScan: {
    numbers: NUMBERS,
    today: TODAY,
    busy: false,
    problem: null,
    onBack: nothing,
    onSave: nothing,
  },
  addResult: {
    ...formOf,
    back: "2 km row",
    title: "Add a result",
    measure: "time",
    whole: false,
    last: "8:21",
    today: TODAY,
  },
  whole: {
    ...formOf,
    title: "Your result",
    measure: "rounds",
    whole: true,
    before: null,
    last: (workoutResultOut.last as ResultShown).text,
    today: TODAY,
  },
  addGoal: {
    goal: null,
    aims: [
      { id: "ex_deadlift", kind: "exercise", name: "Deadlift", measure: "weight", best: "92.5 kg" },
      { id: "tst_row", kind: "test", name: "2 km row", measure: "time", best: "8:21" },
    ],
    today: TODAY,
    theirs: false,
    busy: false,
    problem: null,
    onBack: nothing,
    onSave: nothing,
  },
  goal: {
    goal: goalsOut.goals[0] as GoalShown,
    aims: [],
    today: TODAY,
    theirs: false,
    busy: false,
    problem: null,
    onBack: nothing,
    onSave: nothing,
    onDelete: nothing,
  },
};
