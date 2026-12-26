// Tests, whole-workout results, body scans and goals on a screen (stage 172): the hooks the phone
// and the web share, and what a typed result means. No markup, and no rules: who may read or write
// one, whether scans are on and how far along a goal is are the host's answers.
//
// A member's writes and their coach's are different operations (`scanAdd`, `clientScanAdd`): a
// customer's client holds the one, the staff client the other, and the hook sends whichever it has.
import {
  createPhotosHooks,
  createPhotoUpload,
  formatDay,
  type PackClient,
  type PhotosOperations,
  type UseMutation,
  type UseQuery,
} from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import type { Item, Prescription, Session } from "../layout.ts";
import { t } from "../messages/en.ts";
import { type ResultMeasure, resultText, roundsOf, roundsValue, valueProblem } from "../results.ts";
import type {
  clientScanAdd,
  clientScanRemove,
  clientTargetRemove,
  clientTargetSave,
  resultRemove,
  resultSave,
  scanAdd,
  scanRemove,
  scans,
  targetRemove,
  targetSave,
  targets,
  tests,
  workoutResult,
} from "../results-tools.ts";
import { clockOf, outOfReach, secondsIn } from "./own.ts";

export {
  bodyText,
  firstMiddleLatest,
  type NumberSeries,
  RESULT_MEASURE_OPTIONS,
  type ResultMeasure,
  resultText,
  type ScanNumber,
  seriesOfScans,
} from "../results.ts";

type Io<T extends { input: z.ZodType; output: z.ZodType }> = {
  input: z.input<T["input"]>;
  output: z.output<T["output"]>;
};

/** The operations tests, results, body scans and goals call. */
export type ResultsOperations = {
  "x.programs.tests": { kind: "query" } & Io<typeof tests>;
  "x.programs.resultSave": { kind: "mutation" } & Io<typeof resultSave>;
  "x.programs.resultRemove": { kind: "mutation" } & Io<typeof resultRemove>;
  "x.programs.workoutResult": { kind: "query" } & Io<typeof workoutResult>;
  "x.programs.scans": { kind: "query" } & Io<typeof scans>;
  "x.programs.scanAdd": { kind: "mutation" } & Io<typeof scanAdd>;
  "x.programs.clientScanAdd": { kind: "mutation" } & Io<typeof clientScanAdd>;
  "x.programs.scanRemove": { kind: "mutation" } & Io<typeof scanRemove>;
  "x.programs.clientScanRemove": { kind: "mutation" } & Io<typeof clientScanRemove>;
  "x.programs.targets": { kind: "query" } & Io<typeof targets>;
  "x.programs.targetSave": { kind: "mutation" } & Io<typeof targetSave>;
  "x.programs.clientTargetSave": { kind: "mutation" } & Io<typeof clientTargetSave>;
  "x.programs.targetRemove": { kind: "mutation" } & Io<typeof targetRemove>;
  "x.programs.clientTargetRemove": { kind: "mutation" } & Io<typeof clientTargetRemove>;
} & Pick<PhotosOperations, "photo.checkUpload" | "photo.open">;

type Out<K extends keyof ResultsOperations> = ResultsOperations[K]["output"];
type In<K extends keyof ResultsOperations> = ResultsOperations[K]["input"];

export type TestsOut = Out<"x.programs.tests">;
export type TestShown = TestsOut["tests"][number];
export type WorkoutShown = TestsOut["workouts"][number];
export type ResultShown = TestShown["results"][number];
export type WorkoutResultOut = Out<"x.programs.workoutResult">;
export type ScansOut = Out<"x.programs.scans">;
export type ScanShown = ScansOut["scans"][number];
export type GoalShown = Out<"x.programs.targets">["goals"][number];
export type ResultIn = In<"x.programs.resultSave">;
export type ScanIn = In<"x.programs.scanAdd">;
export type GoalIn = In<"x.programs.targetSave">;

export const RESULTS_HOOKS_CALL = {
  useTests: ["x.programs.tests"],
  useSaveResult: ["x.programs.resultSave"],
  useRemoveResult: ["x.programs.resultRemove"],
  useWorkoutResult: ["x.programs.workoutResult"],
  useScans: ["x.programs.scans"],
  useScanWrites: {
    anyOf: [
      ["x.programs.scanAdd", "x.programs.scanRemove"],
      ["x.programs.clientScanAdd", "x.programs.clientScanRemove"],
    ],
  },
  useGoals: ["x.programs.targets"],
  useGoalWrites: {
    anyOf: [
      ["x.programs.targetSave", "x.programs.targetRemove"],
      ["x.programs.clientTargetSave", "x.programs.clientTargetRemove"],
    ],
  },
  useSendScanFile: ["photo.checkUpload"],
  useScanFile: ["photo.open"],
} as const;

export function resultsHooks(
  { useQuery, useMutation }: { useQuery: UseQuery; useMutation: UseMutation },
  api: PackClient<ResultsOperations>,
  holds: (operation: keyof ResultsOperations) => boolean,
) {
  // The same client, as the hooks for members' files take one: by the two operations used here.
  const files = {
    operations: { "photo.checkUpload": {}, "photo.open": {} },
    query: ((name, input) => api.query(name, input)) as typeof api.query,
    mutation: ((name) => api.mutation(name)) as typeof api.mutation,
  };
  const { usePhotos } = createPhotosHooks({ useQuery, useMutation }, files, SAME_SITE);
  return {
    /** The gym's tests with a person's results, and the whole workouts they have a result for. */
    useTests(personId?: string) {
      return useQuery(api.query("x.programs.tests", personId ? { personId } : {}));
    },
    useSaveResult() {
      return useMutation(api.mutation("x.programs.resultSave"));
    },
    /** Takes back a result: the host keeps it in the Trash. */
    useRemoveResult() {
      return useMutation(api.mutation("x.programs.resultRemove"));
    },
    /** Whether a session's workout has one result, the person's on it, and theirs last time. */
    useWorkoutResult(input: In<"x.programs.workoutResult">, enabled = true) {
      return useQuery({ ...api.query("x.programs.workoutResult", input), enabled });
    },
    /** A person's body scans: theirs, or a client's the caller coaches now. */
    useScans(personId?: string) {
      return useQuery(api.query("x.programs.scans", personId ? { personId } : {}));
    },
    /** A body scan added or deleted (for good): the member's own, or a client's (`personId`). */
    useScanWrites(personId?: string) {
      const mine = holds("x.programs.scanAdd");
      const add = useMutation(api.mutation("x.programs.scanAdd"));
      const addTheirs = useMutation(api.mutation("x.programs.clientScanAdd"));
      const remove = useMutation(
        api.mutation(mine ? "x.programs.scanRemove" : "x.programs.clientScanRemove"),
      );
      return {
        add: (scan: ScanIn) =>
          mine
            ? add.mutateAsync(scan)
            : addTheirs.mutateAsync({ ...scan, personId: need(personId) }),
        remove: (scanId: string) => remove.mutateAsync({ scanId }),
        isPending: add.isPending || addTheirs.isPending || remove.isPending,
      };
    },
    /** A person's goals, the newest first, with how far along each is. */
    useGoals(personId?: string) {
      return useQuery(api.query("x.programs.targets", personId ? { personId } : {}));
    },
    /** A goal set, changed or deleted: the member's own, or a client's (`personId`). */
    useGoalWrites(personId?: string) {
      const mine = holds("x.programs.targetSave");
      const save = useMutation(api.mutation("x.programs.targetSave"));
      const saveTheirs = useMutation(api.mutation("x.programs.clientTargetSave"));
      const remove = useMutation(
        api.mutation(mine ? "x.programs.targetRemove" : "x.programs.clientTargetRemove"),
      );
      return {
        save: (goal: GoalIn) =>
          mine
            ? save.mutateAsync(goal)
            : saveTheirs.mutateAsync({ ...goal, personId: need(personId) }),
        remove: (goalId: string) => remove.mutateAsync({ goalId }),
        isPending: save.isPending || saveTheirs.isPending || remove.isPending,
      };
    },
    /**
     * Sends a file to keep with a scan, picked in a browser on the host's own site; answers its id.
     * A phone app has the camera and its session's headers, so it passes its own
     * (`createPhotoUpload`), and opens one with its own `usePhotos`.
     */
    useSendScanFile() {
      return (file: { name: string; type: string; size: number }, personId?: string) =>
        createPhotoUpload(files, SAME_SITE)(
          { body: file, name: file.name, type: file.type, bytes: file.size },
          { use: "private", ...(personId ? { person: personId } : {}) },
        );
    },
    /** The file kept with a scan, on the host's own site, where the person may see it. */
    useScanFile(id: string | null) {
      const shown = usePhotos(id ? [id] : []);
      return {
        photo: id ? shown.data?.get(id) : undefined,
        isPending: Boolean(id) && shown.isPending,
        error: shown.error,
      };
    },
  };
}

/** The host's own site: an address on it needs no more than its path, and the session's cookie. */
const SAME_SITE = { baseUrl: "" };

function need(personId: string | undefined): string {
  if (!personId) throw new Error("A coach's write names the person");
  return personId;
}

// --- A plan's percentages in kilos ------------------------------------------------------------------

type Loads = readonly { percent: number; kg: number }[];

/**
 * A session with each set of a percentage given its kilos too, from the ones the host worked out
 * for the person (`loads`), so it shows and is suggested as a weight. One the coach gave a weight
 * keeps it, and a person with no best to work from keeps the percentage.
 */
export function withKilos<T extends Session | null>(
  plan: T,
  exercises: readonly { id: string; loads?: Loads | undefined }[],
): T {
  const loads = new Map(exercises.flatMap((e) => (e.loads?.length ? [[e.id, e.loads]] : [])));
  if (!plan || !loads.size) return plan;
  const set = (p: Prescription): Prescription => {
    const kilos = loads.get(p.exercise);
    if (!kilos) return p;
    return {
      ...p,
      sets: p.sets.map((s) => {
        if (!("percent" in s) || !s.percent || s.load) return s;
        const kg = kilos.find((k) => k.percent === s.percent)?.kg;
        return kg ? { ...s, load: kg } : s;
      }),
    };
  };
  const item = (i: Item): Item => {
    if (i.kind === "progression") return i;
    if (i.kind === "all") return { ...i, exercises: i.exercises.map(set) };
    return {
      ...i,
      ...(i.exercises ? { exercises: i.exercises.map(set) } : {}),
      levels: i.levels.map((l) =>
        l.mode === "one"
          ? { ...l, exercise: set(l.exercise) }
          : { ...l, exercises: l.exercises.map(set) },
      ),
    };
  };
  return {
    ...plan,
    ...(plan.warmup?.exercises
      ? { warmup: { ...plan.warmup, exercises: plan.warmup.exercises.map(set) } }
      : {}),
    blocks: plan.blocks.map((b) => ({ ...b, items: b.items.map(item) })),
  };
}

// --- A result as it is typed ------------------------------------------------------------------------

/** What is typed: the number (or the clock, "8:42"), and for rounds the reps past the last one. */
export interface ResultTyped {
  main: string;
  reps: string;
}

/** A kept value as the form shows it, to be changed. */
export function typedOf(measure: ResultMeasure, value: number): ResultTyped {
  if (measure === "time") return { main: clockOf(value), reps: "" };
  if (measure === "rounds") {
    const { rounds, reps } = roundsOf(value);
    return { main: String(rounds), reps: reps ? String(reps) : "" };
  }
  return { main: String(value), reps: "" };
}

/** The value typed, as it is kept; or what is wrong with it, in words. Empty is no problem yet. */
export function valueTyped(
  measure: ResultMeasure,
  typed: ResultTyped,
): { value: number | null; problem: string | null } {
  const main = typed.main.trim().replace(",", ".");
  if (!main) return { value: null, problem: null };
  const value =
    measure === "time"
      ? secondsIn(main)
      : measure === "rounds"
        ? roundsTyped(main, typed.reps.trim())
        : Number(main);
  if (value === undefined || Number.isNaN(value)) {
    return {
      value: null,
      problem: t(measure === "time" ? "gym.results.writeTime" : "gym.results.checkNumber"),
    };
  }
  const problem = valueProblem(measure, value);
  return { value: problem ? null : value, problem };
}

function roundsTyped(rounds: string, reps: string): number | undefined {
  const [r, extra] = [Number(rounds), Number(reps || "0")];
  if (![r, extra].every((n) => Number.isInteger(n) && n >= 0 && n <= 999)) return undefined;
  return roundsValue(r, extra);
}

// --- Words and forms the phone and the web share ------------------------------------------------------

/** A day near today, as a row says it: "Mon 1 Feb"; one of another year with its year. */
export const dayWords = (date: string, today: string) =>
  formatDay(date, { weekday: "short", year: date.slice(0, 4) !== today.slice(0, 4) });

/** Why a press did not save: the host's own words, or that it was not reached. */
export function whyNot(error: unknown): string {
  const words = (error as { message?: string } | null)?.message;
  return outOfReach(error) || !words ? t("gym.results.notSaved") : words;
}

/** "43 kg · As written": how a workout was done, and what they wrote about a result. */
export const howDone = (r: ResultShown) =>
  [
    r.weightUsed,
    r.scaling ? t(r.scaling === "written" ? "gym.results.asWritten" : "gym.results.changed") : null,
    r.note,
  ]
    .filter(Boolean)
    .join(" · ");

/** Which of the scans laid side by side this one is. */
export const scanPlace = (i: number, of: number) =>
  t(i === of - 1 ? "gym.results.latest" : i === 0 ? "gym.results.first" : "gym.results.middle");

/** Who added it: "Added by Tess Walker", "Added by you". */
export const addedBy = (scan: Pick<ScanShown, "addedAs" | "addedByName">, mine: boolean) =>
  scan.addedAs === "staff" && scan.addedByName
    ? t("gym.results.addedBy", { name: scan.addedByName })
    : t(mine ? "gym.results.addedByYou" : "gym.results.addedByMember");

/** A lift or a test a goal can be a number in. */
export interface GoalAim {
  id: string;
  kind: "exercise" | "test";
  name: string;
  measure: ResultMeasure;
  /** Their best so far: "92.5 kg". */
  best: string | null;
}

/** What a goal can be a number in: the lifts they have logged, best known, and the tests. */
export function aimsOf(
  exercises: readonly {
    id: string;
    name: string | null;
    counts?: ResultMeasure | undefined;
    best: {
      load: number | null;
      reps: number | null;
      seconds: number | null;
      metres?: number | null | undefined;
    };
  }[],
  tests: readonly {
    id: string;
    name: string;
    measure: ResultMeasure;
    best: { value: number } | null;
  }[],
): GoalAim[] {
  return [
    ...exercises.flatMap((e): GoalAim[] => {
      if (!e.counts || !e.name) return [];
      const best =
        e.counts === "weight"
          ? e.best.load
          : e.counts === "time"
            ? e.best.seconds
            : e.counts === "distance"
              ? (e.best.metres ?? null)
              : e.best.reps;
      return [
        {
          id: e.id,
          kind: "exercise",
          name: e.name,
          measure: e.counts,
          best: best === null ? null : resultText(e.counts, best),
        },
      ];
    }),
    ...tests.map(
      (x): GoalAim => ({
        id: x.id,
        kind: "test",
        name: x.name,
        measure: x.measure,
        best: x.best ? resultText(x.measure, x.best.value) : null,
      }),
    ),
  ];
}

/** What was typed, as numbers: the ones left empty are left out, and what is wrong with the rest. */
export function scanTyped(
  numbers: ScansOut["numbers"],
  typed: Readonly<Record<string, string>>,
): { numbers: { id: string; value: number }[]; wrong: Record<string, string> } {
  const wrong: Record<string, string> = {};
  const read = numbers.flatMap(({ id }) => {
    const words = (typed[id] ?? "").trim().replace(",", ".");
    if (!words) return [];
    const value = Number(words);
    if (Number.isFinite(value) && value >= 0 && value <= 100_000) return [{ id, value }];
    wrong[id] = t("gym.results.checkNumber");
    return [];
  });
  return { numbers: read, wrong };
}
