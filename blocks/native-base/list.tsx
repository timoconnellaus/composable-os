import { Children, Fragment, isValidElement, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { theme } from "./theme.ts";

/** The rows given: an array, one row, or rows in a fragment (a screen's fixed rows), in order. */
function rowsOf(children: ReactNode): ReactNode[] {
  return Children.toArray(children).flatMap((child) =>
    isValidElement<{ children?: ReactNode }>(child) && child.type === Fragment
      ? rowsOf(child.props.children)
      : [child],
  );
}

/**
 * Whether a row draws its own line (a part with a divider prop, as the design's rows do, even
 * inside a wrapper): then the list must not draw a second one above it.
 */
export function drawsOwnDivider(node: ReactNode): boolean {
  if (!isValidElement<{ divider?: boolean; children?: ReactNode }>(node)) return false;
  if (node.props.divider !== undefined) return true;
  return Children.toArray(node.props.children).some(drawsOwnDivider);
}

/**
 * A list of rows with a line between them (1px, the border colour, as the design draws it), and
 * what to say when it is empty. A row that draws its own line gets no second one.
 */
export function List({ children, empty }: { children?: ReactNode; empty?: string }) {
  const rows = rowsOf(children);
  if (!rows.length) {
    return <Text style={styles.empty}>{empty ?? "Nothing here yet."}</Text>;
  }
  return (
    <View style={styles.list}>
      {rows.map((child, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: rows are positional; their content has the key.
        <View key={i} style={i > 0 && !drawsOwnDivider(child) ? styles.divided : undefined}>
          {child}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { borderRadius: theme.radius, backgroundColor: theme.color.surface, overflow: "hidden" },
  divided: { borderTopWidth: 1, borderTopColor: theme.color.border },
  empty: { color: theme.color.muted, fontFamily: theme.font.family, fontSize: theme.font.body },
});
