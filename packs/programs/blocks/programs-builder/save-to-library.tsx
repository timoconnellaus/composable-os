// Save to library (stage 100): a block or a session saved under a name, to be added to any
// program from the Add box. When the library already has one (the same name, or the same
// exercises), it says so and offers three answers: use that one here, update it, or save this as
// a new one. The host decides what "already has" means (`x.programs.librarySave`); this only asks.
//
// It knows nothing of who the program is for.
import {
  type Block,
  type LibraryItem,
  type LibraryKind,
  libraryStep,
  type ProgramsHooks,
  sameAs,
  setsApart,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { Field, FieldDescription, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { Pressable } from "../ui-pressable/pressable.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui-table/table.tsx";

/** What is being saved. */
export interface Saving {
  kind: LibraryKind;
  name: string;
  blocks: readonly Block[];
}

export function SaveToLibrary({
  programs,
  saving,
  exerciseName,
  onSaved,
  onUse,
  onClose,
}: {
  programs: Pick<ProgramsHooks, "useLibrarySave">;
  saving: Saving;
  exerciseName: (id: string) => string;
  /** It is in the library now, under this name. */
  onSaved: (name: string, updated: boolean) => void;
  /** "Use that one": the library's takes the place of what was being saved. */
  onUse: (item: LibraryItem) => void;
  onClose: () => void;
}) {
  const save = programs.useLibrarySave();
  const [name, setName] = useState(saving.name);
  const [same, setSame] = useState<{ item: LibraryItem; identical: boolean } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  /** "Save as new" was chosen: it is saved beside the other, under a name of its own. */
  const [asNew, setAsNew] = useState(false);
  const typed = name.trim();
  const kind = t(`gym.programs.library.kind.${saving.kind}`);
  /** A name other than the library's one is asked for ("Save as new" under its name). */
  const [naming, setNaming] = useState<string | null>(null);
  const ask = async (pressed: "save" | "update" | "new") => {
    if (!typed || save.isPending) return;
    // Once it is to be a new one it stays so: the name is asked for, never the three answers again.
    const step = libraryStep(pressed, { asNew, typed, sameName: same?.item.name ?? null });
    setAsNew(step.asNew);
    if (!step.send) {
      setNaming(same?.item.name ?? typed);
      setSame(null);
      return;
    }
    const answer = step.answer;
    setProblem(null);
    try {
      const out = await save.mutateAsync({
        kind: saving.kind,
        name: typed,
        blocks: saving.blocks,
        ...(answer ? { answer } : {}),
        ...(answer === "update" && same ? { itemId: same.item.id } : {}),
      });
      if (out.outcome === "saved" || out.outcome === "updated") {
        onSaved(out.item?.name ?? typed, out.outcome === "updated");
      } else if (out.outcome === "nameTaken") {
        // Two of a kind do not share a name: back to the name, to choose another.
        setSame(null);
        setProblem(t("gym.programs.library.nameTaken", { name: typed }));
      } else if (out.same) {
        setSame({ item: out.same, identical: out.identical });
      }
    } catch (error) {
      setProblem((error as { message?: string }).message ?? t("gym.programs.library.notSaved"));
    }
  };
  /** "Save as new": under the name the other has, a name of its own is asked for first. */
  const saveAsNew = () => void ask("new");
  const stands = same ? sameAs(saving.blocks, same.item.blocks) : "identical";
  // The sets are set side by side only where the two hold the same exercises.
  const apart =
    same && stands === "sets" ? setsApart(saving.blocks, same.item.blocks, exerciseName) : [];
  const choice =
    "flex flex-col items-start rounded-md border border-border px-3 py-2.5 text-left hover:bg-muted";
  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent className="sm:max-w-md" data-cos="dialog:x.programs.librarySave">
        {same ? (
          <>
            <DialogHeader>
              <DialogTitle>{t("gym.programs.library.alreadyThere", { kind })}</DialogTitle>
              <DialogDescription>
                {stands === "identical"
                  ? t("gym.programs.library.isTheSame", { name: same.item.name })
                  : stands === "sets"
                    ? t("gym.programs.library.differentSets", { name: same.item.name })
                    : stands === "written"
                      ? t("gym.programs.library.sameExercises", { name: same.item.name })
                      : t("gym.programs.library.isDifferent", { name: same.item.name })}
              </DialogDescription>
            </DialogHeader>
            {apart.length ? (
              <Table data-cos="part:programs.setsApart">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead>{t("gym.programs.palette.exercise")}</TableHead>
                    <TableHead>{t("gym.programs.library.inTheLibrary")}</TableHead>
                    <TableHead>{t("gym.programs.library.thisOne", { kind })}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {apart.map((e) => (
                    <TableRow key={e.exercise} className="hover:bg-transparent">
                      <TableCell>{e.name}</TableCell>
                      <TableCell>{e.there}</TableCell>
                      <TableCell className="font-medium">{e.here}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : null}
            <div className="flex flex-col gap-2">
              <Pressable className={choice} press={{ onClick: () => onUse(same.item) }}>
                <span className="font-medium text-foreground">
                  {t("gym.programs.library.useThatOne")}
                </span>
                <span className="text-sm text-muted-foreground">
                  {t("gym.programs.library.useThatOne.about", { name: same.item.name })}
                </span>
              </Pressable>
              {same.identical ? null : (
                <Pressable className={choice} press={{ onClick: () => void ask("update") }}>
                  <span className="font-medium text-foreground">
                    {t("gym.programs.library.updateIt")}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {t("gym.programs.library.updateIt.about")}
                  </span>
                </Pressable>
              )}
              <Pressable className={choice} press={{ onClick: saveAsNew }}>
                <span className="font-medium text-foreground">
                  {t("gym.programs.library.saveAsNew")}
                </span>
                <span className="text-sm text-muted-foreground">
                  {t("gym.programs.library.saveAsNew.about")}
                </span>
              </Pressable>
            </div>
            {problem ? <FieldError>{problem}</FieldError> : null}
          </>
        ) : (
          <Form
            className="contents"
            onSubmit={(e) => {
              e.preventDefault();
              void ask("save");
            }}
          >
            <DialogHeader>
              <DialogTitle>{t("gym.programs.library.save")}</DialogTitle>
              <DialogDescription className="sr-only">
                {t("gym.programs.library.nameAndSave", { kind })}
              </DialogDescription>
            </DialogHeader>
            <Field
              need="required"
              missing={t("gym.programs.nameNeeded")}
              data-invalid={problem ? true : undefined}
            >
              <FieldLabel htmlFor="saved-name">{t("gym.programs.name")}</FieldLabel>
              <Input
                id="saved-name"
                value={name}
                maxLength={120}
                aria-invalid={problem ? true : undefined}
                onFocus={(e) => e.currentTarget.select()}
                onChange={(e) => {
                  setName(e.target.value);
                  setProblem(null);
                }}
              />
              {problem ? (
                <FieldError>{problem}</FieldError>
              ) : naming ? (
                <FieldDescription>
                  {t("gym.programs.library.nameNew", { kind, name: naming })}
                </FieldDescription>
              ) : null}
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                {t("gym.programs.cancel")}
              </Button>
              <Button type="submit" disabled={save.isPending}>
                {t("gym.programs.save")}
              </Button>
            </DialogFooter>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  );
}
