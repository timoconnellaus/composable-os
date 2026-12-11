// The Programs list (stage 96, ProgramsView, gym.figcraft#162329): drafts to finish and programs
// running, a new one started untitled, and what the person may draft or import (not designed
// yet, under the view). Opening a program opens the builder on it (ProgramEditor).
import {
  kindWords,
  lengthWords,
  type ProgramsHooks,
  type RecordOut,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { type ReactNode, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import {
  ProgramsView,
  type ProgramsViewAssistantMessage,
  type ProgramsViewProps,
} from "./programs-view.tsx";

/** The hooks the list calls. */
export type ListHooks = Pick<
  ProgramsHooks,
  "useCreateProgram" | "useDraft" | "useImportText" | "useProgramAccess" | "usePrograms"
>;

const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/**
 * The Programs list's props from the host's programs: drafts to finish, published ones running,
 * each opened by its line.
 */
export function programsProps(
  items: readonly RecordOut[],
  onOpen: (programId: string) => void,
): Pick<ProgramsViewProps, "empty" | "programLines" | "programLines2" | "phones" | "phones2"> {
  const lineOf = (p: RecordOut) => {
    const version = Number(p.values.publishedVersion ?? 0);
    const press = { onClick: () => onOpen(p.id), "data-testid": `program-${p.id}` };
    return {
      id: p.id,
      title: String(p.values.title ?? "") || t("gym.programs.untitledProgram"),
      types: kindWords(p.values.kind),
      summary: lengthWords(p.values.layout),
      // The host does not say who made a program yet: the column is left empty.
      who: "",
      state: version ? t("gym.programs.versionN", { version }) : t("gym.programs.draft"),
      tone: "plain" as const,
      programLinePress: { rootPress: press },
      programLinePhonePress: { rootPress: press },
    };
  };
  const drafts = items.filter((p) => !p.values.publishedVersion).map(lineOf);
  const running = items.filter((p) => p.values.publishedVersion).map(lineOf);
  return {
    empty: items.length === 0,
    programLines: drafts,
    programLines2: running,
    phones: drafts,
    phones2: running,
  };
}

/**
 * The Programs page: drafts to finish and programs running, a new one started untitled. What the
 * person may draft or import is below it, not designed yet; a drafted program is told in the
 * assistant panel with a way to open it.
 */
export function ProgramList({
  programs,
  onOpen,
}: {
  programs: ListHooks;
  onOpen: (programId: string) => void;
}): ReactNode {
  const list = programs.usePrograms();
  const create = programs.useCreateProgram();
  const draft = programs.useDraft();
  const importText = programs.useImportText();
  // What the host lets this person do (ADR 1001): a coach starts client programs, and neither
  // drafts nor imports; staff do all three.
  const may = programs.useProgramAccess([]);
  const [brief, setBrief] = useState("");
  const [ask, setAsk] = useState("");
  const [talk, setTalk] = useState<ProgramsViewAssistantMessage[]>([]);
  const [text, setText] = useState("");
  const [unread, setUnread] = useState<{ line: number; text: string; reason: string }[]>([]);
  const startDraft = async (said: string) => {
    const out = await draft.mutateAsync({ brief: said });
    setTalk((was) => [
      ...was,
      { id: `you-${was.length}`, from: "you", message: said, buttons: [] },
      {
        id: `draft-${out.programId}`,
        from: "assistant",
        message: t("gym.programs.theDraftIs", {
          weeks: count(out.weeks, "week"),
          sessions: count(out.sessions, "session"),
        }),
        buttons: [
          {
            id: out.programId,
            program: out.title,
            openProgramPress: { onClick: () => onOpen(out.programId) },
          },
        ],
      },
    ]);
  };
  return (
    <div className="grid gap-4" data-testid="program-list">
      <ProgramsView
        {...programsProps(list.data?.items ?? [], onOpen)}
        assistant={talk.length > 0}
        assistantMessages={talk}
        newProgramPress={{
          hidden: !may.create,
          disabled: create.isPending,
          onClick: async () => {
            const out = await create.mutateAsync({
              object: "programs.program",
              values: {
                title: t("gym.programs.untitledProgram"),
                kind: "client",
                layout: { weeks: [{ sessions: [] }] },
              },
            });
            onOpen(out.id);
          },
        }}
        inputInput={{
          value: ask,
          disabled: draft.isPending,
          onChange: (e) => setAsk(e.target.value),
          onKeyDown: async (e) => {
            if (e.key !== "Enter" || ask.trim().length < 3) return;
            const said = ask.trim();
            setAsk("");
            await startDraft(said);
          },
        }}
      />
      {/* Under the view, inside its body's padding (the page gives none around a designed screen). */}
      {may.draft ? (
        <div className="flex flex-wrap gap-2 px-6">
          <Input
            aria-label={t("gym.programs.briefForADraft")}
            placeholder={t("gym.programs.aBrief12WeeksOfHandstands")}
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            className="max-w-md"
          />
          <Button
            variant="outline"
            disabled={brief.trim().length < 3 || draft.isPending}
            onClick={async () => {
              const said = brief.trim();
              setBrief("");
              await startDraft(said);
            }}
          >
            {t("gym.programs.draftFromTheBank")}
          </Button>
        </div>
      ) : null}
      {may.importText ? (
        <div className="grid gap-2 px-6 pb-8">
          <Field className="gap-2">
            <FieldLabel htmlFor="import-text">{t("gym.programs.pasteAProgram")}</FieldLabel>
            <Textarea
              id="import-text"
              className="min-h-32 font-mono text-xs"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </Field>
          <div>
            <Button
              variant="outline"
              disabled={!text.trim() || importText.isPending}
              onClick={async () => {
                const out = await importText.mutateAsync({ text });
                setUnread(out.unread);
                if (out.programId) onOpen(out.programId);
              }}
            >
              {t("gym.programs.importText")}
            </Button>
          </div>
          {unread.length ? (
            <ul className="grid gap-1 text-sm" aria-label={t("gym.programs.linesNotRead")}>
              {unread.map((u) => (
                <li key={`${u.line}-${u.text}`}>
                  {u.line ? t("gym.programs.lineN", { n: u.line }) : ""}
                  <code>{u.text}</code> ({u.reason})
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
