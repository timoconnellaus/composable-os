// The new program page. A class program is not set up here: chosen, it is made at
// once and opens straight in the class builder, with one Base week and session 1 (stage 93 step 21,
// decision 58, ADR 1300; "Class builder", a-new-program). One person's program starts from the
// program library (their own programs, the ones saved to the library, other people's) or nothing. A
// copy can be made harder by a rule. Then its name, the person's sessions a week, and its weeks
// with their phases, which come filled in and are moved on the strip. It holds no rules: the layout
// it starts with is made by the pack's client (`startingLayout`, `newClassLayout`) and saved by the
// host's `record.create`, whose schema says what a layout may hold and who may make which program.
import { plural } from "@composable-os/client";
import {
  harderRules,
  initialsOf,
  type Layout,
  movePhase,
  newClassLayout,
  type PhaseSpanData,
  PROGRAM,
  type ProgramsHooks,
  phaseSpans,
  type RecordOut,
  spreadDays,
  startingLayout,
  startingPhases,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { type ReactNode, useState } from "react";
import { FormFooter } from "../programs-parts/form-footer.tsx";
import { FormRow } from "../programs-parts/form-row.tsx";
import { MakeHarder } from "../programs-parts/make-harder.tsx";
import { OptionTiles } from "../programs-parts/option-tiles.tsx";
import { PersonSummary } from "../programs-parts/person-summary.tsx";
import { PhaseKey } from "../programs-parts/phase-key.tsx";
import { PhaseMark } from "../programs-parts/phase-mark.tsx";
import { PhaseSpan } from "../programs-parts/phase-span.tsx";
import { PhaseStrip } from "../programs-parts/phase-strip.tsx";
import { PhaseWeek } from "../programs-parts/phase-week.tsx";
import { ProgramPickRow } from "../programs-parts/program-pick-row.tsx";
import { ProgramPicker } from "../programs-parts/program-picker.tsx";
import { StartFromTile } from "../programs-parts/start-from-tile.tsx";
import { WeeksStepper } from "../programs-parts/weeks-stepper.tsx";
import { Alert, AlertTitle } from "../ui-alert/alert.tsx";
import { useIsMobile } from "../ui-hooks/use-mobile.ts";
import { Input } from "../ui-input/input.tsx";
import { PageBack, PageBackMark, PageHeader } from "../ui-page-layout/page-layout.tsx";
import { SearchSelect } from "../ui-search-select/search-select.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { cn } from "../ui-utils/utils.ts";

/** The hooks the page calls. */
export type NewProgramHooks = Pick<
  ProgramsHooks,
  "useCreateProgram" | "usePhases" | "usePeople" | "useProgramAccess" | "usePrograms"
>;

const WEEKS_MAX = 52;
const text = (value: unknown) => (typeof value === "string" ? value : "");
const titleOf = (program: RecordOut) =>
  text(program.values.title) || t("gym.programs.untitledProgram");
const layoutOf = (program: RecordOut | undefined) =>
  (program?.values.layout as Layout | null | undefined) ?? null;
const weeksOf = (program: RecordOut) => plural(layoutOf(program)?.weeks.length ?? 0, "week");

/** The select of the rule a copy is made harder by. */
function HarderSelect({
  value,
  onValueChange,
  phone,
}: {
  value: string;
  onValueChange: (value: string) => void;
  phone: boolean;
}) {
  return (
    <Select value={value} onValueChange={onValueChange}>
      <SelectTrigger
        className={phone ? "h-11 self-stretch" : "h-8 w-65"}
        size={phone ? "touch" : "sm"}
        aria-label={t("gym.programs.makeItHarder")}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {harderRules().map((rule) => (
          <SelectItem key={rule.id} value={rule.id}>
            {rule.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** A heading over a group of the program picker's rows. */
function PickHeading({ children }: { children: ReactNode }) {
  return (
    <span className="self-stretch px-2 pt-2 pb-1 text-[13px] leading-4.5 font-medium text-foreground">
      {children}
    </span>
  );
}

export function NewProgram({
  programs,
  onOpen,
  onCancel,
  backHref,
  initial,
}: {
  programs: NewProgramHooks;
  /** The program made is opened in the builder. */
  onOpen: (programId: string) => void;
  onCancel: () => void;
  /** Where "Programs" goes back to (the list). */
  backHref?: string | undefined;
  /** What the page opens with: a person already chosen, a program picked, a rule, a name. */
  initial?:
    | {
        person?: { id: string; name: string } | undefined;
        picked?: string | undefined;
        rule?: string | undefined;
        name?: string | undefined;
      }
    | undefined;
}) {
  const phone = useIsMobile();
  const list = programs.usePrograms();
  const create = programs.useCreateProgram();
  // Whoever may draft is staff, who write class programs too; a coach writes one person's.
  const staff = programs.useProgramAccess([]).draft;
  const [chosenFor, setFor] = useState<"class" | "person" | null>(null);
  // Staff choose who a program is for first; a class program opens straight in the builder.
  const choosing = staff && chosenFor !== "person";
  // Phases are a class program's, which only staff write.
  const phaseList = programs.usePhases(staff);
  const [person, setPerson] = useState<{ id: string; name: string } | null>(
    initial?.person ?? null,
  );
  const [search, setSearch] = useState("");
  const people = programs.usePeople(search);
  const [from, setFrom] = useState<"library" | "blank" | null>(null);
  const [picked, setPicked] = useState<string | null>(initial?.picked ?? null);
  const [query, setQuery] = useState("");
  const [rule, setRule] = useState(initial?.rule ?? "same");
  const [typedName, setName] = useState<string | null>(initial?.name ?? null);
  const [chosenDays, setDays] = useState<number[] | null>(null);
  const [chosenWeeks, setWeeks] = useState<number | null>(null);
  const [chosenPhases, setPhases] = useState<string[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  const all = list.data?.items ?? [];
  const byId = new Map(all.map((program) => [program.id, program]));
  const mode = from ?? "library";
  const source = mode === "blank" ? undefined : byId.get(picked ?? "");
  const sourceLayout = layoutOf(source);

  const weeks = chosenWeeks ?? (sourceLayout?.weeks.length || 8);
  const sourceDays = [
    ...new Set(
      (sourceLayout?.weeks[0]?.sessions ?? [])
        .map((s) => s.day)
        .filter((d): d is number => d !== undefined),
    ),
  ];
  const days = chosenDays ?? (sourceDays.length ? sourceDays : spreadDays(3));
  const sourcePhases = sourceLayout?.weeks.map((w) => w.label?.trim() ?? "") ?? [];
  const phases =
    chosenPhases?.length === weeks
      ? chosenPhases
      : sourcePhases.length === weeks && sourcePhases.some(Boolean)
        ? sourcePhases
        : startingPhases(weeks);
  const spans = phaseSpans(phases).filter((span) => span.name);
  const name =
    typedName ?? (source ? t("gym.programs.nameOfACopy", { name: titleOf(source) }) : "");
  const first = person?.name.split(/\s+/)[0] ?? "";

  const who = Boolean(person);
  const ready = who && name.trim().length > 0 && days.length > 0;
  const submit = async () => {
    setFailed(null);
    try {
      const made = await create.mutateAsync({
        object: PROGRAM,
        values: {
          title: name.trim(),
          kind: "client",
          person: person?.id,
          // Started from another program, it is a linked copy: it names where it came from.
          ...(source ? { copiedFrom: source.id } : {}),
          layout: startingLayout({
            weeks,
            phases,
            days,
            forClass: false,
            from: sourceLayout,
            rule: harderRules().find((r) => r.id === rule),
          }),
        },
      });
      onOpen(made.id);
    } catch (error) {
      setFailed((error as { message?: string }).message ?? t("gym.programs.notCreated"));
    }
  };

  // A class program: made at once, in the gym's first phase (Base), and opened in the builder.
  const startClass = async () => {
    setFailed(null);
    try {
      // The gym's phases in their order: a new gym's first is Base.
      const base = phaseList.data?.phases[0];
      const made = await create.mutateAsync({
        object: PROGRAM,
        values: {
          title: t("gym.programs.untitledProgram"),
          kind: "class",
          layout: newClassLayout(base?.id),
        },
      });
      onOpen(made.id);
    } catch (error) {
      setFailed((error as { message?: string }).message ?? t("gym.programs.notCreated"));
    }
  };

  // The picker's programs: by what was typed, a person's own first, then the ones for nobody.
  const found = all.filter((p) => titleOf(p).toLowerCase().includes(query.trim().toLowerCase()));
  const pickRow = (program: RecordOut, detail: string, inLibrary = false) => (
    <ProgramPickRow
      key={program.id}
      className="self-stretch"
      layout={phone ? "stack" : "row"}
      state={picked === program.id ? "selected" : "rest"}
      inLibrary={inLibrary}
      name={titleOf(program)}
      detail={detail}
      rootPress={{
        "aria-pressed": picked === program.id,
        "data-testid": "pick-program",
        onClick: () => setPicked(program.id),
      }}
    />
  );
  const group = (heading: string, rows: RecordOut[], row: (program: RecordOut) => ReactNode) =>
    rows.length ? (
      <>
        <PickHeading>{heading}</PickHeading>
        {rows.map(row)}
      </>
    ) : null;
  const theirs = found.filter((p) => person && p.values.person === person.id);
  // The program library is what was saved to it ("In the program library", ADR 1280).
  const saved = found.filter((p) => p.values.library === true && p.values.person !== person?.id);
  const others = found.filter(
    (p) =>
      p.values.kind === "client" &&
      !p.values.library &&
      p.values.person &&
      p.values.person !== person?.id,
  );
  const picker = (
    <ProgramPicker
      className="self-stretch"
      data-testid="program-picker"
      inputPress={{
        "aria-label": t("gym.programs.searchPrograms"),
        value: query,
        onChange: (event) => setQuery(event.target.value),
      }}
      rows={
        <>
          {group(t("gym.programs.namesPrograms", { name: first }), theirs, (p) =>
            pickRow(p, weeksOf(p)),
          )}
          {group(t("gym.programs.savedToTheLibrary"), saved, (p) => pickRow(p, weeksOf(p), true))}
          {group(t("gym.programs.otherPeoples"), others, (p) => pickRow(p, weeksOf(p)))}
        </>
      }
    />
  );

  const tile = (key: "library" | "blank", title: string, detail: string): ReactNode => (
    <StartFromTile
      key={key}
      className="min-w-0 desk:flex-1 phone:self-stretch"
      state={mode === key ? "selected" : "rest"}
      title={title}
      hasDetail={Boolean(detail)}
      {...(detail ? { detail } : {})}
      rootPress={{
        "aria-pressed": mode === key,
        onClick: () => {
          setFrom(key);
          setPicked(null);
        },
      }}
    />
  );
  const lastOfPerson = person ? all.find((p) => p.values.person === person.id) : undefined;

  const strip = (
    <PhaseStrip
      phases={(spans.length ? spans : phaseSpans(phases)).map((span: PhaseSpanData, n, list) => (
        <PhaseSpan
          key={span.id}
          hasLabel={!phone && Boolean(span.name)}
          name={span.name}
          hasRange={span.weeks.length > 1}
          range={t("gym.programs.weeksRange", { range: span.range })}
          hasBoundary={n < list.length - 1}
          weeks={span.weeks.map((week, i) => {
            // A phase's first week is given to the phase before it, its last to the one after.
            const to =
              i === 0 && n > 0
                ? ("before" as const)
                : i === span.weeks.length - 1 && n < list.length - 1
                  ? ("after" as const)
                  : null;
            const moved = to ? movePhase(phases, week - 1, to) : null;
            const target = to === "before" ? list[n - 1]?.name : list[n + 1]?.name;
            const presses = moved !== null && span.weeks.length > 1;
            const press = () => moved && setPhases(moved);
            // Both weeks of a two-week phase between two others are pressed.
            const both = span.weeks.length === 2 && n > 0 && n < list.length - 1;
            return (
              <PhaseWeek
                key={week}
                // A phase's weeks sit in a box as wide as they are, so each week has its width.
                className={cn(
                  phone ? (both ? "w-9.5 shrink-0" : "w-9 shrink-0") : "w-15",
                  // Eight weeks do not fit a phone at 44 wide, so a pressed week reaches over the
                  // week beside it, which is only read. When both of a phase's weeks press, each is
                  // a little wider and reaches 1 inward and 5 past the phase: two such phases next
                  // to each other are 10 apart, so no reach takes from another.
                  phone && presses && "relative after:absolute after:inset-0",
                  phone &&
                    presses &&
                    (both
                      ? to === "after"
                        ? "after:-left-px after:-right-1.25"
                        : "after:-left-1.25 after:-right-px"
                      : to === "after"
                        ? "after:-left-2"
                        : "after:-right-2"),
                )}
                phase={String(span.phase) as "1"}
                size={phone ? "touch" : "default"}
                week={String(week)}
                {...(presses
                  ? {
                      role: "button",
                      tabIndex: 0,
                      "aria-label": t("gym.programs.moveWeekToPhase", {
                        n: week,
                        phase: target ?? "",
                      }),
                      onClick: press,
                      onKeyDown: (event) => {
                        if (event.key !== "Enter" && event.key !== " ") return;
                        event.preventDefault();
                        press();
                      },
                    }
                  : {})}
              />
            );
          })}
        />
      ))}
      key2={spans.map((span) => (
        <PhaseKey
          key={span.id}
          mark={<PhaseMark phase={String(span.phase) as "1"} />}
          name={span.name}
          range={span.range}
        />
      ))}
    />
  );

  return (
    <div className="flex flex-col items-start" data-testid="new-program">
      <PageHeader
        className="self-stretch"
        title={t("gym.programs.newProgram")}
        count={false}
        back={
          <PageBack
            href={backHref ?? "#"}
            onClick={(event) => {
              if (backHref) return;
              event.preventDefault();
              onCancel();
            }}
          >
            <PageBackMark />
            {t("gym.programs.programs")}
          </PageBack>
        }
      />
      <div className="flex flex-col items-start self-stretch desk:px-8 pt-4 pb-8 phone:px-4">
        <div className="flex flex-col items-start self-stretch max-w-190">
          {staff ? (
            <FormRow
              className="self-stretch"
              label={t("gym.programs.programFor")}
              control={
                <ToggleGroup
                  type="single"
                  variant="outline"
                  spacing={1}
                  value={chosenFor ?? ""}
                  onValueChange={(value) => {
                    if (value === "class") void startClass();
                    if (value !== "person") return;
                    setFor("person");
                    setFrom(null);
                    setPicked(null);
                  }}
                >
                  <ToggleGroupItem
                    className={phone ? "h-11" : "h-9"}
                    size={phone ? "touch" : "default"}
                    value="class"
                    // A new class program starts in the gym's first phase, so it waits for them.
                    disabled={phaseList.isPending}
                  >
                    {t("gym.programs.aClass")}
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    className={phone ? "h-11" : "h-9"}
                    size={phone ? "touch" : "default"}
                    value="person"
                  >
                    {t("gym.programs.onePerson")}
                  </ToggleGroupItem>
                </ToggleGroup>
              }
            />
          ) : null}
          {choosing ? null : (
            <>
              <FormRow
                className="self-stretch"
                label={t("gym.programs.for")}
                control={
                  <>
                    <SearchSelect
                      className={phone ? "self-stretch" : "w-95"}
                      label={t("gym.programs.person")}
                      placeholder={t("gym.programs.chooseAPerson")}
                      value={person?.id ?? null}
                      options={[
                        ...(person
                          ? [
                              {
                                value: person.id,
                                label: person.name,
                                detail: initialsOf(person.name),
                              },
                            ]
                          : []),
                        ...(people.data?.items ?? [])
                          .filter((p) => p.id !== person?.id)
                          .map((p) => ({
                            value: p.id,
                            label: p.name ?? p.email ?? p.id,
                            ...(p.name && p.email ? { detail: p.email } : {}),
                          })),
                      ]}
                      onQueryChange={setSearch}
                      onValueChange={(value) => {
                        const found = (people.data?.items ?? []).find((p) => p.id === value);
                        if (found)
                          setPerson({ id: found.id, name: found.name ?? found.email ?? found.id });
                        setPicked(null);
                      }}
                    />
                    {lastOfPerson ? (
                      <PersonSummary
                        className="self-stretch"
                        hasGoal={false}
                        hasLevels={false}
                        goal=""
                        levels=""
                        last={titleOf(lastOfPerson)}
                      />
                    ) : null}
                  </>
                }
              />
              <FormRow
                className="self-stretch"
                label={t("gym.programs.startFrom")}
                control={
                  <>
                    <OptionTiles
                      className="self-stretch"
                      tiles={
                        <>
                          {tile(
                            "library",
                            t("gym.programs.programLibrary"),
                            first
                              ? t("gym.programs.namesSavedOnesOrAnyones", { name: first })
                              : t("gym.programs.savedOnesOrAnyones"),
                          )}
                          {tile(
                            "blank",
                            t("gym.programs.blank"),
                            t("gym.programs.weeksAndSessionsOnly"),
                          )}
                        </>
                      }
                    />
                    {mode === "library" ? picker : null}
                    {source ? (
                      <MakeHarder
                        rule={<HarderSelect value={rule} onValueChange={setRule} phone={phone} />}
                      />
                    ) : null}
                  </>
                }
              />
              <FormRow
                className="self-stretch"
                label={t("gym.programs.name")}
                control={
                  <Input
                    className={phone ? "h-11 self-stretch" : "h-9 w-95"}
                    aria-label={t("gym.programs.name")}
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                  />
                }
              />
              <FormRow
                className="self-stretch"
                label={t("gym.programs.sessionsAWeek")}
                control={
                  <ToggleGroup
                    type="single"
                    variant="outline"
                    spacing={1}
                    value={String(days.length)}
                    onValueChange={(value) => value && setDays(spreadDays(Number(value)))}
                  >
                    {[1, 2, 3, 4, 5].map((n) => (
                      <ToggleGroupItem
                        key={n}
                        className={phone ? "h-11 min-w-11" : "h-9 min-w-9"}
                        size={phone ? "touch" : "default"}
                        value={String(n)}
                        aria-label={t("gym.programs.perWeek", {
                          sessions: plural(n, "session"),
                        })}
                      >
                        {n}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                }
              />
              <FormRow
                className="self-stretch"
                label={t("gym.programs.weeksAndPhases")}
                control={
                  <>
                    <WeeksStepper
                      value={String(weeks)}
                      fewerPress={{
                        "aria-label": t("gym.programs.oneWeekFewer"),
                        disabled: weeks <= 1,
                        onClick: () => {
                          setWeeks(weeks - 1);
                          setPhases(null);
                        },
                      }}
                      morePress={{
                        "aria-label": t("gym.programs.oneWeekMore"),
                        disabled: weeks >= WEEKS_MAX,
                        onClick: () => {
                          setWeeks(weeks + 1);
                          setPhases(null);
                        },
                      }}
                    />
                    <div
                      className="max-w-full overflow-x-auto phone:self-stretch"
                      data-testid="phase-strip"
                    >
                      {strip}
                    </div>
                  </>
                }
              />
              {failed ? (
                <Alert className="self-stretch" variant="destructive" data-testid="not-created">
                  <AlertTitle>{failed}</AlertTitle>
                </Alert>
              ) : null}
              <FormFooter
                className="self-stretch"
                create={t("gym.programs.createAndOpenSession1")}
                cancelPress={{ onClick: onCancel }}
                createPress={{ disabled: !ready || create.isPending, onClick: () => void submit() }}
              />
            </>
          )}
          {choosing && failed ? (
            <Alert className="self-stretch" variant="destructive" data-testid="not-created">
              <AlertTitle>{failed}</AlertTitle>
            </Alert>
          ) : null}
        </div>
      </div>
    </div>
  );
}
