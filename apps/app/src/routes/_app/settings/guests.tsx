// Settings → Guests (stage 181, ADR 2410): whether members can bring somebody, how many and how
// often, what it costs, the free ones each plan gives, and the class types and rooms that differ. A
// set-up page, each choice saved as it is made, with what a member sees beside it. Built from
// .kim/mockups/gym/guests/gym-screens.html, screen guests.
import type { CoreInput, CoreOutput } from "@composable-os/core";
import { renderTerms } from "@composable-os/sdk/messages";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import {
  Field,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { RecordSection } from "@composable-os/ui/components/record";
import { SelectItem } from "@composable-os/ui/components/select";
import {
  SettingChoice,
  SettingLine,
  SettingSentence,
} from "@composable-os/ui/components/setting-sentence";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { GuestPreview } from "#/components/guests/guest-preview";
import {
  limitChoices,
  limitKey,
  limitWords,
  PRICE_WORDS,
  timesWords,
} from "#/components/guests/words";
import { PageLayout } from "#/components/layout/page-layout";
import { fromMajorInput, toMajorInput } from "#/lib/money";
import { opensWith, read } from "#/lib/page-reads";
import { useGlossary } from "#/lib/places";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/guests")({
  staticData: { pageWidth: "standard", skeleton: "form" },
  loader: (page) => opensWith(page, [read("guest.settings", {})]),
  component: GuestsPage,
});

type Settings = CoreOutput<"guest.settings">;
type Change = CoreInput<"guest.updateSettings">;
type PlanRule = Settings["plans"][number];
/** Fills in the business's own word for a member. */
function useSay() {
  const glossary = useGlossary();
  return (words: string) => renderTerms(words, glossary);
}

type Save = (change: Change) => Promise<boolean>;

const ANY = "any";
const NO = "no";
const TIMES = [1, 2, 3, 4, 5, 6, 10, 12];
const AT_ONCE = [1, 2, 3, 4, 5];
const FREE = [1, 2, 3, 4, 6, 12];
const AGES = [5, 12, 13, 14, 15, 16, 18];
/** The usual choices, with the one held now where it is another. */
const withHeld = (offered: readonly number[], held: number | null) =>
  [...new Set([...offered, ...(held ? [held] : [])])].sort((a, b) => a - b);

function GuestsPage() {
  const { isAdmin } = Route.useRouteContext();
  const say = useSay();
  const settings = useOp("guest.settings", {});
  const update = useOpMutation("guest.updateSettings", { invalidates: ["guest."] });
  const back = { to: "/settings" as const, label: "Settings" };
  const save: Save = async (change) => {
    try {
      await update.mutateAsync(change);
      toast.success("Saved");
      return true;
    } catch (error) {
      toast.error(errorMessage(error));
      return false;
    }
  };
  if (!settings.data) {
    return (
      <PageLayout title="Guests" back={back}>
        {settings.isError ? (
          <ErrorState
            title="These settings could not be loaded"
            error={settings.error}
            onRetry={() => void settings.refetch()}
          />
        ) : (
          <Skeleton className="h-64" aria-busy="true" />
        )}
      </PageLayout>
    );
  }
  const now = settings.data;
  const locked = !isAdmin || update.isPending;
  const plans = now.choices.plans.filter((p) => !p.pass);
  const passes = now.choices.plans.filter((p) => p.pass);
  return (
    <PageLayout title="Guests" back={back}>
      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        <div className="grid w-full max-w-172 gap-8">
          <SettingSentence
            control="switch"
            before={say("{Term:customers} can bring a guest")}
            hasAfter={false}
            hasSays
            says="Until this is on, nobody can bring one. You can choose everything below first."
            checked={now.on}
            switchProps={{
              checked: now.on,
              disabled: locked,
              onCheckedChange: (on) => void save({ on }),
            }}
          />
          <Limits now={now} locked={locked} save={save} />
          <Costs now={now} passes={passes} locked={locked} save={save} />
          <Plans now={now} plans={plans} locked={locked} save={save} />
          <Things now={now} locked={locked} save={save} />
          {isAdmin ? null : (
            <p className="text-sm text-muted-foreground">Only admins can change these.</p>
          )}
        </div>
        <GuestPreview settings={now} title={say("What a {term:customer} sees")} />
      </div>
    </PageLayout>
  );
}

function Limits({ now, locked, save }: { now: Settings; locked: boolean; save: Save }) {
  const say = useSay();
  const { same } = now;
  const every = [
    ["month", "in a month"],
    ["year", "in 12 months"],
    ["ever", "ever"],
  ] as const;
  return (
    <RecordSection
      label="Limits"
      content={
        <>
          <SettingSentence
            before={say("Each {term:customer} can bring")}
            after="at a time."
            value={String(now.atOnce)}
            selectTriggerProps={{
              value: String(now.atOnce),
              disabled: locked,
              "aria-label": "How many at a time",
              onValueChange: (v) => void save({ atOnce: Number(v) }),
            }}
            selectTriggerChildren={withHeld(AT_ONCE, now.atOnce).map((n) => (
              <SelectItem key={n} value={String(n)}>
                {n}
              </SelectItem>
            ))}
          />
          <SettingLine says="Whoever brings them. We know somebody again by their email, their mobile, or their name and birthday.">
            <span>The same person can come</span>
            {every.map(([key, words], i) => (
              <span key={key} className="flex items-center gap-2">
                <SettingChoice
                  aria-label={`How often the same person can come ${words}`}
                  value={same[key] === null ? ANY : String(same[key])}
                  disabled={locked}
                  shown={timesWords(same[key])}
                  onValueChange={(v) =>
                    void save({ same: { ...same, [key]: v === ANY ? null : Number(v) } })
                  }
                >
                  <SelectItem value={ANY}>{timesWords(null)}</SelectItem>
                  {withHeld(TIMES, same[key]).map((n) => (
                    <SelectItem key={n} value={String(n)}>
                      {timesWords(n)}
                    </SelectItem>
                  ))}
                </SettingChoice>
                <span>{`${words}${i < every.length - 1 ? "," : "."}`}</span>
              </span>
            ))}
          </SettingLine>
          <SettingSentence
            before="The youngest guest is"
            hasAfter={false}
            value={now.youngest === null ? "any age" : String(now.youngest)}
            selectTriggerProps={{
              value: now.youngest === null ? ANY : String(now.youngest),
              disabled: locked,
              onValueChange: (v) => void save({ youngest: v === ANY ? null : Number(v) }),
            }}
            selectTriggerChildren={
              <>
                <SelectItem value={ANY}>any age</SelectItem>
                {withHeld(AGES, now.youngest).map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n}
                  </SelectItem>
                ))}
              </>
            }
          />
          <SettingSentence
            control="switch"
            before={say("The {term:customer} has to be there")}
            hasAfter={false}
            hasSays
            says={say(
              "A guest gets in once the {term:customer} has checked in, and for 3 hours after that.",
            )}
            checked={now.memberThere}
            switchProps={{
              checked: now.memberThere,
              disabled: locked,
              onCheckedChange: (memberThere) => void save({ memberThere }),
            }}
          />
          <SettingSentence
            control="switch"
            before="A guest can come with nothing booked"
            hasAfter={false}
            hasSays
            says={say(
              "For a visit to train. Off, a {term:customer} brings them to a class or a room.",
            )}
            checked={now.visits}
            switchProps={{
              checked: now.visits,
              disabled: locked,
              onCheckedChange: (visits) => void save({ visits }),
            }}
          />
        </>
      }
    />
  );
}

function Costs({
  now,
  passes,
  locked,
  save,
}: {
  now: Settings;
  passes: Settings["choices"]["plans"];
  locked: boolean;
  save: Save;
}) {
  const say = useSay();
  const [picked, setPicked] = useState<Settings["price"] | null>(null);
  const price = picked ?? now.price;
  // An amount is saved with the price, so the choice waits here until there is one.
  const choose = (next: Settings["price"]) => {
    if (next === "amount" && now.amount === null) return setPicked(next);
    setPicked(null);
    void save({ price: next });
  };
  return (
    <RecordSection
      label="What it costs"
      content={
        <>
          <SettingSentence
            before="Once the free ones are used,"
            hasAfter={false}
            value={PRICE_WORDS[price]}
            selectTriggerProps={{
              value: price,
              disabled: locked,
              "aria-label": "What a guest costs once the free ones are used",
              onValueChange: (v) => choose(v as Settings["price"]),
            }}
            selectTriggerChildren={(Object.keys(PRICE_WORDS) as Settings["price"][]).map((one) => (
              <SelectItem key={one} value={one}>
                {PRICE_WORDS[one]}
              </SelectItem>
            ))}
            hasSays
            says={say(
              "The {term:customer} pays, after the guest has come. A room's own price is for everyone it's booked for.",
            )}
          />
          {price === "amount" || (price === "casual" && now.visits) ? (
            <Amount
              key={`${now.amount}`}
              now={now}
              label={price === "amount" ? "Each guest" : "A visit with nothing booked"}
              locked={locked}
              onSave={async (amount) => {
                if (await save({ amount, price })) setPicked(null);
              }}
            />
          ) : null}
          {passes.length ? (
            <FieldSet className="gap-1 self-stretch py-1">
              <FieldLegend variant="label" className="mb-0 font-normal">
                {say("Or it takes a visit from the {term:customer}'s own pass")}
              </FieldLegend>
              <div className="flex flex-wrap gap-x-5">
                {passes.map((pass) => (
                  <FieldLabel
                    key={pass.plan}
                    className="flex min-h-11 cursor-pointer items-center gap-2 font-normal has-data-[state=checked]:bg-transparent md:min-h-9 dark:has-data-[state=checked]:bg-transparent"
                  >
                    <Checkbox
                      checked={now.passes.includes(pass.plan)}
                      disabled={locked}
                      onCheckedChange={(on) =>
                        void save({
                          passes: passes
                            .map((one) => one.plan)
                            .filter((one) =>
                              one === pass.plan ? on === true : now.passes.includes(one),
                            ),
                        })
                      }
                    />
                    {pass.name}
                  </FieldLabel>
                ))}
              </div>
            </FieldSet>
          ) : null}
        </>
      }
    />
  );
}

function Amount({
  now,
  label,
  locked,
  onSave,
}: {
  now: Settings;
  label: string;
  locked: boolean;
  onSave: (amount: number) => Promise<void>;
}) {
  const { currency } = now;
  const held = now.amount !== null && currency ? toMajorInput(now.amount, currency) : "";
  const [text, setText] = useState(held);
  const [problem, setProblem] = useState<string | null>(null);
  if (!currency) {
    return (
      <p className="text-sm text-muted-foreground">Choose your currency in Order settings first.</p>
    );
  }
  return (
    <Field className="gap-1.5">
      <FieldLabel htmlFor="guest-amount">{`${label} (${currency})`}</FieldLabel>
      <Input
        id="guest-amount"
        inputMode="decimal"
        autoComplete="off"
        className="w-36 max-md:h-11"
        value={text}
        disabled={locked}
        aria-invalid={problem !== null}
        onChange={(event) => {
          setText(event.target.value);
          setProblem(null);
        }}
        onBlur={() => {
          if (text.trim() === held) return;
          const amount = fromMajorInput(text, currency);
          if (!amount) return setProblem("Write an amount, like 25");
          void onSave(amount);
        }}
      />
      {problem ? <FieldError>{problem}</FieldError> : null}
    </Field>
  );
}

function Plans({
  now,
  plans,
  locked,
  save,
}: {
  now: Settings;
  plans: Settings["choices"]["plans"];
  locked: boolean;
  save: Save;
}) {
  if (!plans.length) return null;
  const ruleOf = (plan: string): PlanRule =>
    now.plans.find((p) => p.plan === plan) ?? {
      plan,
      may: true,
      free: 0,
      per: "month",
      atOnce: null,
    };
  const change = (plan: string, next: Partial<PlanRule>) =>
    void save({
      plans: [...now.plans.filter((p) => p.plan !== plan), { ...ruleOf(plan), ...next }],
    });
  return (
    <RecordSection
      label="Free ones"
      content={
        <>
          <ul className="w-full divide-y rounded-lg border">
            {plans.map(({ plan, name }) => {
              const rule = ruleOf(plan);
              const free = rule.may ? String(rule.free) : NO;
              return (
                <li key={plan} className="px-4 py-1">
                  <SettingLine>
                    <span className="min-w-40 flex-1 font-medium break-words">{name}</span>
                    <SettingChoice
                      aria-label={`${name}, free guest visits`}
                      value={free}
                      disabled={locked}
                      shown={!rule.may ? "can't bring anyone" : freeWords(rule.free)}
                      onValueChange={(v) =>
                        change(plan, v === NO ? { may: false } : { may: true, free: Number(v) })
                      }
                    >
                      <SelectItem value={NO}>can't bring anyone</SelectItem>
                      <SelectItem value="0">{freeWords(0)}</SelectItem>
                      {withHeld(FREE, rule.free).map((n) => (
                        <SelectItem key={n} value={String(n)}>
                          {freeWords(n)}
                        </SelectItem>
                      ))}
                    </SettingChoice>
                    {rule.may && rule.free ? (
                      <SettingChoice
                        aria-label={`${name}, how often the free ones start again`}
                        value={rule.per}
                        disabled={locked}
                        shown={rule.per === "month" ? "a month" : "a year"}
                        onValueChange={(v) => change(plan, { per: v as PlanRule["per"] })}
                      >
                        <SelectItem value="month">a month</SelectItem>
                        <SelectItem value="year">a year</SelectItem>
                      </SettingChoice>
                    ) : null}
                    {rule.may && (now.atOnce > 1 || rule.atOnce !== null) ? (
                      <SettingChoice
                        aria-label={`${name}, how many at a time`}
                        value={rule.atOnce === null ? ANY : String(rule.atOnce)}
                        disabled={locked}
                        shown={`${rule.atOnce ?? now.atOnce} at a time`}
                        onValueChange={(v) =>
                          change(plan, { atOnce: v === ANY ? null : Number(v) })
                        }
                      >
                        <SelectItem value={ANY}>as for everyone</SelectItem>
                        {withHeld(AT_ONCE, rule.atOnce).map((n) => (
                          <SelectItem key={n} value={String(n)}>
                            {`${n} at a time`}
                          </SelectItem>
                        ))}
                      </SettingChoice>
                    ) : null}
                  </SettingLine>
                </li>
              );
            })}
          </ul>
          <p className="text-[13px] leading-4.5 text-muted-foreground">
            They start again on the 1st and don't add up. Ones for a year start again on 1 January.
          </p>
        </>
      }
    />
  );
}

const freeWords = (n: number) => (n ? `${n} free` : "no free ones");

function Things({ now, locked, save }: { now: Settings; locked: boolean; save: Save }) {
  const { things } = now.choices;
  if (!things.length) return null;
  return (
    <RecordSection
      label="Classes and rooms"
      content={
        <>
          <ul className="w-full divide-y rounded-lg border">
            {things.map(({ object, id, name }) => {
              const held = now.things.find((t) => t.object === object && t.id === id);
              const value = limitKey(held);
              return (
                <li key={`${object}:${id}`} className="px-4 py-1">
                  <SettingLine>
                    <span className="min-w-40 flex-1 font-medium break-words">{name}</span>
                    <SettingChoice
                      aria-label={`${name}, guests`}
                      value={value}
                      disabled={locked}
                      shown={limitWords(held)}
                      onValueChange={(v) => {
                        const next = limitChoices(held).find((one) => one.key === v);
                        if (!next) return;
                        const others = now.things.filter((t) => t !== held);
                        void save({
                          things: next.rule ? [...others, { object, id, ...next.rule }] : others,
                        });
                      }}
                    >
                      {limitChoices(held).map((one) => (
                        <SelectItem key={one.key} value={one.key}>
                          {one.words}
                        </SelectItem>
                      ))}
                    </SettingChoice>
                  </SettingLine>
                </li>
              );
            })}
          </ul>
          <p className="text-[13px] leading-4.5 text-muted-foreground">
            This counts as well as how often the same person can come anywhere.
          </p>
        </>
      }
    />
  );
}
