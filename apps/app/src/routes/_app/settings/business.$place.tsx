// One group of Settings → Your business (stage 79 step 11, ADR 1000 decision 7, U25): the set-up
// of one place of the menu (Classes), named as the menu names it. It holds each pack's own
// settings, edited here (a list of them, or the page the pack drew for them: `onSettings`, ADR
// 2132), the host's own set-up pages about it
// (agreements, kinds of note) and the set-up lists filed under the place (class types, rooms),
// exactly as `places.mine` gives them. Nothing else is shown.
import type { MyPlaces } from "@composable-os/core";
import { Card, CardDescription, CardHeader, CardTitle } from "@composable-os/ui/components/card";
import { PageSkeleton } from "@composable-os/ui/components/page-skeleton";
import { createFileRoute } from "@tanstack/react-router";
import { ChevronRightIcon, ListOrderedIcon } from "lucide-react";
import { EmptyState } from "#/components/empty-state";
import { PageLayout } from "#/components/layout/page-layout";
import { RouteLink } from "#/components/places/route-link";
import {
  isBuiltScreen,
  type MyScreen,
  prepareScreen,
  readMyScreens,
  ScreenView,
  screenWidth,
  useMyScreens,
} from "#/components/screens/screens";
import { ExtensionSettingsForm } from "#/components/settings/extension-settings";
import { opensWith, read } from "#/lib/page-reads";
import { readMyPlaces, useMyPlaces, useSettingName } from "#/lib/places";

export const Route = createFileRoute("/_app/settings/business/$place")({
  staticData: { pageWidth: "narrow", skeleton: "form" },
  loader: (page) => {
    const { place } = page.params;
    const { user } = page.context;
    return opensWith(page, [
      async (client) => {
        const [places, mine] = await Promise.all([
          readMyPlaces(client, user.id),
          readMyScreens(client, user.id),
        ]);
        const packs = packSettingsAt(places.settings, place);
        const screens = settingsScreens(mine.screens);
        await Promise.all(
          packs.map((entry) => {
            const screen = entry.mayChange ? screens.get(entry.ref) : undefined;
            return screen
              ? prepareScreen(client, screen, {
                  reader: page.context,
                  words: mine.words,
                  ahead: false,
                })
              : read("extensionSettings.list", { extension: entry.ref })(client);
          }),
        );
      },
    ]);
  },
  component: BusinessPlacePage,
});

type Settings = MyPlaces["settings"];

const packSettingsAt = (settings: Settings, place: string) =>
  (settings.find((g) => g.place === place)?.entries ?? []).filter((e) => e.kind === "packSettings");

/** The page a pack drew for its settings, by pack. */
function settingsScreens(screens: readonly MyScreen[]): Map<string, MyScreen> {
  return new Map(
    screens
      .filter((s) => s.onSettings && isBuiltScreen(s.pack, s.key))
      .map((screen) => [screen.pack, screen]),
  );
}

function BusinessPlacePage() {
  const { place } = Route.useParams();
  const places = useMyPlaces();
  const screens = useMyScreens();
  const group = places.data?.settings.find((g) => g.place === place);
  const title = useSettingName(`/settings/business/${place}`, group?.label ?? "Settings");
  const back = { to: "/settings" as const, label: "Settings" };
  if (places.isPending || screens.isPending) {
    return (
      <PageLayout title="Settings" back={back}>
        <PageSkeleton shape="form" inPage label="Settings" />
      </PageLayout>
    );
  }
  if (!group) {
    return (
      <PageLayout title="Settings" back={back}>
        <EmptyState
          title="Nothing to set up here"
          description="This part of the menu has nothing you may set up. Choose another from Settings."
        />
      </PageLayout>
    );
  }
  const packs = packSettingsAt(places.data?.settings ?? [], place);
  // Core's own set-up pages (agreements, checklists) and the set-up lists, each a page of its own.
  const pages = group.entries.filter((e) => e.kind !== "packSettings");
  // For whoever may change them; anyone else reads the list.
  const drawn = settingsScreens(screens.data?.screens ?? []);
  const pageOf = (entry: (typeof packs)[number]) =>
    entry.mayChange ? drawn.get(entry.ref) : undefined;
  const own = packs.map(pageOf).find((screen) => screen !== undefined);
  return (
    <PageLayout
      title={title}
      back={back}
      {...(own ? { width: screenWidth(own.pack, own.key) } : {})}
      description={`What ${title} offers and its rules.`}
    >
      <div className="grid gap-6" data-testid={`settings-business-${group.place}`}>
        {packs.map((entry) => {
          const screen = pageOf(entry);
          return (
            <section key={entry.ref} id={entry.ref} aria-label={entry.label} className="grid gap-2">
              {screen ? (
                <ScreenView screen={screen} />
              ) : (
                <>
                  <h2 className="text-sm font-medium">{entry.label}</h2>
                  <ExtensionSettingsForm extension={entry.ref} canEdit={entry.mayChange} />
                </>
              )}
            </section>
          );
        })}
        {pages.length > 0 && (
          <section aria-label="Set-up" className="grid gap-3 sm:grid-cols-2">
            {pages.map((entry) => {
              return (
                <RouteLink
                  key={entry.ref}
                  route={entry.route}
                  className="rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  data-testid={`settings-list-${entry.ref}`}
                >
                  <Card className="h-full transition-colors hover:bg-accent/50">
                    <CardHeader className="flex flex-row items-start gap-3">
                      <ListOrderedIcon className="mt-0.5 size-5 text-muted-foreground" />
                      <div className="grid flex-1 gap-1">
                        <CardTitle className="text-base">{entry.label}</CardTitle>
                        <CardDescription>
                          {entry.mayChange ? "Set up and change." : "See how it is set up."}
                        </CardDescription>
                      </div>
                      <ChevronRightIcon className="size-4 text-muted-foreground" aria-hidden />
                    </CardHeader>
                  </Card>
                </RouteLink>
              );
            })}
          </section>
        )}
      </div>
    </PageLayout>
  );
}
