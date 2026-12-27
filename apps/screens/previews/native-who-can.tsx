import { createPhotoUpload, PHOTOS_HOOKS_CALL, type PhotosOperations } from "@composable-os/client";
import { Screen } from "../../../blocks/native-base/screen.tsx";
import type { PhotoDevice } from "../../../blocks/native-photos/add-photo.tsx";
import { WhoCanStep } from "../../../blocks/native-who-can/who-can-step.tsx";
import { fakeClient } from "../src/fake.ts";
import { student, whoHooks } from "./data/who-can.ts";

const client = fakeClient<PhotosOperations>(
  { ...PHOTOS_HOOKS_CALL, send: ["photo.checkUpload"] },
  { "photo.checkUpload": { ok: true } },
);
const nothing = async () => null;
const device: PhotoDevice = { take: nothing, choose: nothing, chooseFile: nothing };
const photos = { device, upload: createPhotoUpload(client, { baseUrl: "" }) };

export default function Preview() {
  return (
    <Screen>
      <WhoCanStep
        asked={student}
        hooks={whoHooks}
        photos={photos}
        back="Unlimited"
        onBack={() => {}}
        onGiven={() => {}}
      />
    </Screen>
  );
}
