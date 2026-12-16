// What a class runs and what comes next (the click-through): its programs one after another, each
// for its own weeks, with any gap between them; and every class's plan across the weeks.
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { cn } from "@composable-os/ui/lib/utils";
import { PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { hexOf, inkOn } from "./looks.ts";
import {
  addDays,
  DAYS,
  dateLine,
  daysOf,
  endOf,
  type Gym,
  LONG,
  lengthLine,
  lookOf,
  mondayOf,
  moveStart,
  NEW,
  nextStart,
  type Program,
  type Run,
  sessionOn,
  TODAY,
  takeOut,
} from "./model.ts";

const Gap = ({ from, to }: { from: string; to?: string }) => (
  <li className="px-3 py-2 text-sm font-medium text-destructive">
    No program {to ? `${dateLine(from)} to ${dateLine(addDays(to, -1))}` : `from ${dateLine(from)}`}
  </li>
);

/** A class's programs in order, and adding the next. */
export function PlanFields({
  plan,
  programs,
  days,
  from,
  onPlan,
}: {
  plan: Run[];
  programs: Program[];
  /** The weekdays the class is on, for a program with several sessions a week. */
  days: number[];
  /** Where the first program starts. */
  from: string;
  onPlan: (plan: Run[], programs: Program[]) => void;
}) {
  const [making, setMaking] = useState(false);
  const [name, setName] = useState("");
  const [weeks, setWeeks] = useState("8");
  const find = (id: string) => programs.find((p) => p.id === id);
  const shown = plan
    .map((run, i) => ({ run, i, end: endOf(programs, plan, i) }))
    .filter((r) => !r.end || r.end > TODAY);
  const last = shown.at(-1);
  const add = (p: Program, all: Program[]) =>
    onPlan([...plan, { program: p.id, from: nextStart(programs, plan, from) }], all);
  return (
    <Field className="grid gap-1.5">
      <FieldLabel htmlFor="next-program">Programs</FieldLabel>
      <div className="flex flex-col rounded-md border">
        {shown.length ? (
          <ol className="flex flex-col divide-y">
            {shown.map(({ run, i, end }, k) => {
              const p = find(run.program);
              if (!p) return null;
              const before = shown[k - 1]?.end;
              const on = run.from <= TODAY;
              const several = p.sessions.length > 1;
              return [
                before && before < run.from ? (
                  <Gap key={`gap-${run.from}`} from={before} to={run.from} />
                ) : null,
                <li key={`${run.program}-${run.from}`} className="flex flex-col gap-2 px-3 py-2.5">
                  <div className="flex items-start gap-2">
                    <div className="flex min-w-0 flex-1 flex-col text-sm">
                      <span className="font-medium">{p.name}</span>
                      <span className="text-muted-foreground">
                        {on ? "Now, " : ""}
                        {end
                          ? `${dateLine(run.from)} to ${dateLine(addDays(end, -1))}`
                          : `from ${dateLine(run.from)}`}
                        {" · "}
                        {p.weeks && end && addDays(run.from, 7 * p.weeks) > end
                          ? `stops before its ${p.weeks} weeks are done`
                          : lengthLine(p)}
                      </span>
                    </div>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 shrink-0 text-muted-foreground"
                      aria-label={`Take out ${p.name}`}
                      onClick={() => onPlan(takeOut(programs, plan, i), programs)}
                    >
                      <XIcon />
                    </Button>
                  </div>
                  {on ? null : (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      Starts
                      <Input
                        type="date"
                        step={7}
                        className="h-8 w-40"
                        aria-label={`${p.name} starts`}
                        value={run.from}
                        onChange={(e) =>
                          e.target.value && onPlan(moveStart(plan, i, e.target.value), programs)
                        }
                      />
                    </div>
                  )}
                  {several ? (
                    <div className="grid grid-cols-2 gap-2">
                      {days.map((d) => (
                        <div key={d} className="flex items-center gap-2 text-sm">
                          <span className="w-8 shrink-0 text-muted-foreground">{DAYS[d]}</span>
                          <Select
                            value={String(sessionOn(p, run, days, d))}
                            onValueChange={(v) =>
                              onPlan(
                                plan.map((r, x) =>
                                  x === i
                                    ? { ...r, sessions: { ...r.sessions, [d]: Number(v) } }
                                    : r,
                                ),
                                programs,
                              )
                            }
                          >
                            <SelectTrigger
                              className="h-8 min-w-0 flex-1"
                              aria-label={`${LONG[d]}'s session`}
                            >
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {p.sessions
                                .map((s, n) => ({ n: String(n), s: s || `Session ${n + 1}` }))
                                .map((o) => (
                                  <SelectItem key={o.n} value={o.n}>
                                    {o.s}
                                  </SelectItem>
                                ))}
                            </SelectContent>
                          </Select>
                        </div>
                      ))}
                    </div>
                  ) : null}
                  {several && p.sessions.length > days.length ? (
                    <span className="text-sm font-medium text-destructive">
                      {p.sessions.length} sessions a week, and the class is on{" "}
                      {days.length === 1 ? "1 day" : `${days.length} days`}
                    </span>
                  ) : null}
                </li>,
              ];
            })}
            {last?.end ? <Gap from={last.end} /> : null}
          </ol>
        ) : null}
        <div className={cn("flex flex-col gap-2 p-3", shown.length && "border-t")}>
          <Select
            value={making ? NEW : ""}
            onValueChange={(v) => {
              if (v === NEW) {
                setMaking(true);
                return;
              }
              const p = find(v);
              if (p) add(p, programs);
              setMaking(false);
            }}
          >
            <SelectTrigger id="next-program" className="h-9 w-full">
              <SelectValue placeholder={plan.length ? "Add the next program" : "Add a program"} />
            </SelectTrigger>
            <SelectContent>
              {programs.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name} · {lengthLine(p)}
                </SelectItem>
              ))}
              <SelectSeparator />
              <SelectItem value={NEW}>New program</SelectItem>
            </SelectContent>
          </Select>
          {making ? (
            <div className="flex items-end gap-2">
              <Input
                className="h-9 min-w-0 flex-1"
                aria-label="Name of the new program"
                placeholder="Program name"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <div className="flex items-center gap-2 text-sm">
                <Input
                  className="h-9 w-16"
                  type="number"
                  min={1}
                  aria-label="Weeks"
                  value={weeks}
                  onChange={(e) => setWeeks(e.target.value)}
                />
                weeks
              </div>
              <Button
                className="h-9"
                variant="outline"
                disabled={!name.trim() || !(Number(weeks) > 0)}
                onClick={() => {
                  const p: Program = {
                    id: `new-${programs.length}`,
                    name: name.trim(),
                    weeks: Number(weeks),
                    sessions: [""],
                  };
                  add(p, [...programs, p]);
                  setMaking(false);
                  setName("");
                }}
              >
                Add
              </Button>
            </div>
          ) : null}
        </div>
      </div>
    </Field>
  );
}

/** Every class's programs across the weeks: what is on, what is next, and where there is none. */
export function PlanView({
  gym,
  from,
  weeks,
  onOpen,
}: {
  gym: Gym;
  from: string;
  weeks: number;
  onOpen: (cls: string) => void;
}) {
  const monday = mondayOf(from);
  const until = addDays(monday, 7 * weeks);
  const at = (date: string) => {
    const days = (Date.parse(date) - Date.parse(monday)) / 86_400_000;
    return Math.min(100, Math.max(0, (days / (7 * weeks)) * 100));
  };
  const heads = Array.from({ length: Math.ceil(weeks / 4) }, (_, i) => addDays(monday, i * 28));
  return (
    <div className="flex flex-col">
      <div className="grid grid-cols-[11rem_minmax(0,1fr)] max-md:grid-cols-1">
        <span className="border-b max-md:hidden" />
        <div
          className="grid border-b"
          style={{ gridTemplateColumns: `repeat(${heads.length}, minmax(0, 1fr))` }}
        >
          {heads.map((d) => (
            <span key={d} className="border-l px-2 py-2 text-sm font-medium">
              {dateLine(d)}
            </span>
          ))}
        </div>
      </div>
      {gym.classes.map((c) => {
        const look = lookOf(gym, c.name);
        const hex = hexOf(look);
        const bars = c.plan
          .map((r, i) => ({ r, end: endOf(gym.programs, c.plan, i) }))
          .filter((b) => b.r.from < until && (!b.end || b.end > monday));
        const ends = c.plan.map((_, i) => endOf(gym.programs, c.plan, i));
        const gaps = ends
          .map((end, i) => ({ from: end, to: c.plan[i + 1]?.from ?? until }))
          .filter((g): g is { from: string; to: string } =>
            Boolean(g.from && g.from < g.to && g.to > monday && g.from < until),
          );
        return (
          <div
            key={c.name}
            className="grid grid-cols-[11rem_minmax(0,1fr)] border-b max-md:grid-cols-1 max-md:pt-2"
          >
            <button
              type="button"
              className="flex min-w-0 cursor-pointer flex-col justify-center py-2 pr-3 text-left text-sm hover:underline max-md:py-0"
              onClick={() => onOpen(c.name)}
            >
              <span className="truncate font-medium">{c.name}</span>
              <span className="truncate text-muted-foreground">
                {daysOf(gym, c.name)
                  .map((d) => DAYS[d])
                  .join(", ")}
              </span>
            </button>
            <div
              className="relative h-14"
              style={{
                backgroundImage: "linear-gradient(to right, var(--border) 1px, transparent 1px)",
                backgroundSize: `${100 / heads.length}% 100%`,
              }}
            >
              {bars.map(({ r, end }) => {
                const p = gym.programs.find((x) => x.id === r.program);
                const left = at(r.from);
                return (
                  <button
                    key={r.from}
                    type="button"
                    title={`${p?.name}, ${dateLine(r.from)}${end ? ` to ${dateLine(addDays(end, -1))}` : ", no end date"}`}
                    className="absolute top-2 flex h-10 cursor-pointer flex-col justify-center overflow-hidden rounded-sm px-2 text-left text-xs leading-tight outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    style={{
                      left: `calc(${left}% + 2px)`,
                      width: `calc(${(end ? at(end) : 100) - left}% - 4px)`,
                      backgroundColor: hex,
                      color: inkOn(hex),
                    }}
                    onClick={() => onOpen(c.name)}
                  >
                    <span className="w-full truncate font-semibold">{p?.name}</span>
                    <span className="w-full truncate">{p ? lengthLine(p) : ""}</span>
                  </button>
                );
              })}
              {gaps.map((g) => (
                <button
                  key={g.from}
                  type="button"
                  aria-label={`Plan ${c.name} from ${dateLine(g.from)}`}
                  className="absolute top-2 flex h-10 cursor-pointer items-center gap-1 overflow-hidden rounded-sm border border-dashed border-destructive px-2 text-xs font-medium text-destructive outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                  style={{
                    left: `calc(${at(g.from)}% + 2px)`,
                    width: `calc(${at(g.to) - at(g.from)}% - 4px)`,
                  }}
                  onClick={() => onOpen(c.name)}
                >
                  <PlusIcon className="size-3.5 shrink-0" />
                  <span className="truncate">No program</span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
