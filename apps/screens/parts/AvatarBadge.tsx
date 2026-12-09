// The parts checks' drawing of AvatarBadge (stage 95): an avatar's parts take its size, so they are drawn in one.
import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
} from "@composable-os/ui/components/avatar";

type Size = "sm" | "default" | "lg";
const sizeOf = (values: Record<string, string>): Size =>
  values.size === "sm" || values.size === "lg" ? values.size : "default";

export default function AvatarBadgePreview({ values }: { values: Record<string, string>; texts: Record<string, string> }) {
  return (
    <Avatar size={sizeOf(values)} className="overflow-visible">
      <AvatarFallback>JL</AvatarFallback>
      <AvatarBadge />
    </Avatar>
  );
}
