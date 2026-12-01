// Measures (stage 82, ADR 1020): the figures about a Person a shipped pack offers to a business's
// rules ("days since last visit", "visits in the last N weeks", "membership state"). A measure is
// one of six fixed shapes and never carries SQL: the host owns each shape's query, so it can
// compile any rule, explain any match and bound its cost. What a shape reads is kept by the host
// in the write's own batch (a signal's last time, a counted signal's tally per day, a failed
// payment count, a Person's answer to a question marked a fact), never by pack code.
//
// This module is the contract's part: the declaration's shape and checks. Only a shipped pack may
// declare measures (the install refuses a runtime extension's).
import { z } from "zod";

/** Most measures one pack declares. */
export const MEASURES_MAX = 16;

/**
 * The comparisons each shape offers a rule: a number at least, or under, a value (a window's N
 * chosen in the rule); a rate under a share of the Person's own usual; a state or an answer that
 * is, is not, or is none; and a state measure with `yes` is a yes or no.
 */
export const MEASURE_COMPARISONS = {
  daysSince: ["atLeast", "under"],
  countIn: ["atLeast", "under"],
  usualRate: ["atLeast", "under", "underShare"],
  state: ["is", "isNot", "none", "yes", "no"],
  figure: ["atLeast", "under"],
  answer: ["is", "isNot", "none"],
} as const;
export type MeasureShape = keyof typeof MEASURE_COMPARISONS;
export type MeasureComparison = (typeof MEASURE_COMPARISONS)[MeasureShape][number];

/**
 * The numbers the host keeps that a `figure` measure may name: payments failed in a row and days
 * until a trial ends (the Person's subscriptions, `core_subscription`), days the Person's latest
 * record of `object` has been in its state (the transition history), and uses left on their live
 * records of `object` (an allowance holder).
 */
export const HOST_FIGURES = ["failedInRow", "trialDaysLeft", "daysInState", "usesLeft"] as const;
export type HostFigure = (typeof HOST_FIGURES)[number];

/** What a number counts, for a reason's words ("2 visits"): one and many. */
export interface MeasureUnit {
  one: string;
  other: string;
}

interface MeasureBase {
  /** In the business's words, for the rule editor: "Days since last visit". */
  label: string;
  description?: string;
  /** The comparisons a rule may use; left out, every one the shape offers. */
  comparisons?: readonly MeasureComparison[];
}

/**
 * One measure. A signal is named by its key in this pack's `journeySignals` (`attended`), or as
 * `<pack>.<signal>` for another pack's (`memberships.started`, read only when that pack is on).
 */
export type MeasureSpec = MeasureBase &
  (
    | {
        /** Days since the Person last had any of the signals; never had one, since `baseline`. */
        shape: "daysSince";
        signal: string | readonly string[];
        baseline?: string;
        unit?: MeasureUnit;
      }
    | {
        /** Times a counted signal of this pack happened in the last N days or weeks (the rule's N). */
        shape: "countIn";
        signal: string;
        unit: MeasureUnit;
      }
    | {
        /** The Person's own average a week over the `weeks` (default 8) before a window. */
        shape: "usualRate";
        signal: string;
        unit: MeasureUnit;
        weeks?: number;
      }
    | {
        /**
         * The state of the Person's latest record of `object`, or none. With `yes`: whether they
         * have any record in one of those states, and with `within`, one whose datetime `field`
         * (its own, or `relation.field` through one relation to this pack's object) is in the
         * next N days (the rule's N).
         */
        shape: "state";
        object: string;
        person?: string;
        yes?: readonly string[];
        within?: { field: string };
      }
    | {
        /** A number the host keeps (`HOST_FIGURES`); `object` for the ones about a record. */
        shape: "figure";
        figure: HostFigure;
        object?: string;
        unit: MeasureUnit;
      }
    | {
        /** The Person's latest answer to a choice question a form marks a fact (Forms). */
        shape: "answer";
      }
  );

const NAME = /^[a-z][a-zA-Z0-9]{0,39}$/;
const SIGNAL_REF = /^(?:[a-z][a-z0-9]{1,29}\.)?[a-z][a-zA-Z0-9]{0,39}$/;
const signalRef = z.string().regex(SIGNAL_REF, "a signal of this pack, or <pack>.<signal>");
const unit = z
  .object({ one: z.string().min(1).max(40), other: z.string().min(1).max(40) })
  .strict();
const name = z.string().min(1).max(40);
const base = {
  label: z.string().min(1).max(80),
  description: z.string().max(300).optional(),
  comparisons: z
    .array(z.enum(["atLeast", "under", "underShare", "is", "isNot", "none", "yes", "no"]))
    .min(1)
    .max(8)
    .optional(),
};

export const measureSchema = z.discriminatedUnion("shape", [
  z
    .object({
      ...base,
      shape: z.literal("daysSince"),
      signal: z.union([signalRef, z.array(signalRef).min(1).max(4)]),
      baseline: signalRef.optional(),
      unit: unit.optional(),
    })
    .strict(),
  z.object({ ...base, shape: z.literal("countIn"), signal: signalRef, unit }).strict(),
  z
    .object({
      ...base,
      shape: z.literal("usualRate"),
      signal: signalRef,
      unit,
      weeks: z.number().int().min(4).max(26).optional(),
    })
    .strict(),
  z
    .object({
      ...base,
      shape: z.literal("state"),
      object: name,
      person: name.optional(),
      yes: z.array(z.string().min(1).max(64)).min(1).max(20).optional(),
      within: z
        .object({ field: z.string().min(1).max(81) })
        .strict()
        .optional(),
    })
    .strict(),
  z
    .object({
      ...base,
      shape: z.literal("figure"),
      figure: z.enum(HOST_FIGURES),
      object: name.optional(),
      unit,
    })
    .strict(),
  z.object({ ...base, shape: z.literal("answer") }).strict(),
]);
export type MeasureManifest = z.infer<typeof measureSchema>;

export const measuresManifestSchema = z.record(
  z.string().regex(NAME, "camelCase letters and digits, starting lowercase"),
  measureSchema,
);

interface CheckField {
  type: string;
  to?: string | undefined;
  many?: boolean | undefined;
  options?: readonly unknown[] | undefined;
}
interface CheckObject {
  fields: Record<string, CheckField>;
  states?: { field: string } | undefined;
  customer?: { field: string } | undefined;
  allowance?: object | undefined;
}
interface CheckManifest {
  id: string;
  objects: Record<string, CheckObject>;
  journeySignals?: Record<string, { counted?: boolean | undefined }> | undefined;
  measures?: Record<string, MeasureManifest> | undefined;
}

/** A select field's values. */
function valuesOf(field: CheckField | undefined): Set<string> {
  return new Set(
    (field?.options ?? []).map((o) =>
      typeof o === "string" ? o : String((o as { value?: unknown }).value ?? ""),
    ),
  );
}

/** The contract's issues with a manifest's `measures`. */
export function measureIssues(manifest: CheckManifest): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  const fault = (path: string, message: string) => issues.push({ path, message });
  const measures = Object.entries(manifest.measures ?? {});
  if (measures.length > MEASURES_MAX) fault("measures", `At most ${MEASURES_MAX} measures`);
  const signals = manifest.journeySignals ?? {};
  const own = (ref: string) =>
    ref.includes(".")
      ? ref.startsWith(`${manifest.id}.`)
        ? ref.slice(manifest.id.length + 1)
        : null
      : ref;
  // A signal named: this pack's must be declared; another pack's is read when that pack is on.
  const checkSignal = (path: string, ref: string, counted: boolean) => {
    const key = own(ref);
    if (key === null) {
      if (counted) fault(path, "A count reads this pack's own counted signal");
    } else if (!signals[key]) fault(path, `"${key}" is not a journey signal of this pack`);
    else if (counted && !signals[key]?.counted) fault(path, `"${key}" is not counted`);
  };
  const objectOf = (path: string, local: string): CheckObject | null => {
    const object = manifest.objects[local];
    if (!object) fault(path, `"${local}" is not an object of this pack`);
    return object ?? null;
  };
  const checkPerson = (path: string, object: CheckObject, field: string | undefined) => {
    const person = field ?? object.customer?.field;
    const f = person ? object.fields[person] : undefined;
    if (!f || f.type !== "relation" || f.to !== "person" || f.many) {
      fault(path, "Name the relation field that holds the Person it is about");
    }
  };
  for (const [key, m] of measures) {
    const at = `measures.${key}`;
    const offered: readonly string[] =
      m.shape === "state"
        ? m.yes
          ? ["yes", "no"]
          : ["is", "isNot", "none"]
        : MEASURE_COMPARISONS[m.shape];
    m.comparisons?.forEach((c, i) => {
      if (!offered.includes(c))
        fault(`${at}.comparisons.${i}`, `A ${m.shape} measure cannot use ${c}`);
    });
    switch (m.shape) {
      case "daysSince": {
        if (typeof m.signal === "string") checkSignal(`${at}.signal`, m.signal, false);
        else {
          for (const [i, ref] of m.signal.entries()) checkSignal(`${at}.signal.${i}`, ref, false);
        }
        if (m.baseline) checkSignal(`${at}.baseline`, m.baseline, false);
        break;
      }
      case "countIn":
      case "usualRate":
        checkSignal(`${at}.signal`, m.signal, true);
        break;
      case "state": {
        const object = objectOf(`${at}.object`, m.object);
        if (!object) break;
        checkPerson(`${at}.person`, object, m.person);
        const states = object.states ? valuesOf(object.fields[object.states.field]) : null;
        if (!states?.size) {
          fault(`${at}.object`, `${m.object} declares no states`);
          break;
        }
        m.yes?.forEach((value, i) => {
          if (!states.has(value))
            fault(`${at}.yes.${i}`, `"${value}" is not a state of ${m.object}`);
        });
        if (m.within) {
          if (!m.yes) fault(`${at}.within`, "within needs yes: the states it asks about");
          const [first, second] = m.within.field.split(".");
          let field: CheckField | undefined = object.fields[first ?? ""];
          if (second !== undefined) {
            const to = field?.type === "relation" && !field.many ? field.to : undefined;
            const target = to?.startsWith(`${manifest.id}.`)
              ? to.slice(manifest.id.length + 1)
              : to;
            field = target ? manifest.objects[target]?.fields[second] : undefined;
          }
          if (field?.type !== "datetime" && field?.type !== "date") {
            fault(
              `${at}.within.field`,
              "A date or datetime of the object, or through one relation",
            );
          }
        }
        break;
      }
      case "figure": {
        const about = m.figure === "daysInState" || m.figure === "usesLeft";
        if (!about) {
          if (m.object) fault(`${at}.object`, `${m.figure} is about the Person's subscriptions`);
          break;
        }
        if (!m.object) {
          fault(`${at}.object`, `${m.figure} names the object it reads`);
          break;
        }
        const object = objectOf(`${at}.object`, m.object);
        if (!object) break;
        if (m.figure === "daysInState") {
          if (!object.states) fault(`${at}.object`, `${m.object} declares no states`);
          else checkPerson(`${at}.object`, object, undefined);
        } else if (!(object.allowance && "holds" in object.allowance)) {
          fault(`${at}.object`, `${m.object} holds no uses (allowance.holds)`);
        }
        break;
      }
      case "answer":
        break;
    }
  }
  return issues;
}
