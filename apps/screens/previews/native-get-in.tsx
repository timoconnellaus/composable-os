import { createDoorHooks, DOOR_HOOKS_CALL, type DoorOperations } from "@composable-os/client";
import { GetInScreen } from "../../../blocks/native-get-in/get-in-screen.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { doorCode, getInNow, ownDoorCode } from "./data/getting-in.ts";

const door = createDoorHooks(
  react,
  fakeClient<DoorOperations>(DOOR_HOOKS_CALL, {
    "me.getIn": getInNow,
    "me.getIn.code": doorCode,
    "me.door.open": { result: "open", reason: null },
    "me.door.code": ownDoorCode,
  }),
);

export default function Preview() {
  return <GetInScreen door={door} back="Home" onBack={() => {}} />;
}
