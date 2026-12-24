import { Children, Fragment, isValidElement, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { theme } from "./theme.ts";

interface StepTrackLookProps {
  steps?: ReactNode;
  label?: string | undefined;
}

function StepTrackLook({ steps, label }: StepTrackLookProps) {
  return (
    <View
      {...(label
        ? { accessible: true, accessibilityRole: "image", accessibilityLabel: label }
        : { "aria-hidden": true })}
      style={stepTrackLookStyles.root}
    >
      <View style={stepTrackLookStyles.steps}>{steps}</View>
    </View>
  );
}

const stepTrackLookStyles = StyleSheet.create({
  root: { flexDirection: "row", alignItems: "flex-start" },
  steps: {
    flexDirection: "row",
    gap: theme.space.xs,
    alignItems: "flex-start",
    flex: 1,
    minWidth: 0,
  },
});

interface StepLookProps {
  state?: "done" | "current" | "planned";
}

function StepLook({ state = "done" }: StepLookProps) {
  return (
    <View
      style={[
        stepLookStyles.root,
        state === "current" && stepLookStyles.root2,
        state === "planned" && stepLookStyles.root3,
      ]}
    />
  );
}

const stepLookStyles = StyleSheet.create({
  root: { height: 6, backgroundColor: theme.color.muted, borderRadius: 9999 },
  root2: { backgroundColor: theme.color.primary },
  root3: { backgroundColor: theme.color.border },
});

/** One step of a track: done, the current one or planned. It is a bar with no words: its track says them. */
export function Step({ state = "done" }: { state?: StepLookProps["state"] }) {
  return <StepLook state={state} />;
}

/**
 * A ladder of steps, done, current and planned, each a Step and each the same width: a member's
 * way through a progression. The bars have no words, so a screen reader hears `label` ("Step 2 of
 * 3"), and passes over a track without one: leave it out only when the screen says it beside it.
 */
export function StepTrack({ steps, label }: { steps?: ReactNode; label?: string }) {
  return (
    <StepTrackLook
      label={label}
      steps={Children.map(eachStep(steps), (step) => (
        <View style={stepCellStyles.cell}>{step}</View>
      ))}
    />
  );
}

/** The steps given, one by one: a fragment around them counts as its steps. */
function eachStep(steps: ReactNode): ReactNode[] {
  return Children.toArray(steps).flatMap((step) =>
    isValidElement<{ children?: ReactNode }>(step) && step.type === Fragment
      ? eachStep(step.props.children)
      : [step],
  );
}

const stepCellStyles = StyleSheet.create({ cell: { flex: 1, minWidth: 0 } });
