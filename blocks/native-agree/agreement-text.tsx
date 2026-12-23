// A version's words, block by block as Text, for the screens that show an agreement.
import {
  type AgreementBlock,
  type AgreementListItem,
  type AgreementRun,
  type AgreementVersion,
  documentBlocks,
  runText,
} from "@composable-os/client";
import type { ReactNode } from "react";
import { Linking, StyleSheet, View } from "react-native";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

/** A version's words, block by block as Text. A link shows its address in full. */
export function AgreementText({
  version,
  quiet = false,
}: {
  version: Pick<AgreementVersion, "body">;
  /** Drawn as a line or two in quiet words, not as a document in its card. */
  quiet?: boolean;
}) {
  return (
    <View style={quiet ? styles.quiet : styles.document}>
      {documentBlocks(version.body).map((block, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a version's blocks never change.
        <Block key={i} block={block} quiet={quiet} />
      ))}
    </View>
  );
}

function Runs({
  content,
  quiet = false,
}: {
  content: readonly AgreementRun[] | undefined;
  quiet?: boolean;
}): ReactNode {
  return (content ?? []).map((run, i) => {
    const style = [
      quiet ? styles.muted : null,
      run.bold ? styles.bold : null,
      run.italic ? styles.italic : null,
      run.code ? styles.code : null,
    ];
    if (run.href) {
      const href = run.href;
      return (
        <Text
          // biome-ignore lint/suspicious/noArrayIndexKey: runs are positional.
          key={i}
          style={[style, styles.link]}
          accessibilityRole="link"
          onPress={() => Linking.openURL(href)}
        >
          {href}
        </Text>
      );
    }
    return (
      // biome-ignore lint/suspicious/noArrayIndexKey: runs are positional.
      <Text key={i} style={style}>
        {runText(run)}
      </Text>
    );
  });
}

function List({
  style,
  items,
  depth = 0,
}: {
  style: "bullet" | "ordered";
  items: AgreementListItem[];
  depth?: number;
}) {
  return (
    <View style={[styles.list, { paddingLeft: theme.space.md * (depth ? 1 : 0.5) }]}>
      {items.map((item, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: list items are positional.
        <View key={i}>
          <View style={styles.item}>
            <Text style={styles.body}>{style === "ordered" ? `${i + 1}.` : "•"}</Text>
            <Text style={[styles.body, styles.itemWords]}>
              <Runs content={item.content} />
            </Text>
          </View>
          {item.list ? (
            <List style={item.list.style} items={item.list.items} depth={depth + 1} />
          ) : null}
        </View>
      ))}
    </View>
  );
}

function Block({ block, quiet }: { block: AgreementBlock; quiet: boolean }) {
  switch (block.type) {
    case "paragraph":
      return (
        <Text style={quiet ? styles.muted : styles.body}>
          <Runs content={block.content} quiet={quiet} />
        </Text>
      );
    case "heading":
      return (
        <Text style={[styles.body, styles.bold]} accessibilityRole="header">
          <Runs content={block.content} />
        </Text>
      );
    case "list":
      return <List style={block.style} items={block.items} />;
    case "quote":
      return (
        <View style={styles.quote}>
          <Text style={[styles.body, styles.italic]}>
            <Runs content={block.content} />
          </Text>
          {block.attribution ? <Text style={styles.muted}>{block.attribution}</Text> : null}
        </View>
      );
    case "callout":
      return (
        <View style={styles.callout}>
          <Text style={styles.body}>
            <Runs content={block.content} />
          </Text>
        </View>
      );
    case "divider":
      return <View style={styles.divider} />;
  }
}

const styles = StyleSheet.create({
  muted: {
    fontSize: theme.font.small,
    lineHeight: 18,
    color: theme.color.muted,
    fontFamily: theme.font.family,
  },
  body: {
    fontSize: theme.font.body,
    color: theme.color.text,
    fontFamily: theme.font.family,
    lineHeight: 22,
  },
  quiet: { gap: theme.space.sm },
  document: {
    gap: 10,
    borderWidth: 1,
    borderColor: theme.color.border,
    borderRadius: theme.radius,
    padding: 14,
  },
  list: { gap: 6 },
  item: { flexDirection: "row", gap: theme.space.sm },
  itemWords: { flex: 1 },
  bold: { fontWeight: "600" },
  italic: { fontStyle: "italic" },
  code: { fontFamily: "Courier" },
  link: { textDecorationLine: "underline" },
  quote: { borderLeftWidth: 3, borderLeftColor: theme.color.border, paddingLeft: theme.space.sm },
  callout: { backgroundColor: theme.color.surface, padding: theme.space.sm, borderRadius: 6 },
  divider: { height: 1, backgroundColor: theme.color.border },
});
