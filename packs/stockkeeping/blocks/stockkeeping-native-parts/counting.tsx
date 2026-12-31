// Counting a place on the phone (stage 105 step 4): the parts left to count and those counted,
// a part found by name, and the keypad that enters one part's count. Shared by the storeperson's
// stocktakes and a holder's own van; which tool reads and which enters is the screen's (count or
// countMine, stockAt or myStockAt), and every refusal shown is the tool's.
//
// While a place is counted the list shows no recorded number: a count is what was found, not
// what was expected.

import {
  newCountId,
  progressWords,
  refusalWords,
  type StocktakeDetail,
} from "@composable-os/pack-stockkeeping/client";
import { type ReactNode, useState } from "react";
import { View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { CountRow } from "../native-base/count-row.tsx";
import { Display } from "../native-base/display.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { Keypad, keypadNext } from "../native-base/keypad.tsx";
import { Notice } from "../native-base/notice.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { SearchField } from "../native-base/search-field.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { Text } from "../native-base/text.tsx";
import type { Entered } from "./kept.ts";

/** A part being counted: one the place holds, one already counted, or one found by name. */
interface Counting {
  partId: string;
  name: string;
  unit: string | null;
  counted: number | null;
}

/** Parts by name at a place, as the tool answers them. */
type Find = (input: { placeId: string; search: string } | null) => {
  data?: { parts: { partId: string; name: string | null; unit: string | null }[] } | undefined;
  error: unknown;
  isPending: boolean;
};

/** A count the host would not take. */
export interface RefusedCount {
  id: string;
  name: string | null;
  words: string;
}

/** Counts the host would not take, each with its words until the person dismisses it. */
export function RefusedCounts({
  refused,
  onDismiss,
}: {
  refused: readonly RefusedCount[];
  onDismiss?: ((id: string) => void) | undefined;
}) {
  return (
    <>
      {refused.map((count) => (
        <Notice
          key={count.id}
          tone="failed"
          message={`${count.name ?? "A count"}: ${count.words}`}
          action="Dismiss"
          onAction={onDismiss ? () => onDismiss(count.id) : undefined}
        />
      ))}
    </>
  );
}

export function CountingParts({
  detail,
  useFind,
  onSave,
  saving,
  notSent,
  refused = [],
  onDismiss,
  more,
}: {
  detail: StocktakeDetail;
  /** The screen's read of parts by name: a hook, called here. */
  useFind: Find;
  /** Enters one count; the screen reads the stocktake again. A refusal is thrown. */
  onSave: (count: Entered) => Promise<unknown>;
  saving: boolean;
  /** The parts whose count is kept on the phone and not yet sent. */
  notSent?: ReadonlySet<string>;
  /** Counts the host would not take, with its words, until the person dismisses each. */
  refused?: readonly RefusedCount[];
  onDismiss?: (id: string) => void;
  /** What else the screen offers, given how many parts are left and how many are counted. */
  more?: (left: number, counted: number) => ReactNode;
}) {
  const [finding, setFinding] = useState(false);
  const [search, setSearch] = useState("");
  const [part, setPart] = useState<Counting | null>(null);
  const [entered, setEntered] = useState("0");
  const [countId, setCountId] = useState(newCountId);
  const [refusal, setRefusal] = useState<string | null>(null);
  const found = useFind(
    finding && search.trim().length >= 2
      ? { placeId: detail.place.id, search: search.trim() }
      : null,
  );

  const open = (next: Counting) => {
    setFinding(false);
    setSearch("");
    setPart(next);
    setEntered(next.counted === null ? "0" : String(next.counted));
    setCountId(newCountId());
    setRefusal(null);
  };
  async function save() {
    if (!part) return;
    try {
      await onSave({
        partId: part.partId,
        counted: Number(entered),
        countId,
        name: part.name,
        unit: part.unit,
      });
      setPart(null);
    } catch (error) {
      setRefusal(refusalWords(error));
    }
  }

  // The place's parts: those left to count first, then those counted.
  const left: Counting[] = detail.notCounted.map((row) => ({
    partId: row.partId,
    name: row.name ?? "Part",
    unit: row.unit,
    counted: null,
  }));
  const done: Counting[] = detail.lines.map((line) => ({
    partId: line.partId,
    name: line.name ?? "Part",
    unit: line.unit,
    counted: line.counted,
  }));
  const counted = new Map(done.map((row) => [row.partId, row.counted]));
  const next = left[0];
  const partRow = (row: Counting, i: number) => (
    <CountRow
      key={row.partId}
      divider={i > 0}
      title={row.name}
      hasDetail={Boolean(row.unit) || Boolean(notSent?.has(row.partId))}
      detail={[row.unit, notSent?.has(row.partId) ? "Not sent yet" : null]
        .filter(Boolean)
        .join(" · ")}
      state={row.counted === null ? "waiting" : "counted"}
      count={row.counted === null ? "" : String(row.counted)}
      onPress={() => open(row)}
    />
  );
  const results = found.data?.parts ?? [];
  return (
    <>
      <Text tone="muted">{progressWords(detail)}.</Text>
      <RefusedCounts refused={refused} onDismiss={onDismiss} />
      {left.length > 0 ? (
        <View>
          <GroupHeading label="Parts left to count" hasCount count={String(left.length)} />
          {left.map(partRow)}
        </View>
      ) : null}
      {done.length > 0 ? (
        <View>
          <GroupHeading label="Parts counted" hasCount count={String(done.length)} />
          {done.map(partRow)}
        </View>
      ) : null}
      {left.length === 0 && done.length === 0 ? (
        <EmptyState title="This place holds no parts yet" />
      ) : null}
      {next ? (
        <Button
          label={`Count ${left.length} more ${left.length === 1 ? "part" : "parts"}`}
          onPress={() => open(next)}
        />
      ) : null}
      {more?.(left.length, done.length)}
      <Button label="Count another part" quiet onPress={() => setFinding(true)} />

      <Sheet open={finding} title="Count another part" onClose={() => setFinding(false)}>
        <SearchField label="Part name" value={search} onChangeText={setSearch} autoFocus />
        {found.error ? <Text accessibilityRole="alert">{refusalWords(found.error)}</Text> : null}
        {search.trim().length >= 2 && found.isPending ? (
          <PageSkeleton inPage shape="list" label="what matches" />
        ) : null}
        {search.trim().length >= 2 && found.data && results.length === 0 ? (
          <EmptyState title="No part with that name" />
        ) : null}
        <View>
          {results.map((row, i) =>
            partRow(
              {
                partId: row.partId,
                name: row.name ?? "Part",
                unit: row.unit,
                counted: counted.get(row.partId) ?? null,
              },
              i,
            ),
          )}
        </View>
      </Sheet>

      <Sheet open={part !== null} title={part?.name ?? ""} onClose={() => setPart(null)}>
        <Display size="64" text={entered} />
        <Text tone="muted">
          {part?.unit
            ? `${part.unit} counted in ${detail.place.name}`
            : `counted in ${detail.place.name}`}
        </Text>
        <Keypad
          deleteLabel="Delete"
          onKey={(key) => {
            setEntered((value) => keypadNext(value, key));
            // A changed count is a new count: the host answers a key it has seen with what it
            // did the first time.
            setCountId(newCountId());
            setRefusal(null);
          }}
        />
        {refusal ? (
          <Text tone="danger" accessibilityRole="alert">
            {refusal}
          </Text>
        ) : null}
        <Button
          label={`Save ${Number(entered)} counted`}
          busy={saving}
          onPress={() => void save()}
        />
      </Sheet>
    </>
  );
}
