// The library beside a session (design/apps/gym.figcraft#329648 "Library panel", #345313
// "Library · phone"; stage 93 decision 29): one search over the library's progressions and
// exercises, progressions first, each exercise added to the session with Add, and what is not in
// the library added to it by name. At a desk it is the builder's side panel; on a phone a bottom
// sheet over the session. Waits for the library panel (stage 93, "What the sheet's build left for
// later steps"); its cards are the design's LibraryCard (library-card.tsx).
import { t } from "@composable-os/pack-programs/messages";
import { Button } from "@composable-os/ui/components/button";
import { Input } from "@composable-os/ui/components/input";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@composable-os/ui/components/sheet";
import { PanelGroup, SidePanel } from "@composable-os/ui/components/side-panel";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { useIsMobile } from "@composable-os/ui/hooks/use-mobile";
import { PlusIcon } from "lucide-react";
import { LibraryCard } from "./library-card.tsx";

/** A progression the search found: its name, what it is and its levels' short names. */
export interface LibraryPanelProgression {
  id: string;
  name: string;
  meta: string;
  levels: string;
}

/** An exercise the search found, with where it sits (a progression's level, its type). */
export interface LibraryPanelExercise {
  id: string;
  name: string;
  detail: string;
}

export interface LibraryPanelProps {
  /** What was typed. */
  query: string;
  /** The filter chosen: all, or one kind or type. */
  filter: string;
  /** The filters beside All: the kinds, then the types found. */
  filters: readonly { value: string; label: string }[];
  progressions: readonly LibraryPanelProgression[];
  exercises: readonly LibraryPanelExercise[];
  onClose?: () => void;
}

export function LibraryPanel({
  query,
  filter,
  filters,
  progressions,
  exercises,
  onClose,
}: LibraryPanelProps) {
  const phone = useIsMobile();
  const content = (
    <>
      <Input
        className="h-9 self-stretch phone:h-11"
        aria-label={t("gym.programs.searchTheLibrary")}
        defaultValue={query}
      />
      <ToggleGroup type="single" variant={phone ? "outline" : "default"} spacing={1} value={filter}>
        {[{ value: "all", label: t("gym.programs.all") }, ...filters].map((f) => (
          <ToggleGroupItem
            key={f.value}
            className="h-9 min-w-9 phone:h-11 phone:min-w-11"
            value={f.value}
          >
            {f.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {progressions.length ? (
        <PanelGroup
          className="self-stretch"
          label={t("gym.programs.progressions")}
          content={progressions.map((p) => (
            <LibraryCard
              key={p.id}
              className="self-stretch"
              kind="progression"
              name={p.name}
              meta={p.meta}
              levels={p.levels}
            />
          ))}
        />
      ) : null}
      {exercises.length ? (
        <PanelGroup
          className="self-stretch"
          label={t("gym.programs.exercises")}
          content={exercises.map((e) => (
            <LibraryCard
              key={e.id}
              className="self-stretch"
              kind="exercise"
              name={e.name}
              detail={e.detail}
            />
          ))}
        />
      ) : null}
      {query.trim() ? (
        <Button className="h-9 phone:h-11" variant="outline" size={phone ? "touch" : "default"}>
          <PlusIcon />
          {t("gym.programs.addNameToTheLibrary", { name: query.trim() })}
        </Button>
      ) : null}
    </>
  );
  if (phone)
    return (
      <Sheet open onOpenChange={(open) => !open && onClose?.()}>
        <SheetContent side="bottom" showCloseButton>
          <SheetHeader>
            <SheetTitle>{t("gym.programs.library")}</SheetTitle>
            <SheetDescription>{t("gym.programs.progressionsAndExercises")}</SheetDescription>
          </SheetHeader>
          <SheetBody>{content}</SheetBody>
        </SheetContent>
      </Sheet>
    );
  return (
    <SidePanel
      className="h-full w-100"
      title={t("gym.programs.library")}
      hasMore={false}
      onClose={onClose}
      closeLabel={t("gym.programs.close")}
      content={content}
    />
  );
}
