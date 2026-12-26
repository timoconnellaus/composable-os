import { useBring } from "@composable-os/pack-bookings/client";
import { useState } from "react";
import { ClassGear } from "../../../packs/bookings/blocks/bookings-one-to-one-parts/class-gear.tsx";
import {
  Facts,
  Rows,
  Tiles,
} from "../../../packs/bookings/blocks/bookings-one-to-one-parts/parts.tsx";
import { WhatToBring } from "../../../packs/bookings/blocks/bookings-one-to-one-parts/what-to-bring.tsx";
import { hiitRoster } from "./data/bookings.ts";
import { bringHooks } from "./data/bring.ts";

export const width = 480;

const bookings = bringHooks();

export default function Preview() {
  const bring = useBring({ useState }, bookings, { classId: "cls_reformer" });
  return (
    <div className="grid gap-5">
      <Tiles
        label="How long?"
        choices={[
          { key: "30", label: "30 min", line: "$50" },
          { key: "60", label: "60 min", line: "$85" },
        ]}
        chosen="60"
        onChoose={() => {}}
      />
      <Rows
        label="Coach"
        choices={[
          { key: "anyone", label: "Anyone free" },
          { key: "rosa", label: "Rosa Delgado", line: "$10 more" },
        ]}
        chosen="anyone"
        onChoose={() => {}}
      />
      <Facts
        facts={[
          { label: "When", value: "Thu 4 Feb, 6:30 am–7:30 am" },
          { label: "Coach", value: "Rosa Delgado" },
        ]}
      />
      <WhatToBring bring={bring} />
      <ClassGear list={hiitRoster} />
    </div>
  );
}
