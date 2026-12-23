// Parts used on a visit's job (the crew app's click-through, "Use a part and take photos"): what
// has been recorded on the job, and Add a part. The parts come from the van, which is another
// pack's (Stock): the app passes its picker in (`addPart`), and this screen records what it says
// was used as a material on the job (x.jobs.addMaterial) and takes it back on Undo
// (removeMaterial). With no picker the list is read-only.
import type { JobsHooks } from "@composable-os/pack-jobs/client";
import { type ReactNode, useRef, useState } from "react";
import { View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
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
}) => ReactNode;

/** What a visit needs to show and add parts: the hooks, and the picker when the app has Stock. */
export interface PartsOnAVisit {
  jobs: PartsHooks;
  addPart?: AddPart | undefined;
}

const whyNot = (error: unknown) =>
  error instanceof Error && error.message ? error.message : "That did not save. Try again.";

/** The visit's "Parts used" row, with how many kinds of part are on the job. */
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
    <PickRow label="Parts used" value={job.data ? String(used.length) : ""} onPress={onPress} />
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
  // The job's line for each part taken while the picker is open, so Undo takes back that line.
  const lines = useRef(new Map<string, string>());

  if (adding && parts.addPart) {
    return parts.addPart({
      usedOn,
      on: "on this job",
      back: "Parts used",
      onBack: () => {
        setAdding(false);
        void job.refetch?.();
      },
      onUsed: async (part) => {
        // The use's own id is the key: the same part taken once is one line, however often sent.
        const made = await add.mutateAsync({
          jobId,
          description: part.name,
          quantity: part.quantity,
          ...(part.unit ? { unit: part.unit } : {}),
          ...(part.code ? { itemCode: part.code } : {}),
          requestId: part.useId,
        });
        lines.current.set(part.useId, made.lineId);
        void job.refetch?.();
      },
      onPutBack: async (part) => {
        const lineId = lines.current.get(part.useId);
        if (!lineId) return;
        await remove.mutateAsync({ lineId });
        lines.current.delete(part.useId);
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
      {job.data && used.length === 0 ? <EmptyState title="No parts used yet" /> : null}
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
      {parts.addPart ? <Button label="Add a part" onPress={() => setAdding(true)} /> : null}
    </>
  );
}
