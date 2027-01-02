// Settings → Rewards (stage 189, ADRs 2490 to 2493): what a member and their friend get when the
// friend joins, a visit to give away, milestones and perks. A set-up page, each choice saved as it is
// made, with what a member sees beside it. Built from .kim/mockups/gym/guests/gym-screens.html,
// screen rewards.
import { renderTerms } from "@composable-os/sdk/messages";
import { RecordSection } from "@composable-os/ui/components/record";
import { SelectItem } from "@composable-os/ui/components/select";
import {
  SettingChoice,
  SettingLine,
  SettingSentence,
} from "@composable-os/ui/components/setting-sentence";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { GiveLine } from "#/components/rewards/give-line";
import { Milestones } from "#/components/rewards/milestones";
import { Perks } from "#/components/rewards/perks";
import { PickSome } from "#/components/rewards/pick-some";
import { RewardsPreview } from "#/components/rewards/rewards-preview";
import {
  counted,
  type PartProps,
  type RewardSettings,
  type Save,
  withHeld,
} from "#/components/rewards/words";
import { opensWith, read } from "#/lib/page-reads";
import { useGlossary } from "#/lib/places";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/rewards")({
  staticData: { pageWidth: "standard", skeleton: "form" },
  loader: (page) => opensWith(page, [read("reward.settings", {})]),
  component: RewardsPage,
});

type Say = (words: string) => string;
type Friends = RewardSettings["friends"];

const NONE = "none";
const DAYS = [7, 14, 21, 28, 30, 60, 90];
const PAYMENTS = [1, 2, 3, 4, 6];
const MOST = [1, 2, 3, 4, 6, 10, 12];
const WITHIN = [14, 30, 60, 90, 180, 365];
const VISIT_DAYS = [7, 14, 30, 60];

function RewardsPage() {
  const { isAdmin } = Route.useRouteContext();
  const glossary = useGlossary();
  /** Fills in the business's own word for a member. */
  const say: Say = (words) => renderTerms(words, glossary);
  const settings = useOp("reward.settings", {});
  const update = useOpMutation("reward.updateSettings", { invalidates: ["reward."] });
  const back = { to: "/settings" as const, label: "Settings" };
  const save: Save = async (change, undo) => {
    try {
      await update.mutateAsync(change);
      toast.success(
        undo ? "Removed" : "Saved",
        undo ? { action: { label: "Undo", onClick: () => void save(undo) } } : undefined,
      );
      return true;
    } catch (error) {
      toast.error(errorMessage(error));
      return false;
    }
  };
  if (!settings.data) {
    return (
      <PageLayout title="Rewards" back={back}>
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
  const part = { now, locked: !isAdmin || update.isPending, save, say };
  return (
    <PageLayout title="Rewards" back={back}>
      <div className="flex flex-col gap-8 lg:flex-row lg:items-start">
        <div className="grid w-full max-w-172 gap-8">
          {now.currency ? null : (
            <p className="text-sm text-muted-foreground">
              To give money off or credit, pick a currency in{" "}
              <Link to="/settings/orders" className="underline underline-offset-4">
                Order settings
              </Link>{" "}
              first.
            </p>
          )}
          <FriendRewards {...part} />
          <VisitToGive {...part} />
          <Milestones {...part} />
          <Perks {...part} />
          {isAdmin ? null : (
            <p className="text-sm text-muted-foreground">Only admins can change these.</p>
          )}
        </div>
        <RewardsPreview settings={now} title={say("What a {term:customer} sees")} />
      </div>
    </PageLayout>
  );
}

function FriendRewards({ now, locked, save, say }: PartProps & { say: Say }) {
  const { friends } = now;
  const change = (next: Partial<Friends>) => void save({ friends: { ...friends, ...next } });
  const { stay } = friends;
  const every = now.choices.plans.filter((p) => !p.pass).map((p) => p.plan);
  return (
    <RecordSection
      label="Bring a friend"
      content={
        <>
          <SettingSentence
            control="switch"
            before={say("Reward a {term:customer} when a friend joins")}
            hasAfter={false}
            hasSays
            says={say(
              "Each {term:customer} has a link to send. A friend who opens it before they join counts. You can choose everything below first.",
            )}
            checked={friends.on}
            switchProps={{
              checked: friends.on,
              disabled: locked,
              onCheckedChange: (on) => change({ on }),
            }}
          />
          <GiveLine
            who={say("The {term:customer}")}
            give={friends.member}
            currency={now.currency}
            locked={locked}
            onChange={(member) => change({ member })}
          />
          <GiveLine
            who="The friend"
            give={friends.friend}
            currency={now.currency}
            locked={locked}
            onChange={(friend) => change({ friend })}
          />
          <SettingLine says="If they leave before that, or get their money back, nobody gets it.">
            <span>{stay.unit === "days" ? "Once the friend has stayed" : "Once they've made"}</span>
            <SettingChoice
              aria-label="How long the friend stays first"
              value={String(stay.count)}
              disabled={locked}
              onValueChange={(v) => change({ stay: { ...stay, count: Number(v) } })}
            >
              {withHeld(stay.unit === "days" ? DAYS : PAYMENTS, stay.count).map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {n}
                </SelectItem>
              ))}
            </SettingChoice>
            <SettingChoice
              aria-label="Days or payments"
              value={stay.unit}
              disabled={locked}
              onValueChange={(v) =>
                change({
                  stay: v === "days" ? { unit: "days", count: 14 } : { unit: "payments", count: 1 },
                })
              }
            >
              <SelectItem value="days">days</SelectItem>
              <SelectItem value="payments">payments</SelectItem>
            </SettingChoice>
          </SettingLine>
          <SettingSentence
            before="It counts for"
            hasAfter={false}
            hasSays={friends.plans === null}
            says="Not a trial, a pass or a one-off visit."
            value={friends.plans === null ? "every plan" : "the plans you tick"}
            selectTriggerProps={{
              value: friends.plans === null ? "every" : "some",
              disabled: locked || !every.length,
              "aria-label": "Which plans it counts for",
              onValueChange: (v) => change({ plans: v === "every" ? null : every }),
            }}
            selectTriggerChildren={
              <>
                <SelectItem value="every">every plan</SelectItem>
                <SelectItem value="some">the plans you tick</SelectItem>
              </>
            }
          />
          {friends.plans ? (
            <PickSome
              label="Plans that count"
              items={now.choices.plans.map((p) => ({ key: p.plan, name: p.name }))}
              picked={friends.plans}
              locked={locked}
              onChange={(plans) => change({ plans })}
            />
          ) : null}
          <SettingLine>
            <span>{say("A {term:customer} can have")}</span>
            <SettingChoice
              aria-label="The most rewards in 12 months"
              value={friends.most === null ? NONE : String(friends.most)}
              disabled={locked}
              shown={friends.most === null ? "any number" : `at most ${friends.most}`}
              onValueChange={(v) => change({ most: v === NONE ? null : Number(v) })}
            >
              <SelectItem value={NONE}>any number</SelectItem>
              {withHeld(MOST, friends.most).map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {`at most ${n}`}
                </SelectItem>
              ))}
            </SettingChoice>
            <span>in 12 months.</span>
          </SettingLine>
          <SettingSentence
            before="The friend has"
            after="to join after opening the link."
            value={counted(friends.joinWithin, "day")}
            selectTriggerProps={{
              value: String(friends.joinWithin),
              disabled: locked,
              "aria-label": "How long the friend has to join",
              onValueChange: (v) => change({ joinWithin: Number(v) }),
            }}
            selectTriggerChildren={withHeld(WITHIN, friends.joinWithin).map((n) => (
              <SelectItem key={n} value={String(n)}>
                {counted(n, "day")}
              </SelectItem>
            ))}
          />
        </>
      }
    />
  );
}

function VisitToGive({ now, locked, save, say }: PartProps & { say: Say }) {
  const { visit } = now;
  const passes = now.choices.plans.filter((p) => p.pass);
  const change = (next: Partial<RewardSettings["visit"]>) =>
    void save({ visit: { ...visit, ...next } });
  if (!passes.length && !visit.pass) return null;
  const held = passes.find((p) => p.plan === visit.pass)?.name;
  return (
    <RecordSection
      label="A visit to give away"
      content={
        <>
          <SettingLine says="For someone who hasn't been before, at any location. It goes on a record of their own, and they come by themselves.">
            <span>{say("Each {term:customer} can give a friend")}</span>
            <SettingChoice
              aria-label="What they can give a friend"
              value={visit.pass ?? NONE}
              disabled={locked}
              shown={visit.pass ? (held ?? "a pass you've deleted") : "nothing"}
              onValueChange={(v) => change({ pass: v === NONE ? null : v })}
            >
              <SelectItem value={NONE}>nothing</SelectItem>
              {passes.map((p) => (
                <SelectItem key={p.plan} value={p.plan}>
                  {p.name}
                </SelectItem>
              ))}
            </SettingChoice>
            {visit.pass ? (
              <SettingChoice
                aria-label="How often"
                value={visit.every}
                disabled={locked}
                onValueChange={(v) => change({ every: v as typeof visit.every })}
              >
                <SelectItem value="month">every month</SelectItem>
                <SelectItem value="once">once</SelectItem>
              </SettingChoice>
            ) : null}
          </SettingLine>
          {visit.pass ? (
            <SettingSentence
              before="The link works for"
              hasAfter={false}
              value={counted(visit.days, "day")}
              selectTriggerProps={{
                value: String(visit.days),
                disabled: locked,
                onValueChange: (v) => change({ days: Number(v) }),
              }}
              selectTriggerChildren={withHeld(VISIT_DAYS, visit.days).map((n) => (
                <SelectItem key={n} value={String(n)}>
                  {counted(n, "day")}
                </SelectItem>
              ))}
            />
          ) : null}
        </>
      }
    />
  );
}
