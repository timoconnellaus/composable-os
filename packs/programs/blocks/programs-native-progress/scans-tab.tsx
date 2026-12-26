// Body scans (stage 172): a graph for each number the gym uses, with the first, the middle and the
// latest side by side; each scan with its numbers and the file kept with it; and one added or
// deleted. Seen by the person and the coach they are with now, which is the host's rule
// (`x.programs.scans`). Nothing here says a number is good or bad, and nothing sets one to aim at.
import type { PhotosHooks, PhotoUpload, SentPhoto, ShownPhoto } from "@composable-os/client";
import {
  bodyText,
  firstMiddleLatest,
  formatDay,
  newKey,
  type ProgramsHooks,
  type ScanIn,
  type ScanShown,
  type ScansOut,
  seriesOfScans,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { DatePickerField } from "../native-base/date-picker.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { Fact } from "../native-base/fact.tsx";
import { Field } from "../native-base/field.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { TrendLine } from "../native-base/trend-line.tsx";
import { AddPhoto, type PhotoDevice } from "../native-photos/add-photo.tsx";
import { MemberPhoto } from "../native-photos/member-photo.tsx";
import { PhotoViewer } from "../native-photos/photo-viewer.tsx";
import { Chip, Chips } from "../programs-native-own/own-parts.tsx";
import { FormPage } from "../programs-native-parts/result-form.tsx";
import {
  dayWords,
  NotYet,
  ProgressFrame,
  type ProgressFrameProps,
  whyNot,
} from "./progress-frame.tsx";

export type ScansHooks = Pick<ProgramsHooks, "useScans" | "useScanWrites">;

/** What only a phone has: its camera and files, and how it sends and opens a private file. */
export interface ScanFiles {
  device: PhotoDevice;
  upload: PhotoUpload;
  hooks: Pick<PhotosHooks, "usePhotos" | "useDeletePhoto">;
  /** Saves a picture to the phone (native-photos' `savePhoto`). */
  onSave?: ((photo: ShownPhoto) => Promise<boolean>) | undefined;
  /** Opens a PDF with the phone's own app (native-photos' `openFile`). */
  onOpenFile?: ((photo: ShownPhoto) => Promise<void>) | undefined;
}

type At = { on: "list" } | { on: "scan"; id: string } | { on: "add"; key: string };

export function ScansTab({
  programs,
  personId,
  today,
  files,
  ...frame
}: ProgressFrameProps & {
  programs: ScansHooks;
  personId?: string | undefined;
  today: string;
  files?: ScanFiles | undefined;
}) {
  const read = programs.useScans(personId);
  const writes = programs.useScanWrites(personId);
  const [at, setAt] = useState<At>({ on: "list" });
  const [number, setNumber] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  if (!read.data) {
    return (
      <ProgressFrame {...frame}>
        <NotYet error={read.error} />
      </ProgressFrame>
    );
  }
  const { state, mayAdd, numbers, scans } = read.data;
  const open = (next: At) => {
    setProblem(null);
    setAt(next);
  };
  const toList = () => open({ on: "list" });
  const done = async () => {
    await read.refetch?.();
    toList();
  };

  if (at.on === "add" && mayAdd) {
    return (
      <ScanForm
        numbers={numbers}
        today={today}
        personId={personId}
        files={files}
        busy={writes.isPending}
        problem={problem}
        onBack={toList}
        onSave={(scan) => {
          setProblem(null);
          writes
            .add({ ...scan, key: at.key })
            .then(done)
            .catch((error: unknown) => setProblem(whyNot(error)));
        }}
      />
    );
  }
  const scan = at.on === "scan" ? scans.find((s) => s.id === at.id) : undefined;
  if (scan) {
    return (
      <ScanPage
        scan={scan}
        today={today}
        mine={!personId}
        files={files}
        busy={writes.isPending}
        problem={problem}
        onBack={toList}
        onDelete={() => {
          setProblem(null);
          writes
            .remove(scan.id)
            .then(done)
            .catch((error: unknown) => setProblem(whyNot(error)));
        }}
      />
    );
  }
  const series = seriesOfScans(
    scans,
    numbers.map((n) => n.id),
  );
  const shown = series.find((s) => s.id === number) ?? series[0];
  const picked = shown ? firstMiddleLatest(shown.points) : [];
  return (
    <ProgressFrame {...frame}>
      {state === "closed" ? <Text tone="muted">{t("gym.results.coachOnly")}</Text> : null}
      {state === "child" ? <Text tone="muted">{t("gym.results.childScans")}</Text> : null}
      {shown ? (
        <>
          {series.length > 1 ? (
            <Chips label={t("gym.results.number")}>
              {series.map((s) => (
                <Chip
                  key={s.id}
                  label={s.name}
                  on={s.id === shown.id}
                  onPress={() => setNumber(s.id)}
                />
              ))}
            </Chips>
          ) : null}
          {shown.points.length > 1 ? (
            <TrendLine
              values={shown.points.map((p) => p.value)}
              label={`${shown.name}: ${shown.points
                .map((p) => `${dayWords(p.date, today)}, ${bodyText(p.value, shown.unit)}`)
                .join("; ")}`}
            />
          ) : null}
          <View style={styles.beside}>
            {picked.map((p, i) => (
              <View key={p.scanId} style={styles.one}>
                <Text size="small" tone="muted">
                  {placeWords(i, picked.length)}
                </Text>
                <Text size="body" weight="semibold">
                  {bodyText(p.value, shown.unit)}
                </Text>
                <Text size="small" tone="muted">
                  {formatDay(p.date)}
                </Text>
              </View>
            ))}
          </View>
        </>
      ) : state === "on" ? (
        <EmptyState
          title={t("gym.results.noScans")}
          line={mayAdd ? null : t("gym.results.coachAddsScans")}
        />
      ) : null}
      {mayAdd ? (
        <Button
          label={t("gym.results.addScan")}
          size="large"
          onPress={() => open({ on: "add", key: newKey() })}
        />
      ) : null}
      {scans.length ? (
        <List>
          {[...scans].reverse().map((s, i) => (
            <ItemRow
              key={s.id}
              title={dayWords(s.date, today)}
              detail={addedBy(s, !personId)}
              hasStatus={false}
              divider={i > 0}
              onPress={() => open({ on: "scan", id: s.id })}
            />
          ))}
        </List>
      ) : null}
      {scans.length || mayAdd ? (
        <Text size="small" tone="muted">
          {t(personId ? "gym.results.onlyTheyAndCoach" : "gym.results.onlyYouAndCoach")}
        </Text>
      ) : null}
    </ProgressFrame>
  );
}

/** Which of the scans laid side by side this one is. */
export const placeWords = (i: number, of: number) =>
  t(i === of - 1 ? "gym.results.latest" : i === 0 ? "gym.results.first" : "gym.results.middle");

/** Who added it: "Added by Tess Walker", "Added by you". */
export const addedBy = (scan: Pick<ScanShown, "addedAs" | "addedByName">, mine: boolean) =>
  scan.addedAs === "staff" && scan.addedByName
    ? t("gym.results.addedBy", { name: scan.addedByName })
    : t(mine ? "gym.results.addedByYou" : "gym.results.addedByMember");

export function ScanPage({
  scan,
  today,
  mine,
  files,
  busy,
  problem,
  onBack,
  onDelete,
}: {
  scan: ScanShown;
  today: string;
  mine: boolean;
  files?: ScanFiles | undefined;
  busy: boolean;
  problem: string | null;
  onBack: () => void;
  onDelete: () => void;
}) {
  const [asking, setAsking] = useState(false);
  return (
    <Screen>
      <BackHeader
        back={t("gym.training.progress")}
        onBack={onBack}
        title={t("gym.results.bodyScan")}
        line={`${dayWords(scan.date, today)} · ${addedBy(scan, mine)}`}
      />
      <List>
        {scan.numbers.map((n, i) => (
          <Fact key={n.id} label={n.name} value={bodyText(n.value, n.unit)} divider={i > 0} />
        ))}
      </List>
      {scan.file && files ? <KeptFile id={scan.file} files={files} /> : null}
      {problem ? (
        <Text tone="danger" accessibilityRole="alert">
          {problem}
        </Text>
      ) : null}
      <Button
        label={t("gym.results.deleteScan")}
        destructive
        busy={busy}
        onPress={() => setAsking(true)}
      />
      <Text size="small" tone="muted">
        {t(mine ? "gym.results.onlyYouAndCoach" : "gym.results.onlyTheyAndCoach")}
      </Text>
      <Sheet open={asking} title={t("gym.results.deleteScan")} onClose={() => setAsking(false)}>
        <Text>{t("gym.results.deleteScanAsk")}</Text>
        <Button
          label={t("gym.results.deleteScan")}
          destructive
          onPress={() => {
            setAsking(false);
            onDelete();
          }}
        />
      </Sheet>
    </Screen>
  );
}

/** The picture or PDF kept with a scan: a picture opens full screen, a PDF in the phone's own app. */
function KeptFile({ id, files }: { id: string; files: ScanFiles }) {
  const shown = files.hooks.usePhotos([id]);
  const photo = shown.data?.get(id);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState(false);
  const label = t("gym.results.file");
  if (photo?.type === "application/pdf") {
    const { onOpenFile } = files;
    if (!onOpenFile) return null;
    return (
      <>
        <Button
          label={t("gym.results.fileOpen")}
          quiet
          onPress={() => {
            setFailed(false);
            onOpenFile(photo).catch(() => setFailed(true));
          }}
        />
        {failed ? (
          <Text tone="danger" accessibilityRole="alert">
            {t("gym.results.fileGone")}
          </Text>
        ) : null}
      </>
    );
  }
  if (!photo && shown.error) {
    return (
      <Text tone="danger" accessibilityRole="alert">
        {t("gym.results.fileGone")}
      </Text>
    );
  }
  return (
    <>
      <View style={styles.picture}>
        <MemberPhoto
          photo={photo}
          label={label}
          large
          onPress={() => setOpen(true)}
          onLapsed={() => shown.refetch?.()}
        />
      </View>
      <PhotoViewer
        photos={[{ id, by: label }]}
        open={open ? id : null}
        onOpen={() => undefined}
        onClose={() => setOpen(false)}
        // Private, so there is nobody to take it down from: Delete scan deletes it.
        hooks={{ usePhotos: files.hooks.usePhotos }}
        onSave={files.onSave}
      />
    </>
  );
}

export function ScanForm({
  numbers,
  today,
  personId,
  files,
  busy,
  problem,
  onBack,
  onSave,
}: {
  numbers: ScansOut["numbers"];
  today: string;
  personId?: string | undefined;
  files?: ScanFiles | undefined;
  busy: boolean;
  problem: string | null;
  onBack: () => void;
  onSave: (scan: Omit<ScanIn, "key">) => void;
}) {
  const [day, setDay] = useState(today);
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [file, setFile] = useState<SentPhoto | null>(null);
  const [sending, setSending] = useState(false);
  const [wrong, setWrong] = useState<Record<string, string>>({});
  const [said, setSaid] = useState<string | null>(null);
  const submit = () => {
    const read = scanTyped(numbers, typed);
    setWrong(read.wrong);
    if (Object.keys(read.wrong).length) return setSaid(null);
    if (!read.numbers.length) return setSaid(t("gym.results.atLeastOneNumber"));
    if (sending) return setSaid(t("gym.results.fileSending"));
    setSaid(null);
    onSave({ date: day, numbers: read.numbers, ...(file ? { file: file.id } : {}) });
  };
  return (
    <FormPage
      back={t("gym.training.progress")}
      onBack={onBack}
      title={t("gym.results.addScan")}
      line={t(personId ? "gym.results.onlyTheyAndCoach" : "gym.results.onlyYouAndCoach")}
      problem={said ?? problem}
      busy={busy}
      onSubmit={submit}
    >
      <DatePickerField
        mode="date"
        label={t("gym.results.day")}
        caption={t("gym.results.day")}
        value={day}
        years={{ from: Number(today.slice(0, 4)) - 20, to: Number(today.slice(0, 4)) }}
        onSave={(picked) => setDay(picked > today ? today : picked)}
      />
      {numbers.map((n) => (
        <Field
          key={n.id}
          label={n.unit ? `${n.name} (${n.unit})` : n.name}
          error={wrong[n.id] ?? null}
          value={typed[n.id] ?? ""}
          onChangeText={(value) => setTyped((was) => ({ ...was, [n.id]: value }))}
          keyboardType="decimal-pad"
          maxLength={8}
        />
      ))}
      {files ? (
        <View style={styles.file}>
          <Text size="small" tone="muted">
            {t("gym.results.fileAdd")}
          </Text>
          <KeepFile
            files={files}
            personId={personId}
            onFile={setFile}
            onSending={(now) => {
              setSending(now);
              if (!now) setSaid(null);
            }}
          />
        </View>
      ) : null}
    </FormPage>
  );
}

function KeepFile({
  files,
  personId,
  onFile,
  onSending,
}: {
  files: ScanFiles;
  personId?: string | undefined;
  onFile: (file: SentPhoto | null) => void;
  onSending: (sending: boolean) => void;
}) {
  const forget = files.hooks.useDeletePhoto();
  return (
    <AddPhoto
      use="private"
      person={personId}
      device={files.device}
      upload={files.upload}
      onAdded={onFile}
      onRemoved={(photo) => {
        onFile(null);
        // One the host still holds goes by itself within the day.
        forget.mutateAsync({ id: photo.id }).catch(() => undefined);
      }}
      onSending={onSending}
    />
  );
}

/** What was typed, as numbers: the ones left empty are left out, and what is wrong with the rest. */
export function scanTyped(
  numbers: ScansOut["numbers"],
  typed: Readonly<Record<string, string>>,
): { numbers: { id: string; value: number }[]; wrong: Record<string, string> } {
  const wrong: Record<string, string> = {};
  const read = numbers.flatMap(({ id }) => {
    const words = (typed[id] ?? "").trim().replace(",", ".");
    if (!words) return [];
    const value = Number(words);
    if (Number.isFinite(value) && value >= 0 && value <= 100_000) return [{ id, value }];
    wrong[id] = t("gym.results.checkNumber");
    return [];
  });
  return { numbers: read, wrong };
}

const styles = StyleSheet.create({
  // The first, the middle and the latest side by side, in one card.
  beside: {
    flexDirection: "row",
    gap: theme.space.md,
    padding: theme.space.md,
    borderRadius: theme.radius * 1.5,
    backgroundColor: theme.color.surface,
  },
  one: { flex: 1, minWidth: 0, gap: theme.space.xs },
  picture: { height: 280 },
  file: { gap: theme.space.sm },
});
