// Today's checklists on Today (stage 86, the foundations' review, pin 2): one short row a
// checklist, in the group of the slice that holds them (the host's `host.checklists` item names
// it; the gym's Team), each saying how far it has got and when it is due, and opening the
// checklist itself in a sheet beside Today (U30) rather than drawing every step on the page. The
// checklist screen inside the sheet is the Daily checks pack's own (`dailychecks/today`), which
// the Team slice's step redesigns. The rows are the pack's `today` tool's answer for this
// person: what they may do, or every one for someone who manages checklists. Words from the app's
// message file (U32).
import { Button } from "@composable-os/ui/components/button";
import { ItemSheet } from "@composable-os/ui/components/item-sheet";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useMessages } from "#/lib/messages";
import { callOperation } from "#/server/call-operation";
import { type MyScreen, ScreenView } from "../screens/screens.tsx";

interface DayItem {
  template: { id: string; name: string };
  dueBy: string | null;
  state: "not_started" | "open" | "done" | "missed";
  late: boolean;
  run: { steps: { required: boolean; tick: { done: boolean } | null }[] } | null;
  preview: { required: boolean }[] | null;
}

const KEY = ["op", "x.dailychecks.today"] as const;

/** Today's checklists for this person, from the Daily checks pack's own read. */
function useTodaysChecklists(enabled: boolean) {
  return useQuery({
    queryKey: KEY,
    enabled,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const result = await callOperation({ data: { name: "x.dailychecks.today", input: {} } });
      if (!result.ok) return [] as DayItem[];
      return ((result.data as { items?: DayItem[] }).items ?? []) as DayItem[];
    },
  });
}

/** Steps ticked done, of all its steps. */
function progress(item: DayItem): { done: number; total: number } {
  const steps = item.run?.steps ?? [];
  if (steps.length) {
    return { done: steps.filter((s) => s.tick?.done).length, total: steps.length };
  }
  return { done: 0, total: item.preview?.length ?? 0 };
}

/**
 * The rows, inside a slice's group on Today. `screen` is the checklist screen the host lists for
 * this person (`screens.mine`); without it there is nothing to open, and nothing is drawn.
 */
export function TodaysChecklists({ screen }: { screen: MyScreen | undefined }) {
  const t = useMessages("app");
  const client = useQueryClient();
  const list = useTodaysChecklists(Boolean(screen));
  const [open, setOpen] = useState<string | null>(null);
  if (!screen) return null;
  if (list.isPending) return <Skeleton className="m-4 h-12" />;
  const items = list.data ?? [];
  if (!items.length) return null;
  const opened = items.find((i) => i.template.id === open);
  const stateWords = (item: DayItem) => {
    const { done, total } = progress(item);
    if (item.state === "done") return t("today.checklists.done");
    if (item.state === "missed") return t("today.checklists.missed");
    const parts = [t("today.checklists.progress", { done, total })];
    if (item.dueBy) parts.push(t("today.checklists.due", { time: item.dueBy }));
    if (item.late) parts.push(t("today.checklists.late"));
    return parts.join(" · ");
  };
  return (
    <>
      <ul aria-label={t("today.checklists.title")} data-testid="today-checklists">
        {items.map((item) => (
          <li
            key={item.template.id}
            className="flex min-h-14 items-center gap-3 border-t px-4 py-2"
            data-checklist={item.template.id}
          >
            <div className="grid min-w-0 flex-1 gap-0.5">
              <span className="text-sm break-words">{item.template.name}</span>
              <span className="text-xs text-muted-foreground">{stateWords(item)}</span>
            </div>
            <Button
              variant="outline"
              size="sm"
              className="max-sm:h-11"
              onClick={() => setOpen(item.template.id)}
            >
              {item.state === "done" || item.state === "missed"
                ? t("today.checklists.see")
                : t("today.checklists.open")}
            </Button>
          </li>
        ))}
      </ul>
      {opened && (
        <ItemSheet
          open
          onOpenChange={(next) => {
            if (next) return;
            setOpen(null);
            void client.invalidateQueries({ queryKey: KEY });
          }}
          title={opened.template.name}
          description={stateWords(opened)}
          closeLabel={t("sheet.close")}
          footer={null}
        >
          {/* The pack's checklist screen, drawing this checklist alone: its steps and ticks. */}
          <ScreenView screen={screen} show={{ only: opened.template.id }} />
        </ItemSheet>
      )}
    </>
  );
}
