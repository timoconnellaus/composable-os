// Settings → Getting in → Doors (stage 190, ADRs 2500 to 2504): the doors that open by themselves,
// where each is, who it opens for and whether it is on. The lock company's connection is made in
// Integrations. A set-up page, narrow. The drawings have no screen for it: it is made of the same
// parts as Getting in (.kim/mockups/gym/getting-in/index.html, screen door-1).
import type { CoreOutput } from "@composable-os/core";
import { formatDayTime } from "@composable-os/sdk/display";
import { Alert, AlertDescription, AlertTitle } from "@composable-os/ui/components/alert";
import { Badge } from "@composable-os/ui/components/badge";
import { Button } from "@composable-os/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@composable-os/ui/components/card";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRightIcon, DoorOpenIcon, TriangleAlertIcon } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { ErrorState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { usePickedLocations } from "#/components/locations/location-pick";
import { opensWith, read } from "#/lib/page-reads";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export const Route = createFileRoute("/_app/settings/doors/")({
  staticData: { pageWidth: "narrow", skeleton: "list" },
  loader: (page) => opensWith(page, [read("door.linked.list", {}), read("location.list", {})]),
  component: DoorsPage,
});

type LinkedDoor = CoreOutput<"door.linked.list">["doors"][number];

/** Who a door opens for, in a few words. */
export function whoWords(door: Pick<LinkedDoor, "who" | "named" | "room">): string {
  switch (door.who) {
    case "anyone":
      return "Everyone who can come in";
    case "plans":
      return door.named.map((n) => n.name).join(", ");
    case "booked":
      return `People booked in ${door.room?.name ?? "its room"}`;
    case "people":
      return door.named.length === 1
        ? (door.named[0]?.name ?? "1 person")
        : `${door.named.length} people you added`;
  }
}

function DoorsPage() {
  const { isAdmin } = Route.useRouteContext();
  const doors = useOp("door.linked.list", {}, { refetchInterval: 30_000 });
  const find = useOpMutation("door.linked.find", { invalidates: ["door."] });
  // Said here until the page is left: a way out is on the lock company's list and not on this one.
  const [waysOut, setWaysOut] = useState<string[]>([]);
  const several = usePickedLocations().length > 0;
  const list = doors.data?.doors ?? [];
  const waiting = list.filter((d) => d.live && !d.opens);

  async function look() {
    try {
      const found = await find.mutateAsync({});
      setWaysOut(found.waysOut);
      toast.success(
        found.added.length
          ? `Added ${found.added.join(", ")}. Turn each on when it is ready.`
          : "No new doors",
      );
    } catch (error) {
      toast.error(errorMessage(error));
    }
  }

  return (
    <PageLayout
      title="Doors"
      back={{ to: "/settings/getting-in", label: "Getting in" }}
      description="Doors that open by themselves for people who can come in."
      actions={
        isAdmin && doors.data?.company ? (
          <Button
            variant={list.length ? "outline" : "default"}
            className="max-md:h-11"
            disabled={find.isPending}
            onClick={() => void look()}
          >
            {find.isPending ? "Looking…" : "Look for doors"}
          </Button>
        ) : undefined
      }
    >
      <div className="flex flex-col gap-4">
        {isAdmin ? null : (
          <p className="text-sm text-muted-foreground">Only admins can change these.</p>
        )}
        {doors.isError ? (
          <ErrorState
            title="Doors could not be loaded"
            error={doors.error}
            onRetry={() => void doors.refetch()}
          />
        ) : !doors.data ? (
          <Skeleton className="h-40 w-full" />
        ) : !doors.data.company ? (
          <Card>
            <CardHeader>
              <CardTitle>Connect your lock company first</CardTitle>
              <CardDescription>
                Your doors stay as they are until you connect it and turn a door on here.
              </CardDescription>
            </CardHeader>
            {isAdmin ? (
              <CardContent>
                <Button className="max-md:h-11" asChild>
                  <Link to="/settings/integrations">Open Integrations</Link>
                </Button>
              </CardContent>
            ) : null}
          </Card>
        ) : (
          <>
            <Alert variant="warning">
              <TriangleAlertIcon />
              <AlertTitle className="line-clamp-none">
                People must always be able to get out
              </AlertTitle>
              <AlertDescription>
                Your lock does that, not the app. Before you turn a door on, check that it lets
                people out with no key, no phone and no power.
              </AlertDescription>
            </Alert>
            {waiting.length ? (
              <Alert>
                <DoorOpenIcon />
                <AlertTitle className="line-clamp-none">
                  {waiting.map((d) => d.name).join(", ")} won't open yet
                </AlertTitle>
                <AlertDescription>
                  <p>
                    People still get in another way.{" "}
                    <Link
                      to="/settings/getting-in"
                      search={several ? { location: waiting[0]?.location.id } : {}}
                      className="underline"
                    >
                      Choose Linked doors in Getting in
                    </Link>
                  </p>
                </AlertDescription>
              </Alert>
            ) : null}
            {list.length ? (
              <ul className="divide-y rounded-lg border bg-card" aria-label="Doors">
                {list.map((door) => (
                  <li key={door.id}>
                    <Link
                      to="/settings/doors/$id"
                      params={{ id: door.id }}
                      className="flex min-h-14 items-center gap-3 px-4 py-3 hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium wrap-break-word">
                          {door.name}
                        </span>
                        <span className="block text-sm wrap-break-word text-muted-foreground">
                          {[whoWords(door), several ? door.location.name : null]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      <DoorState door={door} />
                      <ChevronRightIcon
                        className="size-4 shrink-0 text-muted-foreground"
                        aria-hidden
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">
                No doors yet. Press Look for doors to add the ones your lock company knows.
              </p>
            )}
            {waysOut.length ? (
              <p className="text-sm text-muted-foreground">
                {waysOut.join(", ")}{" "}
                {waysOut.length === 1 ? "is only a way out" : "are only ways out"}, so nobody is let
                in there.
              </p>
            ) : null}
          </>
        )}
      </div>
    </PageLayout>
  );
}

/** On, off, or since when nothing has been heard of it. */
export function DoorState({ door }: { door: LinkedDoor }) {
  if (door.unreachedSince) {
    return (
      <Badge variant="warning">
        Not reached since {formatDayTime(door.unreachedSince, { zone: door.location.timezone })}
      </Badge>
    );
  }
  return door.live ? <Badge variant="secondary">On</Badge> : <Badge variant="outline">Off</Badge>;
}
