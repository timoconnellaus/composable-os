import {
  createPhotosHooks,
  createPhotoUpload,
  type OpenPhoto,
  PHOTOS_HOOKS_CALL,
  type PhotosOperations,
} from "@composable-os/client";
import { View } from "react-native";
import { Text } from "../../../blocks/native-base/text.tsx";
import { AddPhoto, type PhotoDevice } from "../../../blocks/native-photos/add-photo.tsx";
import { MemberPhoto } from "../../../blocks/native-photos/member-photo.tsx";
import { ProfilePhoto } from "../../../blocks/native-photos/profile-photo.tsx";
import picture from "../../../packs/bookings/blocks/bookings-native-parts/assets/bee9d0edb11b05b0.png";
import { at, fakeClient, react } from "../src/fake.ts";

const photo = (id: string): OpenPhoto => ({
  id,
  type: "image/jpeg",
  width: 1600,
  height: 1200,
  url: picture,
  smallUrl: picture,
  until: at("09:35"),
});
const client = fakeClient<PhotosOperations>(
  { ...PHOTOS_HOOKS_CALL, send: ["photo.checkUpload"] },
  {
    "photo.checkUpload": { ok: true },
    "photo.open": ({ ids }) => ({ items: ids.map(photo) }),
    "photo.profile.get": { items: [{ ...photo("mfl_face"), person: "per_priya" }] },
  },
);
// The picture is the preview's own, so its address needs no host before it.
const hooks = createPhotosHooks(react, client, { baseUrl: "" });
const upload = createPhotoUpload(client, { baseUrl: "" });
const nothing = async () => null;
const device: PhotoDevice = { take: nothing, choose: nothing, chooseFile: nothing };

/** The parts a screen puts together: a photo in a post, adding one, a private file, a face. */
export default function Preview() {
  const { data } = hooks.usePhotos(["mfl_post"]);
  return (
    <View style={{ gap: 24, padding: 16 }}>
      <View style={{ aspectRatio: 4 / 3 }}>
        <MemberPhoto
          photo={data?.get("mfl_post")}
          label="Photo by Priya Nair"
          large
          onPress={() => {}}
        />
      </View>
      <AddPhoto use="shared" device={device} upload={upload} onAdded={() => {}} />
      <View style={{ gap: 8 }}>
        <Text weight="semibold">Physio letter</Text>
        <AddPhoto use="private" device={device} upload={upload} onAdded={() => {}} />
      </View>
      <View style={{ gap: 8 }}>
        <Text weight="semibold">Your photo</Text>
        <ProfilePhoto hooks={hooks} device={device} upload={upload} />
      </View>
    </View>
  );
}
