// A visit in the crew's app (agreed mock-up: .kim/mockups/trade/crew-app-first-version/
// the-crew-app.html, "Start and finish a visit" and "Get directions to a visit"). Hand-written
// from the shared phone parts (ADR 1770).
//
// One main button: Start driving (markOnTheWay), then Start visit (markOnSite), then Finish visit,
// which asks what was done (writeWorkDone) and marks the visit done. Before driving the address
// is plain words; once on the way a map button beside it opens directions to the street address.
import { formatClock } from "@composable-os/client";
import type { JobsHooks } from "@composable-os/pack-jobs/client";
import { MapPin } from "lucide-react-native";
import { useState } from "react";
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
  job: { id: string; title: string | null; urgent: boolean } | null;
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
  onBack: () => void;
  /** After a mark is saved: the day reads its visits again. */
  onChanged: () => unknown;
}) {
  const onTheWay = jobs.useMarkOnTheWay();
  const onSite = jobs.useMarkOnSite();
  const done = jobs.useMarkDone();
  const workDone = jobs.useWriteWorkDone();
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [written, setWritten] = useState("");
  const [asking, setAsking] = useState(false);

  const act = async (run: () => Promise<unknown>) => {
    setRefusal(null);
    setBusy(true);
    try {
      await run();
      await onChanged();
      return true;
    } catch (error) {
      setRefusal(whyNot(error));
      return false;
    } finally {
      setBusy(false);
    }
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

  const finish = async () => {
    const words = written.trim();
    const saved = await act(async () => {
      if (words && visit.job) {
        await workDone.mutateAsync({ jobId: visit.job.id, workDone: words });
      }
      await done.mutateAsync({ visitId: visit.id });
    });
    if (saved) setFinishing(false);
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
          ? { label: "Finish visit", press: () => setFinishing(true) }
          : null;

  const address = visit.site?.address ?? visit.site?.name ?? "";
  const said = stateWords(visit.state);
  const client = visit.client;
  const phone = client?.phone ?? null;
  return (
    <View style={styles.screen}>
      <BackHeader
        back="My day"
        onBack={onBack}
        title={address || (visit.job?.title ?? visit.title ?? "Visit")}
        line={`Visit ${n} of ${total} · ${formatClock(visit.starts, zone)}`}
      />
      {street && moving ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open directions in maps"
          onPress={() => void directions()}
          style={styles.map}
        >
          <Icon icon={MapPin} tone="primary" />
        </Pressable>
      ) : null}
      {address ? <Text size="body">{visit.job?.title ?? visit.title ?? ""}</Text> : null}
      {visit.job?.urgent ? (
        <Text tone="danger" weight="semibold">
          Urgent
        </Text>
      ) : null}
      {said ? <Text weight="semibold">{said}</Text> : null}
      {refusal ? <Text tone="danger">{refusal}</Text> : null}
      {street ? null : (
        <Text tone="muted">No street address for this site yet, so there are no directions.</Text>
      )}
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
        {refusal ? <Text tone="danger">{refusal}</Text> : null}
        <Button label="Finish visit" size="large" busy={busy} onPress={() => void finish()} />
        <Button label="Cancel" quiet onPress={() => setFinishing(false)} />
      </Sheet>

      <Sheet open={asking} title="Open directions in" onClose={() => setAsking(false)}>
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
  // A thumb's width, beside the address it opens.
  map: {
    width: 48,
    height: 48,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-end",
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
