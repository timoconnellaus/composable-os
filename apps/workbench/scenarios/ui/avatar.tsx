import {
  Avatar,
  AvatarBadge,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarImage,
} from "@composable-os/ui/components/avatar";
import { definePart } from "../../src/define.ts";

// A picture drawn here, so the scenario needs no network.
const PICTURE = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="#7c9cbf"/><circle cx="20" cy="16" r="7" fill="#e8d3c0"/><rect x="8" y="26" width="24" height="16" rx="8" fill="#2f4858"/></svg>',
)}`;

const SIZES = ["sm", "default", "lg"] as const;

export default definePart({
  name: "Avatar",
  source: "packages/ui/src/components/avatar.tsx",
  category: "Layout and data",
  scenarios: {
    Image: () => (
      <div className="flex items-center gap-3 p-4">
        {SIZES.map((size) => (
          <Avatar key={size} size={size}>
            <AvatarImage src={PICTURE} alt="Sam Lee" />
            <AvatarFallback>SL</AvatarFallback>
          </Avatar>
        ))}
      </div>
    ),
    Initials: () => (
      <div className="flex items-center gap-3 p-4">
        {SIZES.map((size) => (
          <Avatar key={size} size={size}>
            <AvatarFallback>JP</AvatarFallback>
          </Avatar>
        ))}
      </div>
    ),
    "Broken image": {
      note: "the image fails to load, so the initials show",
      render: () => (
        <div className="flex items-center gap-3 p-4">
          <Avatar>
            <AvatarImage src="/no-such-picture.png" alt="Priya Natarajan" />
            <AvatarFallback>PN</AvatarFallback>
          </Avatar>
        </div>
      ),
    },
    "With a badge": () => (
      <div className="flex items-center gap-3 p-4">
        {SIZES.map((size) => (
          <Avatar key={size} size={size}>
            <AvatarFallback>CK</AvatarFallback>
            <AvatarBadge />
          </Avatar>
        ))}
      </div>
    ),
    "Group with a count": () => (
      <div className="p-4">
        <AvatarGroup>
          <Avatar>
            <AvatarImage src={PICTURE} alt="Sam Lee" />
            <AvatarFallback>SL</AvatarFallback>
          </Avatar>
          <Avatar>
            <AvatarFallback>JP</AvatarFallback>
          </Avatar>
          <Avatar>
            <AvatarFallback>PN</AvatarFallback>
          </Avatar>
          <AvatarGroupCount>+12</AvatarGroupCount>
        </AvatarGroup>
      </div>
    ),
    "Beside a long name": {
      note: "the avatar, initials and name that seven screens build by hand",
      render: () => (
        <div className="flex w-56 items-center gap-2 p-4 text-sm">
          <Avatar>
            <AvatarFallback>AM</AvatarFallback>
          </Avatar>
          <span className="truncate">Alexandra Montgomery-Whitfield</span>
        </div>
      ),
    },
  },
});
