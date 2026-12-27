// A tab of several parts (stage 79, ADR 1000): one tab showing its parts one under another, as
// `places.mine` gives them. The tab opens its first part's page (its route does not change), and
// that page shows the later parts below its own, under the tab's name: the gym's and the CRM's
// "To review" is Suggested contacts, then Duplicates. Today does the same with today's
// checklists (today-page.tsx).
//
// A later part is drawn whole when the admin can draw it in place (Duplicates' review, a pack
// screen the host lists for the person), else as a link to its page.
import { Button } from "@composable-os/ui/components/button";
import { useRouterState } from "@tanstack/react-router";
import { useState } from "react";
import {
  type DuplicateObject,
  DuplicatesSwitch,
  Review,
} from "#/components/duplicates/duplicate-review";
import { type PageRead, readDrawn } from "#/lib/page-reads";
import { type Place, type PlaceTab, readMyPlaces, useMyPlaces, whereIs } from "#/lib/places";
import {
  isBuiltScreen,
  prepareScreen,
  readMyScreens,
  ScreenView,
  useMyScreens,
} from "../screens/screens.tsx";
import { RouteLink } from "./route-link.tsx";

type Part = PlaceTab["parts"][number];

function compositeTab(places: readonly Place[], self: string, pathname: string): PlaceTab | null {
  const here = whereIs(places, pathname);
  if (!here?.exact || here.tab.parts.length < 2 || here.tab.parts[0]?.ref !== self) return null;
  return here.tab;
}

/** What `LaterParts` reads as its page opens (docs/ui-rules.md U54). */
export function laterPartsReads(
  reader: { user: { id: string }; isAdmin: boolean; packRole: { name: string } | null },
  self: string,
  pathname: string,
): PageRead {
  return async (client) => {
    const [{ places }, mine] = await Promise.all([
      readMyPlaces(client, reader.user.id),
      readMyScreens(client, reader.user.id),
    ]);
    const parts = compositeTab(places, self, pathname)?.parts.slice(1) ?? [];
    await Promise.all(
      parts.map((part) => {
        if (part.ref === "duplicates")
          return readDrawn(() => <DuplicatesPart part={part} />)(client);
        const screen = mine.screens.find(
          (s) => `${s.pack}/${s.key}` === part.ref && isBuiltScreen(s.pack, s.key),
        );
        return screen && prepareScreen(client, screen, { reader, words: mine.words, ahead: false });
      }),
    );
  };
}

/** The tab the page is the first part of, when that tab has several parts; else null. */
export function useCompositeTab(self: string): PlaceTab | null {
  const mine = useMyPlaces();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  return compositeTab(mine.data?.places ?? [], self, pathname);
}

function DuplicatesPart({ part }: { part: Part }) {
  const [object, setObject] = useState<DuplicateObject>("person");
  return (
    <section className="grid min-w-0 gap-3" aria-labelledby="part-duplicates">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="part-duplicates" className="text-lg font-semibold">
          {part.label}
        </h2>
        <DuplicatesSwitch object={object} onObject={setObject} />
      </div>
      <Review key={object} object={object} />
    </section>
  );
}

function ScreenPart({ part }: { part: Part }) {
  const mine = useMyScreens();
  const [pack, key] = part.ref.split("/") as [string, string];
  const screen = mine.data?.screens.find(
    (s) => s.pack === pack && s.key === key && isBuiltScreen(s.pack, s.key),
  );
  if (!screen) return <LinkPart part={part} />;
  return (
    <section className="grid min-w-0 gap-3" aria-label={part.label}>
      <ScreenView screen={screen} />
    </section>
  );
}

function LinkPart({ part }: { part: Part }) {
  const id = `part-${part.ref.replace(/[^a-zA-Z0-9]/g, "-")}`;
  return (
    <section className="grid min-w-0 gap-2" aria-labelledby={id}>
      <h2 id={id} className="text-lg font-semibold">
        {part.label}
      </h2>
      <div>
        <Button asChild variant="outline">
          <RouteLink route={part.route}>Open {part.label.toLowerCase()}</RouteLink>
        </Button>
      </div>
    </section>
  );
}

/** The parts of the composite tab after the page's own (`self`), one under another. */
export function LaterParts({ self }: { self: string }) {
  const tab = useCompositeTab(self);
  if (!tab) return null;
  return (
    <div className="grid gap-8" data-testid="later-parts">
      {tab.parts
        .slice(1)
        .map((part) =>
          part.kind === "core" && part.ref === "duplicates" ? (
            <DuplicatesPart key={part.ref} part={part} />
          ) : part.kind === "screen" ? (
            <ScreenPart key={part.ref} part={part} />
          ) : (
            <LinkPart key={part.ref} part={part} />
          ),
        )}
    </div>
  );
}
