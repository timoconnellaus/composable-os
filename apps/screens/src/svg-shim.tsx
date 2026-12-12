// react-native-svg for the previews and the parts checks: the same elements as the browser's own
// SVG, which take the same props (vite.config.ts joins it in, as it does lucide's icons).
import { createElement, type ReactNode, type SVGProps } from "react";

type Props = SVGProps<SVGElement> & { children?: ReactNode };
const el = (name: string) => (props: Props) => createElement(name, props);

const Svg = el("svg");
export default Svg;
export { Svg };
export const Circle = el("circle");
export const G = el("g");
export const Line = el("line");
export const Path = el("path");
export const Polyline = el("polyline");
export const Rect = el("rect");
