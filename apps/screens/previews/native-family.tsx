import { signingHooksOf } from "@composable-os/client";
import { SignStep } from "../../../blocks/native-family/sign-step.tsx";
import { accountHooks } from "./data/account.ts";

const hooks = signingHooksOf(accountHooks("device"));

/** A parent signs for a child, from the child's page or a class the child can't join yet. */
export default function Preview() {
  if (!hooks) throw new Error("the account's hooks have no signing");
  return (
    <SignStep
      asked={{ personId: "per_maya", self: false, name: "Maya", state: "needed", by: null }}
      hooks={hooks}
      back="Maya"
      onBack={() => {}}
      onSigned={() => {}}
    />
  );
}
