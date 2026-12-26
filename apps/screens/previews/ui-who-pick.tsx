import { useState } from "react";
import { WhoPick, type WhoPicked } from "../../../blocks/ui-who-pick/who-pick.tsx";

export const width = 480;

export default function Preview() {
  const [picked, setPicked] = useState<WhoPicked>({
    whoCan: ["returning", "proof"],
    whoAway: "3",
    whoPostcodes: "",
    whoProofs: ["prk_student"],
    whoPlans: [],
  });
  return (
    <WhoPick
      value={picked}
      onChange={setPicked}
      proofs={[
        { value: "prk_student", label: "Student" },
        { value: "prk_senior", label: "Senior" },
      ]}
      plans={[{ value: "xrec_unlimited", label: "Unlimited" }]}
      proofsHref="/settings/proof"
    />
  );
}
