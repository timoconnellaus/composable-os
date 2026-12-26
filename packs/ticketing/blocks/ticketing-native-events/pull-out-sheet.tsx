// Giving places up (stage 183, ADR 2434): who can't come, what the host says it gives back now, and
// the press that does it. The host is asked when the sheet opens and holds the press to what was
// shown: if the step changed meanwhile, it refuses and the sheet says the new one.
import type { Coming, PlaceQuote, TicketingHooks } from "@composable-os/pack-ticketing/client";
import { comingName, gotBack, wouldGet } from "@composable-os/pack-ticketing/client";
import { t } from "@composable-os/pack-ticketing/messages";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { SwitchRow } from "../native-base/switch-row.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

type Quoted = { place: Coming; quote: PlaceQuote };

export function PullOutSheet({
  open,
  ticketing,
  places,
  friend,
  onClose,
  onDone,
}: {
  open: boolean;
  ticketing: Pick<TicketingHooks, "usePullOut">;
  /** The places they booked that still stand. */
  places: readonly Coming[];
  /** A place can go to a friend instead. */
  friend: boolean;
  onClose: () => void;
  /** Some or all were given up, in words. `all`: nobody is left. */
  onDone: (words: string, all: boolean) => void;
}) {
  const { quote, pullOut } = ticketing.usePullOut();
  const [quotes, setQuotes] = useState<Quoted[] | null>(null);
  const [staying, setStaying] = useState<readonly string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The answer to an older question is dropped.
  const asked = useRef(0);

  async function ask() {
    const mine = ++asked.current;
    setQuotes(null);
    try {
      const all = await Promise.all(
        places.flatMap((place) =>
          place.record ? [quote(place.record.id).then((q) => ({ place, quote: q }))] : [],
        ),
      );
      if (mine === asked.current) setQuotes(all.filter((one) => one.quote.reason !== "used"));
    } catch {
      if (mine === asked.current) setProblem(t("event.notLoaded"));
    }
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: asked each time it opens, not as the list is read again behind it.
  useEffect(() => {
    if (!open) return;
    setStaying([]);
    setProblem(null);
    void ask();
  }, [open]);

  const going = (quotes ?? []).filter((one) => !staying.includes(one.place.id));
  const stuck = going.some((one) => one.quote.gives === null);

  async function go() {
    setBusy(true);
    setProblem(null);
    const done: PlaceQuote[] = [];
    try {
      for (const one of going) {
        await pullOut(one.place.record?.id ?? "", one.quote);
        done.push(one.quote);
      }
      onDone(gotBack(done), going.length === quotes?.length);
    } catch (error) {
      if (done.length) {
        onDone(`${gotBack(done)} ${t("event.partly")}`, false);
        return;
      }
      const said = error as { message?: unknown; details?: { rule?: unknown } };
      setProblem(
        said.details?.rule && typeof said.message === "string"
          ? said.message
          : t("event.pullOutProblem"),
      );
      void ask();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet
      open={open}
      title={places.length > 1 ? t("event.pullOutTitle") : t("event.cantMakeIt")}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <View style={styles.sheet}>
        {problem ? <Banner tone="attention" message={problem} /> : null}
        {quotes && places.length > 1 ? (
          <List>
            {quotes.map(({ place }) => (
              <SwitchRow
                key={place.id}
                label={comingName(place)}
                on={!staying.includes(place.id)}
                onChange={(on) =>
                  setStaying((now) =>
                    on ? now.filter((id) => id !== place.id) : [...now, place.id],
                  )
                }
                disabled={busy}
              />
            ))}
          </List>
        ) : null}
        <View accessibilityLiveRegion="polite">
          <Text>{quotes ? wouldGet(going.map((one) => one.quote)) : " "}</Text>
        </View>
        {friend ? <Text tone="muted">{t("event.friend")}</Text> : null}
        {going.length && !stuck ? (
          <Button
            destructive
            size="large"
            label={t("event.pullOut")}
            busy={busy}
            onPress={() => void go()}
          />
        ) : null}
        <Button
          quiet
          size="large"
          label={t(places.length > 1 ? "event.keepAll" : "event.keep")}
          disabled={busy}
          onPress={onClose}
        />
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  sheet: { gap: theme.space.md, paddingTop: theme.space.sm },
});
