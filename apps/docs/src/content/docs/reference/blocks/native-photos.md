---
title: "native-photos"
description: "Adding one photo or private file (stage 150; the mock-ups .kim/mockups/gym/members-photos/community/member-app.html#newpost and running/index.html#health-3): \"Add a photo\" for a post or a profile picture, \"Take a photo of it\" and \"Choose a file\" for a private one."
editUrl: false
---

Adding one photo or private file (stage 150; the mock-ups .kim/mockups/gym/members-photos/community/member-app.html#newpost and running/index.html#health-3): "Add a photo" for a post or a profile picture, "Take a photo of it" and "Choose a file" for a private one. It is sent as soon as it is picked, with a mark of how far it has got; with no signal it stays here to try again. What the screen gets is the file's id (`onAdded`), for the record it then saves. The camera, the phone's photos and its files are the app's (`device`), and so is sending (`upload`, the typed client's createPhotoUpload): no device package is needed here. Nothing is kept on the phone, and leaving the screen stops one on its way (the host keeps none of it).

<img class="cos-screen cos-screen-native" src="/screens/native-photos.png" alt="native-photos, drawn with dummy data" width="390" height="844" loading="lazy" decoding="async" />

Drawn with dummy data.

|  |  |
| --- | --- |
| Skin | native |
| Pack | the base layer |
| Add it | `cos add native-photos` |
| Files | `add-photo.tsx`, `device.ts`, `member-photo.tsx`, `open-file.ts`, `photo-viewer.tsx`, `profile-photo.tsx`, `LICENSE` |
| Depends on | [native-base](/reference/blocks/native-base/) |
| Packages | `@composable-os/client`, `expo-document-picker`, `expo-file-system`, `expo-image-picker`, `expo-media-library`, `expo-sharing`, `lucide-react-native` |

## Operations it calls

Through its hooks; the host decides what each caller may do.

- [`photo.checkUpload`](/reference/operations/photo/#photocheckupload)
- [`photo.open`](/reference/operations/photo/#photoopen)
- [`photo.delete`](/reference/operations/photo/#photodelete)
- [`photo.takeDown`](/reference/operations/photo/#phototakedown)
- [`photo.profile.get`](/reference/operations/photo/#photoprofileget)
- [`photo.profile.remove`](/reference/operations/photo/#photoprofileremove)

Source: [blocks/native-photos](https://github.com/timoconnellaus/composable-os/tree/main/blocks/native-photos).
