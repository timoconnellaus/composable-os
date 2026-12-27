import type { ReactElement, ReactNode } from "react";
import { FlatList, SafeAreaView, StyleSheet, View } from "react-native";
import { theme } from "./theme.ts";

/**
 * A screen that is a long list (a feed): `Screen`'s ground and margins, with only the rows near the
 * phone's glass drawn, so hundreds with pictures scroll as easily as ten. `above` scrolls with the
 * rows, over the first one: the title and whatever else the screen has (`ScreenTop`).
 *
 * Give it rows and a `draw` that stay the same between renders (`useMemo`, `useCallback`), and draw
 * each row with a `memo` component: a row is then drawn again only when it changes.
 */
export function ScreenList<Row>({
  above,
  rows,
  keyOf,
  draw,
  below,
  onEnd,
  refreshing = false,
  onRefresh,
}: {
  above?: ReactNode;
  rows: readonly Row[];
  keyOf: (row: Row) => string;
  draw: (row: Row) => ReactElement | null;
  /** Under the last row: that more is coming, or that it could not. */
  below?: ReactNode;
  /** The person is near the last row: read the next page. */
  onEnd?: (() => void) | undefined;
  refreshing?: boolean;
  /** The list was pulled down. */
  onRefresh?: (() => void) | undefined;
}) {
  return (
    <SafeAreaView style={styles.safe}>
      <FlatList
        data={rows as Row[]}
        keyExtractor={keyOf}
        renderItem={({ item }) => draw(item)}
        ListHeaderComponent={<View style={styles.above}>{above}</View>}
        ListFooterComponent={<View style={below ? styles.below : null}>{below}</View>}
        ItemSeparatorComponent={Gap}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        initialNumToRender={6}
        maxToRenderPerBatch={6}
        windowSize={7}
        onEndReachedThreshold={1.5}
        onEndReached={() => onEnd?.()}
        refreshing={refreshing}
        {...(onRefresh ? { onRefresh } : {})}
      />
    </SafeAreaView>
  );
}

const Gap = () => <View style={styles.gap} />;

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: theme.color.background },
  content: { padding: theme.space.md, flexGrow: 1 },
  above: { paddingBottom: theme.space.md },
  below: { paddingTop: theme.space.md },
  gap: { height: theme.space.md },
});
