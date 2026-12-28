// lucide's icons for a test (vitest.config.ts): each draws `<rn-icon data-icon="<name>">`, so a
// test can see which icon a part drew. Only the icons the base layer's parts import are here.
import { createElement } from "react";

type IconProps = { size?: number; color?: string; strokeWidth?: number };

export const ArrowRight = (_: IconProps) =>
  createElement("rn-icon", { "data-icon": "arrow-right" });
export const Check = (_: IconProps) => createElement("rn-icon", { "data-icon": "check" });
export const ChevronRight = (_: IconProps) =>
  createElement("rn-icon", { "data-icon": "chevron-right" });
export const Repeat = (_: IconProps) => createElement("rn-icon", { "data-icon": "repeat" });
export const Delete = (_: IconProps) => createElement("rn-icon", { "data-icon": "delete" });
export const ChevronLeft = (_: IconProps) =>
  createElement("rn-icon", { "data-icon": "chevron-left" });
export const GripVertical = (_: IconProps) =>
  createElement("rn-icon", { "data-icon": "grip-vertical" });
export const Minus = (_: IconProps) => createElement("rn-icon", { "data-icon": "minus" });
export const Plus = (_: IconProps) => createElement("rn-icon", { "data-icon": "plus" });
export const Search = (_: IconProps) => createElement("rn-icon", { "data-icon": "search" });
export const X = (_: IconProps) => createElement("rn-icon", { "data-icon": "x" });
export const MapPin = (_: IconProps) => createElement("rn-icon", { "data-icon": "map-pin" });
export const CalendarDays = (_: IconProps) =>
  createElement("rn-icon", { "data-icon": "calendar-days" });
export const Truck = (_: IconProps) => createElement("rn-icon", { "data-icon": "truck" });
export const KeyRound = (_: IconProps) => createElement("rn-icon", { "data-icon": "key-round" });
export const UserRound = (_: IconProps) => createElement("rn-icon", { "data-icon": "user-round" });
export const Image = (_: IconProps) => createElement("rn-icon", { "data-icon": "image" });
export const Bookmark = (_: IconProps) => createElement("rn-icon", { "data-icon": "bookmark" });
export const Zap = (_: IconProps) => createElement("rn-icon", { "data-icon": "zap" });
export const Circle = (_: IconProps) => createElement("rn-icon", { "data-icon": "circle" });
export const CircleCheck = (_: IconProps) =>
  createElement("rn-icon", { "data-icon": "circle-check" });
export const Ellipsis = (_: IconProps) => createElement("rn-icon", { "data-icon": "ellipsis" });
export const Heart = (_: IconProps) => createElement("rn-icon", { "data-icon": "heart" });
export const MessageCircle = (_: IconProps) =>
  createElement("rn-icon", { "data-icon": "message-circle" });
export const SquarePen = (_: IconProps) => createElement("rn-icon", { "data-icon": "square-pen" });
export const Trophy = (_: IconProps) => createElement("rn-icon", { "data-icon": "trophy" });
export const Users = (_: IconProps) => createElement("rn-icon", { "data-icon": "users" });
export const Download = (_: IconProps) => createElement("rn-icon", { "data-icon": "download" });
export const FileText = (_: IconProps) => createElement("rn-icon", { "data-icon": "file-text" });
export const ImageOff = (_: IconProps) => createElement("rn-icon", { "data-icon": "image-off" });
export const User = (_: IconProps) => createElement("rn-icon", { "data-icon": "user" });
export const ArrowUp = (_: IconProps) => createElement("rn-icon", { "data-icon": "arrow-up" });
export const ImagePlus = (_: IconProps) => createElement("rn-icon", { "data-icon": "image-plus" });
export const ExternalLink = (_: IconProps) =>
  createElement("rn-icon", { "data-icon": "external-link" });
export const Flag = (_: IconProps) => createElement("rn-icon", { "data-icon": "flag" });
export const Ban = (_: IconProps) => createElement("rn-icon", { "data-icon": "ban" });
export const LogOut = (_: IconProps) => createElement("rn-icon", { "data-icon": "log-out" });
export const Reply = (_: IconProps) => createElement("rn-icon", { "data-icon": "reply" });
export const Trash2 = (_: IconProps) => createElement("rn-icon", { "data-icon": "trash-2" });
