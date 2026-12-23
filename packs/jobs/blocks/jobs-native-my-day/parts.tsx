// Parts used on a visit's job (the crew app's click-through, "Use a part and take photos"): what
// has been recorded on the job, and Add a part. The parts come from the van, which is another
// pack's (Stock): the app passes its picker in (`addPart`), and this screen records what it says
// was used as a material on the job (x.jobs.addMaterial) and takes it back on Undo
// (removeMaterial). With no picker the list is read-only.
import { isRefusal } from "@composable-os/client";
import type { JobsHooks } from "@composable-os/pack-jobs/client";
import { type ReactNode, useRef, useState } from "react";
import { View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { Notice } from "../native-base/notice.tsx";
import { PickRow } from "../native-base/pick-row.tsx";
import { StockRow } from "../native-base/stock-row.tsx";
import { Text } from "../native-base/text.tsx";

export type PartsHooks = Pick<JobsHooks, "useMyJob" | "useAddMaterial" | "useRemoveMaterial">;

/** A part the picker says was taken: the Stock pack's `UsedPart` fits. */
export interface PickedPart {
  useId: string;
  name: string;
  code: string | null;
  unit: string | null;
  quantity: number;
}

/** The app's picker of a part from the van, drawn in place of this screen while it is open. */
export type AddPart = (props: {
  /** What the part is used on, in words: the visit's address. */
  usedOn: string | undefined;
  /** Said on the picker's button after the number. */
  on: string;
  back: string;
  onBack: () => void;
  onUsed: (part: PickedPart) => Promise<unknown>;
  onPutBack: (part: PickedPart) => Promise<unknown>;
  /** This screen's, for the picker to keep what must outlive it: a press not yet answered. */
  kept: { current: unknown };
}) => ReactNode;

/** What a visit needs to show and add parts: the hooks, and the picker when the app has Stock. */
export interface PartsOnAVisit {
  jobs: PartsHooks;
  addPart?: AddPart | undefined;
}

/** Whether the job judged the call and turned it down, as against the call not getting through:
 * a tool's own refusal comes inside the host's `extension_error` with the tool's code. */
const turnedDown = (error: unknown) => {
  if (isRefusal(error)) return true;
  const e = error as { code?: unknown; details?: { code?: unknown } } | null;
  return (
    e?.code === "extension_error" &&
    ["conflict", "forbidden", "not_found", "invalid_input"].includes(String(e.details?.code))
  );
};
const noSignal = (error: unknown) => (error as { name?: unknown } | null)?.name === "NetworkError";
const whyNot = (error: unknown) =>
  noSignal(error)
    ? "No signal. Try again when you have some."
    : error instanceof Error && error.message
      ? error.message
      : "That did not save. Try again.";
/** "2 Flexi hose 450 mm". */
const partWords = (part: Pick<PickedPart, "quantity" | "name">) => `${part.quantity} ${part.name}`;
/** A material's unit is at most this long on a job (addMaterial). */
const UNIT_LENGTH = 60;

/**
 * The visit's "Parts" row, with how many kinds of part are used on the job. The row's label
 * column takes one short word (PickRow), so "used" goes with the number.
 */
export function PartsRow({
  parts,
  jobId,
  onPress,
}: {
  parts: PartsOnAVisit;
  jobId: string;
  onPress: () => void;
}) {
  const job = parts.jobs.useMyJob(jobId);
  const used = (job.data?.materials ?? []).filter((m) => m.state !== "void");
  return (
    <PickRow
      label="Parts"
      hasDetail={false}
      value={
        job.data
          ? used.length
            ? `${used.length}${job.data.moreMaterials ? "+" : ""} used`
            : "None used"
          : ""
      }
      onPress={onPress}
    />
  );
}

export function PartsUsedScreen({
  parts,
  jobId,
  usedOn,
  onBack,
}: {
  parts: PartsOnAVisit;
  jobId: string;
  usedOn?: string | undefined;
  onBack: () => void;
}) {
  const job = parts.jobs.useMyJob(jobId);
  const add = parts.jobs.useAddMaterial();
  const remove = parts.jobs.useRemoveMaterial();
  const [adding, setAdding] = useState(false);
  // The job's line for each part taken while this screen is open, so Undo takes back that line.
  const lines = useRef(new Map<string, string>());
  // Parts off the van that the job does not have yet, shown here until it does.
  const [waiting, setWaiting] = useState<PickedPart[]>([]);
  const [failed, setFailed] = useState<string | null>(null);
  const kept = useRef<unknown>(null);
  // The use's own id is the key: the same part taken once is one line, however often sent.
  const record = async (part: PickedPart) => {
    const made = await add.mutateAsync({
      jobId,
      description: part.name,
      quantity: part.quantity,
      ...(part.unit ? { unit: part.unit.slice(0, UNIT_LENGTH) } : {}),
      ...(part.code ? { itemCode: part.code } : {}),
      requestId: part.useId,
    });
    lines.current.set(part.useId, made.lineId);
    return made.lineId;
  };
  /** Puts the part on the job; one the job does not take waits on this screen. */
  const send = async (part: PickedPart) => {
    setFailed(null);
    try {
      await record(part);
    } catch (error) {
      setWaiting((all) => [...all.filter((p) => p.useId !== part.useId), part]);
      throw error;
    }
    setWaiting((all) => all.filter((p) => p.useId !== part.useId));
    setFailed(null);
    void job.refetch?.();
  };
  const onUsed = (part: PickedPart) =>
    send(part).catch((error) => {
      throw new Error(`${partWords(part)} not on the job yet. ${whyNot(error)}`);
    });

  if (adding && parts.addPart) {
    return parts.addPart({
      usedOn,
      on: "on this job",
      back: "Parts used",
      onBack: () => {
        setAdding(false);
        void job.refetch?.();
      },
      onUsed,
      kept,
      onPutBack: async (part) => {
        // From here the picker owns it: Try again on this screen would find the line this
        // may be voiding and call it added.
        setWaiting((all) => all.filter((p) => p.useId !== part.useId));
        let lineId = lines.current.get(part.useId);
        if (!lineId) {
          // The answer that carried the line was lost: the same key finds it. A job that
          // turns the material down has no line to take back; any other failure may hide one.
          try {
            lineId = await record(part);
          } catch (error) {
            if (!turnedDown(error)) throw error;
          }
        }
        if (lineId) await remove.mutateAsync({ lineId });
        lines.current.delete(part.useId);
        setFailed(null);
        setWaiting((all) => all.filter((p) => p.useId !== part.useId));
        void job.refetch?.();
      },
    });
  }

  const used = (job.data?.materials ?? []).filter((m) => m.state !== "void");
  return (
    <>
      <BackHeader back="Visit" onBack={onBack} title="Parts used" />
      {job.isPending ? (
        <Text tone="muted" accessibilityRole="progressbar">
          Loading the parts…
        </Text>
      ) : null}
      {job.error && !job.data ? <Text tone="danger">{whyNot(job.error)}</Text> : null}
      {job.data && used.length === 0 && waiting.length === 0 ? (
        <EmptyState title="No parts used yet" />
      ) : null}
      {job.data?.moreMaterials ? <Text tone="muted">Showing the newest 50</Text> : null}
      <View>
        {used.map((line, i) => (
          <StockRow
            key={line.id}
            divider={i > 0}
            title={line.description ?? "Part"}
            hasMark={false}
            hasDetail={!line.mine && Boolean(line.recordedByName)}
            detail={line.mine ? "" : (line.recordedByName ?? "")}
            quantity={String(line.quantity ?? 0)}
            hasUnit={Boolean(line.unit)}
            unit={line.unit ?? ""}
          />
        ))}
      </View>
      {waiting.map((part) => (
        <Notice
          key={part.useId}
          tone="failed"
          message={`${partWords(part)} not on the job yet`}
          action="Try again"
          onAction={() => void send(part).catch((error) => setFailed(whyNot(error)))}
        />
      ))}
      {failed ? <Text accessibilityRole="alert">{failed}</Text> : null}
      {parts.addPart ? <Button label="Add a part" onPress={() => setAdding(true)} /> : null}
    </>
  );
}
