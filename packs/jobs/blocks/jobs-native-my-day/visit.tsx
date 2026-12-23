// A visit in the crew's app (agreed mock-up: .kim/mockups/trade/crew-app-first-version/
// the-crew-app.html, "Start and finish a visit" and "Get directions to a visit"). Hand-written
// from the shared phone parts (ADR 1770).
//
// One main button: Start driving (markOnTheWay), then Start visit (markOnSite), then Finish visit,
// which marks the visit done and writes what was done on the job (writeWorkDone), starting from
// what an earlier visit wrote, and goes back to the day. Start driving stays in the app (the
// owner, 23 December): before driving the address is plain words; once on the way a small map
// button beside it opens directions to the street address.
import { formatClock } from "@composable-os/client";
import type { JobsHooks } from "@composable-os/pack-jobs/client";
import { MapPin } from "lucide-react-native";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Fact } from "../native-base/fact.tsx";
import { Field } from "../native-base/field.tsx";
import { Icon } from "../native-base/icon.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import {
  asksWhichMaps,
  MAPS_APPS,
  type MapsApp,
  type MapsChoice,
  openDirections,
} from "./directions.ts";
import { type PartsOnAVisit, PartsRow, PartsUsedScreen } from "./parts.tsx";
import { type PhotosOnAVisit, PhotosRow, PhotosScreen } from "./photos.tsx";
import { reach } from "./reach.ts";

type Hooks = Pick<
  JobsHooks,
  "useMarkOnTheWay" | "useMarkOnSite" | "useMarkDone" | "useWriteWorkDone"
>;

/** A visit as `myVisits` gives it: what this screen reads of it. */
export interface CrewVisit {
  id: string;
  title: string | null;
  starts: string | null;
  ends: string | null;
  zone: string | null;
  arrivalWindow: string | null;
  state: string | null;
  crewNotes: string | null;
  job: { id: string; title: string | null; urgent: boolean; workDone: string | null } | null;
  client: { as: "tenant" | "customer"; name: string | null; phone: string | null } | null;
  site: {
    name: string | null;
    address: string | null;
    street: string | null;
    gettingIn: string | null;
    hazards: string | null;
  } | null;
}

/** What a visit's state is called on the crew's screens; nothing for one only booked. */
export function stateWords(state: string | null): string | null {
  if (state === "on_the_way") return "On the way";
  if (state === "on_site") return "On site";
  if (state === "done") return "Visit done";
  if (state === "missed") return "Missed";
  if (state === "cancelled") return "Cancelled";
  return null;
}

const whyNot = (error: unknown) =>
  error instanceof Error && error.message ? error.message : "That did not save. Try again.";

export function VisitScreen({
  jobs,
  visit,
  n,
  total,
  zone,
  maps,
  parts,
  photos,
  photosKept: photosMemory,
  onBack,
  onChanged,
}: {
  jobs: Hooks;
  visit: CrewVisit;
  /** Which of the day's visits this is, and of how many. */
  n: number;
  total: number;
  zone: string;
  maps?: MapsChoice | undefined;
  /** Given, the visit shows the parts used on its job, and adds one when the app has a picker. */
  parts?: PartsOnAVisit | undefined;
  /** Given, the visit shows its photos, and adds one when the app has a camera. */
  photos?: PhotosOnAVisit | undefined;
  /** The day's memory of this visit's pictures on their way. */
  photosKept?: { current: unknown } | undefined;
  onBack: () => void;
  /** After a mark is saved: the day reads its visits again. */
  onChanged: () => unknown;
}) {
  const onTheWay = jobs.useMarkOnTheWay();
  const onSite = jobs.useMarkOnSite();
  const done = jobs.useMarkDone();
  const workDone = jobs.useWriteWorkDone();
  const [busy, setBusy] = useState(false);
  // One press at a time: a second tap before the screen draws again sends nothing.
  const running = useRef(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [finishRefusal, setFinishRefusal] = useState<string | null>(null);
  const [written, setWritten] = useState("");
  const [asking, setAsking] = useState(false);
  const [onParts, setOnParts] = useState(false);
  const [onPhotos, setOnPhotos] = useState(false);
  // Pictures on their way to this visit: the day's when it gives one, so leaving the visit keeps them.
  const own = useRef<unknown>(null);
  const photosKept = photosMemory ?? own;

  const act = async (run: () => Promise<unknown>, refuse = setRefusal) => {
    if (running.current) return false;
    running.current = true;
    refuse(null);
    setBusy(true);
    let saved = false;
    try {
      await run();
      saved = true;
    } catch (error) {
      refuse(whyNot(error));
    }
    // Saved or refused, the day is read again: a refusal often means the office changed it.
    await Promise.resolve(onChanged()).catch(() => undefined);
    running.current = false;
    setBusy(false);
    return saved;
  };

  const street = visit.site?.street ?? null;
  const moving = visit.state === "on_the_way" || visit.state === "on_site";
  const open = async (app: MapsApp | null) => {
    setAsking(false);
    if (!street) return;
    if (!(await openDirections(street, app))) setRefusal("Could not open the maps app.");
  };
  const directions = async () => {
    if (!asksWhichMaps()) return open(null);
    const kept = maps ? await maps.get().catch(() => null) : null;
    if (kept) return open(kept);
    setAsking(true);
  };
  const choose = async (app: MapsApp) => {
    await maps?.set(app).catch(() => undefined);
    await open(app);
  };

  const startFinish = () => {
    setFinishRefusal(null);
    // What is already written on the job is there to add to, never to lose; and what was typed
    // before the sheet was closed (Cancel, a tap outside, Android's back) is still there.
    setWritten((typed) => typed || (visit.job?.workDone ?? ""));
    setFinishing(true);
  };
  const finish = async () => {
    const words = written.trim();
    const job = visit.job;
    const saved = await act(async () => {
      // The visit first: words are written only for a visit that did finish.
      await done.mutateAsync({ visitId: visit.id });
      if (job && words && words !== (job.workDone ?? "").trim()) {
        await workDone.mutateAsync({ jobId: job.id, workDone: words });
      }
    }, setFinishRefusal);
    if (saved) {
      setFinishing(false);
      onBack();
    }
  };

  const main =
    visit.state === "booked"
      ? {
          label: "Start driving",
          press: () => void act(() => onTheWay.mutateAsync({ visitId: visit.id })),
        }
      : visit.state === "on_the_way"
        ? {
            label: "Start visit",
            press: () => void act(() => onSite.mutateAsync({ visitId: visit.id })),
          }
        : visit.state === "on_site"
          ? { label: "Finish visit", press: startFinish }
          : null;

  const address = visit.site?.address ?? visit.site?.name ?? "";
  const said = stateWords(visit.state);
  const client = visit.client;
  const phone = client?.phone ?? null;
  if (onParts && parts && visit.job) {
    return (
      <View style={styles.screen}>
        <PartsUsedScreen
          parts={parts}
          jobId={visit.job.id}
          usedOn={street ?? (address || undefined)}
          onBack={() => setOnParts(false)}
        />
      </View>
    );
  }
  if (onPhotos && photos && visit.job) {
    return (
      <View style={styles.screen}>
        <PhotosScreen
          photos={photos}
          jobId={visit.job.id}
          visitId={visit.id}
          about={visit.job.title ?? visit.title ?? undefined}
          zone={zone}
          kept={photosKept}
          onBack={() => setOnPhotos(false)}
        />
      </View>
    );
  }
  return (
    <View style={styles.screen}>
      <BackHeader
        back="My day"
        onBack={onBack}
        title={address || (visit.job?.title ?? visit.title ?? "Visit")}
        line={`Visit ${n} of ${total} · ${formatClock(visit.starts, zone)}`}
        beside={
          street && moving ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Open directions in maps"
              onPress={() => void directions()}
              style={styles.map}
            >
              <Icon icon={MapPin} tone="primary" />
            </Pressable>
          ) : null
        }
      />
      {address ? <Text size="body">{visit.job?.title ?? visit.title ?? ""}</Text> : null}
      {visit.job?.urgent ? (
        <Text tone="danger" weight="semibold">
          Urgent
        </Text>
      ) : null}
      {said ? <Text weight="semibold">{said}</Text> : null}
      {refusal ? <Text tone="danger">{refusal}</Text> : null}
      {visit.site && !street ? (
        <Text tone="muted">No street address for this site yet, so there are no directions.</Text>
      ) : null}
      {visit.site?.gettingIn ? <Note title="Getting in" words={visit.site.gettingIn} /> : null}
      {visit.site?.hazards ? <Note title="Hazards" words={visit.site.hazards} /> : null}
      <View>
        {client?.name ? (
          <Fact
            label={client.as === "tenant" ? "Tenant" : "Customer"}
            value={client.name}
            divider
          />
        ) : null}
        {phone ? (
          <Fact label="Phone" value={phone} pressable onPress={() => reach(phone)} divider />
        ) : null}
      </View>
      {visit.crewNotes ? <Note title="Notes" words={visit.crewNotes} /> : null}
      {parts && visit.job ? (
        <PartsRow parts={parts} jobId={visit.job.id} onPress={() => setOnParts(true)} />
      ) : null}
      {photos && visit.job ? (
        <PhotosRow
          photos={photos}
          jobId={visit.job.id}
          visitId={visit.id}
          kept={photosKept}
          onPress={() => setOnPhotos(true)}
        />
      ) : null}
      {visit.state === "done" && visit.job?.workDone ? (
        <Note title="What was done" words={visit.job.workDone} />
      ) : null}
      {main ? (
        <View style={styles.foot}>
          <Button label={main.label} size="large" busy={busy} onPress={main.press} />
        </View>
      ) : null}

      <Sheet open={finishing} title="Finish visit" onClose={() => setFinishing(false)}>
        <Field
          label="What was done"
          need="optional"
          value={written}
          onChangeText={setWritten}
          multiline
        />
        {finishRefusal ? <Text tone="danger">{finishRefusal}</Text> : null}
        <Button label="Finish visit" size="large" busy={busy} onPress={() => void finish()} />
        <Button label="Cancel" quiet onPress={() => setFinishing(false)} />
      </Sheet>

      <Sheet open={asking} title="Open directions in" onClose={() => setAsking(false)}>
        {street ? <Text tone="muted">{street}</Text> : null}
        {MAPS_APPS.map((app) => (
          <Button key={app.key} label={app.label} quiet onPress={() => void choose(app.key)} />
        ))}
        {maps ? <Text tone="muted">You can change this in Account.</Text> : null}
        <Button label="Cancel" quiet onPress={() => setAsking(false)} />
      </Sheet>
    </View>
  );
}

function Note({ title, words }: { title: string; words: string }) {
  return (
    <View style={styles.note}>
      <Text size="small" tone="muted" weight="semibold">
        {title}
      </Text>
      <Text size="body">{words}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { gap: theme.space.md, flexGrow: 1 },
  // A thumb's width, beside the address it opens directions to.
  map: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface,
  },
  note: {
    gap: theme.space.xs,
    padding: theme.space.md,
    borderRadius: theme.radius,
    backgroundColor: theme.color.surface,
  },
  foot: { marginTop: "auto", paddingTop: theme.space.md },
});
