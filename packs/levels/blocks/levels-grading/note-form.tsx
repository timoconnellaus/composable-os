// A note on somebody's result: the staff's own, or one the person and their parents can read too.
import type { GradingPerson } from "@composable-os/pack-levels/client";
import { t } from "@composable-os/pack-levels/messages";
import { type FormEvent, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { SettingSentence } from "../ui-setting-sentence/setting-sentence.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";

/** As many letters as the host keeps (grade.ts). */
const NOTE_MAX = 300;

export function NoteForm({
  name,
  result,
  onClose,
  onSave,
}: {
  name: string;
  result: GradingPerson["result"];
  onClose: () => void;
  onSave: (note: string, share: boolean) => Promise<void>;
}) {
  const id = useId();
  const [note, setNote] = useState(result?.note ?? "");
  const [share, setShare] = useState(result?.shared ?? false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{name}</DialogTitle>
        </DialogHeader>
        <Form
          className="grid gap-4"
          onSubmit={(e: FormEvent) => {
            e.preventDefault();
            if (busy || (!note.trim() && !result?.note)) return;
            setBusy(true);
            setFailed(false);
            onSave(note.trim(), share).catch(() => {
              setFailed(true);
              setBusy(false);
            });
          }}
        >
          <Field className="gap-1">
            <FieldLabel htmlFor={id}>{t("levels.note")}</FieldLabel>
            <Textarea
              id={id}
              maxLength={NOTE_MAX}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
          <SettingSentence
            control="switch"
            before={t("levels.noteShare")}
            switchProps={{ checked: share, onCheckedChange: setShare }}
          />
          {failed ? <FieldError>{t("levels.failed")}</FieldError> : null}
          <DialogFooter>
            <Button type="button" variant="outline" size="touch" disabled={busy} onClick={onClose}>
              {t("levels.cancel")}
            </Button>
            <Button type="submit" size="touch" disabled={busy}>
              {t("levels.save")}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
