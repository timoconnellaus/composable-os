import { View } from "react-native";
import { checkPairs } from "../../../../blocks/native-base/contrast.ts";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { Text } from "../../../../blocks/native-base/text.tsx";
import { theme } from "../../../../blocks/native-base/theme.ts";
import { definePart } from "../../src/define.ts";

const widths = [320, 390, 768] as const;

type ColourName = keyof typeof theme.color;
const names = Object.keys(theme.color) as ColourName[];

/** The colour text on each swatch is written in: the one meant to sit on it. */
const on: Partial<Record<ColourName, string>> = {
  primary: theme.color.onPrimary,
  onPrimary: theme.color.primary,
  successSurface: theme.color.text,
  dangerSurface: theme.color.danger,
  codeBackground: "#000000",
};

function Swatch({ name }: { name: ColourName }) {
  const colour = theme.color[name];
  return (
    <View
      style={{
        backgroundColor: colour,
        borderWidth: 1,
        borderColor: theme.color.border,
        borderRadius: theme.radius,
        padding: theme.space.sm + 4,
        gap: 2,
      }}
    >
      <Text style={{ fontWeight: "600", color: on[name] ?? theme.color.text }}>{name}</Text>
      <Text style={{ fontSize: theme.font.small, color: on[name] ?? theme.color.text }}>
        {colour} · text on it
      </Text>
    </View>
  );
}

export default definePart({
  name: "Theme palette",
  source: "blocks/native-base/theme.ts",
  category: "Text and theme",
  scenarios: {
    "Every colour": {
      widths,
      height: 1400,
      note: "Each theme colour with the words meant to sit on it. The pairs and their contrast are in the next scenario.",
      render: () => (
        <Screen title="Palette">
          <View style={{ gap: theme.space.sm }}>
            {names.map((name) => (
              <Swatch key={name} name={name} />
            ))}
          </View>
        </Screen>
      ),
    },
    "Contrast of each pair": {
      widths,
      height: 1100,
      note: "Every pair the blocks draw together, with its WCAG contrast and the least it needs (4.5 for words, 3 for icons). blocks/test/theme-contrast.test.tsx fails below it.",
      render: () => (
        <Screen title="Contrast">
          <View style={{ gap: theme.space.xs }}>
            {checkPairs(theme.color).map((p) => (
              <View
                key={`${p.fg}-${p.bg}`}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: theme.space.sm,
                  backgroundColor: theme.color[p.bg],
                  borderWidth: 1,
                  borderColor: theme.color.border,
                  borderRadius: theme.radius,
                  padding: theme.space.sm,
                }}
              >
                <Text style={{ flex: 1, color: theme.color[p.fg] }}>
                  {p.fg} on {p.bg}: {p.use}
                </Text>
                <Text style={{ color: theme.color[p.fg], fontWeight: "700" }}>
                  {p.ratio.toFixed(1)} {p.ok ? "✓" : `✗ needs ${p.min}`}
                </Text>
              </View>
            ))}
          </View>
        </Screen>
      ),
    },
    "Text on surfaces": {
      widths,
      height: 480,
      note: "Each tone of text on the background and on the surface List and Row draw on.",
      render: () => (
        <Screen title="Text on surfaces">
          {(["background", "surface"] as const).map((bg) => (
            <View
              key={bg}
              style={{
                backgroundColor: theme.color[bg],
                padding: theme.space.md,
                gap: 6,
                borderRadius: theme.radius,
              }}
            >
              <Text>Bodyweight on {bg}</Text>
              <Text tone="muted">4 places left (muted)</Text>
              <Text tone="danger">Couldn't book (danger)</Text>
            </View>
          ))}
        </Screen>
      ),
    },
  },
});
