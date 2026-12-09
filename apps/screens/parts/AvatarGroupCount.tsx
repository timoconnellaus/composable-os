// The parts checks' drawing of AvatarGroupCount (stage 95): an avatar's parts take its size, so they are drawn in one.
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

export default function AvatarGroupCountPreview({ values, texts }: { values: Record<string, string>; texts: Record<string, string> }) {
  return (
    <AvatarGroup>
      <Avatar size={sizeOf(values)}>
        <AvatarFallback>JL</AvatarFallback>
      </Avatar>
      <AvatarGroupCount>{texts.count ?? "+3"}</AvatarGroupCount>
    </AvatarGroup>
  );
}
