// Settings → Locations (stage 168): the places the business works from and, once there are two,
// what a home location means. Drawn from .kim/mockups/gym/more-than-one-location/index.html,
// "Locations". A choice about home locations is saved as it is made; admins make it.
import { say } from "@composable-os/client";
import type { CoreInput } from "@composable-os/core";
import { Button } from "@composable-os/ui/components/button";
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@composable-os/ui/components/item";
import { RecordSection } from "@composable-os/ui/components/record";
import { SelectItem } from "@composable-os/ui/components/select";
import { SettingSentence } from "@composable-os/ui/components/setting-sentence";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRightIcon, MapPinIcon, PlusIcon } from "lucide-react";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/locations/")({
  staticData: { pageWidth: "narrow", skeleton: "list" },
  loader: (page) => opensWith(page, [read("location.list", {}), read("location.settings.get", {})]),
  component: LocationsPage,
});

function LocationsPage() {
  const { isAdmin } = Route.useRouteContext();
  const locations = useOp("location.list", {});
  const items = locations.data?.items ?? [];
  const open = items.filter((l) => l.state === "open");
  return (
    <PageLayout
      title="Locations"
      back={{ to: "/settings", label: "Settings" }}
      actions={
        isAdmin ? (
          <Button asChild className="max-md:h-11">
            <Link to="/settings/locations/new">
              <PlusIcon />
              Add a location
            </Link>
          </Button>
        ) : undefined
      }
    >
      {locations.isError ? (
        <ErrorState
          title="Locations could not be loaded"
          error={locations.error}
          onRetry={() => void locations.refetch()}
        />
      ) : locations.isPending ? (
        <Skeleton className="h-20" />
      ) : (
        <div className="flex flex-col gap-6">
          <ItemGroup className="w-full gap-2">
            {items.map((l) => (
              <Item key={l.id} variant="outline" size="sm" asChild className="min-h-15">
                <Link to="/settings/locations/$id" params={{ id: l.id }}>
                  <ItemMedia>
                    <MapPinIcon className="size-4 text-muted-foreground" />
                  </ItemMedia>
                  <ItemContent className="min-w-0">
                    <ItemTitle className="wrap-break-word">{l.name}</ItemTitle>
                    <ItemDescription>
                      {l.state === "closed"
                        ? "Closed"
                        : (l.address?.replace(/\n/g, ", ") ?? "No address yet")}
                    </ItemDescription>
                  </ItemContent>
                  <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden />
                </Link>
              </Item>
            ))}
          </ItemGroup>
          {open.length > 1 ? <HomeSettings isAdmin={isAdmin} /> : null}
        </div>
      )}
    </PageLayout>
  );
}

const count = (n: number, one: string, none: string) =>
  n === 0 ? none : `${n} ${n === 1 ? one : `${one}s`}`;
/** The usual choices, and the one held. */
const withHeld = (usual: readonly number[], held: number) =>
  [...new Set([...usual, held])].sort((a, b) => a - b);

const PRICE_STARTS = [
  { value: "next_payment", label: "at the next payment" },
  { value: "payment_after", label: "at the payment after next" },
  { value: "keep", label: "never, they keep the price they have" },
] as const;

function HomeSettings({ isAdmin }: { isAdmin: boolean }) {
  const settings = useOp("location.settings.get", {});
  const update = useOpMutation("location.settings.set", { invalidates: ["location."] });
  if (!settings.data) return <Skeleton className="h-32" />;
  const { membersCanMove, firstAfterDays, weeksBetween, priceStarts } = settings.data;
  const locked = !isAdmin || update.isPending;
  const save = async (change: CoreInput<"location.settings.set">) => {
    try {
      await update.mutateAsync(change);
      toast.success("Saved");
    } catch (error) {
      toast.error(errorMessage(error));
    }
  };
  return (
    <RecordSection
      label="Home location"
      content={
        <>
          <p className="text-sm text-muted-foreground">
            {say("Each {term:customer} has one. They pay the prices of their home location.")}
          </p>
          <SettingSentence
            control="switch"
            before={say("{Term:customers} can change it themselves")}
            switchProps={{
              checked: membersCanMove,
              disabled: locked,
              onCheckedChange: (on) => void save({ membersCanMove: on }),
            }}
          />
          {membersCanMove ? (
            <>
              <SettingSentence
                before="The first time is"
                after="they join"
                value={
                  firstAfterDays ? `${count(firstAfterDays, "day", "")} after` : "any time after"
                }
                selectTriggerProps={{
                  value: String(firstAfterDays),
                  disabled: locked,
                  onValueChange: (n) => void save({ firstAfterDays: Number(n) }),
                }}
                selectTriggerChildren={withHeld([0, 7, 14, 30, 60, 90], firstAfterDays).map((n) => (
                  <SelectItem key={n} value={String(n)}>
                    {n ? `${count(n, "day", "")} after` : "any time after"}
                  </SelectItem>
                ))}
              />
              <SettingSentence
                before="They wait"
                after="between changes"
                value={count(weeksBetween, "week", "no time")}
                selectTriggerProps={{
                  value: String(weeksBetween),
                  disabled: locked,
                  onValueChange: (n) => void save({ weeksBetween: Number(n) }),
                }}
                selectTriggerChildren={withHeld([0, 1, 2, 4, 8, 12, 26, 52], weeksBetween).map(
                  (n) => (
                    <SelectItem key={n} value={String(n)}>
                      {count(n, "week", "no time")}
                    </SelectItem>
                  ),
                )}
              />
            </>
          ) : null}
          <SettingSentence
            before="The new price starts"
            hasAfter={false}
            value={PRICE_STARTS.find((p) => p.value === priceStarts)?.label ?? ""}
            selectTriggerProps={{
              value: priceStarts,
              disabled: locked,
              onValueChange: (value) => void save({ priceStarts: value as typeof priceStarts }),
            }}
            selectTriggerChildren={PRICE_STARTS.map((p) => (
              <SelectItem key={p.value} value={p.value}>
                {p.label}
              </SelectItem>
            ))}
          />
          {isAdmin ? null : (
            <p className="text-sm text-muted-foreground">Only admins can change these.</p>
          )}
        </>
      }
    />
  );
}
