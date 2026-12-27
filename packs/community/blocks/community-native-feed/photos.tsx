// The photos on Home (stage 156): the ids a few posts next to each other hold are asked for in one
// call, as each card draws its own from that answer, and a post's photos are drawn at their own
// shape, the first across the card and any more in a row under it. Whose photo may be opened is
// the host's answer (ADR 2102): one it does not give is not drawn.
import type { PhotosHooks, PhotoUpload, ShownPhoto } from "@composable-os/client";
import type { Post } from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { createContext, useContext } from "react";
import { StyleSheet, View } from "react-native";
import { theme } from "../native-base/theme.ts";
import type { PhotoDevice } from "../native-photos/add-photo.tsx";
import { MemberPhoto } from "../native-photos/member-photo.tsx";

/** What the app gives so posts have photos: the hooks, the phone's camera, and sending one. */
export interface FeedPhotos {
  hooks: Pick<
    PhotosHooks,
    "usePhotos" | "useProfilePhotos" | "useDeletePhoto" | "useTakePhotoDown"
  >;
  device: PhotoDevice;
  upload: PhotoUpload;
  /** Saves one to the phone (native-photos' device.ts: `savePhoto`). */
  onSave?: ((photo: ShownPhoto) => Promise<boolean>) | undefined;
}

type Shown = { data?: ReadonlyMap<string, ShownPhoto> | undefined; refetch?: () => unknown };

/** For an app that gives no photos: there are none. */
export const NO_PHOTOS: FeedPhotos["hooks"] = {
  usePhotos: () => ({ data: undefined, isPending: false, error: null }),
  useProfilePhotos: () => ({ data: undefined, isPending: false, error: null }),
  useDeletePhoto: () => ({
    data: undefined,
    isPending: false,
    error: null,
    mutate: () => {},
    mutateAsync: async (input) => input,
  }),
  useTakePhotoDown: () => ({
    data: undefined,
    isPending: false,
    error: null,
    mutate: () => {},
    mutateAsync: async ({ id }) => ({ id, hidden: false }),
  }),
};

/** The feed's photo hooks, for the cards inside it. */
export const FeedPhotosContext = createContext<FeedPhotos["hooks"]>(NO_PHOTOS);

/** The photos with these ids, as the host gives them. The same list is one call, however many ask. */
export function useShownPhotos(ids: readonly string[]): Shown {
  return useContext(FeedPhotosContext).usePhotos(ids);
}

/** Posts asked for together: four photos and a face each is the most one call takes. */
const TOGETHER = 10;

/** The photos to ask for with each post, by its id: its neighbours' too. */
export function photoIds(posts: readonly Post[]): Map<string, readonly string[]> {
  const byPost = new Map<string, readonly string[]>();
  for (let i = 0; i < posts.length; i += TOGETHER) {
    const some = posts.slice(i, i + TOGETHER);
    const ids = [
      ...new Set(some.flatMap(({ picture, photos }) => [...(picture ? [picture] : []), ...photos])),
    ];
    for (const post of some) byPost.set(post.id, ids);
  }
  return byPost;
}

/** The tallest a photo is drawn, and the widest: past either its edges are cut. */
const TALLEST = 4 / 5;
const WIDEST = 1.91;
const USUAL = 4 / 3;

export const shapeOf = (photo: Pick<ShownPhoto, "width" | "height"> | undefined): number =>
  photo?.width && photo.height
    ? Math.min(WIDEST, Math.max(TALLEST, photo.width / photo.height))
    : USUAL;

/** A post's photos. Pressing one opens it full screen. */
export function PostPhotos({
  ids,
  by,
  shown,
  onOpen,
}: {
  ids: readonly string[];
  by: string;
  shown: Shown;
  onOpen: (id: string) => void;
}) {
  const label = (at: number) =>
    ids.length > 1
      ? t("community.app.photoOf", { name: by, at: at + 1, count: ids.length })
      : t("community.app.photoBy", { name: by });
  const draw = (id: string, at: number) => (
    <MemberPhoto
      photo={shown.data?.get(id)}
      label={label(at)}
      large={at === 0}
      square
      onPress={() => onOpen(id)}
      onLapsed={() => shown.refetch?.()}
    />
  );
  const [first, ...rest] = ids;
  if (!first) return null;
  return (
    <View style={styles.photos}>
      <View style={{ aspectRatio: shapeOf(shown.data?.get(first)) }}>{draw(first, 0)}</View>
      {rest.length ? (
        <View style={styles.rest}>
          {rest.map((id, i) => (
            <View key={id} style={styles.small}>
              {draw(id, i + 1)}
            </View>
          ))}
          {/* Two photos leave the second as small as it is among four. */}
          {rest.length < 2 ? <View style={styles.small} /> : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  photos: { gap: theme.space.xs, paddingTop: 12 },
  rest: { flexDirection: "row", gap: theme.space.xs },
  small: { flex: 1, aspectRatio: 1 },
});
