// Training types and body areas (stage 93 step 1, ADR 1270): fixed lists in the pack, never
// editable options, so the charts compare across programs and gyms by the same ten keys. Each
// type carries behaviour, read from this one table by the bank's editor (a new exercise's
// measure), the builder (a new set's rest) and, later, the charts (where a type is drawn). The
// labels are words (U32), the same in the pack's message file (a test holds the two equal): a
// product may rename one, never add or remove one, and a renamed label changes no key. They are
// written here too because the manifest's options need them and the host bundles only the pack's
// top-level files.

/** The ten training types, in the order every list shows them. */
export const TRAINING_TYPES = [
  "strength",
  "power",
  "muscle",
  "muscularEndurance",
  "conditioning",
  "aerobicEndurance",
  "skill",
  "mobility",
  "stability",
  "recovery",
] as const;
export type TrainingType = (typeof TRAINING_TYPES)[number];

/** The five body areas: what a set works, split evenly across an exercise's one or two. */
export const BODY_AREAS = ["push", "pull", "legs", "core", "fullBody"] as const;
export type BodyArea = (typeof BODY_AREAS)[number];

/** How a set of an exercise is measured (the exercise's `measure`). */
export type Measure = "weight_reps" | "reps" | "time" | "hold";

/** What a type does: its defaults for a new exercise, assessment and set, and where it charts. */
export interface TypeBehaviour {
  /** What a new exercise of this type is measured by. */
  measure: Measure;
  /** What an assessment of it records (step 3); null: it is not assessed. */
  assessment: "weight" | "reps" | "time" | "level" | null;
  /** Lower is better for its assessment (a time to finish). */
  lowerIsBetter: boolean;
  /** The rest the builder suggests for a new set, in seconds. */
  rest: number;
  /** Drawn on a program's radar (Recovery is counted in totals, never on a radar). */
  radar: boolean;
  /** Part of the load chart's intensity line. */
  intensity: boolean;
}

/** The behaviour table (stage 93, "Training types and body areas"). */
export const TYPE_BEHAVIOUR: Readonly<Record<TrainingType, TypeBehaviour>> = {
  strength: {
    measure: "weight_reps",
    assessment: "weight",
    lowerIsBetter: false,
    rest: 180,
    radar: true,
    intensity: true,
  },
  power: {
    measure: "weight_reps",
    assessment: "weight",
    lowerIsBetter: false,
    rest: 180,
    radar: true,
    intensity: true,
  },
  muscle: {
    measure: "weight_reps",
    assessment: "reps",
    lowerIsBetter: false,
    rest: 90,
    radar: true,
    intensity: true,
  },
  muscularEndurance: {
    measure: "reps",
    assessment: "reps",
    lowerIsBetter: false,
    rest: 60,
    radar: true,
    intensity: false,
  },
  conditioning: {
    measure: "time",
    assessment: "time",
    lowerIsBetter: true,
    rest: 60,
    radar: true,
    intensity: false,
  },
  aerobicEndurance: {
    measure: "time",
    assessment: "time",
    lowerIsBetter: true,
    rest: 0,
    radar: true,
    intensity: false,
  },
  skill: {
    measure: "hold",
    assessment: "level",
    lowerIsBetter: false,
    rest: 120,
    radar: true,
    intensity: false,
  },
  mobility: {
    measure: "hold",
    assessment: "time",
    lowerIsBetter: false,
    rest: 30,
    radar: true,
    intensity: false,
  },
  stability: {
    measure: "hold",
    assessment: "time",
    lowerIsBetter: false,
    rest: 60,
    radar: true,
    intensity: false,
  },
  recovery: {
    measure: "reps",
    assessment: null,
    lowerIsBetter: false,
    rest: 30,
    radar: false,
    intensity: false,
  },
};

/** The types' and areas' words, by their message keys (`gym.programs.type.<key>`). */
export const TRAINING_WORDS: Readonly<Record<string, string>> = {
  "gym.programs.type.strength": "Strength",
  "gym.programs.type.power": "Power",
  "gym.programs.type.muscle": "Muscle",
  "gym.programs.type.muscularEndurance": "Muscular endurance",
  "gym.programs.type.conditioning": "Conditioning",
  "gym.programs.type.aerobicEndurance": "Aerobic endurance",
  "gym.programs.type.skill": "Skill",
  "gym.programs.type.mobility": "Mobility",
  "gym.programs.type.stability": "Stability and balance",
  "gym.programs.type.recovery": "Recovery and prehab",
  "gym.programs.area.push": "Push",
  "gym.programs.area.pull": "Pull",
  "gym.programs.area.legs": "Legs",
  "gym.programs.area.core": "Core",
  "gym.programs.area.fullBody": "Full body",
};

/** Is it one of the ten keys? */
export function isTrainingType(value: unknown): value is TrainingType {
  return typeof value === "string" && (TRAINING_TYPES as readonly string[]).includes(value);
}

/** Is it one of the five body areas? */
export function isBodyArea(value: unknown): value is BodyArea {
  return typeof value === "string" && (BODY_AREAS as readonly string[]).includes(value);
}

/** A type's label in the given words (the pack's, or a product's renaming of them). */
export function typeLabel(
  type: TrainingType,
  words: Readonly<Record<string, string>> = TRAINING_WORDS,
): string {
  return words[`gym.programs.type.${type}`] ?? type;
}

/** A body area's label in the given words. */
export function areaLabel(
  area: BodyArea,
  words: Readonly<Record<string, string>> = TRAINING_WORDS,
): string {
  return words[`gym.programs.area.${area}`] ?? area;
}

/** The types as select options, keys fixed and labels from the words. */
export function typeOptions(
  words: Readonly<Record<string, string>> = TRAINING_WORDS,
): { value: TrainingType; label: string }[] {
  return TRAINING_TYPES.map((value) => ({ value, label: typeLabel(value, words) }));
}

/** The body areas as select options. */
export function areaOptions(
  words: Readonly<Record<string, string>> = TRAINING_WORDS,
): { value: BodyArea; label: string }[] {
  return BODY_AREAS.map((value) => ({ value, label: areaLabel(value, words) }));
}

/**
 * The type the old `theme` suggests, where it maps (stage 93): strength, mobility, skill and
 * conditioning to themselves, handstands to skill. A coach confirms each; nothing is set silently.
 */
export function suggestedType(theme: unknown): TrainingType | null {
  if (theme === "handstands") return "skill";
  if (theme === "strength" || theme === "mobility" || theme === "skill") return theme;
  if (theme === "conditioning") return "conditioning";
  return null;
}

/** The rest the builder suggests for a new set of an exercise of this type (90 s with none). */
export function defaultRest(type: unknown): number {
  return isTrainingType(type) ? TYPE_BEHAVIOUR[type].rest : 90;
}

/** What a new exercise of this type is measured by (reps with none). */
export function defaultMeasure(type: unknown): Measure {
  return isTrainingType(type) ? TYPE_BEHAVIOUR[type].measure : "reps";
}
