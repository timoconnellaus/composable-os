// What a phone screen, or a part of one, shows while it loads: the shape of what is coming, never
// waiting words (docs/ui-rules.md, U54; ADR 2900). The web's PageSkeleton with the shapes a phone
// has, so every screen of a kind waits the same way:
//
//   {mine.isPending ? <PageSkeleton shape="list" label="your bookings" /> : null}
//
// It stands where the content will, so it brings no padding round itself. A screen reader hears one
// thing ("Loading your bookings"). It never moves, so there is nothing to calm for a person who asks
// for less motion.
import { StyleSheet, View } from "react-native";
import { theme } from "./theme.ts";

/**
 * `list` rows in one box; `feed` posts, each somebody's face and name over a few lines; `cards` pictures or sums, each on its own; `record` one thing's page: its
 * facts, then its words; `form` fields; `calendar` a strip of days over what is on.
 */
export type SkeletonShape = "list" | "feed" | "cards" | "record" | "form" | "calendar";

const times = (n: number) => Array.from({ length: n }, (_, i) => i);

function Bar({ width, height = 12 }: { width: `${number}%`; height?: number }) {
  return <View style={[styles.bar, { width, height }]} />;
}

function Rows({ rows }: { rows: number }) {
  return (
    <View style={styles.box}>
      {times(rows).map((row) => (
        <View key={row} style={[styles.row, row > 0 && styles.divided]}>
          <Bar width={row % 3 === 1 ? "45%" : "60%"} height={14} />
          <Bar width={row % 3 === 2 ? "30%" : "40%"} />
        </View>
      ))}
    </View>
  );
}

function Cards({ inPage }: { inPage: boolean }) {
  return (
    <View style={styles.stack}>
      {times(inPage ? 1 : 3).map((card) => (
        <View key={card} style={[styles.box, styles.card]}>
          <Bar width="55%" height={16} />
          <Bar width="90%" />
          <Bar width="35%" />
        </View>
      ))}
    </View>
  );
}

function Posts({ inPage }: { inPage: boolean }) {
  return (
    <View style={styles.stack}>
      {times(inPage ? 1 : 3).map((post) => (
        <View key={post} style={[styles.box, styles.card]}>
          <View style={styles.top}>
            <View style={styles.face} />
            <View style={styles.name}>
              <Bar width="45%" />
              <Bar width="28%" />
            </View>
          </View>
          <Bar width="100%" />
          <Bar width="70%" />
        </View>
      ))}
    </View>
  );
}

function RecordPage({ inPage }: { inPage: boolean }) {
  return (
    <View style={styles.stack}>
      <View style={[styles.box, styles.card]}>
        <Bar width="50%" height={18} />
        <Bar width="70%" />
        <Bar width="40%" />
      </View>
      {times(inPage ? 3 : 7).map((line) => (
        <Bar key={line} width={line % 3 === 2 ? "65%" : "100%"} />
      ))}
    </View>
  );
}

function Fields({ inPage }: { inPage: boolean }) {
  return (
    <View style={styles.stack}>
      {times(inPage ? 2 : 5).map((field) => (
        <View key={field} style={styles.field}>
          <Bar width="35%" />
          <View style={styles.input} />
        </View>
      ))}
    </View>
  );
}

function Calendar({ inPage }: { inPage: boolean }) {
  return (
    <View style={styles.stack}>
      <View style={styles.days}>
        {times(7).map((day) => (
          <View key={day} style={styles.day} />
        ))}
      </View>
      <Rows rows={inPage ? 3 : 6} />
    </View>
  );
}

export function PageSkeleton({
  shape,
  label,
  inPage = false,
}: {
  shape: SkeletonShape;
  /** What is coming, for a screen reader: "your bookings". */
  label: string;
  /** Drawn as a part of a screen with more on it (a section, a sheet), so shorter. */
  inPage?: boolean;
}) {
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Loading ${label}`}
      accessibilityLiveRegion="polite"
      aria-busy
      testID={`page-skeleton-${shape}`}
      style={styles.root}
    >
      {shape === "list" ? <Rows rows={inPage ? 3 : 7} /> : null}
      {shape === "feed" ? <Posts inPage={inPage} /> : null}
      {shape === "cards" ? <Cards inPage={inPage} /> : null}
      {shape === "record" ? <RecordPage inPage={inPage} /> : null}
      {shape === "form" ? <Fields inPage={inPage} /> : null}
      {shape === "calendar" ? <Calendar inPage={inPage} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignSelf: "stretch" },
  stack: { gap: theme.space.md },
  bar: { borderRadius: 4, backgroundColor: theme.color.border },
  box: { borderRadius: theme.radius, backgroundColor: theme.color.surface, overflow: "hidden" },
  row: {
    minHeight: 64,
    justifyContent: "center",
    gap: theme.space.sm,
    paddingHorizontal: theme.space.md,
    paddingVertical: 14,
  },
  divided: { borderTopWidth: 1, borderTopColor: theme.color.border },
  card: { gap: 12, padding: theme.space.md },
  top: { flexDirection: "row", alignItems: "center", gap: 10 },
  face: { width: 38, height: 38, borderRadius: 19, backgroundColor: theme.color.border },
  name: { flex: 1, gap: 8 },
  field: { gap: theme.space.sm },
  input: {
    height: 48,
    borderRadius: theme.radius,
    borderWidth: 1,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface,
  },
  days: { flexDirection: "row", gap: theme.space.sm },
  day: { flex: 1, height: 56, borderRadius: theme.radius, backgroundColor: theme.color.border },
});
