import { Thumbs } from "@composable-os/ui/components/thumbs";
import { PackageIcon } from "lucide-react";
import { definePart } from "../../src/define.ts";

const picture = (fill: string) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect width="40" height="40" fill="${fill}"/><circle cx="20" cy="17" r="8" fill="#fff" opacity=".7"/><rect x="10" y="27" width="20" height="6" rx="3" fill="#fff" opacity=".7"/></svg>`,
  )}`;

const TEE = { src: picture("#3f6ea3"), key: "tee" };
const SHAKER = { src: picture("#a35b3f"), key: "shaker" };
const BAND = { src: picture("#4f8a52"), key: "band" };
const CAP = { src: picture("#8a7a4f"), key: "cap" };

export default definePart({
  name: "Thumbs",
  source: "packages/ui/src/components/thumbs.tsx",
  category: "Day's work",
  scenarios: {
    "One picture": () => (
      <div className="p-4">
        <Thumbs images={[TEE]} fallback={<PackageIcon />} />
      </div>
    ),
    "Two, then +2": () => (
      <div className="grid gap-3 p-4">
        <Thumbs images={[TEE, SHAKER]} fallback={<PackageIcon />} />
        <Thumbs images={[TEE, SHAKER, BAND, CAP]} fallback={<PackageIcon />} />
      </div>
    ),
    "No picture": () => (
      <div className="grid gap-3 p-4">
        <Thumbs images={[]} fallback={<PackageIcon />} />
        <Thumbs images={[{ src: null, key: "a" }, TEE]} fallback={<PackageIcon />} />
      </div>
    ),
    "Named for a screen reader": () => (
      <div className="p-4">
        <Thumbs
          images={[TEE, SHAKER, BAND]}
          max={3}
          label="Club tee, shaker, resistance band"
          fallback={<PackageIcon />}
        />
      </div>
    ),
  },
});
