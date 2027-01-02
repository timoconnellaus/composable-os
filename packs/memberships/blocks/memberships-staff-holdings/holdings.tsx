// For staff (stage 32b): one person's memberships and passes, with what each allows and what is
// left, as the host counts it; giving a pass by hand or voiding one given by hand, with a reason;
// and pausing their membership for a set time or ending a pause (stages 32b and 162: the host holds
// the plan's rules and asks the provider; the membership shows paused once the provider confirms).
// A rule that says no is shown in orange, and staff may go past it with why. Both are a person's own act: the host refuses the assistant, an MCP client and an
// automation (the tools are human only), and staff without the memberships:passes permission.
// A pass may be for some ages (stage 144): the host's refusal is shown in orange, and staff add the
// date of birth or give it anyway.
import { ageRefusal, birthDateErrorWords, dateIn, todayIn } from "@composable-os/client";
import type { MembershipsHooks } from "@composable-os/pack-memberships/client";
import {
  allowsWords,
  changeWords,
  daysOf,
  type Holding,
  leftWords,
  needsRefusalWords,
  pauseErrorWords,
  pauseRule,
  rereadSoon,
  subscriptionStatus,
  worksWhere,
} from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { useRef, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui-card/card.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { type AnywayCall, type AnywayRule, LetPast, passAlso } from "../ui-let-past/let-past.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";

/** What came of asking the payment provider: `sent`, or that it waits or had no clear answer. */
function askedWords(asked: "sent" | "pending" | "unknown", sent: string): string {
  if (asked === "pending") return "It waits for approval. Nothing changes until it is approved.";
  if (asked === "unknown")
    return "The payment provider's answer was lost. Ask again if nothing changes here.";
  return sent;
}

/**
 * The staff screen as the product's admin shows it on a Person (stage 47): `PersonHoldings` with
 * the pass types staff may give read from the host (the staff client's record list), so the
 * admin passes it the person's id and nothing else.
 */
export function PersonMemberships({
  memberships,
  personId,
}: {
  memberships: Parameters<typeof PersonHoldings>[0]["memberships"] &
    Pick<MembershipsHooks, "useStaffPassTypes">;
  personId: string;
}) {
  const types = memberships.useStaffPassTypes();
  if (types.isPending) return <PageSkeleton inPage shape="stack" label="memberships and passes" />;
  const passTypes = (types.data?.items ?? []).map((type) => ({
    id: type.id,
    title: typeof type.values.title === "string" ? type.values.title : "Pass",
  }));
  return <PersonHoldings memberships={memberships} personId={personId} passTypes={passTypes} />;
}

const NOW = "now";

/** Start a pass that waits for staff or a first visit, or move the last day of one that has. */
function MoveDays({
  pass,
  busy,
  onPick,
  onMove,
}: {
  pass: Holding;
  busy: boolean;
  onPick: () => void;
  onMove: (days: { firstDay: string } | { lastDay: string }) => void;
}) {
  const waits = pass.waits !== null;
  const [date, setDate] = useState(waits ? todayIn() : dateIn(pass.until));
  const id = `pass-day-${pass.id}`;
  return (
    <Form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        onMove(waits ? { firstDay: date } : { lastDay: date });
      }}
    >
      <Field need="required" missing="Add the day" className="w-auto gap-1">
        <FieldLabel htmlFor={id}>
          {t(waits ? "gym.memberships.passes.firstDayPick" : "gym.memberships.passes.lastDayLabel")}
        </FieldLabel>
        <Input
          id={id}
          type="date"
          value={date}
          onChange={(e) => {
            onPick();
            setDate(e.target.value);
          }}
        />
      </Field>
      <Button type="submit" variant="outline" disabled={busy}>
        {t(waits ? "gym.memberships.passes.startIt" : "gym.memberships.passes.moveDays")}
      </Button>
    </Form>
  );
}

export function PersonHoldings({
  memberships,
  personId,
  passTypes,
}: {
  memberships: Pick<
    MembershipsHooks,
    | "useHoldings"
    | "useGivePass"
    | "useAddBirthDate"
    | "useVoidPass"
    | "useMovePass"
    | "useSubscriptionsOf"
    | "usePauseSubscription"
    | "useUnpauseSubscription"
  >;
  personId: string;
  /** The pass types staff may give, as the admin lists them (id and title). */
  passTypes: readonly { id: string; title: string }[];
}) {
  const held = memberships.useHoldings(personId);
  const give = memberships.useGivePass();
  const voided = memberships.useVoidPass();
  const move = memberships.useMovePass();
  // A pass of theirs the next one starts straight after; empty: now.
  const [after, setAfter] = useState("");
  const subs = memberships.useSubscriptionsOf(personId);
  const pause = memberships.usePauseSubscription();
  const unpause = memberships.useUnpauseSubscription();
  const [until, setUntil] = useState("");
  // The pause the plan's rules refused: the rules passed so far with the one it was stopped by.
  const [ruled, setRuled] = useState<{
    id: string;
    backOn: string;
    rules: string[];
    message: string;
  } | null>(null);
  const [type, setType] = useState(passTypes[0]?.id ?? "");
  const [reason, setReason] = useState("");
  const [said, setSaid] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // The pass the host would not give at their age or without what it needs first, what it said, and
  // the call it stopped: with the rules staff already passed.
  const [aged, setAged] = useState<{
    passTypeId: string;
    rule: AnywayRule;
    message: string;
    name: string | null;
    tried: AnywayCall | undefined;
  } | null>(null);
  const [ageProblem, setAgeProblem] = useState<string | null>(null);
  const addBirthDate = memberships.useAddBirthDate();
  // Voiding a pass and pausing need the reason too, which is asked for once, in the form at the
  // end. Pressed without one, they go to that box as the form's own button does, and wait there:
  // Enter in the box then does what was pressed, with the reason typed.
  const reasonForm = useRef<HTMLFormElement>(null);
  const waiting = useRef<((why: string) => void) | null>(null);
  const withReason = (run: (why: string) => void) => {
    waiting.current = run;
    reasonForm.current?.requestSubmit();
  };
  if (held.isPending) return <PageSkeleton inPage shape="stack" label="memberships and passes" />;
  if (held.error || !held.data)
    return <FieldError>We could not load their memberships.</FieldError>;

  /** After anything done here: what they hold, and what their plan is doing, read again. */
  const reread = () => rereadSoon(held, subs);

  async function act<T>(run: () => Promise<T>, done: string | ((out: T) => string)) {
    setProblem(null);
    setSaid(null);
    try {
      const out = await run();
      setSaid(typeof done === "string" ? done : done(out));
      reread();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "That did not work");
    }
  }

  async function givePass(passTypeId: string, anyway?: AnywayCall) {
    setProblem(null);
    setAgeProblem(null);
    setSaid(null);
    try {
      await give.mutateAsync({
        personId,
        passTypeId,
        reason,
        ...(after ? { after } : {}),
        ...(anyway ? { anyway } : {}),
      });
      setAged(null);
      setAfter("");
      setSaid("The pass is given.");
      reread();
    } catch (e) {
      const age = ageRefusal(e);
      const without = needsRefusalWords(e);
      const stopped = age
        ? { rule: age.rule, message: age.message, name: age.name }
        : without
          ? { rule: "needs" as const, message: without, name: null }
          : null;
      setAged(stopped ? { passTypeId, ...stopped, tried: anyway } : null);
      if (!stopped) setProblem(e instanceof Error ? e.message : "That did not work");
    }
  }

  async function pauseUntil(id: string, backOn: string, why: string, past: string[] = []) {
    setProblem(null);
    setSaid(null);
    try {
      const out = await pause.mutateAsync({
        id,
        backOn,
        reason: why,
        ...(past.length ? { anyway: { rules: past, reason: why } } : {}),
      });
      setRuled(null);
      setSaid(
        askedWords(
          out.asked,
          "Asked to pause it. It shows paused once the payment provider confirms.",
        ),
      );
      reread();
    } catch (e) {
      const rule = pauseRule(e);
      setRuled(
        rule && !past.includes(rule)
          ? { id, backOn, rules: [...past, rule], message: pauseErrorWords(e) }
          : null,
      );
      if (!rule || past.includes(rule)) setProblem(pauseErrorWords(e));
    }
  }

  async function addDate(passTypeId: string, birthDate: string) {
    setAgeProblem(null);
    try {
      await addBirthDate.mutateAsync({ personId, birthDate });
    } catch (e) {
      setAgeProblem(birthDateErrorWords(e));
      return;
    }
    await givePass(passTypeId);
  }

  const goingOn = held.data.holdings.filter(
    (h) => h.kind === "pass" && h.status === "active" && h.until !== null,
  );

  return (
    <section className="grid gap-4" aria-label="Memberships and passes">
      {held.data.holdings.map((h) => (
        <Card key={h.id} data-kind={h.kind}>
          <CardHeader>
            <CardTitle>{h.title}</CardTitle>
            <CardDescription>
              {[
                t(`gym.memberships.holding.${h.status}`),
                allowsWords(h),
                worksWhere(h, "Home location"),
              ]
                .filter(Boolean)
                .join(" · ")}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-2">
            <p>{leftWords(h)}</p>
            {daysOf(h, "theirs") ? <p className="text-sm">{daysOf(h, "theirs")}</p> : null}
            {h.kind === "pass" && h.status === "active" && (h.waits || h.until) ? (
              <MoveDays
                pass={h}
                busy={move.isPending}
                onPick={() => {
                  waiting.current = null;
                }}
                onMove={(days) => {
                  const go = (reason: string, done: string) =>
                    void act(() => move.mutateAsync({ passId: h.id, reason, ...days }), done);
                  // Starting a pass is what staff are there to do: nobody is asked why.
                  if (h.waits) {
                    go(t("gym.memberships.passes.startedWhy"), t("gym.memberships.passes.started"));
                  } else withReason((why) => go(why, t("gym.memberships.passes.moved")));
                }}
              />
            ) : null}
            {h.kind === "pass" && h.status === "active" ? (
              <Button
                variant="outline"
                disabled={voided.isPending}
                onClick={() =>
                  withReason(
                    (why) =>
                      void act(
                        () => voided.mutateAsync({ passId: h.id, reason: why }),
                        "The pass is void.",
                      ),
                  )
                }
              >
                Void this pass
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ))}
      {(subs.data?.items ?? [])
        .filter((s) => s.state !== "ended" && s.state !== "expired")
        .map((s) => (
          <Card key={s.id} data-kind="subscription">
            <CardHeader>
              <CardTitle>{s.planTitle}</CardTitle>
              <CardDescription>{subscriptionStatus(s)}</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2">
              {changeWords(s) ? <p>{changeWords(s)}</p> : null}
              {s.state === "paused" || s.change?.kind === "pause" ? (
                <Button
                  variant="outline"
                  disabled={unpause.isPending}
                  onClick={() =>
                    withReason(
                      (why) =>
                        void act(
                          () => unpause.mutateAsync({ id: s.id, reason: why }),
                          (out) =>
                            askedWords(
                              out.asked,
                              s.state === "paused"
                                ? "Asked to end the pause. It shows here once the payment provider confirms."
                                : "Asked to withdraw the pause. It shows here once the payment provider confirms.",
                            ),
                        ),
                    )
                  }
                >
                  {s.state === "paused" ? "End the pause now" : "Withdraw the pause"}
                </Button>
              ) : s.state === "active" ? (
                <Form
                  className="flex flex-wrap items-end gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    setRuled(null);
                    withReason((why) => void pauseUntil(s.id, until, why));
                  }}
                >
                  <Field
                    need="required"
                    missing="Choose the day they are back"
                    className="gap-1 w-auto"
                  >
                    <FieldLabel htmlFor={`pause-until-${s.id}`}>Back on</FieldLabel>
                    <Input
                      id={`pause-until-${s.id}`}
                      type="date"
                      value={until}
                      onChange={(e) => {
                        waiting.current = null;
                        setUntil(e.target.value);
                      }}
                    />
                  </Field>
                  <Button type="submit" variant="outline" disabled={pause.isPending}>
                    Pause membership
                  </Button>
                </Form>
              ) : null}
            </CardContent>
          </Card>
        ))}
      <Form
        ref={reasonForm}
        className="grid max-w-sm gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const run = waiting.current;
          waiting.current = null;
          if (run) return run(reason);
          if (!type) return setProblem("Choose a pass");
          void givePass(type);
        }}
      >
        <Field className="gap-2">
          <FieldLabel htmlFor="give-pass-type">Pass to give</FieldLabel>
          <Select
            value={type}
            onValueChange={(next) => {
              waiting.current = null;
              setAged(null);
              setType(next);
            }}
          >
            <SelectTrigger id="give-pass-type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {passTypes.map((one) => (
                <SelectItem key={one.id} value={one.id}>
                  {one.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {goingOn.length ? (
          <Field className="gap-2">
            <FieldLabel htmlFor="give-pass-after">
              {t("gym.memberships.passes.startsFrom")}
            </FieldLabel>
            <Select
              value={after || NOW}
              onValueChange={(next) => {
                waiting.current = null;
                setAfter(next === NOW ? "" : next);
              }}
            >
              <SelectTrigger id="give-pass-after">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NOW}>{t("gym.memberships.passes.afterNow")}</SelectItem>
                {goingOn.map((h) => (
                  <SelectItem key={h.id} value={h.id}>
                    {t("gym.memberships.passes.after", { name: h.title ?? "" })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        ) : null}
        <Field need="required" missing="Add a reason" className="gap-2">
          <FieldLabel htmlFor="give-pass-reason">Why (kept on the pass, or the pause)</FieldLabel>
          <Input
            id="give-pass-reason"
            minLength={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== "Enter" || !waiting.current) return;
              e.preventDefault();
              reasonForm.current?.requestSubmit();
            }}
          />
        </Field>
        {/* Its press gives a pass, whatever was pressed before the reason. */}
        <Button
          type="submit"
          disabled={give.isPending}
          onClick={() => {
            waiting.current = null;
          }}
        >
          Give pass
        </Button>
      </Form>
      {aged ? (
        <LetPast
          key={aged.message}
          className="max-w-sm"
          message={aged.message}
          action="Give it anyway"
          birthDate={
            aged.rule === "birth_date_needed"
              ? {
                  name: aged.name,
                  action: "Add and give the pass",
                  onAdd: (date) => void addDate(aged.passTypeId, date),
                }
              : null
          }
          problem={ageProblem}
          busy={give.isPending || addBirthDate.isPending}
          onLetPast={(why) => void givePass(aged.passTypeId, passAlso(aged.tried, aged.rule, why))}
        />
      ) : null}
      {ruled ? (
        <LetPast
          key={ruled.message}
          className="max-w-sm"
          message={ruled.message}
          action="Pause it anyway"
          reasonNeeded
          busy={pause.isPending}
          onLetPast={(why) => void pauseUntil(ruled.id, ruled.backOn, why, ruled.rules)}
        />
      ) : null}
      {said ? <p role="status">{said}</p> : null}
      {problem ? <FieldError>{problem}</FieldError> : null}
    </section>
  );
}
