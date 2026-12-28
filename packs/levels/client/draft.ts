// What the set-up screen holds while levels are being written, before they are saved: every number
// as it is typed. `inputOf` turns it into what the host is asked to save, or says what to put right.
import { t } from "../messages/en.ts";
import type { Template } from "../templates.ts";
import type { OneSet, SaveInput } from "./index.ts";

export interface SkillForm {
  /** Its place on the screen, before it has an id. */
  key: string;
  id?: string | undefined;
  name: string;
  video: string;
  /** Months. Null: never. */
  runsOutAfter: number | null;
  autoClasses: string;
  autoTypes: string[];
  /** Where people get it, as `class:<id>` or `oneToOne:<id>`. Empty: they ask. */
  from: string;
  /** With a one to one in `from`: done by itself once they came to it. */
  afterOneToOne: boolean;
}

export interface LevelForm {
  key: string;
  id?: string | undefined;
  name: string;
  color: string;
  stripes: number;
  movedBy: "coach" | "grading" | "itself";
  classes: string;
  classTypes: string[];
  time: string;
  timeUnit: "weeks" | "months";
  skills: SkillForm[];
}

export interface SetForm {
  id?: string | undefined;
  name: string;
  kind: "levels" | "skill";
  style: "belt" | "mark";
  parentsSee: boolean;
  inviteWhen: "staff" | "itself";
  certificate: boolean;
  classTypes: string[];
  levels: LevelForm[];
  skill: SkillForm;
  removedLevels: string[];
  removedSkills: string[];
}

/** What is wrong with a draft: the level and skill it is on (by key), and what to do. */
export interface Problem {
  level?: string | undefined;
  skill?: string | undefined;
  field: "name" | "levelName" | "classes" | "time" | "video" | "auto";
  message: string;
}

/** Tells two new rows apart on the screen, and is never saved. */
const newKey = () => `new-${Math.random().toString(36).slice(2)}`;

export const newSkill = (name = ""): SkillForm => ({
  key: newKey(),
  name,
  video: "",
  runsOutAfter: null,
  autoClasses: "",
  autoTypes: [],
  from: "",
  afterOneToOne: false,
});

export const newLevel = (name: string, color: string): LevelForm => ({
  key: newKey(),
  name,
  color,
  stripes: 0,
  movedBy: "coach",
  classes: "",
  classTypes: [],
  time: "",
  timeUnit: "months",
  skills: [],
});

/** A new one, filled in from what it starts from. */
export const formFrom = (template: Template): SetForm => ({
  name: "",
  kind: template.kind,
  style: template.style,
  parentsSee: true,
  inviteWhen: "staff",
  certificate: false,
  classTypes: [],
  levels: template.levels.map((level) => newLevel(level.name, level.color)),
  skill: newSkill(),
  removedLevels: [],
  removedSkills: [],
});

const skillOf = (skill: NonNullable<OneSet["skill"]>): SkillForm => ({
  key: skill.id,
  id: skill.id,
  name: skill.name,
  video: skill.video ?? "",
  runsOutAfter: skill.runsOutAfter,
  autoClasses: skill.auto ? String(skill.auto.classes) : "",
  autoTypes: [...(skill.auto?.classTypes ?? [])],
  from: skill.from ? `${skill.from.kind}:${skill.from.id}` : "",
  afterOneToOne: skill.afterOneToOne === true,
});

/** One already there, to change. */
export const formOf = (set: OneSet): SetForm => ({
  id: set.id,
  name: set.name,
  kind: set.kind,
  style: set.style,
  parentsSee: set.parentsSee,
  inviteWhen: set.inviteWhen,
  certificate: set.certificate,
  classTypes: [...set.classTypes],
  levels: set.levels.map((level) => ({
    key: level.id,
    id: level.id,
    name: level.name,
    color: level.color,
    stripes: level.stripes,
    movedBy: level.movedBy,
    classes: level.classesNeeded ? String(level.classesNeeded) : "",
    classTypes: [...level.classTypes],
    time: level.time ? String(level.time.count) : "",
    timeUnit: level.time?.unit ?? "months",
    skills: level.skills.map(skillOf),
  })),
  skill: set.skill ? skillOf(set.skill) : newSkill(),
  removedLevels: [],
  removedSkills: [],
});

/** A typed count: null when nothing is typed, "wrong" when it is not a whole number in range. */
function count(typed: string, most: number): number | null | "wrong" {
  const words = typed.trim();
  if (!words || words === "0") return null;
  const n = Number(words);
  return /^\d+$/.test(words) && n >= 1 && n <= most ? n : "wrong";
}
const wholeNumber = (most: number) => t("levels.wholeNumber", { least: 1, most });

const webAddress = (typed: string) => {
  try {
    return ["https:", "http:"].includes(new URL(typed).protocol);
  } catch {
    return false;
  }
};

/** What still needs a level or skill that was to be removed, by name. */
export function neededWords({ name, by }: { name: string; by: readonly string[] }): string {
  const [first = "", other = ""] = by;
  if (by.length < 2) return t("levels.needed", { by: first, name });
  if (by.length === 2) return t("levels.neededTwo", { by: first, other, name });
  return t("levels.neededMany", { by: first, n: by.length - 1, name });
}

/** What the choice of where people get a skill stands for. */
function fromOf(choice: string): { kind: "class" | "oneToOne"; id: string } | null {
  const [kind, id] = choice.split(":");
  return id && (kind === "class" || kind === "oneToOne") ? { kind, id } : null;
}

/** What to ask the host to save, or the first thing to put right. */
export function inputOf(form: SetForm): { input: SaveInput } | { problem: Problem } {
  let problem: Problem | null = null;
  const wrong = (one: Problem) => {
    problem ??= one;
  };
  const name = form.name.trim();
  if (!name) wrong({ field: "name", message: t("levels.nameMissing") });

  const skillInput = (skill: SkillForm, level?: string) => {
    const at = { level, skill: skill.key };
    const auto = count(skill.autoClasses, 500);
    const video = skill.video.trim();
    if (auto === "wrong") wrong({ ...at, field: "auto", message: wholeNumber(500) });
    if (video && !webAddress(video)) {
      wrong({ ...at, field: "video", message: t("levels.videoWrong") });
    }
    return {
      ...(skill.id ? { id: skill.id } : {}),
      // A single skill is called what its entry in the list is called.
      name: level === undefined ? name || " " : skill.name.trim(),
      video: video || null,
      runsOutAfter: skill.runsOutAfter,
      auto: typeof auto === "number" ? { classes: auto, classTypes: skill.autoTypes } : null,
      from: fromOf(skill.from),
      afterOneToOne: skill.afterOneToOne,
    };
  };

  const levels =
    form.kind === "skill"
      ? []
      : form.levels.map((level, at) => {
          if (!level.name.trim()) {
            wrong({ level: level.key, field: "levelName", message: t("levels.nameMissing") });
          }
          // Nobody is at a level before the first, so it has no classes or time to ask for.
          const classes = at === 0 ? null : count(level.classes, 1000);
          const time = at === 0 ? null : count(level.time, 120);
          if (classes === "wrong") {
            wrong({ level: level.key, field: "classes", message: wholeNumber(1000) });
          }
          if (time === "wrong") {
            wrong({ level: level.key, field: "time", message: wholeNumber(120) });
          }
          return {
            ...(level.id ? { id: level.id } : {}),
            name: level.name.trim(),
            color: level.color,
            stripes: level.stripes,
            movedBy: level.movedBy,
            classesNeeded: classes === "wrong" ? null : classes,
            classTypes: level.classTypes,
            time: typeof time === "number" ? { count: time, unit: level.timeUnit } : null,
            skills: level.skills.map((skill) => skillInput(skill, level.key)),
          };
        });
  const skill = form.kind === "skill" ? skillInput(form.skill) : null;
  if (problem) return { problem };
  return {
    input: {
      ...(form.id ? { id: form.id } : {}),
      name,
      kind: form.kind,
      style: form.style,
      parentsSee: form.parentsSee,
      ...(form.kind === "skill"
        ? {}
        : { inviteWhen: form.inviteWhen, certificate: form.certificate }),
      classTypes: form.classTypes,
      levels,
      skill,
      remove: { levels: form.removedLevels, skills: form.removedSkills },
    },
  };
}
