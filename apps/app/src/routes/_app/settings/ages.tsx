// Settings → Ages and families (stage 144, ADR 2041; agreed mock-up:
// .kim/mockups/gym/ages/gym.html, "Ages and families"): the youngest who may join, and the age
// under which a parent or guardian signs first. What one class or plan is for is set on it, so
// each is a link from here. A choice is saved as it is made; admins make it.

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
import { useMyPlaces } from "#/lib/places";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/ages")({
  staticData: { pageWidth: "narrow" },
  component: AgesPage,
});

const ANY = "any";
const JOIN_FROM = [5, 12, 13, 14, 16, 18];
const SIGNING = [16, 18] as const;

function AgesPage() {
  const { isAdmin } = Route.useRouteContext();
  const settings = useOp("ages.settings", {});
  const update = useOpMutation("ages.updateSettings", { invalidates: ["ages.", "agreement."] });
  const places = useMyPlaces();
  const save = async (change: { joinFrom?: number | null; signingAge?: 16 | 18 }) => {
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
  const ages =
    joinFrom === null || JOIN_FROM.includes(joinFrom)
      ? JOIN_FROM
      : [...JOIN_FROM, joinFrom].sort((a, b) => a - b);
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
