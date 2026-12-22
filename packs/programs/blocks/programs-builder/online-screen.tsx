// The gym's online programs (stage 101, ADR 1360): each one's length, when people start, how it is
// offered and how many people are on it, in a list; and a program's panel beside it: how it is
// offered, when each person starts (their first day, one date, or so long before or after a date
// of theirs), its people week by week, and the program they go on to. The program itself opens
// in the builder a class's does (online-builder.tsx is its edge).
//
// A List (docs/screen-standards.md) whose rows open a panel beside the page. When a person starts
// is the host's (`x.programs.assign` reads the program's setting); this only sets it.

import { formatDay, plural } from "@composable-os/client";
import {
  type ProgramsHooks,
  ruleWords,
  type StartRule,
  startRuleOf,
  startsWords,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { PlusIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Alert, AlertDescription } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { Pressable } from "../ui-pressable/pressable.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { DockPanel, SideDock } from "../ui-side-dock/side-dock.tsx";
import { Switch } from "../ui-switch/switch.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui-table/table.tsx";
import { type BuilderHooks, ProgramEditor } from "./program-editor.tsx";
import { SalesEditor } from "./sales-editor.tsx";

export type OnlineHooks = BuilderHooks &
  Pick<
    ProgramsHooks,
    | "useCoursesOffering"
    | "useCreateProgram"
    | "useKeyDateSet"
    | "useLibraryPictures"
    | "useOnlineProgram"
    | "useOnlinePrograms"
    | "useOnlineSettings"
    | "useOnlineStartWaiting"
    | "useReviewShown"
    | "useSalesPage"
    | "useSaveSalesPage"
  >;

type OnlineList = NonNullable<ReturnType<ProgramsHooks["useOnlinePrograms"]>["data"]>;
type Online = OnlineList["programs"][number];

const NONE = "none";
const lengthLine = (p: Online) =>
  p.sessionsPerWeek
    ? t("gym.programs.online.lengthLine", { weeks: plural(p.weeks, "week"), n: p.sessionsPerWeek })
    : plural(p.weeks, "week");

export function OnlineScreen({ programs }: { programs: OnlineHooks }) {
  const list = programs.useOnlinePrograms();
  const offering = programs.useCoursesOffering();
  const [open, setOpen] = useState<string | null>(null);
  const [writing, setWriting] = useState<string | null>(null);
  const [selling, setSelling] = useState<string | null>(null);
  const [making, setMaking] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  // What was just set, shown at once: a read begun before the change may still answer after it.
  const [edits, setEdits] = useState<Record<string, Partial<Online>>>({});
  const detail = programs.useOnlineProgram(open);
  const settings = programs.useOnlineSettings();
  const startWaiting = programs.useOnlineStartWaiting();
  const keyDate = programs.useKeyDateSet();
  // Whoever was waiting for a date and has it now starts when the screen is opened.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the screen opens
  useEffect(() => {
    void startWaiting
      .mutateAsync({})
      .then((out) => (out.started.length ? list.refetch?.() : undefined))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!said) return undefined;
    const done = setTimeout(() => setSaid(null), 8000);
    return () => clearTimeout(done);
  }, [said]);

  if (selling) {
    return (
      <SalesEditor
        key={selling}
        programs={programs}
        programId={selling}
        onDone={() => {
          setSelling(null);
          void offering.refetch?.();
        }}
      />
    );
  }
  if (writing) {
    return (
      <ProgramEditor
        key={writing}
        programs={programs}
        programId={writing}
        back={t("gym.programs.online")}
        onBack={() => {
          setWriting(null);
          void list.refetch?.();
          void detail.refetch?.();
        }}
      />
    );
  }

  const all = (list.data?.programs ?? []).map((p) => ({ ...p, ...edits[p.id] }));
  const nameOf = (id: string) => all.find((p) => p.id === id)?.title ?? "";
  const read =
    (open ? detail.data?.programs.find((p) => p.id === open) : null) ??
    all.find((p) => p.id === open) ??
    null;
  const program: Online | null = read ? { ...read, ...edits[read.id] } : null;
  const reread = async () => {
    await Promise.all([list.refetch?.(), detail.refetch?.()]);
  };
  const save = (input: Parameters<typeof settings.mutateAsync>[0]) => {
    const { programId, ...set } = input;
    const was = edits[programId];
    setEdits((e) => ({ ...e, [programId]: { ...e[programId], ...set } }));
    void settings
      .mutateAsync(input)
      .catch((error: { message?: string }) => {
        setEdits((e) => ({ ...e, [programId]: was ?? {} }));
        setSaid(error.message ?? t("gym.programs.online.notSaved"));
      })
      .then(reread);
  };
  const offeredLine = (p: Online) => {
    const courses = (offering.data.get(p.id) ?? []).filter((c) => c.offered);
    return courses.length
      ? t("gym.programs.online.isOffered")
      : t("gym.programs.online.notOffered");
  };
  const others = program ? all.filter((p) => p.id !== program.id) : [];
  const rule = program ? startRuleOf(program.rule ?? { from: "got" }) : null;
  const most = Math.max(1, ...(program?.byWeek ?? [0]));
  const started = program ? program.people - program.later - program.waiting : 0;
  const then = program?.after ? all.find((p) => p.id === program.after) : undefined;

  return (
    <SideDock className="min-w-0" pageClassName="flex min-w-0 flex-col" scrolls>
      <div className="flex min-w-0 flex-col" data-cos="part:programs.online">
        <PageHeader
          title={t("gym.programs.online")}
          count={false}
          actions={
            <Button variant="outline" onClick={() => setMaking(true)}>
              <PlusIcon aria-hidden />
              {t("gym.programs.online.new")}
            </Button>
          }
        />
        <div className="px-6 pb-8 phone:px-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("gym.programs.online.program")}</TableHead>
                <TableHead className="max-lg:hidden">{t("gym.programs.online.starts")}</TableHead>
                <TableHead className="max-md:hidden">{t("gym.programs.online.offered")}</TableHead>
                <TableHead className="text-right">{t("gym.programs.online.people")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {all.map((p) => (
                <TableRow
                  key={p.id}
                  data-state={p.id === open ? "selected" : undefined}
                  data-cos="row:programs.online"
                  className="cursor-pointer"
                  onClick={() => setOpen(p.id)}
                >
                  <TableCell>
                    <span className="flex flex-col items-start">
                      <Pressable
                        className="text-left font-medium"
                        press={{ onClick: () => setOpen(p.id) }}
                      >
                        {p.title}
                      </Pressable>
                      <span className="text-sm text-muted-foreground">
                        {p.published
                          ? lengthLine(p)
                          : `${lengthLine(p)} · ${t("gym.programs.online.notPublished")}`}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell className="max-lg:hidden">{startsWords(p, nameOf)}</TableCell>
                  <TableCell className="max-md:hidden">{offeredLine(p)}</TableCell>
                  <TableCell className="text-right tabular-nums">{p.people}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {!list.isPending && all.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">{t("gym.programs.online.none")}</p>
          ) : null}
        </div>
      </div>
      {program && rule ? (
        <DockPanel
          key={program.id}
          title={program.title}
          line={lengthLine(program)}
          onClose={() => setOpen(null)}
        >
          <div className="flex flex-col gap-6" data-cos="part:programs.online.panel">
            <Button
              className="self-start"
              aria-label={t("gym.programs.clients.editNamed", { name: program.title })}
              onClick={() => setWriting(program.id)}
            >
              {t("gym.programs.clients.editProgram")}
            </Button>
            <Offered
              programs={programs}
              programId={program.id}
              onPage={() => setSelling(program.id)}
              onChanged={() => void offering.refetch?.()}
              onProblem={setSaid}
            />
            <section className="flex flex-col gap-3">
              <h3 id="online-starts" className="text-sm font-semibold">
                {t("gym.programs.online.starts")}
              </h3>
              <RadioGroup
                aria-labelledby="online-starts"
                value={program.starts}
                disabled={settings.isPending}
                onValueChange={(v) => {
                  const starts = v as Online["starts"];
                  save({
                    programId: program.id,
                    starts,
                    // A choice starts out whole: today's date, or the rule as it reads.
                    ...(starts === "date" && !program.startsOn
                      ? { startsOn: list.data?.today ?? null }
                      : {}),
                    ...(starts === "rule" ? { rule } : {}),
                  });
                }}
              >
                {(["join", "date", "rule"] as const).map((v) => (
                  <Field key={v} orientation="horizontal">
                    <RadioGroupItem id={`online-starts-${v}`} value={v} />
                    <FieldLabel htmlFor={`online-starts-${v}`} className="font-normal">
                      {t(`gym.programs.online.starts.${v}`)}
                    </FieldLabel>
                  </Field>
                ))}
              </RadioGroup>
              {program.starts === "rule" ? (
                <StartRuleFields
                  rule={rule}
                  weeks={program.weeks}
                  others={others}
                  ownDates={program.ownDates}
                  line={t("gym.programs.online.rule.startsLine", {
                    rule: ruleWords(rule, nameOf),
                  })}
                  onRule={(to) => save({ programId: program.id, rule: { ...rule, ...to } })}
                />
              ) : null}
              {program.starts === "date" ? (
                <Field
                  className="grid gap-1.5"
                  need="required"
                  missing={t("gym.programs.online.startDateNeeded")}
                >
                  <FieldLabel htmlFor="online-start-date">
                    {t("gym.programs.online.startDate")}
                  </FieldLabel>
                  <Input
                    id="online-start-date"
                    type="date"
                    className="w-auto self-start"
                    value={program.startsOn ?? ""}
                    onChange={(e) =>
                      e.target.value && save({ programId: program.id, startsOn: e.target.value })
                    }
                  />
                </Field>
              ) : null}
            </section>
            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">{t("gym.programs.online.people")}</h3>
              {program.people === 0 ? (
                <p className="text-sm text-muted-foreground">{t("gym.programs.online.noPeople")}</p>
              ) : (
                <>
                  <ul className="flex flex-col gap-1 text-sm">
                    {program.byWeek.map((n, w) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: a week is its place
                      <li key={w} className="flex items-center gap-2">
                        <span className="w-16 shrink-0 text-muted-foreground">
                          {t("gym.programs.online.weekN", { n: w + 1 })}
                        </span>
                        <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                          <span
                            className="block h-full rounded-full bg-foreground"
                            style={{ width: `${(n / most) * 100}%` }}
                          />
                        </span>
                        <span className="w-8 shrink-0 text-right tabular-nums">{n}</span>
                      </li>
                    ))}
                  </ul>
                  <ul className="flex flex-col gap-1 text-sm">
                    {(
                      [
                        [started, t("gym.programs.online.started")],
                        [program.later, t("gym.programs.online.startLater")],
                        [program.waiting, t("gym.programs.online.waiting")],
                      ] as const
                    ).map(([n, words]) =>
                      n ? (
                        <li key={words} className="flex justify-between gap-2">
                          <span>{words}</span>
                          <span className="tabular-nums">{n}</span>
                        </li>
                      ) : null,
                    )}
                  </ul>
                </>
              )}
              {rule.from === "own" && rule.own && program.waitingPeople?.length ? (
                <ul className="flex flex-col gap-2" data-cos="part:programs.online.waiting">
                  {program.waitingPeople.map((person) => (
                    <li key={person.personId}>
                      <Field className="grid gap-1.5">
                        <FieldLabel htmlFor={`online-date-${person.personId}`}>
                          {t("gym.programs.online.waitingFor", { name: person.name ?? "" })}
                        </FieldLabel>
                        <Input
                          id={`online-date-${person.personId}`}
                          type="date"
                          className="w-auto self-start"
                          disabled={keyDate.isPending}
                          onChange={(e) => {
                            if (!e.target.value) return;
                            void keyDate
                              .mutateAsync({
                                personId: person.personId,
                                name: rule.own ?? "",
                                date: e.target.value,
                              })
                              .catch((error: { message?: string }) =>
                                setSaid(error.message ?? t("gym.programs.online.notSaved")),
                              )
                              .then(reread);
                          }}
                        />
                      </Field>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
            <section className="flex flex-col gap-3">
              <Field need="optional" className="grid gap-1.5">
                <FieldLabel htmlFor="online-next">{t("gym.programs.online.next")}</FieldLabel>
                <Select
                  value={then?.id ?? NONE}
                  onValueChange={(v) =>
                    save({ programId: program.id, after: v === NONE ? null : v })
                  }
                >
                  <SelectTrigger id="online-next" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>{t("gym.programs.online.next.none")}</SelectItem>
                    {others.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              {then ? (
                <p className="text-sm text-muted-foreground">
                  {program.starts === "date" && then.startsOn
                    ? t("gym.programs.online.rule.startsLine", { rule: formatDay(then.startsOn) })
                    : t("gym.programs.online.next.when", { name: program.title })}
                </p>
              ) : null}
            </section>
          </div>
        </DockPanel>
      ) : null}
      <NewOnline
        programs={programs}
        open={making}
        onOpenChange={setMaking}
        onMade={(id) => {
          setMaking(false);
          setWriting(id);
        }}
      />
      {said ? (
        <Alert
          variant="destructive"
          className="fixed right-6 bottom-6 z-30 w-auto bg-background shadow-lg phone:inset-x-4 phone:right-4"
        >
          <AlertDescription>{said}</AlertDescription>
        </Alert>
      ) : null}
    </SideDock>
  );
}

/** A start counted from a date of each person's, set as the sentence it reads as. */
function StartRuleFields({
  rule,
  weeks,
  others,
  ownDates,
  line,
  onRule,
}: {
  rule: StartRule;
  /** How long the program is. */
  weeks: number;
  others: readonly Online[];
  /** The names of the dates the gym keeps for people. */
  ownDates: readonly string[];
  /** "Starts 2 weeks after they join the gym". */
  line: string;
  onRule: (to: Partial<StartRule>) => void;
}) {
  const [n, setN] = useState(String(rule.n));
  return (
    <div className="flex flex-col gap-2" data-cos="part:programs.online.rule">
      <div className="flex gap-2">
        <Input
          aria-label={t("gym.programs.online.rule.howMany")}
          inputMode="numeric"
          className="w-14 shrink-0"
          value={n}
          onChange={(e) => setN(e.target.value.replace(/\D/g, "").slice(0, 3))}
          onBlur={() => {
            const next = Math.max(1, Number(n) || 1);
            setN(String(next));
            if (next !== rule.n) onRule({ n: next });
          }}
        />
        <Select value={rule.unit} onValueChange={(v) => onRule({ unit: v as StartRule["unit"] })}>
          <SelectTrigger aria-label={t("gym.programs.online.rule.unit")} className="min-w-0 flex-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="days">{t("gym.programs.online.rule.days")}</SelectItem>
            <SelectItem value="weeks">{t("gym.programs.online.rule.weeks")}</SelectItem>
          </SelectContent>
        </Select>
        <Select
          value={rule.side}
          // Only a date still to come can be counted back from.
          disabled={rule.from !== "own"}
          onValueChange={(v) => onRule({ side: v as StartRule["side"] })}
        >
          <SelectTrigger aria-label={t("gym.programs.online.rule.side")} className="min-w-0 flex-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="before">{t("gym.programs.online.rule.before")}</SelectItem>
            <SelectItem value="after">{t("gym.programs.online.rule.after")}</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <Select
        value={rule.from}
        onValueChange={(v) => {
          const from = v as StartRule["from"];
          onRule({
            from,
            ...(from === "own" ? { own: rule.own ?? ownDates[0] ?? "Competition" } : {}),
            // Another program, never this one.
            ...(from === "finish" && !others.some((p) => p.id === rule.program)
              ? { program: others[0]?.id }
              : {}),
          });
        }}
      >
        <SelectTrigger aria-label={t("gym.programs.online.rule.date")} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="gym">{t("gym.programs.online.rule.gym.they")}</SelectItem>
          <SelectItem value="got">{t("gym.programs.online.rule.got.they")}</SelectItem>
          {others.length ? (
            <SelectItem value="finish">{t("gym.programs.online.rule.finish.pick")}</SelectItem>
          ) : null}
          <SelectItem value="own">{t("gym.programs.online.rule.own.pick")}</SelectItem>
        </SelectContent>
      </Select>
      {rule.from === "finish" ? (
        <Select value={rule.program ?? ""} onValueChange={(program) => onRule({ program })}>
          <SelectTrigger aria-label={t("gym.programs.online.rule.program")} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {others.map((p) => (
              <SelectItem key={p.id} value={p.id}>
                {p.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      {rule.from === "own" ? (
        <Select value={rule.own ?? ""} onValueChange={(own) => onRule({ own })}>
          <SelectTrigger aria-label={t("gym.programs.online.rule.theirDate")} className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {ownDates.map((d) => (
              <SelectItem key={d} value={d}>
                {d}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      <p className="text-sm font-medium" data-cos="part:programs.online.rule.line">
        {line}
      </p>
      {rule.side === "before" ? (
        <Field className="grid gap-1.5">
          <FieldLabel htmlFor="online-starts-late">
            {t("gym.programs.online.rule.late", { weeks: plural(weeks, "week") })}
          </FieldLabel>
          <Select
            value={rule.late ?? "fit"}
            onValueChange={(v) => onRule({ late: v as "fit" | "first" })}
          >
            <SelectTrigger id="online-starts-late" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="fit">{t("gym.programs.online.rule.late.fit")}</SelectItem>
              <SelectItem value="first">{t("gym.programs.online.rule.late.first")}</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      ) : null}
    </div>
  );
}

/** "New program": its name, then the builder. */
function NewOnline({
  programs,
  open,
  onOpenChange,
  onMade,
}: {
  programs: Pick<ProgramsHooks, "useCreateProgram">;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onMade: (programId: string) => void;
}) {
  const [name, setName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const create = programs.useCreateProgram();
  const make = async () => {
    if (!name.trim() || create.isPending) return;
    try {
      const made = await create.mutateAsync({
        object: "programs.program",
        values: {
          title: name.trim(),
          kind: "course",
          sessionsPerWeek: 3,
          startLevel: "first",
          layout: { weeks: [{ sessions: [{ blocks: [] }, { blocks: [] }, { blocks: [] }] }] },
        },
      });
      setName("");
      setProblem(null);
      onMade(made.id);
    } catch (error) {
      setProblem((error as { message?: string }).message ?? t("gym.programs.online.notMade"));
    }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-cos="part:programs.online.new">
        <Form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void make();
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("gym.programs.online.new")}</DialogTitle>
          </DialogHeader>
          <Field need="required" missing={t("gym.programs.online.newNameNeeded")}>
            <FieldLabel htmlFor="online-new-name">{t("gym.programs.online.newName")}</FieldLabel>
            <Input
              id="online-new-name"
              value={name}
              maxLength={200}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          {problem ? <FieldError>{problem}</FieldError> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {t("gym.programs.cancel")}
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {t("gym.programs.online.new")}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

/**
 * How a program is offered: with the memberships that include online programs, and on its own at
 * a price, which is its course on sale (Courses). The host refuses a sale of a program that is
 * not published; this says so first.
 */
function Offered({
  programs,
  programId,
  onPage,
  onChanged,
  onProblem,
}: {
  programs: Pick<OnlineHooks, "useSalesPage" | "useSaveSalesPage">;
  programId: string;
  onPage: () => void;
  onChanged: () => void;
  onProblem: (words: string) => void;
}) {
  const page = programs.useSalesPage(programId);
  const save = programs.useSaveSalesPage();
  // Read afresh when the panel opens: the page may have been made or changed a moment ago.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when the panel opens
  useEffect(() => {
    void page.refetch();
  }, []);
  const data = page.data;
  const [sold, setSold] = useState<boolean | null>(null);
  const [price, setPrice] = useState<string | null>(null);
  const [need, setNeed] = useState<string | null>(null);
  const isSold = sold ?? data?.course?.sold ?? false;
  const priceNow = price ?? (data?.course?.price ? String(data.course.price) : "");
  const amount = Number(priceNow);
  const write = async (to: { sold: boolean; price?: number }) => {
    if (!data) return;
    try {
      await save.mutateAsync({ page: data, words: data.words, ...to });
      await page.refetch();
      onChanged();
    } catch (error) {
      setSold(null);
      onProblem((error as { message?: string }).message ?? t("gym.programs.online.notSaved"));
    }
  };
  const sell = (on: boolean) => {
    setNeed(null);
    if (!on) {
      setSold(false);
      void write({ sold: false });
      return;
    }
    if (!data?.program.published) {
      setNeed(t("gym.programs.online.publishFirst"));
      return;
    }
    setSold(true);
    // It goes on sale once it has a price.
    if (priceNow && Number.isFinite(amount) && amount > 0)
      void write({ sold: true, price: amount });
  };
  return (
    <section className="flex flex-col gap-3" data-cos="part:programs.online.offered">
      <h3 className="text-sm font-semibold">{t("gym.programs.online.offered")}</h3>
      <p className="text-sm text-muted-foreground">
        {data?.course?.offered
          ? t("gym.programs.online.withMemberships")
          : data?.course
            ? t("gym.programs.online.publishFirst")
            : t("gym.programs.online.notOffered")}
      </p>
      {data?.course ? (
        <Field orientation="horizontal" className="justify-between">
          <FieldLabel htmlFor="online-sold" className="font-normal">
            {t("gym.programs.online.soldOnItsOwn")}
          </FieldLabel>
          <Switch
            id="online-sold"
            checked={isSold}
            disabled={!data || save.isPending}
            onCheckedChange={sell}
          />
        </Field>
      ) : null}
      {need ? <FieldError>{need}</FieldError> : null}
      {isSold && data?.course ? (
        <Field>
          <FieldLabel htmlFor="online-price">{t("gym.programs.online.price")}</FieldLabel>
          <Input
            id="online-price"
            inputMode="decimal"
            className="w-28"
            value={priceNow}
            onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, "").slice(0, 9))}
            onBlur={() => {
              if (!priceNow || !Number.isFinite(amount) || amount <= 0) {
                setNeed(t("gym.programs.online.priceNeeded"));
                return;
              }
              setNeed(null);
              if (amount !== data?.course?.price || !data?.course?.sold) {
                void write({ sold: true, price: amount });
              }
            }}
          />
        </Field>
      ) : null}
      <Button variant="outline" className="self-start" disabled={!data} onClick={onPage}>
        {data?.course ? t("gym.programs.online.salesPage") : t("gym.programs.online.makeSalesPage")}
      </Button>
    </section>
  );
}
