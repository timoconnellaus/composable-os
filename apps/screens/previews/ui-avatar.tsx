import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
} from "../../../blocks/ui-avatar/avatar.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="flex flex-wrap items-center gap-6">
      <Avatar>
        <AvatarFallback>SO</AvatarFallback>
      </Avatar>
      <Avatar size="lg">
        <AvatarFallback>DN</AvatarFallback>
        <AvatarBadge />
      </Avatar>
      <AvatarGroup>
        <Avatar>
          <AvatarFallback>KM</AvatarFallback>
        </Avatar>
        <Avatar>
          <AvatarFallback>TW</AvatarFallback>
        </Avatar>
        <AvatarGroupCount>+3</AvatarGroupCount>
      </AvatarGroup>
    </div>
  );
}
