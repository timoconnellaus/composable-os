// Book, the second tab of a gym's app: classes, and beside them what other packs let a member book
// (one to ones, rooms), each on its own screen with the switch between them under the title. A
// part the app does not give is left out, and with one part there is no switch.
import { type ReactNode, useContext, useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { Segments } from "../native-base/segments.tsx";
import { TabHead } from "../native-base/tab-head.ts";
import type { TabPartContext } from "../native-base/tab-parts.tsx";

/** One of the things a member can book. */
export interface BookPart {
  /** What opens Book at this part: `open("book", "rooms")`. */
  key: string;
  /** Its words in the switch: "Rooms". */
  label: string;
  /**
   * Its own screen: a `Screen` titled `from` ("Book"), under which the switch is drawn. A screen it
   * opens starts with `BackHeader`, whose way back is `from`.
   */
  render: (context: TabPartContext) => ReactNode;
}

/** Up to three: what the switch holds on a phone. */
export type BookParts = readonly [BookPart, BookPart?, BookPart?];

export function BookTab({
  parts,
  at,
  context,
}: {
  parts: BookParts;
  /** The part to open on, by its key; the first when it names none here. */
  at?: string | undefined;
  context: TabPartContext;
}) {
  const [first, second, third] = parts;
  const [key, setKey] = useState(at);
  const current = parts.find((part) => part?.key === key) ?? first;
  const head = useContext(TabHead);
  const under = useMemo(() => {
    if (!second) return head.under ?? null;
    const segments = third ? ([first, second, third] as const) : ([first, second] as const);
    return (
      <View style={styles.under}>
        {head.under}
        <Segments segments={segments} current={current.key} onChange={setKey} />
      </View>
    );
  }, [first, second, third, current.key, head.under]);
  // From one part to another: the switch, and any other tab as the app opens it.
  const within = useMemo<TabPartContext>(
    () => ({
      ...context,
      open: (tab, id) => {
        if (tab === "book" && [first, second, third].some((part) => part?.key === id)) setKey(id);
        else context.open(tab, id);
      },
    }),
    [context, first, second, third],
  );
  const mine = useMemo(() => ({ ...head, under }), [head, under]);
  return (
    <TabHead key={current.key} value={mine}>
      {current.render(within)}
    </TabHead>
  );
}

const styles = StyleSheet.create({ under: { gap: 12 } });
