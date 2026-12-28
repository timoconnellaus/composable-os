// Settings → Getting in (stage 169, ADRs 2290 to 2293): how people get in, what stops them, who may
// be there when nobody is on, and when each plan gets in. A set-up page (S1 to S4), narrow, with
// one Save. Built from .kim/mockups/gym/getting-in/index.html, screens door-1 to door-4, and for
// linked doors (stage 190) .kim/mockups/gym/running/index.html, screen door-1: what they open with
// and what a card costs have no drawing.
import { formatDay, say, todayIn } from "@composable-os/client";
import type { CoreInput, CoreOutput } from "@composable-os/core";
import { Alert, AlertDescription, AlertTitle } from "@composable-os/ui/components/alert";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { Field, FieldError, FieldLabel } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { NeedsPick } from "@composable-os/ui/components/needs-pick";
import { OptionCard } from "@composable-os/ui/components/option-card";
import { RadioGroup } from "@composable-os/ui/components/radio-group";
import { SelectItem } from "@composable-os/ui/components/select";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute, Link } from "@tanstack/react-router";
import { TriangleAlertIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { PageLayout, SaveBar } from "#/components/layout/page-layout";
import { LocationPick, locationSearch } from "#/components/locations/location-pick";
import {
  ChoiceRow,
  type HoursRow,
  HoursRows,
  rowsOf,
  rowsProblem,
  stretchesOf,
} from "#/components/settings/opening-hours";
import { formatDate } from "#/lib/format";
import { fromMajorInput, toMajorInput } from "#/lib/money";
import { callOp } from "#/lib/operations";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/getting-in")({
  staticData: { pageWidth: "narrow", skeleton: "form" },
  validateSearch: locationSearch,
  loaderDeps: ({ search }) => ({ ...search }),
  loader: (page) =>
    opensWith(page, [
      async (client) => {
        const door = await read("door.settings.get", page.deps)(client);
        if (door.way !== "door") return;
        await read("door.linked.list", { location: door.location.id })(client);
      },
      read("needs.choices", {}),
      read("location.list", {}),
    ]),
  component: GettingInPage,
});

type Door = CoreOutput<"door.settings.get">;
type Change = CoreInput<"door.settings.update">;
type Plan = Door["plans"][number];
type GetsIn = Plan["getsIn"];

const FIELDS = [
  "way",
  "remindWeeks",
  "opensBefore",
  "aloneAge",
  "owingDays",
  "helpPhone",
  "defibrillator",
  "firstAid",
  "needs",
  "byApp",
  "byCard",
  "byCode",
] as const;

interface PlanDraft {
  getsIn: GetsIn;
  hours: HoursRow[];
  alone: boolean;
}

type Draft = Pick<Door, (typeof FIELDS)[number]> & {
  /** A new code typed here; empty: the code stays. */
  code: string;
  /** What a card or fob costs, as typed: the first, and each one after it. */
  firstKey: string;
  nextKey: string;
  plans: Record<string, PlanDraft>;
};

const moneyOf = (door: Pick<Door, "currency">) => door.currency ?? "AUD";

const keyOf = (plan: { object: string; id: string }) => `${plan.object} ${plan.id}`;

export function draftOf(door: Door): Draft {
  return {
    way: door.way,
    remindWeeks: door.remindWeeks,
    opensBefore: door.opensBefore,
    aloneAge: door.aloneAge,
    owingDays: door.owingDays,
    helpPhone: door.helpPhone,
    defibrillator: door.defibrillator,
    firstAid: door.firstAid,
    needs: door.needs,
    byApp: door.byApp,
    byCard: door.byCard,
    byCode: door.byCode,
    code: "",
    firstKey: toMajorInput(door.firstKeyPrice, moneyOf(door)),
    nextKey: toMajorInput(door.nextKeyPrice, moneyOf(door)),
    plans: Object.fromEntries(
      door.plans.map((p) => [
        keyOf(p),
        { getsIn: p.getsIn, hours: rowsOf(p.hours), alone: p.alone },
      ]),
    ),
  };
}

const blank = (value: string | null) => value?.trim() || null;

/** What the draft changes, for the host; null when it changes nothing but, maybe, the code. */
export function changeOf(door: Door, draft: Draft): Change | null {
  const change: Record<string, unknown> = {};
  for (const field of FIELDS) {
    const value = draft[field];
    const now = typeof value === "string" ? blank(value) : value;
    if (JSON.stringify(now) !== JSON.stringify(door[field])) change[field] = now;
  }
  const plans = door.plans.flatMap((p) => {
    const now = draft.plans[keyOf(p)];
    if (!now) return [];
    const hours = stretchesOf(now.hours);
    const same =
      now.getsIn === p.getsIn &&
      now.alone === p.alone &&
      (now.getsIn !== "hours" || JSON.stringify(hours) === JSON.stringify(p.hours ?? []));
    if (same) return [];
    return [
      {
        object: p.object,
        id: p.id,
        getsIn: now.getsIn,
        alone: now.alone,
        ...(now.getsIn === "hours" ? { hours } : {}),
      },
    ];
  });
  if (plans.length) change.plans = plans;
  const first = fromMajorInput(draft.firstKey, moneyOf(door));
  const next = fromMajorInput(draft.nextKey, moneyOf(door));
  if (first !== null && first !== door.firstKeyPrice) change.firstKeyPrice = first;
  if (next !== null && next !== door.nextKeyPrice) change.nextKeyPrice = next;
  return Object.keys(change).length ? (change as Change) : null;
}

/** What stops a save, in words, by the part of the page it is in. */
export function problemsOf(door: Door, draft: Draft) {
  const code = draft.code.trim();
  const plans: Record<string, string> = {};
  for (const plan of door.plans) {
    const now = draft.plans[keyOf(plan)];
    if (now?.getsIn !== "hours") continue;
    const problem = now.hours.length ? rowsProblem(now.hours) : `Add the times for ${plan.name}.`;
    if (problem) plans[keyOf(plan)] = problem;
  }
  return {
    code:
      draft.way !== "code"
        ? null
        : code && !/^[0-9A-Da-d*#]{3,12}$/.test(code)
          ? "Use 3 to 12 characters: numbers, A to D, * or #."
          : !code && !door.code
            ? "Enter the code people press on the door."
            : null,
    price:
      draft.way === "door" &&
      draft.byCard &&
      [draft.firstKey, draft.nextKey].some((typed) => fromMajorInput(typed, moneyOf(door)) === null)
        ? "Enter an amount, such as 25.00. For free, enter 0."
        : null,
    plans,
  };
}

const NEVER = "never";
const weeksWords = (n: number) => (n === 1 ? "every week" : `every ${n} weeks`);
const daysWords = (n: number) =>
  n === 0 ? "at all" : n === 1 ? "for more than a day" : `for more than ${n} days`;
const minutesWords = (n: number) =>
  n === 0 ? "when it starts" : n === 60 ? "1 hour before" : `${n} minutes before`;

/** The usual choices, with the one kept now when it is none of them. */
const withNow = (usual: number[], now: number | null) =>
  [...new Set([...usual, ...(now === null ? [] : [now])])].sort((a, b) => a - b);

/** A sentence with a number to choose in it, or never. */
function NumberSentence({
  before,
  after,
  says,
  value,
  usual,
  words,
  never,
  onChange,
  disabled,
}: {
  before: string;
  after?: string;
  says?: string | undefined;
  value: number | null;
  usual: number[];
  words: (n: number) => string;
  /** What choosing no number reads as; left out, one must be chosen. */
  never?: string;
  onChange: (value: number | null) => void;
  disabled: boolean;
}) {
  return (
    <SettingSentence
      before={before}
      hasAfter={Boolean(after)}
      after={after}
      hasSays={Boolean(says)}
      says={says}
      value={value === null ? never : words(value)}
      selectTriggerProps={{
        value: value === null ? NEVER : String(value),
        onValueChange: (v) => onChange(v === NEVER ? null : Number(v)),
        disabled,
      }}
      selectTriggerChildren={
        <>
          {withNow(usual, value).map((n) => (
            <SelectItem key={n} value={String(n)}>
              {words(n)}
            </SelectItem>
          ))}
          {never ? <SelectItem value={NEVER}>{never}</SelectItem> : null}
        </>
      }
    />
  );
}

function GettingInPage() {
  const { isAdmin } = Route.useRouteContext();
  const door = useOp("door.settings.get", Route.useSearch());
  // Another location's page starts afresh, with nothing typed for the one before.
  if (door.data)
    return <DoorEditor key={door.data.location.id} door={door.data} isAdmin={isAdmin} />;
  return (
    <PageLayout title="Getting in" back={{ to: "/settings", label: "Settings" }}>
      {door.isError ? (
        <ErrorState
          title="Getting in could not be loaded"
          error={door.error}
          onRetry={() => void door.refetch()}
        />
      ) : (
        <div className="flex flex-col gap-4" aria-busy="true">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      )}
    </PageLayout>
  );
}

function DoorEditor({ door, isAdmin }: { door: Door; isAdmin: boolean }) {
  const save = useOpMutation("door.settings.update", { invalidates: ["door."] });
  // Empty where nothing here can be needed (no levels pack), and then the line is not there.
  const needed = useOp("needs.choices", {});
  const setCode = useOpMutation("door.code.set", { invalidates: ["door."] });
  // Null: nothing changed on this page, so what the host says is shown.
  const [edited, setEdited] = useState<Draft | null>(null);
  const [checked, setChecked] = useState(false);
  const draft = edited ?? draftOf(door);
  const edit = (change: Partial<Draft>) => setEdited({ ...draft, ...change });
  const change = edited ? changeOf(door, edited) : null;
  const newCode = draft.way === "code" ? draft.code.trim() : "";
  const problems = problemsOf(door, draft);
  const shown = checked ? problems : { code: null, price: null, plans: {} };
  const busy = save.isPending || setCode.isPending;
  const location = door.location.id;
  const navigate = Route.useNavigate();

  async function onSave() {
    setChecked(true);
    if (problems.code || problems.price || Object.keys(problems.plans).length) return;
    try {
      // The code first: people are shown one only once there is one.
      if (newCode) await setCode.mutateAsync({ location, code: newCode });
      if (change) await save.mutateAsync({ location, ...change });
      toast.success(newCode ? "Saved. The new code shows in the app now." : "Saved");
      setEdited(null);
      setChecked(false);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <PageLayout
      title="Getting in"
      back={{ to: "/settings", label: "Settings" }}
      description={say(
        "Anyone who can't come in sees why on their own phone, and what to do about it.",
      )}
      footer={
        isAdmin ? (
          <SaveBar dirty={change !== null || newCode !== ""}>
            <Button
              variant="ghost"
              onClick={() => {
                setEdited(null);
                setChecked(false);
              }}
              disabled={busy}
            >
              Cancel
            </Button>
            <Button onClick={() => void onSave()} disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </Button>
          </SaveBar>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4">
        {/* One location's door at a time. Not while something typed here would be lost. */}
        <LocationPick
          value={location}
          disabled={change !== null || newCode !== ""}
          onChange={(id) => void navigate({ search: id ? { location: id } : {}, replace: true })}
        />
        {isAdmin ? null : (
          <p className="text-sm text-muted-foreground">Only admins can change these.</p>
        )}
        <Card>
          <CardHeader>
            <CardTitle>How do people get in?</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <RadioGroup
              value={draft.way}
              onValueChange={(way) => edit({ way: way as Door["way"] })}
              disabled={!isAdmin}
              aria-label="How do people get in?"
              className="grid gap-2 sm:grid-cols-3"
            >
              <OptionCard
                value="staff"
                kind={draft.way === "staff" ? "chosen" : "open"}
                title="Staff let people in"
                line="Check in at the desk or on the tablet"
              />
              <OptionCard
                value="code"
                kind={draft.way === "code" ? "chosen" : "open"}
                title="One door code"
                line="For any keypad. The app shows it to people who may come in"
              />
              <OptionCard
                value="door"
                kind={draft.way === "door" ? "chosen" : "open"}
                title="Linked doors"
                line="Each person's own phone, card or code opens them"
              />
            </RadioGroup>
            {draft.way === "code" ? (
              <>
                <DoorCode
                  door={door}
                  isAdmin={isAdmin}
                  value={draft.code}
                  problem={shown.code}
                  onChange={(code) => edit({ code })}
                />
                <NumberSentence
                  before="Remind admins to change it"
                  value={draft.remindWeeks}
                  usual={[4, 8, 12, 26]}
                  words={weeksWords}
                  never="never"
                  onChange={(remindWeeks) => edit({ remindWeeks })}
                  disabled={!isAdmin}
                />
              </>
            ) : null}
            {draft.way === "door" ? (
              <LinkedDoors
                door={door}
                draft={draft}
                problem={shown.price}
                disabled={!isAdmin}
                onChange={edit}
              />
            ) : null}
            {draft.way !== "staff" && !door.hoursSet.staffed ? <NoStaffedHours /> : null}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Before someone can get in</CardTitle>
            <CardDescription>
              They need a plan or pass that is running, or something booked, and no hold on them.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-1">
            <NumberSentence
              before="Keep people out who have owed money"
              value={draft.owingDays}
              usual={[0, 7, 14, 21, 30]}
              words={daysWords}
              never="never"
              onChange={(owingDays) => edit({ owingDays })}
              disabled={!isAdmin}
            />
            <NumberSentence
              before="The door opens for a booking"
              value={draft.opensBefore}
              usual={[0, 5, 10, 15, 30, 60]}
              words={minutesWords}
              onChange={(n) => edit({ opensBefore: n ?? 0 })}
              disabled={!isAdmin}
            />
            <Documents titles={door.documents.door} none="They sign nothing extra." />
            <NeedsPick
              days={{ today: todayIn(), words: (day) => formatDay(day) }}
              lists={needed.data?.lists ?? []}
              value={draft.needs}
              onChange={(needs) => edit({ needs })}
              disabled={!isAdmin}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>When nobody is on</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-1">
              <NumberSentence
                before="Only people who are"
                after="get in"
                value={draft.aloneAge}
                usual={[16, 17, 18, 21]}
                words={(n) => `${n} or older`}
                never="any age"
                onChange={(aloneAge) => edit({ aloneAge })}
                disabled={!isAdmin}
              />
              <Documents titles={door.documents.alone} none="They sign nothing extra for it." />
            </div>
            <HelpField
              id="door-phone"
              label="Who to call after hours"
              type="tel"
              value={draft.helpPhone}
              max={40}
              disabled={!isAdmin}
              onChange={(helpPhone) => edit({ helpPhone })}
            />
            <HelpField
              id="door-defibrillator"
              label="Where the defibrillator is"
              value={draft.defibrillator}
              max={200}
              disabled={!isAdmin}
              onChange={(defibrillator) => edit({ defibrillator })}
            />
            <HelpField
              id="door-first-aid"
              label="Where the first aid kit is"
              value={draft.firstAid}
              max={200}
              disabled={!isAdmin}
              onChange={(firstAid) => edit({ firstAid })}
            />
          </CardContent>
        </Card>
        {door.plans.length ? (
          <Card>
            <CardHeader>
              <CardTitle>When each plan gets in</CardTitle>
            </CardHeader>
            <CardContent className="-my-3 divide-y">
              {door.plans.map((plan) => (
                <PlanRow
                  key={keyOf(plan)}
                  plan={plan}
                  draft={draft.plans[keyOf(plan)]}
                  problem={shown.plans[keyOf(plan)]}
                  opensBefore={draft.opensBefore}
                  disabled={!isAdmin}
                  onChange={(next) => edit({ plans: { ...draft.plans, [keyOf(plan)]: next } })}
                />
              ))}
            </CardContent>
          </Card>
        ) : null}
      </div>
    </PageLayout>
  );
}

/** With nobody said to be on, a door that lets people in by itself takes it that nobody is. */
function NoStaffedHours() {
  return (
    <Alert variant="warning">
      <TriangleAlertIcon />
      <AlertTitle className="line-clamp-none">You haven't said when someone is on</AlertTitle>
      <AlertDescription>
        <p>
          Until you do, the app treats every hour as one with nobody on.{" "}
          <Link to="/settings/opening-hours" className="underline">
            Add staffed hours
          </Link>
        </p>
      </AlertDescription>
    </Alert>
  );
}

/** Which doors open by themselves (Settings, Doors), what with, and what a card costs. */
function LinkedDoors({
  door,
  draft,
  problem,
  disabled,
  onChange,
}: {
  door: Door;
  draft: Draft;
  problem: string | null;
  disabled: boolean;
  onChange: (change: Partial<Draft>) => void;
}) {
  const doors = useOp("door.linked.list", { location: door.location.id });
  const on = (doors.data?.doors ?? []).filter((d) => d.live).map((d) => d.name);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm">
        {doors.isPending ? null : on.length ? `On: ${on.join(", ")}.` : "No door is turned on yet."}{" "}
        <Link to="/settings/doors" className="text-primary-ink underline">
          {on.length ? "Change doors" : "Set up doors"}
        </Link>
      </p>
      <div className="flex flex-col">
        {(
          [
            ["byApp", "People open doors in the app, when they are at them"],
            ["byCard", "People open doors with a card or fob"],
            ["byCode", "Each person has a code of their own"],
          ] as const
        ).map(([field, words]) => (
          <SettingSentence
            key={field}
            control="switch"
            before={words}
            checked={draft[field]}
            switchProps={{
              checked: draft[field],
              onCheckedChange: (value) => onChange({ [field]: value }),
              disabled,
            }}
          />
        ))}
      </div>
      {draft.byCard ? (
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap gap-4">
            {(
              [
                ["firstKey", "First card or fob"],
                ["nextKey", "Each one after it"],
              ] as const
            ).map(([field, label]) => (
              <Field key={field} className="w-40 gap-1.5">
                <FieldLabel htmlFor={`door-${field}`}>
                  {label} ({moneyOf(door)})
                </FieldLabel>
                <Input
                  id={`door-${field}`}
                  className="max-md:h-11"
                  inputMode="decimal"
                  autoComplete="off"
                  value={draft[field]}
                  disabled={disabled}
                  aria-invalid={problem !== null}
                  onChange={(event) => onChange({ [field]: event.target.value })}
                />
              </Field>
            ))}
          </div>
          {problem ? <FieldError>{problem}</FieldError> : null}
        </div>
      ) : null}
    </div>
  );
}

/** The door's code: a new one to set, and the one in use, shown only when asked for. */
function DoorCode({
  door,
  isAdmin,
  value,
  problem,
  onChange,
}: {
  door: Door;
  isAdmin: boolean;
  value: string;
  problem: string | null;
  onChange: (code: string) => void;
}) {
  // Held here only, never in the page's cache, and gone when the page is.
  const [seen, setSeen] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const set = door.code;
  async function show() {
    setFailed(null);
    try {
      setSeen((await callOp("door.code.get", { location: door.location.id })).code);
    } catch (error) {
      setFailed(errorMessage(error));
    }
  }
  return (
    <div className="flex flex-col gap-3">
      {set ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="min-w-0 flex-1 text-sm">
            {seen ? (
              <span className="font-mono text-lg">{seen}</span>
            ) : (
              <>
                Changed on {formatDate(set.setAt)}
                {set.setBy ? ` by ${set.setBy}` : ""}
              </>
            )}
          </p>
          {isAdmin ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="max-md:min-h-11"
              onClick={() => (seen ? setSeen(null) : void show())}
            >
              {seen ? "Hide code" : "Show code"}
            </Button>
          ) : null}
        </div>
      ) : null}
      {failed ? <FieldError>{failed}</FieldError> : null}
      {isAdmin ? (
        <Field className="gap-1.5">
          <FieldLabel htmlFor="door-code">{set ? "New door code" : "Door code"}</FieldLabel>
          <Input
            id="door-code"
            className="w-44 max-md:h-11"
            value={value}
            maxLength={12}
            autoComplete="off"
            spellCheck={false}
            aria-invalid={problem !== null}
            aria-describedby="door-code-says"
            onChange={(event) => {
              setSeen(null);
              onChange(event.target.value);
            }}
          />
          <p id="door-code-says" className="text-sm text-muted-foreground">
            {set
              ? "Change it on the door first. The app shows the new one as soon as you save."
              : "What people press on the keypad."}
          </p>
          {problem ? <FieldError>{problem}</FieldError> : null}
        </Field>
      ) : null}
    </div>
  );
}

/** What they sign first, set where every document is (Settings → Agreements). */
function Documents({ titles, none }: { titles: string[]; none: string }) {
  return (
    <p className="py-2 text-sm">
      {titles.length ? `They sign ${titles.join(" and ")} first.` : none}{" "}
      <Link to="/settings/agreements" className="text-primary-ink underline">
        {titles.length ? "Change in Agreements" : "Add one in Agreements"}
      </Link>
    </p>
  );
}

function HelpField({
  id,
  label,
  value,
  max,
  type = "text",
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  value: string | null;
  max: number;
  type?: "text" | "tel";
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <Field need="optional" className="gap-1.5">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        type={type}
        className="max-md:h-11"
        value={value ?? ""}
        maxLength={max}
        disabled={disabled}
        autoComplete="off"
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

const GETS_IN_WORDS: { value: GetsIn; label: string }[] = [
  { value: "open", label: "Any time we're open" },
  { value: "staffed", label: "When someone is on" },
  { value: "hours", label: "Set hours" },
  { value: "bookings", label: "Only for their bookings" },
  { value: "never", label: "It doesn't get them in" },
];

function PlanRow({
  plan,
  draft,
  problem,
  opensBefore,
  disabled,
  onChange,
}: {
  plan: Plan;
  draft: PlanDraft | undefined;
  problem: string | undefined;
  opensBefore: number;
  disabled: boolean;
  onChange: (draft: PlanDraft) => void;
}) {
  if (!draft) return null;
  const set = (change: Partial<PlanDraft>) => onChange({ ...draft, ...change });
  return (
    <div>
      <ChoiceRow
        title={plan.name}
        line={
          draft.getsIn === "bookings"
            ? opensBefore
              ? `From ${opensBefore} minutes before, until it ends`
              : "From when it starts, until it ends"
            : undefined
        }
        value={draft.getsIn}
        options={GETS_IN_WORDS}
        disabled={disabled}
        onChange={(getsIn) => set({ getsIn })}
      />
      {draft.getsIn === "hours" ? (
        <div className="flex flex-col gap-2 pb-3">
          <HoursRows
            label={plan.name}
            value={draft.hours}
            onChange={(hours) => set({ hours })}
            disabled={disabled}
          />
          {problem ? <FieldError>{problem}</FieldError> : null}
        </div>
      ) : null}
      {draft.getsIn === "never" || draft.getsIn === "staffed" ? null : (
        <SettingSentence
          className="pb-3"
          control="switch"
          before="Also when nobody is on"
          checked={draft.alone}
          switchProps={{
            checked: draft.alone,
            onCheckedChange: (alone) => set({ alone }),
            disabled,
            "aria-label": `${plan.name}, also when nobody is on`,
          }}
        />
      )}
    </div>
  );
}
