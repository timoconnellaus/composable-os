import { useState } from "react";
import {
  LocationPick,
  PersonPick,
  SaidNote,
} from "../../../packs/shop/blocks/shop-parts/parts.tsx";
import { shopHooks } from "./data/shop-staff.ts";

const shop = shopHooks();
const PLACES = [
  { id: "loc_1", name: "Kestrel Lane" },
  { id: "loc_2", name: "Harbour Road" },
];

export const width = 480;

export default function Preview() {
  const [place, setPlace] = useState<string | null>("loc_1");
  const [person, setPerson] = useState<{ id: string; name: string } | null>({
    id: "per_priya",
    name: "Priya Nair",
  });
  return (
    <div className="grid gap-4 p-4">
      <LocationPick places={PLACES} value={place} onPick={setPlace} />
      <SaidNote
        said={{ words: "Locker 12 is free. Check that it is empty.", undo: async () => {} }}
      />
      <PersonPick shop={shop} label="Who is buying" person={person} onPick={setPerson} />
    </div>
  );
}
