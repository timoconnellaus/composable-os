// React Native's components as plain elements, for driving the app's screen in a DOM test (as
// Knowledge's, packs/knowledge/test/react-native-shim.tsx): each renders `<rn-<name>>` with its
// accessibility role and label, a press (`onPress`) is a click, and a text field is an `<input>`
// a test types in. What a phone draws is React Native's; what this checks is what the screen
// shows and sends. `AppState` is the app going to the background and coming back: a test moves it
// with `appStateBecomes`.
import { createElement, type ReactNode } from "react";

type Props = {
  accessibilityRole?: string;
  accessibilityLabel?: string;
  children?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  [key: string]: unknown;
};

function Host({ name, props }: { name: string; props: Props }) {
  const { accessibilityRole, accessibilityLabel, children, onPress } = props;
  return createElement(
    `rn-${name}`,
    {
      ...(accessibilityRole ? { "data-role": accessibilityRole } : {}),
      ...(accessibilityLabel ? { "data-label": accessibilityLabel } : {}),
      ...(props.disabled ? { "data-disabled": "true" } : {}),
      ...(onPress && !props.disabled ? { onClick: () => onPress() } : {}),
    },
    children,
  );
}

export const View = (props: Props) => <Host name="view" props={props} />;
export const Text = (props: Props) => <Host name="text" props={props} />;
export const Pressable = (props: Props) => <Host name="pressable" props={props} />;
export const ScrollView = (props: Props) => <Host name="scroll" props={props} />;
export const SafeAreaView = (props: Props) => <Host name="safe" props={props} />;
export const Image = (props: Props) => <Host name="image" props={props} />;
export const Modal = (props: Props) => <Host name="modal" props={props} />;
export const ActivityIndicator = (props: Props) => <Host name="spinner" props={props} />;
export const StyleSheet = {
  create: <T,>(styles: T): T => styles,
  hairlineWidth: 1,
};

export type TextInputProps = Props & {
  value?: string;
  maxLength?: number;
  onChangeText?: (text: string) => void;
};
export const TextInput = ({
  value,
  maxLength,
  onChangeText,
  accessibilityLabel,
}: TextInputProps) => (
  <input
    data-label={accessibilityLabel}
    value={value ?? ""}
    maxLength={maxLength}
    onChange={(e) => onChangeText?.(e.target.value)}
  />
);

type AppStateListener = (state: "active" | "background" | "inactive") => void;
const listeners = new Set<AppStateListener>();
export const AppState = {
  addEventListener(_type: "change", listener: AppStateListener) {
    listeners.add(listener);
    return { remove: () => void listeners.delete(listener) };
  },
};
/** The app goes to the background, or comes back (a test's hand on the phone). */
export function appStateBecomes(state: "active" | "background" | "inactive") {
  for (const listener of [...listeners]) listener(state);
}

/** Opening an address in the device's browser: nothing opens here. */
export const Linking = { openURL: async (_url: string) => true };

export const BackHandler = {
  addEventListener: (_type: string, _listener: () => boolean) => ({ remove: () => {} }),
};
export const Platform = { OS: "ios" as string };
