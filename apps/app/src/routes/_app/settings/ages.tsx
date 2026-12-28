// Settings → Ages and families (stages 144 and 163, ADRs 2041 and 2230 to 2234; agreed mock-up:
// .kim/mockups/gym/parents/gym.html, "Ages and families"): the youngest who may join, the age
// under which a parent or guardian signs first and whether joining waits for it, what a parent
// may do for their children, and when an adult must be with a child (stage 167, ADR 2270). What one class or plan is for is set on it, so
// each is a link from here. A choice is saved as it is made; admins make it.

import type { CoreInput } from "@composable-os/core";
import { RecordSection } from "@composable-os/ui/components/record";
import { SelectItem } from "@composable-os/ui/components/select";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute } from "@tanstack/react-router";
import { ChevronRightIcon } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { RouteLink } from "#/components/places/route-link";
import { opensWith, read } from "#/lib/page-reads";
import { useMyPlaces } from "#/lib/places";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/ages")({
  staticData: { pageWidth: "narrow", skeleton: "form" },
  loader: (page) => opensWith(page, [read("ages.settings", {})]),
  component: AgesPage,
});

const ANY = "any";
const JOIN_FROM = [5, 12, 13, 14, 16, 18];
const SIGNING = [16, 18] as const;
const TOO_OLD = { ask: "ask the family", move: "move them", end: "end it" } as const;
const TELL_WEEKS = [1, 2, 4, 6, 8, 12];
const SIGN_IN_FROM = [8, 10, 12, 13, 14, 15, 16, 18];
const ADULT_UNDER = [8, 10, 12, 13, 14, 16];
/** The last is as many as can be set: said as any number. */
const ADULT_ANY = 20;
const ADULT_MOST = [1, 2, 3, 4, ADULT_ANY];
const mostWords = (n: number) => (n === ADULT_ANY ? "any number of" : String(n));
const ADULT_PLACE = { stays: "just stays", place: "needs a place too" } as const;
const weeks = (n: number) => (n === 1 ? "1 week" : `${n} weeks`);
/** The choices offered, with the one held now where it is another. */
const withHeld = (offered: readonly number[], held: number) =>
  offered.includes(held) ? offered : [...offered, held].sort((a, b) => a - b);

function AgesPage() {
  const { isAdmin } = Route.useRouteContext();
  const settings = useOp("ages.settings", {});
  const update = useOpMutation("ages.updateSettings", { invalidates: ["ages.", "agreement."] });
  const places = useMyPlaces();
  const save = async (change: CoreInput<"ages.updateSettings">) => {
    try {
      await update.mutateAsync(change);
      toast.success("Saved");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  const back = { to: "/settings" as const, label: "Settings" };
  if (!settings.data) {
    return (
      <PageLayout title="Ages and families" back={back}>
        {settings.isError ? (
          <ErrorState
            title="Ages could not be loaded"
            error={settings.error}
            onRetry={() => void settings.refetch()}
          />
        ) : (
          <Skeleton className="h-24" />
        )}
      </PageLayout>
    );
  }
  const { joinFrom, signingAge, things } = settings.data;
  const { parentsAdd, parentSigns, tooOld, tellWeeks, signInFrom } = settings.data;
  const { adultUnder, adultMost, adultPlace } = settings.data;
  const ages = joinFrom === null ? JOIN_FROM : withHeld(JOIN_FROM, joinFrom);
  // The lists of what can have ages, where this person's Settings has them.
  const lists = (places.data?.settings ?? [])
    .flatMap((group) => group.entries)
    .filter((entry) => things.some((thing) => thing.object === entry.ref));
  const locked = !isAdmin || update.isPending;
  return (
    <PageLayout title="Ages and families" back={back}>
      <div className="grid gap-6">
        <RecordSection
          label="Joining"
          content={
            <>
              <SettingSentence
                before="People can join from age"
                hasAfter={false}
                value={joinFrom === null ? ANY : String(joinFrom)}
                selectTriggerProps={{
                  value: joinFrom === null ? ANY : String(joinFrom),
                  disabled: locked,
                  onValueChange: (value) =>
                    void save({ joinFrom: value === ANY ? null : Number(value) }),
                }}
                selectTriggerChildren={
                  <>
                    <SelectItem value={ANY}>any</SelectItem>
                    {ages.map((age) => (
                      <SelectItem key={age} value={String(age)}>
                        {age}
                      </SelectItem>
                    ))}
                  </>
                }
              />
              <SettingSentence
                before="Under"
                after="a parent or guardian signs first."
                value={String(signingAge)}
                selectTriggerProps={{
                  value: String(signingAge),
                  disabled: locked,
                  onValueChange: (value) => void save({ signingAge: value === "16" ? 16 : 18 }),
                }}
                selectTriggerChildren={SIGNING.map((age) => (
                  <SelectItem key={age} value={String(age)}>
                    {age}
                  </SelectItem>
                ))}
              />
              <SettingSentence
                control="switch"
                before="A parent or guardian signs before a child joins or books"
                hasAfter={false}
                hasSays
                says="Ask a lawyer before you turn this on. What a parent can sign for a child is different in each state."
                checked={parentSigns}
                switchProps={{
                  checked: parentSigns,
                  disabled: locked,
                  onCheckedChange: (on) => void save({ parentSigns: on }),
                }}
              />
            </>
          }
        />
        <RecordSection
          label="Adults with children"
          content={
            <>
              <SettingSentence
                before="Under"
                after="an adult must be with them."
                value={adultUnder === null ? "no age" : String(adultUnder)}
                selectTriggerProps={{
                  value: adultUnder === null ? ANY : String(adultUnder),
                  disabled: locked,
                  onValueChange: (value) =>
                    void save({ adultUnder: value === ANY ? null : Number(value) }),
                }}
                selectTriggerChildren={
                  <>
                    <SelectItem value={ANY}>no age</SelectItem>
                    {(adultUnder === null ? ADULT_UNDER : withHeld(ADULT_UNDER, adultUnder)).map(
                      (age) => (
                        <SelectItem key={age} value={String(age)}>
                          {age}
                        </SelectItem>
                      ),
                    )}
                  </>
                }
              />
              <SettingSentence
                before="One adult can bring up to"
                after="children."
                value={mostWords(adultMost)}
                selectTriggerProps={{
                  value: String(adultMost),
                  disabled: locked,
                  onValueChange: (value) => void save({ adultMost: Number(value) }),
                }}
                selectTriggerChildren={withHeld(ADULT_MOST, adultMost).map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {mostWords(n)}
                  </SelectItem>
                ))}
              />
              <SettingSentence
                before="The adult"
                hasAfter={false}
                hasSays={adultPlace === "place"}
                says="Both places are booked together, or neither is."
                value={ADULT_PLACE[adultPlace]}
                selectTriggerProps={{
                  value: adultPlace,
                  disabled: locked,
                  onValueChange: (value) => void save({ adultPlace: value as typeof adultPlace }),
                }}
                selectTriggerChildren={(["stays", "place"] as const).map((what) => (
                  <SelectItem key={what} value={what}>
                    {ADULT_PLACE[what]}
                  </SelectItem>
                ))}
              />
            </>
          }
        />
        <RecordSection
          label="Families"
          content={
            <>
              <SettingSentence
                control="switch"
                before="Parents can add and join their own children"
                hasAfter={false}
                checked={parentsAdd}
                switchProps={{
                  checked: parentsAdd,
                  disabled: locked,
                  onCheckedChange: (on) => void save({ parentsAdd: on }),
                }}
              />
              <SettingSentence
                before="When a child gets too old for their plan,"
                hasAfter={false}
                hasSays={tooOld === "move"}
                says="Choose the plan they move to on each plan, under Ages. A plan with none chosen asks the family."
                value={TOO_OLD[tooOld]}
                selectTriggerProps={{
                  value: tooOld,
                  disabled: locked,
                  onValueChange: (value) => void save({ tooOld: value as typeof tooOld }),
                }}
                selectTriggerChildren={(["ask", "move", "end"] as const).map((what) => (
                  <SelectItem key={what} value={what}>
                    {TOO_OLD[what]}
                  </SelectItem>
                ))}
              />
              <SettingSentence
                before="Tell the family"
                after="before."
                value={weeks(tellWeeks)}
                selectTriggerProps={{
                  value: String(tellWeeks),
                  disabled: locked,
                  onValueChange: (value) => void save({ tellWeeks: Number(value) }),
                }}
                selectTriggerChildren={withHeld(TELL_WEEKS, tellWeeks).map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {weeks(n)}
                  </SelectItem>
                ))}
              />
              <SettingSentence
                before="A child can have their own sign-in from age"
                hasAfter={false}
                value={String(signInFrom)}
                selectTriggerProps={{
                  value: String(signInFrom),
                  disabled: locked,
                  onValueChange: (value) => void save({ signInFrom: Number(value) }),
                }}
                selectTriggerChildren={withHeld(SIGN_IN_FROM, signInFrom).map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n}
                  </SelectItem>
                ))}
              />
            </>
          }
        />
        {isAdmin ? null : (
          <p className="text-sm text-muted-foreground">Only admins can change these.</p>
        )}
        {lists.length ? (
          <RecordSection
            label="Set ages on one of these"
            content={
              <ul className="grid">
                {lists.map((entry) => (
                  <li key={entry.ref}>
                    <RouteLink
                      route={entry.route}
                      className="flex min-h-11 items-center gap-1 rounded-sm text-sm font-medium focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      {entry.label}
                      <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden />
                    </RouteLink>
                  </li>
                ))}
              </ul>
            }
          />
        ) : null}
      </div>
    </PageLayout>
  );
}
