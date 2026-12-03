import { useState } from "react";
import { TagInput } from "#/components/fields";
import { definePart } from "../../src/define.ts";

function Tags({ initial, placeholder }: { initial: string[]; placeholder?: string }) {
  const [tags, setTags] = useState(initial);
  return (
    <div className="max-w-md p-4">
      <TagInput value={tags} onChange={setTags} {...(placeholder ? { placeholder } : {})} />
    </div>
  );
}

const TWENTY = [
  "vip",
  "founding member",
  "kids",
  "seniors",
  "physio referral",
  "injury",
  "competition",
  "paused",
  "student",
  "staff",
  "corporate",
  "trial",
  "handstand club",
  "rings",
  "early bird",
  "evenings",
  "weekend",
  "family",
  "lapsed",
  "returning",
];

export default definePart({
  name: "TagInput",
  source: "apps/app/src/components/fields.tsx",
  category: "Fields and editing",
  scenarios: {
    "No tags": () => <Tags initial={[]} />,
    "No tags, its own hint": () => <Tags initial={[]} placeholder="Type a tag and press Enter" />,
    "Three tags": () => <Tags initial={["vip", "physio referral", "kids"]} />,
    "Twenty tags": () => <Tags initial={TWENTY} />,
    "A long tag": () => (
      <Tags
        initial={[
          "referred-by-fairy-meadow-physiotherapy-and-sports-injury-clinic-autumn-2026",
          "vip",
        ]}
      />
    ),
  },
});
