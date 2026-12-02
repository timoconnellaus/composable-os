// My availability (stage 45 step 7), for every rostered person: the times I said I cannot work
// (leave and other one-off times, and regular time off such as every Wednesday afternoon), to add
// and to end. Nobody approves it. Only I and whoever rosters ever see it: other staff see nothing,
// not even that I am away.
//
// When I add time off over shifts I am already on, they stay mine (the host lists them in its
// answer, and tells whoever rosters), and this offers them in one step. What I write about my time
// off (the note) is forgotten once the call is over and when I leave the page; it is read back only
// on this screen, and kept in the app's cache no longer than it is shown.
import {
  type AwayAnswer,
  type AwayInput,
  awayKind,
  awayTimes,
  awayWhen,
  forgetAfter,
  type RosteringHooks,
  type RosterRefusal,
  rosterRefusal,
  shiftTime,
  WEEKDAYS,
  type Weekday,
} from "@composable-os/pack-rostering/client";
import { type FormEvent, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  DatePicker,
  DateTimeRangePicker,
  TimePicker,
} from "../ui-date-time-picker/date-time-picker.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel, FieldLegend, FieldSet } from "../ui-field/field.tsx";
import { useForgetOnLeave } from "../ui-hooks/use-forget-on-leave.ts";
import { Input } from "../ui-input/input.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";

type Hooks = Pick<RosteringHooks, "useMe" | "useMyAway" | "useAway" | "useBack" | "useOffer">;

interface AwayForm {
  kind: "leave" | "other" | "regular";
  /** A one-off time's start and end as picked (moments), whole days when `allDay`. */
  when: { startsAt: string; endsAt: string };
  allDay: boolean;
  /** A regular time's hours. */
  startTime: string;
  endTime: string;
  weekdays: Weekday[];
  fromDate: string;
  untilDate: string;
  note: string;
}

const EMPTY: AwayForm = {
  kind: "leave",
  when: { startsAt: "", endsAt: "" },
  allDay: true,
  startTime: "00:00",
  endTime: "23:59",
  weekdays: [],
  fromDate: "",
  untilDate: "",
  note: "",
};

/** What the form asks the host for (the host checks it, and says what is wrong). */
function inputOf(form: AwayForm, zone: string): AwayInput {
  const note = form.note.trim() ? { note: form.note.trim() } : {};
  if (form.kind === "regular") {
    return {
      kind: "regular",
      weekdays: form.weekdays,
      startTime: form.startTime,
      endTime: form.endTime,
      fromDate: form.fromDate,
      ...(form.untilDate ? { untilDate: form.untilDate } : {}),
      ...note,
    };
  }
  return {
    kind: form.kind,
    ...awayTimes(form.when, form.allDay, zone),
    ...note,
  };
}

export function MyAvailability({
  rostering,
  locale = "en-AU",
}: {
  rostering: Hooks;
  locale?: string;
}) {
  const me = rostering.useMe();
  const list = rostering.useMyAway({});
  const away = rostering.useAway();
  const back = rostering.useBack();
  const offer = rostering.useOffer();
  const [form, setForm] = useState<AwayForm>(EMPTY);
  const [answer, setAnswer] = useState<AwayAnswer | null>(null);
  const [offered, setOffered] = useState<string[]>([]);
  const [refusal, setRefusal] = useState<RosterRefusal | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  // Hidden when the page is left, and until it is read again when it comes back.
  const [hidden, setHidden] = useState(false);
  const id = useId();
  useForgetOnLeave(
    () => {
      setForm(EMPTY);
      setAnswer(null);
      setHidden(true);
    },
    () => void Promise.resolve(list.refetch?.()).then(() => setHidden(false)),
  );
  if (me.isPending) return <p aria-busy="true">Loading your availability…</p>;
  if (me.error || !me.data) return <FieldError>{rosterRefusal(me.error).message}</FieldError>;
  const zone = me.data.zone;
  const set = (patch: Partial<AwayForm>) => setForm((f) => ({ ...f, ...patch }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setRefusal(null);
    setSaid(null);
    setAnswer(null);
    setOffered([]);
    try {
      const made = await forgetAfter(away, inputOf(form, zone));
      setAnswer(made);
      setForm(EMPTY);
      setSaid("Saved. Only you and whoever rosters can see it.");
    } catch (error) {
      setRefusal(rosterRefusal(error));
    }
    await list.refetch?.();
  }

  async function remove(itemId: string) {
    setRefusal(null);
    setSaid(null);
    try {
      await back.mutateAsync({ id: itemId });
      setSaid("Removed.");
    } catch (error) {
      setRefusal(rosterRefusal(error));
    }
    await list.refetch?.();
  }

  async function offerShift(object: string, shiftId: string) {
    setRefusal(null);
    try {
      await offer.mutateAsync({ object, id: shiftId });
      setOffered((o) => [...o, shiftId]);
    } catch (error) {
      setRefusal(rosterRefusal(error));
    }
  }

  const f = (name: string) => `${id}-${name}`;
  return (
    <section className="grid gap-4" aria-labelledby={f("h")}>
      <h2 id={f("h")} className="text-lg font-medium">
        My availability
      </h2>
      <p className="text-sm text-muted-foreground">Only you and whoever rosters see this.</p>
      {said ? (
        <p role="status" className="text-sm">
          {said}
        </p>
      ) : null}
      {refusal ? <FieldError data-refusal={refusal.kind}>{refusal.message}</FieldError> : null}
      {answer?.count ? (
        <section className="grid gap-2 rounded-md border p-3" aria-label="Your shifts then">
          <p className="text-sm">
            You are on {answer.count} shift{answer.count === 1 ? "" : "s"} then. They stay yours
            until someone takes them: offer them now?
          </p>
          <ul className="grid gap-1">
            {answer.shifts.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <span>
                  {s.title}, {shiftTime(s, zone, { withDate: true, locale })}
                </span>
                {offered.includes(s.id) ? (
                  <span>Offered</span>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={offer.isPending}
                    aria-label={`Offer ${s.title}`}
                    onClick={() => offerShift(s.object, s.id)}
                  >
                    Offer
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <form
        className="grid gap-3 rounded-md border p-3"
        onSubmit={submit}
        aria-label="Add time off"
      >
        <FieldSet className="gap-1">
          <FieldLegend variant="label" className="mb-1">
            What kind
          </FieldLegend>
          <RadioGroup
            className="gap-1"
            value={form.kind}
            onValueChange={(kind) => set({ kind: kind as typeof form.kind })}
          >
            {(["leave", "other", "regular"] as const).map((kind) => (
              <Field key={kind} orientation="horizontal" className="min-h-11">
                <RadioGroupItem id={f(`kind-${kind}`)} value={kind} />
                <FieldLabel htmlFor={f(`kind-${kind}`)} className="font-normal">
                  {kind === "leave"
                    ? "Leave"
                    : kind === "other"
                      ? "Another one-off time"
                      : "Every week"}
                </FieldLabel>
              </Field>
            ))}
          </RadioGroup>
        </FieldSet>
        {form.kind === "regular" ? (
          <>
            <FieldSet className="gap-1">
              <FieldLegend variant="label" className="mb-1">
                Days
              </FieldLegend>
              <ToggleGroup
                type="multiple"
                variant="outline"
                spacing={1}
                className="flex-wrap"
                aria-label="Days"
                value={form.weekdays.map(String)}
                onValueChange={(days) =>
                  set({
                    weekdays: WEEKDAYS.map(([value]) => value).filter((d) =>
                      days.includes(String(d)),
                    ),
                  })
                }
              >
                {WEEKDAYS.map(([value, label]) => (
                  <ToggleGroupItem key={value} value={String(value)}>
                    {label}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            </FieldSet>
            <div className="grid gap-2 sm:grid-cols-2">
              <Field className="gap-1">
                <FieldLabel htmlFor={f("st")}>From</FieldLabel>
                <TimePicker
                  id={f("st")}
                  value={form.startTime}
                  onValueChange={(v) => set({ startTime: v })}
                  required
                />
              </Field>
              <Field className="gap-1">
                <FieldLabel htmlFor={f("et")}>Until</FieldLabel>
                <TimePicker
                  id={f("et")}
                  value={form.endTime}
                  onValueChange={(v) => set({ endTime: v })}
                  required
                />
              </Field>
              <Field className="gap-1">
                <FieldLabel htmlFor={f("fd")}>Starting on</FieldLabel>
                <DatePicker
                  id={f("fd")}
                  value={form.fromDate}
                  onValueChange={(v) => set({ fromDate: v })}
                  required
                />
              </Field>
              <Field className="gap-1">
                <FieldLabel htmlFor={f("ud")}>Ending on (optional)</FieldLabel>
                <DatePicker
                  id={f("ud")}
                  value={form.untilDate}
                  onValueChange={(v) => set({ untilDate: v })}
                  min={form.fromDate || undefined}
                  placeholder="No end"
                />
              </Field>
            </div>
          </>
        ) : (
          <Field className="gap-1">
            <FieldLabel htmlFor={f("when")}>When</FieldLabel>
            <DateTimeRangePicker
              id={f("when")}
              label="Away"
              zone={zone}
              value={form.when}
              onValueChange={({ allDay, ...when }) => set({ when, allDay })}
              defaultAllDay
            />
          </Field>
        )}
        <TextField
          id={f("note")}
          label="Note (optional, seen by you and whoever rosters)"
          value={form.note}
          maxLength={500}
          onChange={(v) => set({ note: v })}
        />
        <Button
          type="submit"
          disabled={away.isPending || (form.kind !== "regular" && !form.when.endsAt)}
        >
          Add time off
        </Button>
      </form>
      <section className="grid gap-2" aria-label="My time off">
        <h3 className="text-sm font-medium">My time off</h3>
        {list.isPending || hidden ? <p aria-busy="true">Loading…</p> : null}
        {list.error ? <FieldError>{rosterRefusal(list.error).message}</FieldError> : null}
        {list.data && !hidden && !list.data.items.length ? (
          <EmptyState
            title="No time off from today on"
            noFirstStep="all-done"
            description="Time off you add above shows here."
            className="py-4 md:py-4"
          />
        ) : null}
        {!hidden ? (
          <ul className="grid gap-2">
            {(list.data?.items ?? []).map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm"
              >
                <span>
                  <strong>{awayKind(item.kind)}</strong> · {awayWhen(item, locale)}
                  {item.note ? (
                    <span className="block text-muted-foreground">{item.note}</span>
                  ) : null}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={back.isPending}
                  aria-label={`End ${awayKind(item.kind).toLowerCase()}: ${awayWhen(item, locale)}`}
                  onClick={() => remove(item.id)}
                >
                  End
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </section>
  );
}

function TextField({
  id,
  label,
  value,
  onChange,
  maxLength,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
}) {
  return (
    <Field className="gap-1">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        value={value}
        maxLength={maxLength}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}
