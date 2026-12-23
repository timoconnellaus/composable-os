// A record page's tabs, named by key (stage 79 step 10, ADR 1000, U26): each tab is a question
// about the record (Bookings, Payments) holding sections from the host and every installed pack.
// The host decides the tabs, their order, their words and which sections each holds
// (`view.recordViews`' `pageTabs`, ordered by the business's preset); the page gives the content
// of core's own sections by id, and a pack's list or record screen is drawn here.
//
// A tab's value in the URL is its key (`?tab=payments`). A link from before named tabs
// (`?tab=timeline`, `?tab=x:memberships.personMemberships`, `?tab=s:programs.client`) opens the
// tab that now holds that section.
import { RecordSection as RecordSectionPart } from "@composable-os/ui/components/record";
import { Fragment, type ReactNode, useMemo } from "react";
import type { RecordTab } from "#/components/record/record-layout";
import { RecordSidePanels, RecordViewBody } from "#/components/record/record-views";
import { isBuiltScreen, ScreenView, useMyScreens } from "#/components/screens/screens";
import { pointAt } from "#/lib/point";
import { useOp } from "#/lib/query";

type PageTabs = NonNullable<ReturnType<typeof useOp<"view.recordViews">>["data"]>["pageTabs"];
type PageSection = PageTabs[number]["sections"][number];

/** One of core's own sections, as the page draws it. */
export interface CoreSection {
  content: ReactNode;
  /** Added to its tab's count badge (open tasks). */
  count?: number;
  /** It carries its own title (a card): drawn without the section's heading. */
  titled?: boolean;
}

/**
 * Core's sections by id (`timeline`, `agreements`, …). Null or left out: the page does not show it
 * to this person (the inbox for someone who does not read it), and a tab left empty is no tab.
 */
export type CoreSections = Readonly<Record<string, CoreSection | null | undefined>>;

/** A tab value from before named tabs → the id of the section it opened. */
const LEGACY_CORE: Readonly<Record<string, string>> = { tasks: "attention" };

/** Whether a URL's `tab` could name a tab: a key, or a value from before named tabs. */
export const isRecordTabValue = (tab: unknown): tab is string =>
  typeof tab === "string" && /^[a-zA-Z0-9:._-]{1,120}$/.test(tab);

/**
 * A titled block of a tab: one section's heading and what it holds. The part is packages/ui's
 * (RecordSection, from the design library); the section's id is its test id here.
 */
export function RecordSection({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}) {
  return (
    // Not a named region: a pack's screen inside often names its own (Class list).
    <RecordSectionPart
      data-testid={`record-section-${id}`}
      label={label}
      // What the section holds fills its width.
      content={<div className="grid w-full min-w-0 gap-2">{children}</div>}
    />
  );
}

/**
 * The page's tabs as `RecordLayout` takes them, its side panels (a pack's panels that name no
 * tab), and `resolve`, which turns the URL's `tab` into the value of the tab to show.
 */
export function useRecordTabs(
  object: string,
  recordId: string,
  core: CoreSections,
): {
  tabs: RecordTab[];
  panels: ReactNode;
  /** The packs' screens for the page's header (ADR 1880): what to do next, first of its buttons. */
  header: ReactNode;
  /** The field shown as a badge beside the record's name, when its pack names one. */
  badgeField: string | null;
  /** The pack's own list of these records, when this person may open it: where Back goes. */
  list: { label: string; route: string } | null;
  isPending: boolean;
  resolve: (value: string | undefined) => string;
} {
  const views = useOp("view.recordViews", { object }, { staleTime: 60_000 });
  const screens = useMyScreens();
  const pageTabs = views.data?.pageTabs;

  const built = useMemo(() => {
    const myScreens = screens.data?.screens ?? [];
    /** What a section draws, or null when this page shows it to no one here. */
    const draw = (
      section: PageSection,
    ): { node: ReactNode; titled: boolean; count: number } | null => {
      if (section.kind === "core") {
        const mine = core[section.id];
        return mine
          ? { node: mine.content, titled: mine.titled ?? false, count: mine.count ?? 0 }
          : null;
      }
      if (section.kind === "view") {
        return {
          node: <RecordViewBody view={section.view} recordId={recordId} />,
          titled: false,
          count: 0,
        };
      }
      // A record screen: only one this person may open and the admin's build holds.
      const screen = myScreens.find((s) => s.pack === section.pack && s.key === section.key);
      if (!screen || !isBuiltScreen(screen.pack, screen.key)) return null;
      return {
        node: <ScreenView key={recordId} screen={screen} recordId={recordId} />,
        titled: false,
        count: 0,
      };
    };
    const tabs: (RecordTab & { sections: PageSection[] })[] = [];
    for (const tab of pageTabs ?? []) {
      const drawn = tab.sections.flatMap((section) => {
        const d = draw(section);
        return d ? [{ section, ...d }] : [];
      });
      if (!drawn.length) continue;
      const count = drawn.reduce((sum, d) => sum + d.count, 0);
      // One section is the tab itself; several are each headed by their name.
      const headed = drawn.length > 1;
      tabs.push({
        value: tab.key,
        label: tab.label,
        ...(count > 0 ? { count } : {}),
        sections: drawn.map((d) => d.section),
        content: (
          <div
            className="grid gap-6"
            data-testid={`record-tab-${tab.key}`}
            {...pointAt({ kind: "record-tab", tab: tab.key, label: `${tab.label} tab` })}
          >
            {drawn.map(({ section, node, titled }) =>
              headed && !titled ? (
                <RecordSection key={section.id} id={section.id} label={section.label}>
                  {node}
                </RecordSection>
              ) : (
                <Fragment key={section.id}>{node}</Fragment>
              ),
            )}
          </div>
        ),
      });
    }
    return tabs;
  }, [pageTabs, screens.data, core, recordId]);

  const resolve = (value: string | undefined): string => {
    const first = built[0]?.value ?? "";
    if (!value) return first;
    if (built.some((t) => t.value === value)) return value;
    const legacy = /^([xs]):(.+)$/.exec(value);
    const kind = legacy ? (legacy[1] === "x" ? "view" : "screen") : "core";
    const id = legacy ? (legacy[2] as string) : (LEGACY_CORE[value] ?? value);
    const holding = built.find((t) => t.sections.some((s) => s.kind === kind && s.id === id));
    return holding?.value ?? first;
  };

  const mine = screens.data?.screens ?? [];
  const header = (views.data?.headers ?? []).flatMap((item) => {
    const screen = mine.find((s) => s.pack === item.pack && s.key === item.key);
    return screen && isBuiltScreen(screen.pack, screen.key)
      ? [<ScreenView key={`${item.id}:${recordId}`} screen={screen} recordId={recordId} />]
      : [];
  });

  return {
    tabs: built,
    header,
    badgeField: views.data?.badge ?? null,
    list: views.data?.list ?? null,
    panels: <RecordSidePanels panels={views.data?.panels ?? []} recordId={recordId} />,
    isPending: views.isPending,
    resolve,
  };
}
