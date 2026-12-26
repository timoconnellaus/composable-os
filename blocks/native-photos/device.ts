// The phone's camera, photos and files, and saving a photo to it, with Expo's own modules: what an
// app passes to AddPhoto (`device`) and PhotoViewer (`onSave`). An app without Expo passes its own.
//
// Name the reasons the phone shows when it asks, in app.config.ts's plugins:
//   ["expo-image-picker", { cameraPermission: "To take a photo you want to add.",
//     photosPermission: "To choose a photo you want to add.", microphonePermission: false }],
//   ["expo-media-library", { savePhotosPermission: "To save a photo to your phone." }]
import type { ShownPhoto } from "@composable-os/client";
import { getDocumentAsync } from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import {
  type ImagePickerResult,
  launchCameraAsync,
  launchImageLibraryAsync,
  requestCameraPermissionsAsync,
} from "expo-image-picker";
import { Asset, requestPermissionsAsync } from "expo-media-library";
import type { PhotoDevice, PickedFile } from "./add-photo.tsx";

function picked(result: ImagePickerResult): PickedFile | null {
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  return {
    uri: asset.uri,
    name: asset.fileName ?? "photo.jpg",
    type: asset.mimeType ?? "image/jpeg",
    bytes: asset.fileSize,
  };
}

/** The phone's own square crop, for a face. */
const crop = (square: boolean) =>
  square ? { allowsEditing: true, aspect: [1, 1] as [number, number] } : {};

export const photoDevice: PhotoDevice = {
  async take({ square }) {
    const allowed = await requestCameraPermissionsAsync();
    if (!allowed.granted) throw new Error("The camera is not allowed");
    return picked(
      await launchCameraAsync({ mediaTypes: ["images"], quality: 0.9, ...crop(square) }),
    );
  },
  // The phone's own picker, which gives only what the person chose: no permission is asked for.
  async choose({ square }) {
    return picked(await launchImageLibraryAsync({ mediaTypes: ["images"], ...crop(square) }));
  },
  async chooseFile() {
    const result = await getDocumentAsync({
      type: ["image/jpeg", "image/png", "image/heic", "image/webp", "application/pdf"],
    });
    const asset = result.canceled ? undefined : result.assets[0];
    return asset
      ? { uri: asset.uri, name: asset.name, type: asset.mimeType, bytes: asset.size }
      : null;
  },
  // The pickers copy what was chosen into the app's own cache: a private file is not left there.
  forget(file) {
    try {
      const copy = new File(file.uri);
      if (copy.uri.startsWith(Paths.cache.uri) && copy.exists) copy.delete();
    } catch {
      // The phone empties its cache itself.
    }
  },
};

/** Saves a photo to the phone's photos; false when the person does not allow it. */
export async function savePhoto(photo: ShownPhoto): Promise<boolean> {
  const allowed = await requestPermissionsAsync(true);
  if (!allowed.granted) return false;
  // The large picture, asked for with the session's headers; the app's copy goes afterwards.
  const file = await File.downloadFileAsync(
    photo.large.uri,
    new File(Paths.cache, `photo-${Date.now()}.jpg`),
    photo.large.headers ? { headers: photo.large.headers } : {},
  );
  try {
    await Asset.create(file.uri);
  } finally {
    file.delete();
  }
  return true;
}
