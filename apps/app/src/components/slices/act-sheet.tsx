// One record's sheet (stage 86 Part F, owner's answer 4, U30): the shared `ItemSheet`, holding
// what the object's sheet action needs (`act.sheet`: its fields) and its button, nothing more. A
// final action is held five seconds with Undo, as in place (U20). Expanded (⤢) it widens to two
// thirds of the screen and shows the record's sections as its page would (its details, then the
// page's tabs that `act.expanded` names), with the action at the foot and "Open <object> page" at
// the top. Used by Today's groups and a slice's home; a list opens it from `?open=<id>`
// (lib/open-param.ts). Words from the app's message file (U32).
import type { ActAction } from "@composable-os/sdk";
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldError, FieldLabel } from "@composable-os/ui/components/field";
import { ItemSheet, type ItemSheetSection } from "@composable-os/ui/components/item-sheet";
import { act, RowAction } from "@composable-os/ui/components/row-action";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { type ActRecord, runnable } from "#/lib/act";
import { useMessages } from "#/lib/messages";
import { errorMessage, invalidateOps } from "#/lib/query";
import { type ObjectInfo, recordHref } from "#/lib/schema";
import { actionFor, actOf, holderOf, pageOf, sheetFor } from "#/lib/slice-map";
import { FieldDisplay, FieldEditor } from "../fields/field-widgets.tsx";
import { Empty, Item } from "../record/details-parts.tsx";
import { useRecordTabs } from "../record/record-tabs.tsx";
import { useHolderName } from "./holder.ts";

/** A record as a sheet shows it: its id, its name and the values it was read with. */
export interface SheetRecord extends ActRecord {
  title: string;
}

/** Refetches what an action changes: the records, Today and the dots. */
export function useWritten() {
  const client = useQueryClient();
  return async () => {
    await Promise.all([invalidateOps(client, "record."), invalidateOps(client, "today.")]);
  };
}

/** A row's in-place action, its sheet action as the split button's other way. */
export function QueueRowAction({
  info,
  record,
  action,
  onSheet,
}: {
  info: ObjectInfo;
  record: SheetRecord;
  action: ActAction;
  /** Opens the sheet: given when the object's sheet action applies to this record. */
  onSheet?: (() => void) | undefined;
}) {
  const t = useMessages("app");
  const written = useWritten();
  const run = runnable(action, info, record, written);
  const sheet = sheetFor(actOf(info.act), record.values);
  const sheetLabel = sheet ? runnable(sheet, info, record, written).label : null;
  return (
    <RowAction
      id={record.id}
      label={run.label}
      onAct={() => run.run()}
      {...(run.undo ? { undo: run.undo } : {})}
      done={t("act.done", { label: run.label, title: record.title })}
      undone={t("act.undone", { title: record.title })}
      undoLabel={t("undo.undo")}
      pending={(seconds) => t("act.pending", { label: run.label, seconds })}
      refusal={errorMessage}
      {...(onSheet && sheetLabel
        ? {
            more: [{ label: t("queue.sheetAction", { label: sheetLabel }), onSelect: onSheet }],
            moreLabel: t("queue.moreWays", { label: run.label }),
          }
        : {})}
    />
  );
}

/** The record's fields, as the details section of the expanded sheet. */
function Details({ info, record }: { info: ObjectInfo; record: SheetRecord }) {
  const fields = info.fields.filter((f) => f.extension && !f.internal && !f.options?.snapshotOf);
  return (
    <dl className="grid gap-3 sm:grid-cols-2">
      {fields.map((field) => {
        const value = record.values[field.name];
        return (
          <Item key={field.name} label={field.label}>
            {value === null || value === undefined || value === "" ? (
              <Empty />
            ) : (
              <FieldDisplay field={field} value={value} />
            )}
          </Item>
        );
      })}
    </dl>
  );
}

/** The expanded sheet's sections: the details, then the page's tabs `act.expanded` names. */
function useSections(info: ObjectInfo, record: SheetRecord, on: boolean): ItemSheetSection[] {
  const t = useMessages("app");
  const tabs = useRecordTabs(info.name, on ? record.id : "", {});
  const named = actOf(info.act)?.expanded?.tabs;
  return useMemo(() => {
    const details: ItemSheetSection = {
      key: "details",
      label: t("sheet.details"),
      content: <Details info={info} record={record} />,
    };
    if (!on) return [details];
    const shown = named ? tabs.tabs.filter((tab) => named.includes(tab.value)) : tabs.tabs;
    return [
      details,
      ...shown.map((tab) => ({ key: tab.value, label: tab.label, content: tab.content })),
    ];
  }, [t, info, record, on, named, tabs.tabs]);
}

export function ActSheet({
  info,
  record,
  open,
  onOpenChange,
  expanded,
  onExpandedChange,
}: {
  info: ObjectInfo;
  record: SheetRecord;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
}) {
  const t = useMessages("app");
  const router = useRouter();
  const written = useWritten();
  const spec = actOf(info.act);
  const sheet = sheetFor(spec, record.values);
  const inPlace = actionFor(spec, record.values);
  const sections = useSections(info, record, expanded || !sheet);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fields = (sheet?.fields ?? [])
    .map((name) => info.fields.find((f) => f.name === name))
    .filter((f) => f !== undefined);
  const run = sheet ? runnable(sheet, info, record, written, sheet.input) : null;
  // A thing a person holds has no page of its own: it is named by, and opens, the person.
  const holder = holderOf(info, record.values);
  const holderName = useHolderName(info, record);
  const href = holder ? pageOf("person", holder) : recordHref(info.name, record.id);

  async function submit() {
    if (!run) return;
    setBusy(true);
    setError(null);
    try {
      const filled = Object.fromEntries(
        Object.entries(values).filter(([, v]) => v !== null && v !== ""),
      );
      await act({
        id: record.id,
        onAct: () => run.run(filled),
        ...(run.undo ? { undo: run.undo } : {}),
        done: t("act.done", { label: run.label, title: record.title }),
        undone: t("act.undone", { title: record.title }),
        undoLabel: t("undo.undo"),
      });
      onOpenChange(false);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  const footer = run ? (
    <div className="grid gap-2">
      <Button className="w-full max-sm:h-11" disabled={busy} onClick={() => void submit()}>
        {run.label}
      </Button>
      {error && <FieldError>{error}</FieldError>}
    </div>
  ) : inPlace ? (
    <QueueRowAction info={info} record={record} action={inPlace} />
  ) : null;

  return (
    <ItemSheet
      open={open}
      onOpenChange={onOpenChange}
      title={holderName ?? record.title}
      description={
        holderName ? t("sheet.heldWhat", { object: info.label, title: record.title }) : info.label
      }
      closeLabel={t("sheet.close")}
      footer={footer}
      {...(run ? { actionTitle: run.label } : {})}
      // With no action to hold, the plain sheet would be empty: it opens expanded on the item's
      // sections, and has nothing to collapse to (pin 1 of the foundations' review).
      expanded={expanded || !sheet}
      {...(sheet ? { onExpandedChange } : {})}
      expandLabel={t("sheet.expand")}
      collapseLabel={t("sheet.collapse")}
      sections={sections}
      pageHref={href}
      pageLabel={
        holder ? t("sheet.openPerson") : t("sheet.openPage", { object: info.label.toLowerCase() })
      }
      onOpenPage={(event) => {
        event.preventDefault();
        onOpenChange(false);
        void router.navigate({ href });
      }}
    >
      {fields.length > 0 && (
        <div className="grid gap-4">
          {fields.map((field) => (
            <Field key={field.name}>
              <FieldLabel htmlFor={`sheet-${field.name}`}>{field.label}</FieldLabel>
              <FieldEditor
                id={`sheet-${field.name}`}
                object={info.name}
                field={field}
                value={values[field.name] ?? record.values[field.name] ?? null}
                values={{ ...record.values, ...values }}
                onChange={(value) => setValues((v) => ({ ...v, [field.name]: value }))}
              />
            </Field>
          ))}
        </div>
      )}
    </ItemSheet>
  );
}
