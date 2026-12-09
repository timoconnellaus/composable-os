// The parts checks' drawing of Avatar (stage 95): an avatar's parts take its size, so they are drawn in one.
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

export default function AvatarPreview({ values }: { values: Record<string, string>; texts: Record<string, string> }) {
  return (
    <Avatar size={sizeOf(values)}>
      <AvatarFallback>JL</AvatarFallback>
      {values.badge === "true" ? <AvatarBadge /> : null}
    </Avatar>
  );
}
