// A slice's home (stage 86 Part D, owner's answer 3, U29): one shared part drawn from the slice's
// `home` declaration, answering "how is it going, and what needs doing". Its numbers first (the
// Today items it names, with their comparison; none named, no cards), then its queue's waiting
// rows with their actions in place (Part F), then "See all". A slice whose pack designs its own
// home names a pack screen instead, drawn here. A day's-work screen (docs/screen-standards.md):
// it opens on what waits now (D1), the common action is one tap with undo (D2), it says how many
// wait (D3), and works one-handed on a phone (D4). Words from the app's message file (U32).
import { Card } from "@composable-os/ui/components/card";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { ArrowRightIcon, CompassIcon } from "lucide-react";
import { useMessages } from "#/lib/messages";
import { useMyPlaces } from "#/lib/places";
import { useObjectInfo } from "#/lib/schema";
import { listRoute, type MySlice } from "#/lib/slice-map";
import { useToday } from "#/lib/slices";
import { EmptyState, ErrorState } from "../empty-state.tsx";
import { PageLayout } from "../layout/page-layout.tsx";
import { RouteLink } from "../places/route-link.tsx";
import { isBuiltScreen, ScreenView, useMyScreens } from "../screens/screens.tsx";
import { TodayItems } from "../today/today-items.tsx";
import { QueueRows } from "./queue-rows.tsx";

/** How many of a queue's rows a home lists before "See all". */
const HOME_ROWS = 25;

/** The queue's card: "6 waiting · oldest first", its rows, then "See all". */
export function QueueCard({ slice, queue }: { slice: MySlice; queue: string }) {
  const t = useMessages("app");
  const mine = useMyPlaces();
  const today = useToday();
  const { object: info } = useObjectInfo(queue);
  const waiting = today.data?.slices.find((s) => s.key === slice.key)?.waiting;
  const list = listRoute(mine.data ?? { places: [], slices: [] }, queue);
  const things = (info?.plural ?? info?.label ?? "").toLowerCase();
  const oldest = info?.queue?.order.direction !== "desc";
  // A thing a person holds queues the ones in trouble: it has no list of its own to see all of
  // (it lives on each person), and its order is the soonest to stop, not an age.
  const held = Boolean(info?.heldBy);
  const title = (count: number) => t(held ? "queue.heldTitle" : "queue.title", { count, things });
  return (
    <Card className="gap-0 py-0" data-testid="slice-queue">
      <div className="flex min-h-14 flex-wrap items-center gap-x-2 gap-y-1 border-b px-4 py-2">
        <h2 className="font-semibold" id={`queue-${slice.key}`}>
          {waiting === undefined ? things : title(waiting)}
        </h2>
        {!held && (
          <>
            <span className="text-sm text-muted-foreground">
              {oldest ? t("queue.oldestFirst") : t("queue.newestFirst")}
            </span>
            <RouteLink
              route={list.route}
              className="ml-auto inline-flex min-h-11 items-center gap-1 rounded-md px-2 text-sm hover:bg-accent"
              data-testid="slice-queue-all"
            >
              {t("queue.seeAll", { things })}
              <ArrowRightIcon className="size-4" aria-hidden />
            </RouteLink>
          </>
        )}
      </div>
      <QueueRows queue={queue} limit={HOME_ROWS} label={title(waiting ?? 0)} />
    </Card>
  );
}

/** A home with neither numbers nor a queue: where to go in the slice. */
function PlacesOf({ slice }: { slice: MySlice }) {
  const t = useMessages("app");
  return (
    <EmptyState
      icon={CompassIcon}
      title={t("home.nothing")}
      description={t("home.nothingHelp")}
      action={
        <div className="flex flex-wrap justify-center gap-2">
          {slice.places.map((place) => (
            <RouteLink
              key={place.key}
              route={place.tabs[0]?.parts[0]?.route ?? "/"}
              className="inline-flex min-h-11 items-center rounded-md border px-3 text-sm hover:bg-accent"
            >
              {place.label}
            </RouteLink>
          ))}
        </div>
      }
    />
  );
}

/** The slice's own home screen, when its pack designs one (`home.screen`). */
function HomeScreen({ refName }: { refName: string }) {
  const screens = useMyScreens();
  const [pack, key] = refName.split("/");
  const screen = screens.data?.screens.find((s) => s.pack === pack && s.key === key);
  if (screens.isPending) return <Skeleton className="h-48" />;
  if (!screen || !isBuiltScreen(screen.pack, screen.key)) return null;
  return <ScreenView screen={screen} />;
}

export function SliceHome({ sliceKey }: { sliceKey: string }) {
  const t = useMessages("app");
  const mine = useMyPlaces();
  const today = useToday();
  const slice = mine.data?.slices.find((s) => s.key === sliceKey);
  if (mine.isPending) {
    return (
      <PageLayout title={<Skeleton className="h-7 w-40" />} width="xl">
        <Skeleton className="h-48" />
      </PageLayout>
    );
  }
  if (!slice) {
    return (
      <PageLayout title={t("home.notFound")} width="xl">
        <EmptyState title={t("home.notFound")} description={t("home.notFoundHelp")} />
      </PageLayout>
    );
  }
  const { home } = slice;
  const numbers = home.numbers.flatMap(
    (key) => today.data?.items.find((item) => item.key === key) ?? [],
  );
  return (
    <PageLayout title={slice.label} width="xl" scrollId={`home-${slice.key}`}>
      <div className="grid gap-6 pb-6" data-testid={`slice-home-page-${slice.key}`}>
        {home.screen ? (
          <HomeScreen refName={home.screen} />
        ) : (
          <>
            {home.numbers.length > 0 &&
              (today.isError ? (
                <ErrorState
                  title={t("today.numbersError")}
                  error={today.error}
                  onRetry={() => void today.refetch()}
                />
              ) : today.isPending ? (
                <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                  <Skeleton className="h-24" />
                  <Skeleton className="h-24" />
                </div>
              ) : numbers.length > 0 ? (
                <TodayItems items={numbers} columns={3} />
              ) : null)}
            {home.queue ? <QueueCard slice={slice} queue={home.queue} /> : null}
            {!home.queue && !home.numbers.length && <PlacesOf slice={slice} />}
          </>
        )}
      </div>
    </PageLayout>
  );
}
