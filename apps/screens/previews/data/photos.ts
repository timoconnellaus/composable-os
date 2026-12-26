// Dummy data: members' photos as the host answers them, each a picture drawn here.
import {
  createPhotosHooks,
  createPhotoUpload,
  type OpenPhoto,
  PHOTOS_HOOKS_CALL,
  type PhotosOperations,
} from "@composable-os/client";
import type { FeedPhotos } from "../../../../packs/community/blocks/community-native-feed/photos.tsx";
import { at, fakeClient, react } from "../../src/fake.ts";
import { pictureUrl } from "./content.ts";

/** Each photo's picture and shape: a face is square, and one of a post keeps its own. */
const SHOWN: Record<string, [picture: string, width: number, height: number]> = {
  mfl_track: ["med_market", 1600, 1200],
  mfl_tom: ["med_loaves", 800, 800],
  mfl_mei: ["med_rye", 800, 800],
  mfl_priya: ["med_hours", 800, 800],
};
const photo = (id: string): OpenPhoto => {
  const [picture, width, height] = SHOWN[id] ?? ["med_starter", 1600, 1200];
  const url = pictureUrl(picture, width);
  return { id, type: "image/jpeg", width, height, url, smallUrl: url, until: at("09:35") };
};
const client = fakeClient<PhotosOperations>(
  { ...PHOTOS_HOOKS_CALL, send: ["photo.checkUpload"] },
  {
    "photo.checkUpload": { ok: true },
    "photo.open": ({ ids }) => ({ items: ids.map(photo) }),
    "photo.profile.get": { items: [{ ...photo("mfl_priya"), person: "per_priya" }] },
  },
);
const nothing = async () => null;

/** What an app gives its photo parts. The pictures' addresses are whole, so no host is before them. */
export const photos = {
  hooks: createPhotosHooks(react, client, { baseUrl: "" }),
  device: { take: nothing, choose: nothing },
  upload: createPhotoUpload(client, { baseUrl: "" }),
} satisfies FeedPhotos;
