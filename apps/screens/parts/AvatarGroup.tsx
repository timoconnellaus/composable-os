// The parts checks' drawing of AvatarGroup (stage 95): an avatar's parts take its size, so they are drawn in one.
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

export default function AvatarGroupPreview({ values }: { values: Record<string, string>; texts: Record<string, string> }) {
  const size = sizeOf(values);
  return (
    <AvatarGroup>
      {["JL", "PN", "SO"].map((initials) => (
        <Avatar key={initials} size={size}>
          <AvatarFallback>{initials}</AvatarFallback>
        </Avatar>
      ))}
      <AvatarGroupCount>+3</AvatarGroupCount>
    </AvatarGroup>
  );
}
