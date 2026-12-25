// A message to someone who owes money (stage 160): the words the host starts from
// (`owing.message`), changed as staff like, emailed with a link to pay (`owing.send`).
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { Textarea } from "@composable-os/ui/components/textarea";
import { useState } from "react";
import { toast } from "sonner";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";

export function OwingMessageDialog({
  personId,
  name,
  onClose,
}: {
  personId: string;
  name: string;
  onClose: () => void;
}) {
  const start = useOp("owing.message", { personId });
  const send = useOpMutation("owing.send", { invalidates: ["owing."] });
  const [typed, setTyped] = useState<string | null>(null);
  const words = typed ?? start.data?.words ?? "";
  const { to, link } = start.data ?? { to: null, link: false };
  const problem = start.isError
    ? errorMessage(start.error)
    : start.data && !start.data.words
      ? "Nothing is owed any more."
      : start.data && !to
        ? "There is no email address for them. Add one on their page first."
        : null;
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent data-cos="dialog:owing.message">
        <DialogHeader>
          <DialogTitle>{`Message ${name}`}</DialogTitle>
          <DialogDescription>
            {to
              ? `Emailed to ${to}${link ? ", with a link to pay after your words" : ""}.`
              : "Sent by email."}
          </DialogDescription>
        </DialogHeader>
        {start.isPending ? (
          <Skeleton className="h-32" />
        ) : problem ? (
          <>
            <FieldError>{problem}</FieldError>
            <DialogFooter>
              <Button variant="outline" onClick={onClose}>
                Close
              </Button>
            </DialogFooter>
          </>
        ) : (
          <Form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              send.mutate(
                { personId, words: words.trim() },
                {
                  onSuccess: () => {
                    toast.success(`Sent to ${name}`);
                    onClose();
                  },
                },
              );
            }}
          >
            <Field need="required" missing="Write a message" className="grid gap-2">
              <FieldLabel htmlFor="owing-words">Message</FieldLabel>
              <Textarea
                id="owing-words"
                rows={6}
                maxLength={2000}
                value={words}
                onChange={(event) => setTyped(event.target.value)}
              />
            </Field>
            {send.isError && <FieldError>{errorMessage(send.error)}</FieldError>}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={send.isPending}>
                {send.isPending ? "Sending…" : "Send"}
              </Button>
            </DialogFooter>
          </Form>
        )}
      </DialogContent>
    </Dialog>
  );
}
