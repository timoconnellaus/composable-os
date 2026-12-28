// An exercise's card, wherever it stands. One with alternatives is still one card: a tab for each,
// side by side along its top.
import { Button } from "@composable-os/ui/components/button";
import { toast } from "@composable-os/ui/components/sonner";
import { Tabs, TabsList, TabsTrigger } from "@composable-os/ui/components/tabs";
import { cn } from "@composable-os/ui/lib/utils";
import { PlusIcon } from "lucide-react";
import { type ReactNode, useContext, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { AddBox, openCard } from "./add-box.tsx";
import { alternativesOf, withAlternative, withAlternatives } from "./alternatives.ts";
import { DragContext } from "./context.ts";
import { BlockNumber, type CardAction, ExerciseCard, type Place } from "./exercise-card.tsx";
import type { ProgramExercise } from "./model.ts";
import { leaveToast } from "./notes.tsx";

export function AnyExercise({
  exercise,
  onChange,
  actions,
  place,
  number,
}: {
  exercise: ProgramExercise;
  onChange: (next: ProgramExercise) => void;
  /** The card's menu. */
  actions: CardAction[];
  /** Undefined on its own. */
  place: Place | undefined;
  /** Its place in its block, like A1. */
  number?: string | undefined;
}) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<string>();
  // What stands by the time an Undo is pressed.
  const latest = useRef(exercise);
  latest.current = exercise;
  const [adding, setAdding] = useState(false);
  // From when the box opens until another tab is pressed, so the box and an open menu stay the same ones.
  const [steady, setSteady] = useState(false);
  const startAdding = () => {
    setAdding(true);
    setSteady(true);
  };
  const adder = adding ? (
    <AddBox
      label="Add alternative"
      newType={exercise.type}
      className="w-56"
      onAdd={(x) => {
        onChange(withAlternative(latest.current, x));
        setTab(x.key);
      }}
      onClose={() => setAdding(false)}
      onSets={(key) => {
        flushSync(() => setTab(key));
        openCard(exercise.key);
      }}
    />
  ) : null;
  const all = alternativesOf(exercise);
  if (!all && !adder)
    return (
      <ExerciseCard
        {...{ exercise, onChange, place, number, open }}
        onOpen={setOpen}
        actions={[...actions, { label: "Add alternative", onSelect: startAdding }]}
      />
    );

  // With the first alternative still to be picked, it is the only tab.
  const tabs = all ?? [exercise];
  const shown = tabs.find((x) => x.key === tab) ?? tabs[0] ?? exercise;
  const remove = () => {
    const before = latest.current;
    onChange(
      withAlternatives(
        before,
        tabs.filter((x) => x !== shown),
      ),
    );
    toast("Alternative removed", {
      action: {
        label: "Undo",
        onClick: () => {
          leaveToast();
          onChange(before);
        },
      },
    });
  };
  return (
    <ExerciseCard
      key={steady ? "steady" : shown.key}
      exercise={shown}
      place={place}
      open={open}
      onOpen={setOpen}
      onChange={(next) => {
        if (!all) return onChange(next);
        onChange(
          withAlternatives(
            latest.current,
            (alternativesOf(latest.current) ?? []).map((x) => (x.key === next.key ? next : x)),
          ),
        );
      }}
      actions={all ? [...actions, { label: "Remove alternative", onSelect: remove }] : actions}
      tabs={
        <AlternativeTabs
          number={number}
          all={tabs}
          shown={shown.key}
          onShow={(key) => {
            setTab(key);
            setSteady(false);
          }}
          onAdd={startAdding}
          adder={adder}
        />
      }
    />
  );
}

function AlternativeTabs({
  all,
  shown,
  onShow,
  onAdd,
  adder,
  number,
}: {
  number: string | undefined;
  all: ProgramExercise[];
  shown: string;
  onShow: (key: string) => void;
  onAdd: () => void;
  /** The box to add one from, in the place of the plus. */
  adder: ReactNode;
}) {
  const { drag, onPointerDown } = useContext(DragContext);
  return (
    <Tabs value={shown} onValueChange={onShow}>
      <header
        className={cn(
          "relative flex items-center gap-1 before:absolute before:-inset-x-4 before:-top-4 before:-bottom-2",
          adder && "flex-wrap",
        )}
      >
        {number ? (
          <span className="mr-1.5 flex shrink-0">
            <BlockNumber number={number} />
          </span>
        ) : null}
        <div className="relative z-10 min-w-0 overflow-x-auto">
          <TabsList aria-label="Alternatives">
            {all.map((x) => (
              <TabsTrigger
                key={x.key}
                value={x.key}
                // A drag that starts on a tab takes that one out.
                data-opens-card=""
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onPointerDown(e, x.key);
                }}
                className={cn("px-3", x.key === drag?.key && "opacity-40")}
              >
                {x.name}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
        {adder ?? (
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Add alternative"
            data-adds=""
            title="Add alternative"
            className="relative z-10 text-muted-foreground"
            onClick={onAdd}
          >
            <PlusIcon aria-hidden />
          </Button>
        )}
      </header>
    </Tabs>
  );
}
