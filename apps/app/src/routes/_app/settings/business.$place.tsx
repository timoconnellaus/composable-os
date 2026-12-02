// One group of Settings → Your business (stage 79 step 11, ADR 1000 decision 7, U25; by slice
// since stage 86 Part B): a slice's settings ("Gym settings", the last entry of its menu), or
// General, or a place across the business's (People's agreements). One section at a time, the
// sections listed on the left, a scrolling row on a phone (owner's answer 6): each pack's own
// settings, edited here (Bookings' booking window), a set-up list of the slice (class types,
// rooms) drawn in place with Add, a pack's set-up screen, and the host's own set-up pages about it
// (agreements, kinds of note), exactly as `places.mine` gives them. `#<pack>` (the route a pack's
// settings have) or `?section=<ref>` opens one. A set-up page (docs/screen-standards.md, S1 to
// S4): under its slice (S1), its words the pack's (S2). Words from the app's message file (U32).
import { Button } from "@composable-os/ui/components/button";
import { Card } from "@composable-os/ui/components/card";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { cn } from "@composable-os/ui/lib/utils";
import { createFileRoute, useNavigate, useRouterState } from "@tanstack/react-router";
import { ArrowRightIcon, ListOrderedIcon, PlusIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { EmptyState, ErrorState } from "#/components/empty-state";
import { CreateRecordDialog } from "#/components/fields/create-record-dialog";
import { HrefLink } from "#/components/href-link";
import { PageLayout } from "#/components/layout/page-layout";
import { RouteLink } from "#/components/places/route-link";
import { isBuiltScreen, ScreenView, useMyScreens } from "#/components/screens/screens";
import { ExtensionSettingsForm } from "#/components/settings/extension-settings";
import { useMessages } from "#/lib/messages";
import { useMyPlaces } from "#/lib/places";
import { useOp } from "#/lib/query";
import { recordHref, useObjectInfo } from "#/lib/schema";

interface SettingsSearch {
  section?: string;
}

export const Route = createFileRoute("/_app/settings/business/$place")({
  validateSearch: (search: Record<string, unknown>): SettingsSearch =>
    typeof search.section === "string" && search.section.length <= 200
      ? { section: search.section }
      : {},
  component: BusinessPlacePage,
});

type Entry = NonNullable<
  ReturnType<typeof useMyPlaces>["data"]
>["settings"][number]["entries"][number];

/** How many of a set-up list's records are drawn in place. */
const LIST_LIMIT = 100;

/** A set-up list in place: its records, each opening its page, and Add when the person may. */
function SetupList({ entry }: { entry: Entry }) {
  const t = useMessages("app");
  const { object: info } = useObjectInfo(entry.ref);
  const records = useOp("record.list", { object: entry.ref, limit: LIST_LIMIT });
  const [adding, setAdding] = useState(false);
  const canAdd = entry.mayChange && Boolean(info?.byHand) && !info?.byHand?.on;
  return (
    <Card className="gap-0 py-0" data-testid={`settings-list-${entry.ref}`}>
      <div className="flex min-h-14 flex-wrap items-center gap-2 border-b px-4 py-2">
        <h2 className="font-semibold">{entry.label}</h2>
        {records.data && (
          <span className="text-sm text-muted-foreground tabular-nums">
            {records.data.items.length}
            {records.data.nextCursor ? "+" : ""}
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          <Button asChild variant="ghost" size="sm" className="max-sm:h-11">
            <RouteLink route={entry.route}>
              {t("settings.openList")}
              <ArrowRightIcon aria-hidden />
            </RouteLink>
          </Button>
          {canAdd && (
            <Button
              variant="outline"
              size="sm"
              className="max-sm:h-11"
              onClick={() => setAdding(true)}
            >
              <PlusIcon />
              {info?.byHand?.label ?? t("settings.add")}
            </Button>
          )}
        </div>
      </div>
      {records.isPending ? (
        <div className="p-4">
          <Skeleton className="h-20" />
        </div>
      ) : records.isError ? (
        <ErrorState
          title={t("settings.listError")}
          error={records.error}
          onRetry={() => void records.refetch()}
          className="py-6"
        />
      ) : !records.data.items.length ? (
        <EmptyState
          icon={ListOrderedIcon}
          title={t("settings.listEmpty")}
          description={entry.mayChange ? t("settings.listEmptyHelp") : undefined}
          className="py-6"
        />
      ) : (
        <ul aria-label={entry.label}>
          {records.data.items.map((record) => (
            <li key={record.id} className="border-t first:border-t-0">
              <HrefLink
                href={recordHref(entry.ref, record.id)}
                className="flex min-h-12 items-center px-4 py-2 text-sm hover:bg-accent/50"
              >
                {record.title ?? record.id}
              </HrefLink>
            </li>
          ))}
        </ul>
      )}
      {info && canAdd && (
        <CreateRecordDialog
          object={info}
          open={adding}
          onOpenChange={setAdding}
          onCreated={() => void records.refetch()}
        />
      )}
    </Card>
  );
}

/** A pack's set-up screen, drawn in place. */
function SetupScreen({ entry }: { entry: Entry }) {
  const screens = useMyScreens();
  const [pack, key] = entry.ref.split("/");
  const screen = screens.data?.screens.find((s) => s.pack === pack && s.key === key);
  if (screens.isPending) return <Skeleton className="h-40" />;
  if (!screen || !isBuiltScreen(screen.pack, screen.key)) return null;
  return <ScreenView screen={screen} />;
}

/** One of core's own set-up pages: a way to it (it is a page of its own). */
function CorePage({ entry }: { entry: Entry }) {
  const t = useMessages("app");
  return (
    <Card className="flex-row items-center gap-3 px-4 py-4">
      <h2 className="flex-1 font-semibold">{entry.label}</h2>
      <Button asChild variant="outline" className="max-sm:h-11">
        <RouteLink route={entry.route} data-testid={`settings-list-${entry.ref}`}>
          {t("settings.openPage", { label: entry.label })}
          <ArrowRightIcon aria-hidden />
        </RouteLink>
      </Button>
    </Card>
  );
}

function Section({ entry }: { entry: Entry }) {
  if (entry.kind === "packSettings") {
    return (
      <section id={entry.ref} aria-label={entry.label} className="grid gap-2">
        <h2 className="font-semibold">{entry.label}</h2>
        <ExtensionSettingsForm extension={entry.ref} canEdit={entry.mayChange} />
      </section>
    );
  }
  if (entry.kind === "list") return <SetupList entry={entry} />;
  if (entry.kind === "screen") return <SetupScreen entry={entry} />;
  return <CorePage entry={entry} />;
}

function BusinessPlacePage() {
  const t = useMessages("app");
  const { place } = Route.useParams();
  const { section } = Route.useSearch();
  const hash = useRouterState({ select: (s) => s.location.hash });
  const navigate = useNavigate({ from: "/settings/business/$place" });
  const places = useMyPlaces();
  const group = places.data?.settings.find((g) => g.place === place);
  const slice = places.data?.slices.find((s) => s.key === place);
  const back = { to: "/settings" as const, label: t("settings.back") };
  const entries = group?.entries ?? [];
  const wanted = section ?? (hash ? decodeURIComponent(hash.replace(/^#/, "")) : undefined);
  const current = entries.find((e) => e.ref === wanted) ?? entries[0];

  // The section in view is scrolled to in the row of sections on a phone.
  const currentRef = current?.ref;
  useEffect(() => {
    if (!currentRef) return;
    document
      .querySelector<HTMLElement>('[data-settings-sections] [aria-current="true"]')
      ?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }, [currentRef]);

  if (places.isPending) {
    return (
      <PageLayout title={t("settings.back")} width="lg" back={back}>
        <Skeleton className="h-40" />
      </PageLayout>
    );
  }
  if (!group || !current) {
    return (
      <PageLayout title={t("settings.back")} width="lg" back={back}>
        <EmptyState title={t("settings.nothing")} description={t("settings.nothingHelp")} />
      </PageLayout>
    );
  }
  const title = slice ? t("frame.settingsOf", { slice: slice.label }) : group.label;
  return (
    <PageLayout
      title={title}
      width="xl"
      back={back}
      description={t("settings.groupDescription", { label: group.label })}
    >
      <div
        className="grid gap-4 md:grid-cols-[12rem_minmax(0,1fr)] md:gap-8"
        data-testid={`settings-business-${group.place}`}
      >
        {/* The sections: a list on the left; a row that scrolls sideways on a phone. */}
        <nav
          aria-label={t("settings.sections")}
          className="-mx-4 flex gap-1 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:flex-col md:self-start md:overflow-visible md:px-0"
          data-settings-sections
        >
          {entries.map((entry) => {
            const on = entry.ref === current.ref;
            return (
              <Button
                key={`${entry.kind}:${entry.ref}`}
                variant="ghost"
                aria-current={on ? "true" : undefined}
                className={cn(
                  "h-11 shrink-0 justify-start px-3 font-normal md:h-9 md:w-full",
                  on && "bg-accent font-medium",
                )}
                onClick={() =>
                  void navigate({ search: { section: entry.ref }, hash: "", replace: true })
                }
                data-testid={`settings-section-${entry.ref}`}
              >
                {entry.label}
              </Button>
            );
          })}
        </nav>
        <div className="min-w-0" data-testid="settings-section">
          <Section key={`${current.kind}:${current.ref}`} entry={current} />
        </div>
      </div>
    </PageLayout>
  );
}
