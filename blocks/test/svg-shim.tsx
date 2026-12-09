// react-native-svg for a test (vitest.config.ts): a native module, so each of its elements draws
// as a plain one named for it (`<rn-svg-path>`), which is enough to see that a part drew its mark.
import { createElement, type ReactNode } from "react";

const el = (name: string) => (props: { children?: ReactNode }) =>
  createElement(`rn-svg-${name}`, {}, props.children);

const Svg = el("svg");
export default Svg;
export const Circle = el("circle");
export const Line = el("line");
export const Path = el("path");
export const Polyline = el("polyline");
export const Rect = el("rect");
