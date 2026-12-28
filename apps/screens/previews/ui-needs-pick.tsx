import { formatDay, todayIn } from "@composable-os/client";
import { useState } from "react";
import {
  type NeedsList,
  NeedsPick,
  type PickedNeeds,
} from "../../../blocks/ui-needs-pick/needs-pick.tsx";

export const width = 560;

const LISTS: NeedsList[] = [
  {
    of: "levels.level",
    label: "Level",
    id: "belts",
    title: "Belts",
    ordered: true,
    items: ["White", "Yellow", "Orange", "Green"].map((b) => ({ id: b, title: `${b} belt` })),
  },
  {
    of: "levels.skill",
    label: "Skill",
    id: "skills",
    title: "Skills",
    ordered: false,
    items: [
      { id: "induction", title: "Induction" },
      { id: "intro", title: "Reformer Intro" },
    ],
  },
];
const level = (id: string, upTo?: string) => ({
  of: "levels.level",
  id,
  ...(upTo ? { upTo } : {}),
});
const skill = (id: string) => ({ of: "levels.skill", id });

function Needs({ first }: { first: PickedNeeds }) {
  const [needs, setNeeds] = useState<PickedNeeds>(first);
  return (
    <NeedsPick
      days={{ today: todayIn(), words: (day) => formatDay(day) }}
      lists={LISTS}
      value={needs}
      onChange={setNeeds}
    />
  );
}

/** Nothing; a level or higher; a range; and one of two skills, for people under an age. */
export default function Preview() {
  return (
    <div className="grid gap-6">
      <Needs first={null} />
      <Needs first={{ match: "all", under: null, items: [level("Green")] }} />
      <Needs first={{ match: "all", under: null, items: [level("White", "Orange")] }} />
      <Needs first={{ match: "any", under: 17, items: [skill("induction"), skill("intro")] }} />
    </div>
  );
}
