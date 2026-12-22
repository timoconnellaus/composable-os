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
