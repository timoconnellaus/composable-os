// React Native's components as plain elements, for drawing the native blocks in a test (as
// packs/content/test/react-native-shim.tsx does): each renders `<rn-<name>>` with its testID,
// accessibility role and label. What a phone paints is React Native's; what this checks is what a
// block says and which presses it offers. Every press drawn is kept in `presses` with its text, so
// a test can press one the way a person would; in a DOM (a `@vitest-environment happy-dom` test) a
// press is also a click. A sheet's Modal draws its content only while visible, and an adjustable
// element (a picker's wheel) is kept in `adjustables` by its label, so a test can turn it as a
// screen reader does.
import {
  Children,
  createElement,
  Fragment,
  isValidElement,
  type ReactNode,
  type Ref,
  useEffect,
  useImperativeHandle,
} from "react";

type Props = {
  testID?: string;
  accessibilityRole?: string;
  accessibilityLabel?: string;
  children?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  visible?: boolean;
  accessibilityValue?: { text?: string };
  "aria-valuetext"?: string;
  accessibilityState?: { checked?: boolean | "mixed"; selected?: boolean; expanded?: boolean };
  onAccessibilityAction?: (event: { nativeEvent: { actionName: string } }) => void;
  [key: string]: unknown;
};

/** The words inside an element as given (its children's strings), before it is drawn. */
export function textOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode; title?: unknown; label?: unknown }>(node)) {
    const { children, title, label } = node.props;
    const own = [title, label].filter((v): v is string => typeof v === "string").join(" ");
    return [own, Children.toArray(children).map(textOf).join("")].filter(Boolean).join(" ");
  }
  return "";
}

/** Each press drawn since `presses.length = 0`: its words, and what it does. */
export const presses: { text: string; onPress: () => void; disabled: boolean }[] = [];

/** Each adjustable element last drawn, by its label: its value in words, and its actions. */
export const adjustables = new Map<string, { value: string; act: (actionName: string) => void }>();

/**
 * What a screen reader hears of an element's state: ticked (or partly), selected, open. A phone
 * part says it as aria-* props (react-native-web 0.21 ignores accessibilityState); an older one as
 * accessibilityState. Both are heard.
 */
function stateOf(props: Props): Record<string, string> {
  const state = props.accessibilityState;
  const said: Record<string, string> = {};
  const checked = props["aria-checked"] ?? state?.checked;
  const selected = props["aria-selected"] ?? state?.selected;
  const expanded = props["aria-expanded"] ?? state?.expanded;
  if (checked !== undefined) said["data-checked"] = String(checked);
  if (selected !== undefined) said["data-selected"] = String(selected);
  if (expanded !== undefined) said["data-expanded"] = String(expanded);
  return said;
}

/** An element's colours as its style gives them (one style, or several with the last winning). */
function coloursOf(style: unknown): Record<string, string> {
  const one: Record<string, unknown> = Object.assign(
    {},
    ...[style].flat(4).filter((part) => part && typeof part === "object"),
  );
  return {
    ...(typeof one.backgroundColor === "string" ? { "data-ground": one.backgroundColor } : {}),
    ...(typeof one.color === "string" ? { "data-ink": one.color } : {}),
  };
}

function Host({ name, props }: { name: string; props: Props }) {
  const { testID, accessibilityRole, accessibilityLabel, accessibilityValue, children, onPress } =
    props;
  const onAction = props.onAccessibilityAction;
  const valueText = (props["aria-valuetext"] as string | undefined) ?? accessibilityValue?.text;
  if (accessibilityRole === "adjustable" && accessibilityLabel && onAction) {
    adjustables.set(accessibilityLabel, {
      value: valueText ?? "",
      act: (actionName) => onAction({ nativeEvent: { actionName } }),
    });
  }
  return createElement(
    `rn-${name}`,
    {
      ...(testID ? { "data-testid": testID } : {}),
      ...(accessibilityRole ? { "data-role": accessibilityRole } : {}),
      ...(accessibilityLabel ? { "data-label": accessibilityLabel } : {}),
      ...(valueText ? { "data-value": valueText } : {}),
      // A screen kept behind another is not read, and is still in the page here.
      ...(props["aria-hidden"] ? { "data-hidden": "true" } : {}),
      ...stateOf(props),
      ...coloursOf(props.style),
      ...(onPress && !props.disabled ? { onClick: () => onPress() } : {}),
    },
    children,
  );
}

export const View = (props: Props) => {
  // Only a pad is laid out, as what is drawn on it is measured against its size.
  const onLayout = props.onLayout as ((event: object) => void) | undefined;
  const isPad = Boolean(props["data-pad"]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, when it is first drawn.
  useEffect(() => {
    if (isPad) onLayout?.({ nativeEvent: { layout: { x: 0, y: 0, width: 100, height: 40 } } });
  }, []);
  return <Host name="view" props={props} />;
};
export const Text = (props: Props) => <Host name="text" props={props} />;
export const ScrollView = (props: Props) => <Host name="scroll" props={props} />;
/** The last long list drawn: a test pulls it down, or scrolls to its end. */
export const list = { pull: () => {}, end: () => {} };
/** Every row, with none left out for being off the phone's glass. */
export const FlatList = (props: Props) => {
  const drawRow = props.renderItem as (of: { item: unknown; index: number }) => ReactNode;
  const keyOf = props.keyExtractor as (item: unknown, index: number) => string;
  list.pull = (props.onRefresh as (() => void) | undefined) ?? (() => {});
  list.end = (props.onEndReached as (() => void) | undefined) ?? (() => {});
  const rows = props.data as readonly unknown[];
  const children = [
    <Fragment key="above">{props.ListHeaderComponent as ReactNode}</Fragment>,
    ...rows.map((item, index) => (
      <Fragment key={`row-${keyOf(item, index)}`}>{drawRow({ item, index })}</Fragment>
    )),
    <Fragment key="below">{props.ListFooterComponent as ReactNode}</Fragment>,
  ];
  return <Host name="scroll" props={{ children }} />;
};
export const SafeAreaView = (props: Props) => <Host name="safe-area" props={props} />;
export const KeyboardAvoidingView = (props: Props) => <Host name="view" props={props} />;
/** The phone's keyboard: never up in a test. */
const keyboardHeard = new Map<string, Set<() => void>>();
/** The phone's keyboard: a test puts it up and away with `keyboard.show()` and `keyboard.hide()`. */
export const keyboard = {
  up: false,
  show() {
    this.up = true;
    for (const heard of keyboardHeard.get("keyboardDidShow") ?? []) heard();
  },
  hide() {
    this.up = false;
    for (const heard of keyboardHeard.get("keyboardDidHide") ?? []) heard();
  },
};
export const Keyboard = {
  addListener: (event: string, heard: () => void) => {
    const all = keyboardHeard.get(event) ?? new Set();
    keyboardHeard.set(event, all.add(heard));
    return { remove: () => void all.delete(heard) };
  },
  isVisible: () => keyboard.up,
  dismiss: () => keyboard.hide(),
};
/** The phone's own bar: nothing is drawn for it. */
export const StatusBar = (_props: Props) => null;
/** What the person asked of their phone: `motion.less(true)` is Reduce motion turned on. */
const lessMotion = new Set<(on: boolean) => void>();
export const motion = {
  on: false,
  opening: "" as unknown,
  less(on: boolean) {
    motion.on = on;
    for (const tell of lessMotion) tell(on);
  },
};
export const AccessibilityInfo = {
  isReduceMotionEnabled: () => Promise.resolve(motion.on),
  addEventListener: (_event: "reduceMotionChanged", tell: (on: boolean) => void) => {
    lessMotion.add(tell);
    return { remove: () => void lessMotion.delete(tell) };
  },
};

/** Android's back while a Modal is open, as the phone gives it to the Modal: `modalBack.press()`. */
export const modalBack = { press: () => {} };
export const Modal = (props: Props) => {
  if (props.visible === false) return null;
  motion.opening = props.animationType;
  modalBack.press = () => (props.onRequestClose as (() => void) | undefined)?.();
  return <Host name="modal" props={props} />;
};
export const ActivityIndicator = () => <Host name="spinner" props={{}} />;
export const Image = (props: Props) => {
  const source = props.source as { uri?: string } | undefined;
  return createElement("rn-image", { "data-uri": source?.uri ?? "" });
};
/** A picture with things drawn over it. */
export const ImageBackground = (props: Props) => <Host name="view" props={props} />;

/** Each text field last drawn, by its label as a screen reader says it: typing into it. */
export const inputs = new Map<string, (text: string) => void>();
/** The labels of the text fields the caret was put in, in order. */
export const focused: string[] = [];

export const TextInput = (props: Props) => {
  const label = props.accessibilityLabel ?? "";
  const onChangeText = props.onChangeText as ((text: string) => void) | undefined;
  if (onChangeText) inputs.set(label, onChangeText);
  useImperativeHandle(props.ref as Ref<{ focus: () => void }> | undefined, () => ({
    focus: () => focused.push(label),
  }));
  return <Host name="input" props={{ ...props, children: String(props.value ?? "") }} />;
};
export const Pressable = (props: Props) => {
  if (props.onPress) {
    presses.push({
      text: textOf(props.children),
      onPress: props.onPress,
      disabled: Boolean(props.disabled),
    });
  }
  return <Host name="pressable" props={props} />;
};
export const StyleSheet = {
  create: <T,>(styles: T): T => styles,
  hairlineWidth: 1,
  flatten: <T,>(style: T): T => style,
};
/** Every link the screen asked the phone to open, in order. */
export const opened: string[] = [];
export const Linking = {
  openURL: async (url: string) => {
    opened.push(url);
  },
  openSettings: async () => {
    opened.push("settings");
  },
};
/** What the screen asked the phone to share, in order. */
export const shared: string[] = [];
export const Share = {
  share: async (what: { message?: string; url?: string }) => {
    shared.push(what.url ?? what.message ?? "");
    return { action: "sharedAction" };
  },
};
/** The phone's size: a common one. */
export const useWindowDimensions = () => ({ width: 390, height: 844, scale: 1, fontScale: 1 });
/** The phone a test says it is: a browser unless it sets another. */
export const Platform = { OS: "web" as string };
/** The app coming to the front or leaving it: a test calls `appState.change("active")`. */
const appStateHeard = new Set<(state: string) => void>();
export const appState = {
  change(state: string) {
    for (const heard of appStateHeard) heard(state);
  },
};
export const AppState = {
  currentState: "active",
  addEventListener(_event: "change", fn: (state: string) => void) {
    appStateHeard.add(fn);
    return { remove: () => void appStateHeard.delete(fn) };
  },
};
/** Android's back: `phoneBack()` presses it, the last to ask told first; false leaves the app. */
const backHeard: (() => boolean)[] = [];
export const phoneBack = () => backHeard.toReversed().some((heard) => heard());
export const BackHandler = {
  addEventListener(_event: "hardwareBackPress", fn: () => boolean) {
    backHeard.push(fn);
    return { remove: () => void backHeard.splice(backHeard.indexOf(fn), 1) };
  },
};
export const Alert = { alert: (..._args: unknown[]) => {} };
/** What a finger does on the last pad drawn: `pad.draw(points)`, from its top left, 100 by 40. */
type Touch = (event: { nativeEvent: object }, gesture: { numberActiveTouches: number }) => void;
let touched: Record<string, Touch> = {};
export const pad = {
  draw(points: [number, number][]) {
    const at = ([locationX, locationY]: [number, number]) =>
      [{ nativeEvent: { locationX, locationY } }, { numberActiveTouches: 1 }] as const;
    const [first = [0, 0], ...rest] = points;
    touched.onPanResponderGrant?.(...at(first as [number, number]));
    for (const point of rest) touched.onPanResponderMove?.(...at(point));
    touched.onPanResponderRelease?.(...at(points.at(-1) ?? [0, 0]));
  },
};
export const PanResponder = {
  create: (heard: Record<string, Touch>) => {
    touched = heard;
    return { panHandlers: { "data-pad": true } };
  },
};
