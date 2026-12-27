// A price for people with proof, asked for by a member: which card they have.
import type { WhoAsk, WhoHooks } from "@composable-os/client";

export const student: WhoAsk = {
  personId: "p_10",
  name: "Rachel Moore",
  self: true,
  title: "Unlimited",
  needs: "proof",
  proofs: [
    { id: "pk_student", name: "Student" },
    { id: "pk_senior", name: "Senior" },
  ],
};

export const whoHooks: WhoHooks = {
  useSendProof: () => ({ mutateAsync: async () => ({ id: "pp_1" }) }),
  useGivePostcode: () => ({ mutateAsync: async () => ({ postcode: "2261" }) }),
};
