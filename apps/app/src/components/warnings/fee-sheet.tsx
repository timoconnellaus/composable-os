// Add a set fee to someone (stage 180): which of the business's fees, for how long where it counts,
// a private note, and what they are told before it is taken with their next payment.
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldError, FieldLabel, Form } from "@composable-os/ui/components/field";
import { Input } from "@composable-os/ui/components/input";
import { ItemSheet } from "@composable-os/ui/components/item-sheet";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Textarea } from "@composable-os/ui/components/textarea";
import { keepPreviousData } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { MessageRow } from "#/components/people/hold-rows";
import { formatMoney } from "#/lib/money";
import { errorMessage, useOp, useOpMutation } from "#/lib/query";
import { CHANGES } from "./warning-banner";
import { feeWords, type SetFee } from "./words";

export function FeeSheet({
  personId,
  name,
  fees,
  currency,
  onClose,
}: {
  personId: string;
  name: string;
  fees: SetFee[];
  currency: string;
  onClose: () => void;
}) {
  const [id, setId] = useState(fees.length === 1 ? (fees[0]?.id ?? "") : "");
  const [minutes, setMinutes] = useState("");
  const [note, setNote] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const give = useOpMutation("warning.give", { invalidates: [...CHANGES, "order."] });
  const fee = fees.find((f) => f.id === id);
  const late = Number(minutes);
  const timed = Number.isInteger(late) && late >= 1 && late <= 1440;
  const ready = fee !== undefined && (fee.minutes === null || timed);
  const chosen = { id, ...(fee?.minutes ? { minutes: late } : {}) };
  const preview = useOp(
    "warning.preview",
    { personId, does: "fee", fee: chosen },
    { enabled: ready, placeholderData: keepPreviousData },
  );
  const shown = ready ? preview.data : undefined;

  async function onAdd() {
    if (!fee) return;
    if (!ready) {
      setProblem("Write the minutes as a whole number, up to 1440");
      return;
    }
    const text = (message ?? shown?.message ?? "").trim();
    if (!shown || preview.isPlaceholderData) return;
    if (!text) {
      setProblem("Write what they are told");
      return;
    }
    try {
      const given = await give.mutateAsync({
        personId,
        does: "fee",
        fee: chosen,
        message: text,
        ...(note.trim() ? { note: note.trim() } : {}),
      });
      toast.success(
        given.charge?.orderId ? "They have an order to pay" : `${fee.name} is on the next payment`,
      );
      onClose();
    } catch (error) {
      setProblem(errorMessage(error));
    }
  }

  return (
    <ItemSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title="Add a set fee"
      description={name}
      footer={
        <Button type="submit" form="set-fee" disabled={give.isPending}>
          {shown?.fee ? `Add ${formatMoney(shown.fee.amount, shown.fee.currency)}` : "Add"}
        </Button>
      }
    >
      <Form
        id="set-fee"
        className="grid grid-cols-1 gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void onAdd();
        }}
      >
        <Field need="required" missing="Pick a fee" className="grid grid-cols-1 gap-2">
          <FieldLabel htmlFor="fee-pick">Which fee</FieldLabel>
          <Select
            value={id}
            onValueChange={(next) => {
              setId(next);
              setMessage(null);
              setProblem(null);
            }}
          >
            <SelectTrigger id="fee-pick" className="w-full max-md:h-11">
              <SelectValue placeholder="Pick a fee" />
            </SelectTrigger>
            <SelectContent>
              {fees.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  {`${f.name}, ${feeWords(f, currency)}`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {fee?.minutes ? (
          <Field need="required" missing="Write how many minutes" className="grid gap-2">
            <FieldLabel htmlFor="fee-minutes">How many minutes</FieldLabel>
            <Input
              id="fee-minutes"
              type="number"
              inputMode="numeric"
              min={1}
              max={1440}
              className="w-28 max-md:h-11"
              value={minutes}
              onChange={(event) => {
                setMinutes(event.target.value);
                setMessage(null);
                setProblem(null);
              }}
            />
          </Field>
        ) : null}
        <Field need="optional" className="grid gap-2">
          <FieldLabel htmlFor="fee-note">Details, only for staff who can give warnings</FieldLabel>
          <Textarea
            id="fee-note"
            maxLength={4000}
            rows={2}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
        {shown?.message ? (
          <div className="rounded-lg border">
            <MessageRow
              name={name}
              preview={shown}
              ours={shown.message}
              ready={!preview.isPlaceholderData}
              message={message}
              onMessageChange={setMessage}
            />
          </div>
        ) : null}
        {preview.isError ? <FieldError>{errorMessage(preview.error)}</FieldError> : null}
        {problem ? <FieldError>{problem}</FieldError> : null}
      </Form>
    </ItemSheet>
  );
}
