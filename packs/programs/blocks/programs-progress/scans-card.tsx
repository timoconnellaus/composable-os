// Body scans on the web (stage 172): a graph for each number the gym uses, the first, the middle
// and the latest side by side, each scan with its numbers, and one added or deleted. Seen by the
// person and the coach they are with now, which is the host's rule (`x.programs.scans`). Nothing
// here says a number is good or bad, and nothing sets one to aim at.
//
// A coach keeps the scan's file from the host's own site (`personId`); a member keeps one in the
// phone app.
import {
  addedBy,
  bodyText,
  dayWords,
  firstMiddleLatest,
  formatDay,
  newKey,
  type ProgramsHooks,
  type ScanShown,
  type ScansOut,
  scanPlace,
  scanTyped,
  seriesOfScans,
  whyNot,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useId, useState } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../ui-alert-dialog/alert-dialog.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../ui-card/card.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { LineChart } from "../ui-line-chart/line-chart.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { FormDialog } from "./result-dialog.tsx";

type Hooks = Pick<ProgramsHooks, "useScanFile" | "useScans" | "useScanWrites" | "useSendScanFile">;

/** The most points the graph shows with their numbers over them: the latest ones. */
const GRAPH_POINTS = 10;

export function ScansCard({
  programs,
  personId,
  today,
}: {
  programs: Hooks;
  personId?: string | undefined;
  today: string;
}) {
  const read = programs.useScans(personId);
  const writes = programs.useScanWrites(personId);
  const [number, setNumber] = useState<string | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<ScanShown | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  if (read.error) return <FieldError>{t("gym.results.notLoaded")}</FieldError>;
  // The last card, and most gyms have scans off: nothing is drawn until it is known they are on.
  if (!read.data) return null;
  const { state, mayAdd, numbers, scans } = read.data;
  // Off, or someone else's to read: nothing is said of scans, unless there are some of their own.
  if (state !== "on" && !scans.length) return null;
  const series = seriesOfScans(
    scans,
    numbers.map((n) => n.id),
  );
  const shown = series.find((s) => s.id === number) ?? series[0];
  const picked = shown ? firstMiddleLatest(shown.points) : [];
  const theirs = Boolean(personId);
  return (
    <Card data-cos="part:programs.scans">
      <CardHeader>
        <CardTitle>{t("gym.results.bodyScans")}</CardTitle>
        <CardDescription>
          {t(theirs ? "gym.results.onlyTheyAndCoach" : "gym.results.onlyYouAndCoach")}
        </CardDescription>
        {mayAdd ? (
          <CardAction>
            <Button size="sm" variant="outline" onClick={() => setAdding(newKey())}>
              {t("gym.results.addScan")}
            </Button>
          </CardAction>
        ) : null}
      </CardHeader>
      <CardContent className="grid gap-4">
        {problem ? <FieldError>{problem}</FieldError> : null}
        {scans.length ? null : <EmptyState title={t("gym.results.noScans")} />}
        {shown ? (
          <>
            {series.length > 1 ? (
              <ToggleGroup
                type="single"
                variant="outline"
                size="sm"
                className="flex-wrap"
                aria-label={t("gym.results.number")}
                value={shown.id}
                onValueChange={(next) => next && setNumber(next)}
              >
                {series.map((s) => (
                  <ToggleGroupItem key={s.id} value={s.id} className="px-3">
                    {s.name}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            ) : null}
            {shown.points.length > 1 ? (
              <LineChart
                label={shown.name}
                points={shown.points.slice(-GRAPH_POINTS).map((p) => ({
                  label: bodyText(p.value, shown.unit),
                  value: p.value,
                }))}
              />
            ) : null}
            <dl className="grid grid-cols-3 gap-4 text-sm">
              {picked.map((p, i) => (
                <div key={p.scanId}>
                  <dt className="text-muted-foreground">{scanPlace(i, picked.length)}</dt>
                  <dd className="font-medium">{bodyText(p.value, shown.unit)}</dd>
                  <dd className="text-muted-foreground">{formatDay(p.date)}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : null}
        {scans.length ? (
          <ul className="grid divide-y text-sm">
            {[...scans].reverse().map((s) => (
              <li key={s.id} className="flex items-start justify-between gap-4 py-2">
                <span className="grid min-w-0 gap-0.5">
                  <span className="font-medium">{dayWords(s.date, today)}</span>
                  <span>
                    {s.numbers.map((n) => `${n.name} ${bodyText(n.value, n.unit)}`).join(" · ")}
                  </span>
                  <span className="text-muted-foreground">{addedBy(s, !theirs)}</span>
                  {s.file && theirs ? <KeptFile programs={programs} id={s.file} /> : null}
                </span>
                <Button
                  size="xs"
                  variant="ghost"
                  aria-label={`${t("gym.results.deleteScan")}, ${dayWords(s.date, today)}`}
                  onClick={() => setDeleting(s)}
                >
                  {t("gym.results.delete")}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>
      {adding ? (
        <ScanDialog
          key={adding}
          programs={programs}
          personId={personId}
          today={today}
          scanKey={adding}
          numbers={numbers}
          onAdded={async () => {
            await read.refetch?.();
          }}
          onClose={() => setAdding(null)}
        />
      ) : null}
      <AlertDialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("gym.results.deleteScan")}</AlertDialogTitle>
            <AlertDialogDescription>{t("gym.results.deleteScanAsk")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("gym.results.keepScan")}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                const scan = deleting;
                if (!scan) return;
                setProblem(null);
                writes
                  .remove(scan.id)
                  .then(() => read.refetch?.())
                  .catch((error: unknown) => setProblem(whyNot(error)));
              }}
            >
              {t("gym.results.deleteScan")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

/** The picture or PDF kept with a scan, in a tab of its own: its address opens for its readers. */
function KeptFile({ programs, id }: { programs: Pick<Hooks, "useScanFile">; id: string }) {
  const { photo, error } = programs.useScanFile(id);
  if (error) return <FieldError>{t("gym.results.fileGone")}</FieldError>;
  if (!photo) return null;
  return (
    <a
      className="underline underline-offset-2"
      href={photo.large.uri}
      target="_blank"
      rel="noreferrer"
    >
      {t("gym.results.file")}
    </a>
  );
}

function ScanDialog({
  programs,
  personId,
  today,
  scanKey,
  numbers,
  onAdded,
  onClose,
}: {
  programs: Pick<Hooks, "useScanWrites" | "useSendScanFile">;
  personId?: string | undefined;
  today: string;
  scanKey: string;
  numbers: ScansOut["numbers"];
  onAdded: () => Promise<void>;
  onClose: () => void;
}) {
  const id = useId();
  const writes = programs.useScanWrites(personId);
  const send = programs.useSendScanFile();
  const [day, setDay] = useState(today);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [wrong, setWrong] = useState<Record<string, string>>({});
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (busy) return;
    const read = scanTyped(numbers, typed);
    setWrong(read.wrong);
    setProblem(null);
    if (Object.keys(read.wrong).length) return;
    if (!read.numbers.length) return setProblem(t("gym.results.atLeastOneNumber"));
    setBusy(true);
    try {
      // The file first: a scan whose file was refused is not half saved.
      const sent = file ? await send(file, personId) : null;
      await writes.add({
        date: day,
        numbers: read.numbers,
        key: scanKey,
        ...(sent ? { file: sent.id } : {}),
      });
      await onAdded();
      onClose();
    } catch (error) {
      setProblem(whyNot(error));
      setBusy(false);
    }
  };
  return (
    <FormDialog
      title={t("gym.results.addScan")}
      line={t(personId ? "gym.results.onlyTheyAndCoach" : "gym.results.onlyYouAndCoach")}
      problem={problem}
      busy={busy}
      onSubmit={() => void submit()}
      onClose={onClose}
    >
      <Field need="required" missing={t("gym.results.dayMissing")}>
        <FieldLabel htmlFor={`${id}-day`}>{t("gym.results.day")}</FieldLabel>
        <Input
          id={`${id}-day`}
          type="date"
          max={today}
          value={day}
          onChange={(e) => setDay(e.target.value)}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        {numbers.map((n) => (
          <Field key={n.id}>
            <FieldLabel htmlFor={`${id}-${n.id}`}>
              {n.unit ? `${n.name} (${n.unit})` : n.name}
            </FieldLabel>
            <Input
              id={`${id}-${n.id}`}
              inputMode="decimal"
              maxLength={8}
              value={typed[n.id] ?? ""}
              onChange={(e) => setTyped((was) => ({ ...was, [n.id]: e.target.value }))}
            />
            {wrong[n.id] ? <FieldError>{wrong[n.id]}</FieldError> : null}
          </Field>
        ))}
      </div>
      {personId ? (
        <Field>
          <FieldLabel htmlFor={`${id}-file`}>{t("gym.results.fileAdd")}</FieldLabel>
          <Input
            id={`${id}-file`}
            type="file"
            accept="image/jpeg,image/png,image/heic,image/webp,application/pdf"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </Field>
      ) : null}
    </FormDialog>
  );
}
