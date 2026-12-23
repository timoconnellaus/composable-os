import { Children, Fragment, isValidElement, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { theme } from "./theme.ts";

interface StepTrackLookProps {
  steps?: ReactNode;
}

function StepTrackLook({ steps }: StepTrackLookProps) {
  return (
    <View style={stepTrackLookStyles.root}>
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

/** One step of a track: done, the current one (a screen reader hears it selected) or planned. */
export function Step({ state = "done" }: { state?: StepLookProps["state"] }) {
  return (
    <View aria-selected={state === "current"}>
      <StepLook state={state} />
    </View>
  );
}

/**
 * A ladder of steps, done, current and planned, each a Step and each the same width: a member's
 * way through a progression.
 */
export function StepTrack({ steps }: { steps?: ReactNode }) {
  return (
    <StepTrackLook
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
