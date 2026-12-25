import { useState } from "react";
import { AgesPick, type PickedAges } from "../../../blocks/ui-ages-pick/ages-pick.tsx";

export const width = 520;

function Ages({ first }: { first: PickedAges }) {
  const [ages, setAges] = useState<PickedAges>(first);
  return <AgesPick value={ages} onChange={setAges} />;
}

/** For everyone; an end; and over; and the youngest, in months. */
export default function Preview() {
  return (
    <div className="grid gap-4">
      <Ages first={null} />
      <Ages first={{ from: 6, to: 12, in: "years" }} />
      <Ages first={{ from: 16, to: null, in: "years" }} />
      <Ages first={{ from: 6, to: 24, in: "months" }} />
    </div>
  );
}
