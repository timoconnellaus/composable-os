// Settings → Proof for prices (stage 170, ADR 2301; mock-up: .kim/mockups/gym/offers/gym.html,
// "Proof for prices"): the kinds of card the business takes (Student, Senior, people who work at a
// company), what someone shows for each and how long a yes lasts. A price or an offer then says
// "People with proof". Admins change them; stopping one leaves what people already have.
import type { CoreOutput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { SelectItem } from "@composable-os/ui/components/select";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute } from "@tanstack/react-router";
import { PlusIcon } from "lucide-react";
import { useId, useState } from "react";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/proof")({
  staticData: { pageWidth: "narrow", skeleton: "list" },
  loader: (page) => opensWith(page, [read("proof.kinds", { closed: true })]),
  component: ProofSettingsPage,
});

type Kind = CoreOutput<"proof.kinds">["items"][number];

const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const LASTS = [3, 6, 12, 24, 36];
const monthsWords = (months: number) =>
  months === 1
    ? "1 month"
    : months % 12 === 0 && months > 12
      ? `${months / 12} years`
      : `${months} months`;

/** How long a yes lasts, in words: "Lasts 12 months", "Lasts until 31 December". */
export function lastsWords(kind: Pick<Kind, "lasts" | "months" | "untilMonth" | "untilDay">) {
  return kind.lasts === "until" && kind.untilMonth && kind.untilDay
    ? `Lasts until ${kind.untilDay} ${MONTHS[kind.untilMonth - 1]}`
    : `Lasts ${monthsWords(kind.months ?? 12)}`;
}

function ProofSettingsPage() {
  const { isAdmin } = Route.useRouteContext();
  const kinds = useOp("proof.kinds", { closed: true });
  const setOpen = useOpMutation("proof.kind.setOpen", { invalidates: ["proof."] });
  const [editing, setEditing] = useState<string | null>(null);
  const items = kinds.data?.items ?? [];

  async function put(kind: Kind, open: boolean) {
    try {
      await setOpen.mutateAsync({ id: kind.id, open });
      toast.success(open ? `You take ${kind.name} again` : `You no longer take ${kind.name}`);
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <PageLayout
      title="Proof for prices"
      back={{ to: "/settings", label: "Settings" }}
      description="The cards people show for a price that isn't for everyone. They keep the price until the last day you give, and we email them 4 weeks before."
      actions={
        isAdmin && editing === null ? (
          <Button className="max-md:h-11" onClick={() => setEditing("new")}>
            <PlusIcon />
            New kind of proof
          </Button>
        ) : undefined
      }
    >
      {isAdmin ? null : (
        <p className="text-sm text-muted-foreground">Only admins can change these.</p>
      )}
      {editing === "new" ? <KindForm onDone={() => setEditing(null)} /> : null}
      {kinds.isError ? (
        <ErrorState
          title="Kinds of proof could not be loaded"
          error={kinds.error}
          onRetry={() => void kinds.refetch()}
        />
      ) : kinds.isPending ? (
        <Skeleton className="h-24" />
      ) : items.length === 0 && editing !== "new" ? (
        <p className="text-sm text-muted-foreground">
          None yet. Add one, such as Senior or a company you have a deal with, then pick it on a
          price or an offer.
        </p>
      ) : (
        <ul className="grid gap-3">
          {items.map((kind) =>
            editing === kind.id ? (
              <li key={kind.id}>
                <KindForm kind={kind} onDone={() => setEditing(null)} />
              </li>
            ) : (
              <li
                key={kind.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4"
              >
                <div className="grid min-w-0 gap-0.5">
                  <span className="font-medium">{kind.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {[kind.state === "closed" ? "No longer taken" : lastsWords(kind), kind.ask]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
                {isAdmin ? (
                  <div className="flex flex-wrap gap-2">
                    {kind.state === "open" ? (
                      <Button
                        variant="outline"
                        className="max-md:h-11"
                        aria-label={`Change ${kind.name}`}
                        onClick={() => setEditing(kind.id)}
                      >
                        Change
                      </Button>
                    ) : null}
                    <Button
                      variant="ghost"
                      className="max-md:h-11"
                      disabled={setOpen.isPending}
                      aria-label={
                        kind.state === "open"
                          ? `Stop taking ${kind.name}`
                          : `Take ${kind.name} again`
                      }
                      onClick={() => void put(kind, kind.state !== "open")}
                    >
                      {kind.state === "open" ? "Stop taking" : "Take again"}
                    </Button>
                  </div>
                ) : null}
              </li>
            ),
          )}
        </ul>
      )}
    </PageLayout>
  );
}

const DAY = "day";

function KindForm({ kind, onDone }: { kind?: Kind; onDone: () => void }) {
  const id = useId();
  const save = useOpMutation("proof.kind.save", { invalidates: ["proof."] });
  const [name, setName] = useState(kind?.name ?? "");
  const [ask, setAsk] = useState(kind?.ask ?? "");
  const [lasts, setLasts] = useState(kind?.lasts === "until" ? DAY : String(kind?.months ?? 12));
  const [month, setMonth] = useState(String(kind?.untilMonth ?? 12));
  const [day, setDay] = useState(String(kind?.untilDay ?? 31));
  const [problem, setProblem] = useState<string | null>(null);
  const usual = [...new Set([...LASTS, kind?.months ?? 12])].sort((a, b) => a - b);
  const days = new Date(Date.UTC(2028, Number(month), 0)).getUTCDate();

  async function submit() {
    if (!name.trim()) {
      setProblem("Add a name, such as Senior");
      return;
    }
    try {
      await save.mutateAsync({
        ...(kind ? { id: kind.id } : {}),
        name: name.trim(),
        ...(ask.trim() ? { ask: ask.trim() } : {}),
        ...(lasts === DAY
          ? { lasts: "until", untilMonth: Number(month), untilDay: Math.min(Number(day), days) }
          : { lasts: "months", months: Number(lasts) }),
      });
      toast.success("Saved");
      onDone();
    } catch (error) {
      setProblem(errorMessage(error));
    }
  }

  return (
    <Form
      className="grid gap-4 rounded-lg border border-border bg-card p-4"
      aria-label={kind ? `Change ${kind.name}` : "New kind of proof"}
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <Field className="gap-1.5">
        <FieldLabel htmlFor={`${id}-name`}>Name</FieldLabel>
        <Input
          id={`${id}-name`}
          className="max-md:h-11"
          maxLength={60}
          autoComplete="off"
          aria-invalid={problem && !name.trim() ? true : undefined}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setProblem(null);
          }}
        />
      </Field>
      <Field need="optional" className="gap-1.5">
        <FieldLabel htmlFor={`${id}-ask`}>What they show</FieldLabel>
        <Input
          id={`${id}-ask`}
          className="max-md:h-11"
          maxLength={200}
          autoComplete="off"
          value={ask}
          onChange={(event) => setAsk(event.target.value)}
        />
      </Field>
      <div className="grid gap-1">
        <SettingSentence
          before="A yes lasts"
          hasAfter={false}
          value={lasts === DAY ? "until a day of the year" : monthsWords(Number(lasts))}
          selectTriggerProps={{ value: lasts, onValueChange: setLasts }}
          selectTriggerChildren={
            <>
              {usual.map((months) => (
                <SelectItem key={months} value={String(months)}>
                  {monthsWords(months)}
                </SelectItem>
              ))}
              <SelectItem value={DAY}>until a day of the year</SelectItem>
            </>
          }
        />
        {lasts === DAY ? (
          <div className="flex flex-wrap gap-x-4">
            <SettingSentence
              before="Until the end of"
              hasAfter={false}
              value={String(Math.min(Number(day), days))}
              selectTriggerProps={{
                value: String(Math.min(Number(day), days)),
                onValueChange: setDay,
                "aria-label": "Day",
              }}
              selectTriggerChildren={Array.from({ length: days }, (_, at) => String(at + 1)).map(
                (n) => (
                  <SelectItem key={n} value={n}>
                    {n}
                  </SelectItem>
                ),
              )}
            />
            <SettingSentence
              before=""
              hasAfter={false}
              value={MONTHS[Number(month) - 1] ?? ""}
              selectTriggerProps={{ value: month, onValueChange: setMonth, "aria-label": "Month" }}
              selectTriggerChildren={MONTHS.map((label, at) => (
                <SelectItem key={label} value={String(at + 1)}>
                  {label}
                </SelectItem>
              ))}
            />
          </div>
        ) : null}
      </div>
      {problem ? <FieldError>{problem}</FieldError> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" className="max-md:h-11" disabled={save.isPending}>
          Save
        </Button>
        <Button type="button" variant="outline" className="max-md:h-11" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </Form>
  );
}
