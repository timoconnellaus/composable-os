// An online program's edge of the builder (stage 101, ADR 1350): a program many people do on
// their own, in numbered sessions. Its set-up (sessions a week, where, how a starting level is
// set) is on the program and published with it (ADR 1280).

import {
  kindWords,
  type Layout,
  lengthWords,
  type ProgramSetup,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { DropdownMenuItem, DropdownMenuSeparator } from "../ui-dropdown-menu/dropdown-menu.tsx";
import { Field, FieldLabel, FieldNeed } from "../ui-field/field.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { type GiveHooks, GiveProgram } from "./give-program.tsx";
import {
  type ProgramEdge,
  ProgramPage,
  type ProgramPageHooks,
  type WorkingCopy,
} from "./program-page.tsx";

export type OnlineBuilderHooks = ProgramPageHooks & GiveHooks;

export function OnlineBuilder({
  programs,
  programId,
  copy,
  backHref,
  onBack,
  onTrash,
  back,
}: {
  programs: OnlineBuilderHooks;
  programId: string;
  copy: WorkingCopy;
  backHref?: string | undefined;
  onBack?: (() => void) | undefined;
  onTrash?: (() => void) | undefined;
  /** Where "back" goes when it was opened from somewhere other than the list: `Online`. */
  back?: string | undefined;
}) {
  const [giving, setGiving] = useState(false);
  const [setup, setSetup] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const published = (programs.useVersions(programId).data?.items ?? []).some((v) => v.current);
  const edge: ProgramEdge = {
    kind: "course",
    back,
    subtitle: `${kindWords("course")} · ${lengthWords(copy.layout as Layout)}`,
    loads: true,
    publish: true,
    menu: (
      <>
        <DropdownMenuItem onSelect={() => setSetup(true)}>
          {t("gym.programs.online.setup")}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={!published} onSelect={() => setGiving(true)}>
          {t("gym.programs.give")}
        </DropdownMenuItem>
        {onTrash ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onTrash}>
              {t("gym.programs.moveToTrash")}
            </DropdownMenuItem>
          </>
        ) : null}
      </>
    ),
  };
  return (
    <>
      <ProgramPage
        programs={programs}
        programId={programId}
        copy={copy}
        edge={edge}
        backHref={backHref}
        onBack={onBack}
      />
      <OnlineSetup
        open={setup}
        onOpenChange={setSetup}
        setup={copy.setup}
        onChange={(values) => void copy.setSetup(values)}
      />
      <GiveProgram
        programs={programs}
        programId={programId}
        title={copy.title}
        open={giving}
        onOpenChange={setGiving}
        onGiven={setSaid}
      />
      <span className="sr-only" aria-live="polite" data-cos="part:programs.program.given">
        {said ?? ""}
      </span>
    </>
  );
}

/** An online program's set-up: each choice is kept as it is made. */
export function OnlineSetup({
  open,
  onOpenChange,
  setup,
  onChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  setup: ProgramSetup;
  onChange: (values: Partial<ProgramSetup>) => void;
}) {
  const choose = (
    label: string,
    value: string,
    options: readonly { value: string; label: string }[],
    set: (value: string) => void,
  ) => (
    <Field>
      <FieldLabel>
        {label} <FieldNeed need="optional" />
      </FieldLabel>
      <Select value={value} onValueChange={set}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-cos="part:programs.onlineSetup">
        <DialogHeader>
          <DialogTitle>{t("gym.programs.online.setup")}</DialogTitle>
        </DialogHeader>
        {choose(
          t("gym.programs.sessionsAWeek"),
          setup.sessionsPerWeek ? String(setup.sessionsPerWeek) : "",
          [1, 2, 3, 4, 5, 6, 7].map((n) => ({
            value: String(n),
            label: t("gym.programs.nSessionsAWeek", { n }),
          })),
          (value) => onChange({ sessionsPerWeek: Number(value) }),
        )}
        {choose(
          t("gym.programs.where"),
          setup.where ?? "",
          [
            { value: "home", label: t("gym.programs.atHome") },
            { value: "gym", label: t("gym.programs.atTheGym") },
          ],
          (value) => onChange({ where: value as ProgramSetup["where"] }),
        )}
        {choose(
          t("gym.programs.startingLevel"),
          setup.startLevel ?? "",
          [
            { value: "pick", label: t("gym.programs.eachPersonPicks") },
            { value: "first", label: t("gym.programs.everyoneAtLevel1") },
          ],
          (value) => onChange({ startLevel: value as ProgramSetup["startLevel"] }),
        )}
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>{t("gym.programs.builder.done")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
