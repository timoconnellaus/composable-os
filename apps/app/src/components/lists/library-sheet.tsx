// A library's record, opened beside its list (stage 86 Parts F and G, L3): the expanded
// `ItemSheet` with the record's sections as its page draws them (its fields, edited in place,
// the packs' tabs, timeline and history) and "Used in" (L5), with Duplicate, Archive (or Bring
// back) and, for a record nothing uses, Move to Trash at its foot (L4). "Open <object> page" at
// its top. Every action says what happened, with Undo (U18, U20). Words from the app's message
// file (U32).

import { ARCHIVED_FIELD } from "@composable-os/sdk";
import { Button } from "@composable-os/ui/components/button";
import { ItemSheet, type ItemSheetSection } from "@composable-os/ui/components/item-sheet";
import { act } from "@composable-os/ui/components/row-action";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { ArchiveIcon, ArchiveRestoreIcon, CopyIcon, Trash2Icon } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { useMessages } from "#/lib/messages";
import { callOp } from "#/lib/operations";
import { invalidateOps, useOp } from "#/lib/query";
import { type ObjectInfo, recordErrorMessage, recordHref } from "#/lib/schema";
import { useRecordTabs } from "../record/record-tabs.tsx";
import { duplicateValues } from "./list-model.ts";
import { useCoreSections } from "./record-sections.tsx";
import { UsedInList, useUsedIn } from "./used-in.tsx";

/** A library record as its list and sheet hold it. */
export interface LibraryRecord {
  id: string;
  title: string;
  values: Record<string, unknown>;
}

/** Whether a record is archived (its host-kept `archivedAt` is set). */
export const isArchived = (record: Pick<LibraryRecord, "values">) =>
  record.values[ARCHIVED_FIELD] != null;

/** Duplicate, archive, bring back and trash, each saying what happened, with Undo. */
export function useLibraryActions(info: ObjectInfo) {
  const t = useMessages("app");
  const client = useQueryClient();
  const written = () => invalidateOps(client, "record.");
  const say = {
    undoLabel: t("undo.undo"),
    onRefused: (error: unknown) => toast.error(recordErrorMessage(error, info)),
  };
  const run = async (work: () => Promise<void>) => {
    try {
      await work();
    } catch (error) {
      toast.error(recordErrorMessage(error, info));
    }
  };
  const set = (op: "record.archive" | "record.unarchive", id: string) => async () => {
    await callOp(op, { object: info.name, id });
    await written();
  };
  return {
    /** Makes "<title> (copy)" and returns its id. */
    duplicate: async (record: LibraryRecord): Promise<string | null> => {
      try {
        const copy = await callOp("record.create", {
          object: info.name,
          values: duplicateValues(
            info,
            record.values,
            t("library.copyOf", { title: record.title }),
          ),
        });
        await written();
        toast.success(t("library.duplicated", { title: record.title }));
        return copy.id;
      } catch (error) {
        toast.error(recordErrorMessage(error, info));
        return null;
      }
    },
    archive: (record: LibraryRecord) =>
      run(() =>
        act({
          id: record.id,
          onAct: set("record.archive", record.id),
          undo: { kind: "reverse", run: set("record.unarchive", record.id) },
          done: t("library.archivedDone", { title: record.title }),
          undone: t("act.undone", { title: record.title }),
          ...say,
        }),
      ),
    unarchive: (record: LibraryRecord) =>
      run(() =>
        act({
          id: record.id,
          onAct: set("record.unarchive", record.id),
          undo: { kind: "reverse", run: set("record.archive", record.id) },
          done: t("library.unarchivedDone", { title: record.title }),
          undone: t("act.undone", { title: record.title }),
          ...say,
        }),
      ),
    trash: (record: LibraryRecord) =>
      run(() =>
        act({
          id: record.id,
          onAct: async () => {
            await callOp("record.delete", { object: info.name, id: record.id });
            await written();
          },
          undo: {
            kind: "reverse",
            run: async () => {
              await callOp("record.restore", { object: info.name, id: record.id });
              await written();
            },
          },
          done: t("library.trashed", { title: record.title }),
          undone: t("act.undone", { title: record.title }),
          ...say,
        }),
      ),
  };
}

export function LibrarySheet({
  info,
  record: listed,
  onClose,
  onOpenRecord,
}: {
  info: ObjectInfo;
  record: LibraryRecord;
  onClose: () => void;
  /** Opens another record in the sheet (a duplicate just made). */
  onOpenRecord: (id: string) => void;
}) {
  const t = useMessages("app");
  const router = useRouter();
  const read = useOp("record.get", { object: info.name, id: listed.id }, { retry: false });
  const record: LibraryRecord = read.data
    ? { id: read.data.id, title: read.data.title ?? listed.title, values: read.data.values }
    : listed;
  const actions = useLibraryActions(info);
  const used = useUsedIn(info, record.id);
  const core = useCoreSections(info, record.id, read.data?.values ?? null);
  const page = useRecordTabs(info.name, record.id, core);
  const [expanded, setExpanded] = useState(true);
  const [busy, setBusy] = useState(false);
  const archived = isArchived(record);

  const sections: ItemSheetSection[] = useMemo(() => {
    const usedIn: ItemSheetSection = {
      key: "used-in",
      label: t("library.usedIn"),
      content: <UsedInList id={record.id} used={used} />,
    };
    const tabs = page.tabs.map((tab) => ({
      key: tab.value,
      label: tab.label,
      content: tab.content,
    }));
    return [...tabs.slice(0, 1), usedIn, ...tabs.slice(1)];
  }, [t, page.tabs, record.id, used]);

  const href = recordHref(info.name, record.id);
  const footer = (
    <div className="flex flex-wrap gap-2">
      <Button
        variant="outline"
        className="max-sm:h-11"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          const id = await actions.duplicate(record);
          setBusy(false);
          if (id) onOpenRecord(id);
        }}
      >
        <CopyIcon />
        {t("library.duplicate")}
      </Button>
      {archived ? (
        <Button
          variant="outline"
          className="max-sm:h-11"
          onClick={() => void actions.unarchive(record)}
        >
          <ArchiveRestoreIcon />
          {t("library.unarchive")}
        </Button>
      ) : (
        <Button
          variant="outline"
          className="max-sm:h-11"
          onClick={() => {
            void actions.archive(record);
            onClose();
          }}
        >
          <ArchiveIcon />
          {t("library.archive")}
        </Button>
      )}
      {/* Never a plain delete of something other records use (L4). */}
      {used.total === 0 && (
        <Button
          variant="ghost"
          className="max-sm:h-11"
          onClick={() => {
            void actions.trash(record);
            onClose();
          }}
        >
          <Trash2Icon />
          {t("library.trash")}
        </Button>
      )}
    </div>
  );

  return (
    <ItemSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={record.title}
      description={info.label}
      closeLabel={t("sheet.close")}
      footer={footer}
      expanded={expanded}
      onExpandedChange={setExpanded}
      expandLabel={t("sheet.expand")}
      collapseLabel={t("sheet.collapse")}
      sections={sections}
      pageHref={href}
      pageLabel={t("sheet.openPage", { object: info.label.toLowerCase() })}
      onOpenPage={(event) => {
        event.preventDefault();
        onClose();
        void router.navigate({ href });
      }}
    >
      {!expanded && read.data && <UsedInList id={record.id} used={used} />}
    </ItemSheet>
  );
}
