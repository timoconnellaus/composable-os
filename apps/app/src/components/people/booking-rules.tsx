// What one person can book (stage 146, ADR 2063), in the Bookings tab of their page, and the way to
// put them on hold: "Only [Mobility] [Yoga Flow]", "+ Certain hours", "until [we say so]". Only
// someone with people:hold gets it, and only where the business has something to book. Drawn from
// .kim/mockups/gym/on-hold/what-they-can-book.html (the gym's drawings, a person's page).
//
// The host enforces it wherever they book, says the one sentence shown here, and lets staff book
// them anyway with a reason. Their membership and what they pay stay as they are.
import { dateIn } from "@composable-os/client";
import type { CoreInput, CoreOutput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import { FieldError, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { Picker } from "@composable-os/ui/components/picker";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { WEEK_DAYS, WeekdayButtons } from "@composable-os/ui/components/weekly-times";
import { Link } from "@tanstack/react-router";
import { PlusIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { nextDay } from "#/lib/format";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { useBusinessZone } from "./hold-access.tsx";
import { UntilSentence } from "./hold-until.tsx";

type LimitData = CoreOutput<"person.limit.get">;
type LimitInput = CoreInput<"person.limit.set">;

interface Hours {
  key: string;
  days: string[];
  from: string;
  to: string;
}

/** What is being chosen: the things as `object/id`, so one list can hold every kind. */
interface Draft {
  only: string[];
  hours: Hours[];
  /** Null: until staff say so. */
  until: string | null;
}

const keyOf = (thing: { object: string; id: string }) => `${thing.object}/${thing.id}`;

/** What is kept now, as the form holds it. */
export function draftOf(limit: LimitData["limit"], zone: string): Draft {
  return {
    only: (limit?.only ?? []).map(keyOf),
    hours: (limit?.hours ?? []).map((h, i) => ({
      key: `kept-${i}`,
      days: h.days.flatMap((d) => WEEK_DAYS[d - 1]?.value ?? []),
      from: h.from,
      // A time box has no 24:00: the end of the day is shown as its last minute.
      to: h.to === "24:00" ? "23:59" : h.to,
    })),
    until: limit?.until ? dateIn(limit.until, zone) : null,
  };
}

/** What is wrong with it, in words, or null. */
export function limitProblem(draft: Draft): string | null {
  if (draft.hours.some((h) => !h.days.length)) return "Choose the days";
  if (draft.hours.some((h) => !h.from || !h.to)) return "Enter when the hours start and end";
  if (draft.hours.some((h) => h.to <= h.from)) return "The hours must end after they start";
  if (draft.until === "") return "Choose the day it ends";
  return null;
}

/** The operation's input; null when nothing limits them any more. */
export function limitInput(personId: string, draft: Draft): LimitInput | null {
  if (!draft.only.length && !draft.hours.length) return null;
  return {
    personId,
    only: draft.only.map((key) => {
      const at = key.indexOf("/");
      return { object: key.slice(0, at), id: key.slice(at + 1) };
    }),
    hours: draft.hours.map((h) => ({
      days: h.days.map((day) => WEEK_DAYS.findIndex((d) => d.value === day) + 1),
      from: h.from,
      to: h.to === "23:59" ? "24:00" : h.to,
    })),
    ...(draft.until ? { until: draft.until } : {}),
  };
}

export function BookingRules({ personId, name }: { personId: string; name: string }) {
  const limit = useOp("person.limit.get", { personId });
  const zone = useBusinessZone();
  if (limit.isError) return <FieldError>{errorMessage(limit.error)}</FieldError>;
  if (!limit.data || !zone) return <Skeleton className="h-24" />;
  return (
    <LimitForm
      // Drawn again from what is kept once it is saved or cleared.
      key={JSON.stringify(limit.data.limit)}
      personId={personId}
      name={name}
      data={limit.data}
      zone={zone}
    />
  );
}

function LimitForm({
  personId,
  name,
  data,
  zone,
}: {
  personId: string;
  name: string;
  data: LimitData;
  zone: string;
}) {
  const kept = draftOf(data.limit, zone);
  const [draft, setDraft] = useState(kept);
  const [problem, setProblem] = useState<string | null>(null);
  const save = useOpMutation("person.limit.set");
  const clear = useOpMutation("person.limit.clear");
  // Only where the business has turned health holds on (stage 177).
  const hurt = useOp("health.hurt.choices", {}, { staleTime: 5 * 60_000 });
  const busy = save.isPending || clear.isPending;
  const change = (next: Partial<Draft>) => {
    setProblem(null);
    setDraft((d) => ({ ...d, ...next }));
  };
  const setHours = (key: string, next: Partial<Hours>) =>
    change({ hours: draft.hours.map((h) => (h.key === key ? { ...h, ...next } : h)) });
  const options = data.choices.flatMap((choice) =>
    choice.items.map((item) => ({ value: `${choice.object}/${item.id}`, label: item.title })),
  );
  const input = limitInput(personId, draft);
  const dirty = JSON.stringify(input) !== JSON.stringify(limitInput(personId, kept));

  async function onSave() {
    const wrong = input ? limitProblem(draft) : null;
    setProblem(wrong);
    if (wrong) return;
    try {
      if (input) await save.mutateAsync(input);
      else await clear.mutateAsync({ personId });
      toast.success(input ? "Saved" : `${name} can book anything again`);
    } catch (error) {
      setProblem(errorMessage(error));
    }
  }

  return (
    <Form
      className="grid gap-3"
      aria-label={`What ${name} can book`}
      onSubmit={(event) => {
        event.preventDefault();
        void onSave();
      }}
    >
      {options.length ? (
        <div className="grid gap-1.5">
          <span className="text-sm">Only</span>
          <Picker
            label={`What ${name} can book`}
            options={options}
            value={draft.only}
            onValueChange={(only) => change({ only })}
          />
        </div>
      ) : null}
      {draft.hours.map((h, i) => {
        const nth = draft.hours.length > 1 ? ` ${i + 1}` : "";
        return (
          <fieldset
            key={h.key}
            aria-label={`Hours${nth}`}
            className="flex min-w-0 flex-col gap-2 rounded-md border p-3"
          >
            <WeekdayButtons
              value={h.days}
              label={`Days${nth}`}
              onChange={(days) => setHours(h.key, { days })}
            />
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="flex items-center gap-2">
                <span className="max-md:w-9">from</span>
                <Input
                  type="time"
                  className="w-32 shrink-0 max-md:h-11 max-md:w-36"
                  aria-label={`From${nth}`}
                  value={h.from}
                  onChange={(event) => setHours(h.key, { from: event.target.value })}
                />
              </span>
              <span className="flex items-center gap-2">
                <span className="max-md:w-9">to</span>
                <Input
                  type="time"
                  className="w-32 shrink-0 max-md:h-11 max-md:w-36"
                  aria-label={`To${nth}`}
                  value={h.to}
                  onChange={(event) => setHours(h.key, { to: event.target.value })}
                />
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="ml-auto shrink-0 text-muted-foreground max-md:size-11"
                aria-label={`Remove hours${nth}`}
                onClick={() => change({ hours: draft.hours.filter((x) => x.key !== h.key) })}
              >
                <XIcon />
              </Button>
            </div>
          </fieldset>
        );
      })}
      {input ? (
        <UntilSentence
          before="until"
          day={draft.until}
          onDayChange={(until) => change({ until })}
          first={nextDay(zone)}
          label="The day it ends"
          invalid={problem !== null && draft.until === ""}
        />
      ) : null}
      {input ? (
        <p className="text-sm text-muted-foreground">
          {`When ${name} tries to book anything else: "${data.message}"`}
        </p>
      ) : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
      <div className="flex flex-wrap items-center gap-2">
        {dirty ? (
          <Button type="submit" size="sm" className="max-md:h-11" disabled={busy}>
            Save
          </Button>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="max-md:h-11"
          onClick={() =>
            change({
              hours: [
                ...draft.hours,
                { key: crypto.randomUUID(), days: [], from: "09:00", to: "17:00" },
              ],
            })
          }
        >
          <PlusIcon />
          Certain hours
        </Button>
        <Button asChild variant="ghost" size="sm" className="max-md:h-11">
          <Link to="/people/$id/hold" params={{ id: personId }}>
            <PlusIcon />
            Put on hold
          </Link>
        </Button>
        {hurt.data?.on ? (
          <Button asChild variant="ghost" size="sm" className="max-md:h-11">
            <Link to="/people/$id/hurt" params={{ id: personId }}>
              <PlusIcon />
              They got hurt here
            </Link>
          </Button>
        ) : null}
      </div>
    </Form>
  );
}
