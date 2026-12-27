// What moves a card by itself (stage 103, ADR 1370 as amended 2026-12-22): each in the business's
// words ("when they book a class"), with the things installed packs say happen to a person that
// count as it. A product's setup makes the first ones; the business adds, changes and removes
// them here. A step names one in its pipeline's set-up.
//
// The packs declare what can happen (`journey.signals`); nothing here names a pack.
import {
  type Move,
  type PipelinesHooks,
  refusalOf,
  type Signal,
} from "@composable-os/pack-pipelines/client";
import { type ReactNode, useId, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { PageCount } from "../ui-page-header/page-header.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../ui-table/table.tsx";

type Hooks = Pick<PipelinesHooks, "useMoves" | "useSignals" | "useSaveMove" | "useRemoveMove">;

/** A move's signals as a list reads them: "Class booked or Appointment booked". */
function whenWords(move: Move, signals: readonly Signal[]): string {
  const labels = move.signals.map(
    (id) => signals.find((s) => s.id === id)?.label ?? "Something no longer installed",
  );
  return labels.join(" or ");
}

function MoveSheet({
  move,
  signals,
  saving,
  refused,
  onClose,
  onSave,
}: {
  /** The move being changed; null for a new one. */
  move: Move | null;
  signals: readonly Signal[];
  saving: boolean;
  refused: string | null;
  onClose: () => void;
  onSave: (input: { id?: string; name: string; signals: string[] }) => void;
}) {
  const [name, setName] = useState(move?.name ?? "");
  const [chosen, setChosen] = useState<string[]>(move?.signals ?? []);
  const [missing, setMissing] = useState<"name" | "signals" | null>(null);
  const nameId = useId();
  const packs = [...new Set(signals.map((s) => s.pack))];
  const toggle = (id: string, on: boolean) => {
    setChosen((now) => (on ? [...new Set([...now, id])] : now.filter((s) => s !== id)));
    setMissing(null);
  };

  return (
    <ItemSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={move ? "What moves a card" : "Add what moves a card"}
      footer={
        <Button
          disabled={saving}
          onClick={() => {
            if (!name.trim()) return setMissing("name");
            if (!chosen.length) return setMissing("signals");
            onSave({ ...(move ? { id: move.id } : {}), name: name.trim(), signals: chosen });
          }}
        >
          {move ? "Save" : "Add"}
        </Button>
      }
    >
      <Field>
        <FieldLabel htmlFor={nameId}>A card moves</FieldLabel>
        <Input
          id={nameId}
          value={name}
          placeholder="when they book a visit"
          aria-invalid={missing === "name"}
          autoComplete="off"
          onChange={(e) => {
            setName(e.target.value);
            setMissing(null);
          }}
        />
        {missing === "name" && <FieldError>Say what moves a card</FieldError>}
      </Field>
      <fieldset className="grid gap-3">
        <legend className="mb-2 text-sm font-medium">That is any of</legend>
        {packs.map((pack) => (
          <div key={pack} className="grid gap-2">
            <span className="text-xs text-muted-foreground">{pack}</span>
            {signals
              .filter((s) => s.pack === pack)
              .map((signal) => (
                <FieldLabel key={signal.id} className="flex items-start gap-2 font-normal">
                  <Checkbox
                    checked={chosen.includes(signal.id)}
                    onCheckedChange={(on) => toggle(signal.id, on === true)}
                  />
                  <span className="grid gap-0.5">
                    <span>{signal.label}</span>
                    {signal.description && (
                      <span className="text-xs text-muted-foreground">{signal.description}</span>
                    )}
                  </span>
                </FieldLabel>
              ))}
          </div>
        ))}
        {!signals.length && (
          <p className="text-sm text-muted-foreground">
            Nothing installed moves a card by itself yet.
          </p>
        )}
        {missing === "signals" && <FieldError>Choose at least one</FieldError>}
      </fieldset>
      {refused && <FieldError>{refused}</FieldError>}
    </ItemSheet>
  );
}

export function Moves({
  pipelines,
  back,
  tabs,
}: {
  pipelines: Hooks;
  back?: ReactNode;
  tabs?: ReactNode;
}) {
  const moves = pipelines.useMoves();
  const declared = pipelines.useSignals();
  const save = pipelines.useSaveMove();
  const remove = pipelines.useRemoveMove();
  const [open, setOpen] = useState<Move | "new" | null>(null);
  const [refused, setRefused] = useState<string | null>(null);

  const items = moves.data?.items ?? [];
  const signals = declared.data?.items ?? [];

  async function run(what: () => Promise<unknown>) {
    setRefused(null);
    try {
      await what();
      await moves.refetch?.();
      return true;
    } catch (error) {
      const refusal = refusalOf(error);
      setRefused(
        refusal?.code === "conflict" && refusal.message
          ? refusal.message
          : "That could not be saved. Try again soon.",
      );
      return false;
    }
  }

  return (
    <div className="flex flex-col">
      <PageHeader
        title="What moves a card"
        count={
          <PageCount value={moves.data ? items.length : undefined} isPending={moves.isPending} />
        }
        back={back}
        tabs={tabs}
        actions={<Button onClick={() => setOpen("new")}>Add</Button>}
      />
      <div className="grid gap-3 p-4 sm:p-6">
        {moves.isPending && <PageSkeleton shape="list" label="the moves" />}
        {!moves.isPending && !moves.data && (
          <FieldError>These could not be loaded. Try again soon.</FieldError>
        )}
        {refused && !open && <FieldError>{refused}</FieldError>}
        {moves.data && !items.length && (
          <EmptyState
            title="Cards move when someone moves them"
            action={<Button onClick={() => setOpen("new")}>Add what moves a card</Button>}
          />
        )}
        {items.length > 0 && (
          <Table data-cos="list:pipelines.moves">
            <TableHeader>
              <TableRow>
                <TableHead>A card moves</TableHead>
                <TableHead>That is</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((move) => (
                <TableRow key={move.id}>
                  <TableCell className="font-medium">{move.name}</TableCell>
                  <TableCell>{whenWords(move, signals)}</TableCell>
                  <TableCell className="text-right">
                    <Button size="sm" variant="ghost" onClick={() => setOpen(move)}>
                      Change
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={remove.isPending}
                      onClick={() => void run(() => remove.mutateAsync({ id: move.id }))}
                    >
                      Remove
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
      {open && (
        <MoveSheet
          move={open === "new" ? null : open}
          signals={signals}
          saving={save.isPending}
          refused={refused}
          onClose={() => {
            setOpen(null);
            setRefused(null);
          }}
          onSave={async (input) => {
            if (await run(() => save.mutateAsync(input))) setOpen(null);
          }}
        />
      )}
    </div>
  );
}
