// An online program's start, as the Online screen words it (stage 101): the same sentence to the
// coach ("2 weeks after they join the gym") and to a member ("2 weeks after you join the gym").
import { formatDay, plural } from "@composable-os/client";
import { t } from "../messages/en.ts";
import { type StartRule, startRuleOf } from "../online.ts";

/** `2 weeks after they join the gym`. `to` is who reads it: the coach of the people, or a member. */
export function ruleWords(
  rule: StartRule,
  programName: (id: string) => string,
  to: "they" | "you" = "they",
): string {
  const r = startRuleOf(rule);
  const date =
    r.from === "gym"
      ? t(`gym.programs.online.rule.gym.${to}`)
      : r.from === "got"
        ? t(`gym.programs.online.rule.got.${to}`)
        : r.from === "finish"
          ? t(`gym.programs.online.rule.finish.${to}`, { name: programName(r.program ?? "") })
          : t(`gym.programs.online.rule.own.${to}`, { name: (r.own ?? "").toLowerCase() });
  return t("gym.programs.online.rule.line", {
    count: plural(r.n, r.unit === "days" ? "day" : "week"),
    side: t(`gym.programs.online.rule.${r.side}`),
    date,
  });
}

/** When people start, in a few words: the list's Starts column. */
export function startsWords(
  program: { starts: "join" | "date" | "rule"; startsOn: string | null; rule: StartRule | null },
  programName: (id: string) => string,
): string {
  if (program.starts === "date" && program.startsOn)
    return t("gym.programs.online.startsOnDate", { date: formatDay(program.startsOn) });
  if (program.starts === "rule" && program.rule) {
    const words = ruleWords(program.rule, programName);
    return words.charAt(0).toUpperCase() + words.slice(1);
  }
  return t("gym.programs.online.starts.join");
}

/** What a member reads about a program of theirs that has not started. */
export interface StartNote {
  assignmentId: string;
  /** The sentence: "Add your competition date to start Peak". */
  words: string;
  /** A date of their own to set: its name as kept (`Competition`) and the field's label. */
  ask?: { name: string; label: string; kept: string | null };
}

/** The notes for a member's Training screen, the ones that ask for a date first. */
export function startNotes(mine: {
  today: string;
  waiting: readonly {
    assignmentId: string;
    title: string;
    on: "own" | "finish" | "gym" | null;
    name: string | null;
    kept: string | null;
  }[];
  later: readonly { assignmentId: string; title: string; startDate: string }[];
}): StartNote[] {
  const notes: StartNote[] = [];
  for (const w of mine.waiting) {
    if (w.on === "own" && w.name) {
      const name = w.name.toLowerCase();
      notes.push({
        assignmentId: w.assignmentId,
        words:
          w.kept && w.kept < mine.today
            ? t("gym.programs.starts.datePassed", {
                name,
                date: formatDay(w.kept),
                title: w.title,
              })
            : t("gym.programs.starts.addDate", { name, title: w.title }),
        ask: {
          name: w.name,
          label: t("gym.programs.starts.dateLabel", { name: w.name }),
          kept: w.kept,
        },
      });
    } else if (w.on === "finish" && w.name) {
      notes.push({
        assignmentId: w.assignmentId,
        words: t("gym.programs.starts.afterFinish", { title: w.title, name: w.name }),
      });
    }
  }
  for (const l of mine.later) {
    notes.push({
      assignmentId: l.assignmentId,
      words: t("gym.programs.starts.onDay", { title: l.title, date: formatDay(l.startDate) }),
    });
  }
  return notes;
}

/**
 * "Session 3", for the line under a session's own name: a named session keeps its number, since
 * an online program and one with no set days are done in order. Null for a session with no name
 * of its own (it already reads "Session 3") and for a class's session.
 */
export function sessionNumberLine(session: {
  name: string | null;
  number?: number | null | undefined;
  weekly?: boolean | undefined;
}): string | null {
  const n = session.number;
  if (!session.name || n === null || n === undefined || session.weekly) return null;
  return session.name === `Session ${n}` ? null : t("gym.programs.sessionNumber", { n });
}
