// A photo full screen, with next and back (stage 150; the mock-up
// .kim/mockups/gym/members-photos/community/member-app.html, a photo pressed on Home). Closed by
// its button or Android's back. Download saves it to the phone's photos where the app can
// (`onSave`), and "I'm in this photo, take it down" hides it from everyone at once.
import type { PhotosHooks, ShownPhoto } from "@composable-os/client";
import { ChevronLeft, ChevronRight, Download, X } from "lucide-react-native";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Image, Modal, Pressable, StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import type { LucideIcon } from "../native-base/icon.tsx";
import { useOpening } from "../native-base/motion.ts";
import { Scrim, SheetPanel } from "../native-base/sheet.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

/** One photo in the viewer: its id, who added it and what they wrote with it. */
export interface ViewedPhoto {
  id: string;
  by: string;
  words?: string | undefined;
  /** What the screen puts under the words: a post's likes. */
  below?: ReactNode;
}

export function PhotoViewer({
  photos,
  open,
  onOpen,
  onClose,
  hooks,
  onSave,
  onTakenDown,
  inset = { top: 0, bottom: 0 },
}: {
  /** The list's photos, in its order. */
  photos: readonly ViewedPhoto[];
  /** Which one is open; null for none. */
  open: string | null;
  /** Next and back ask for another. */
  onOpen: (id: string) => void;
  onClose: () => void;
  hooks: Pick<PhotosHooks, "usePhotos"> & Partial<Pick<PhotosHooks, "useTakePhotoDown">>;
  /** Saves it to the phone's photos; false when the person does not allow it. */
  onSave?: ((photo: ShownPhoto) => Promise<boolean>) | undefined;
  /** It was taken down: the list drops it. */
  onTakenDown?: ((id: string) => void) | undefined;
  /** The phone's own bars. */
  inset?: { top: number; bottom: number };
}) {
  const opening = useOpening("fade");
  return (
    <Modal visible={open !== null} animationType={opening} onRequestClose={onClose}>
      {open !== null ? (
        <Viewing
          // A photo's own state (its words, its question) starts again with each.
          key={open}
          photos={photos}
          open={open}
          onOpen={onOpen}
          onClose={onClose}
          hooks={hooks}
          onSave={onSave}
          onTakenDown={onTakenDown}
          inset={inset}
        />
      ) : null}
    </Modal>
  );
}

function Viewing({
  photos,
  open,
  onOpen,
  onClose,
  hooks,
  onSave,
  onTakenDown,
  inset,
}: {
  photos: readonly ViewedPhoto[];
  open: string;
  onOpen: (id: string) => void;
  onClose: () => void;
  hooks: Pick<PhotosHooks, "usePhotos"> & Partial<Pick<PhotosHooks, "useTakePhotoDown">>;
  onSave?: ((photo: ShownPhoto) => Promise<boolean>) | undefined;
  onTakenDown?: ((id: string) => void) | undefined;
  inset: { top: number; bottom: number };
}) {
  const at = photos.findIndex((photo) => photo.id === open);
  const one = photos[at];
  const [before, after] = [photos[at - 1], photos[at + 1]];
  const shown = hooks.usePhotos([open]);
  const photo = shown.data?.get(open);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const uri = photo?.large.uri;
  const asked = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new address is a new try.
  useEffect(() => setFailed(false), [uri]);
  const lost = () => {
    setFailed(true);
    // Its address may have lapsed while the phone was put down: asked for once more.
    if (!asked.current) {
      asked.current = true;
      shown.refetch?.();
    }
  };
  const save = async () => {
    if (!photo || !onSave || saving) return;
    setSaving(true);
    setSaid(null);
    try {
      setSaid(
        (await onSave(photo))
          ? "Photo saved"
          : "Allow access to your photos in your phone's settings, then try again.",
      );
    } catch {
      setSaid("The photo wasn't saved. Check your signal and try again.");
    }
    setSaving(false);
  };
  const gone = (!shown.isPending && !photo) || (failed && asked.current);
  return (
    <View style={[styles.whole, { paddingTop: inset.top, paddingBottom: inset.bottom }]}>
      <View style={styles.bar}>
        <Mark icon={X} label="Close" onPress={onClose} />
        {onSave && photo ? (
          <Mark icon={Download} label="Download" onPress={() => void save()} />
        ) : null}
      </View>
      <View style={styles.middle}>
        {photo && !failed ? (
          <Image
            source={{ ...photo.large, cache: "reload" }}
            resizeMode="contain"
            accessible
            accessibilityRole="image"
            accessibilityLabel={one ? `Photo by ${one.by}` : "Photo"}
            onError={lost}
            style={styles.picture}
          />
        ) : gone ? (
          <Text accessibilityRole="alert" style={styles.words}>
            {shown.error || failed
              ? "The photo didn't load. Check your signal and try again."
              : "This photo isn't here any more."}
          </Text>
        ) : (
          <ActivityIndicator color={theme.color.onImage} accessibilityLabel="Loading the photo" />
        )}
        {before ? (
          <View style={[styles.side, styles.left]}>
            <Mark icon={ChevronLeft} label="Previous photo" onPress={() => onOpen(before.id)} />
          </View>
        ) : null}
        {after ? (
          <View style={[styles.side, styles.right]}>
            <Mark icon={ChevronRight} label="Next photo" onPress={() => onOpen(after.id)} />
          </View>
        ) : null}
      </View>
      <View style={styles.caption}>
        {one ? <Text style={styles.by}>{one.by}</Text> : null}
        {one?.words ? <Text style={styles.words}>{one.words}</Text> : null}
        {one?.below}
        {said ? (
          <Text accessibilityRole="alert" style={styles.words}>
            {said}
          </Text>
        ) : null}
        {hooks.useTakePhotoDown && photo ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setAsking(true)}
            style={styles.takeDown}
          >
            <Text style={styles.takeDownWords}>I'm in this photo, take it down</Text>
          </Pressable>
        ) : null}
      </View>
      {asking && hooks.useTakePhotoDown ? (
        <TakeDown
          useTakePhotoDown={hooks.useTakePhotoDown}
          id={open}
          onCancel={() => setAsking(false)}
          onDone={(hidden) => {
            setAsking(false);
            if (hidden) {
              onTakenDown?.(open);
              onClose();
            } else {
              setSaid(
                "Staff have checked this photo before, so it stays up until they look again.",
              );
            }
          }}
        />
      ) : null}
    </View>
  );
}

/** The question before a photo is hidden from everyone: only staff can put it back. */
function TakeDown({
  useTakePhotoDown,
  id,
  onCancel,
  onDone,
}: {
  useTakePhotoDown: PhotosHooks["useTakePhotoDown"];
  id: string;
  onCancel: () => void;
  onDone: (hidden: boolean) => void;
}) {
  const takeDown = useTakePhotoDown();
  const [failed, setFailed] = useState(false);
  return (
    // Over the photo, in its own Modal: Android draws one Modal over another late.
    <View style={styles.over}>
      <Scrim onPress={onCancel} />
      <SheetPanel title="Take this photo down?">
        <Text>Nobody will see it any more. Staff will check it.</Text>
        {failed ? (
          <Text tone="danger" accessibilityRole="alert">
            That didn't work. Check your signal and try again.
          </Text>
        ) : null}
        <Button
          label="Take it down"
          busy={takeDown.isPending}
          onPress={() => {
            setFailed(false);
            takeDown.mutateAsync({ id }).then(
              (answer) => onDone(answer.hidden),
              () => setFailed(true),
            );
          }}
        />
        <Button label="Cancel" quiet onPress={onCancel} />
      </SheetPanel>
    </View>
  );
}

/** A press over the photo: an icon on a dark round, so it reads on any picture. */
function Mark({
  icon: Glyph,
  label,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.mark}
    >
      <Glyph size={24} strokeWidth={2} color={theme.color.onImage} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  whole: { flex: 1, backgroundColor: theme.color.black },
  bar: {
    flexDirection: "row",
    justifyContent: "space-between",
    padding: theme.space.sm,
  },
  middle: { flex: 1, alignItems: "center", justifyContent: "center" },
  picture: { width: "100%", height: "100%" },
  side: { position: "absolute", top: "50%", marginTop: -theme.target / 2 },
  left: { left: theme.space.sm },
  right: { right: theme.space.sm },
  mark: {
    width: theme.target,
    height: theme.target,
    borderRadius: theme.target / 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.color.black,
  },
  caption: { padding: theme.space.md, gap: theme.space.xs },
  by: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    fontWeight: "600",
    color: theme.color.onImage,
  },
  words: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 22,
    color: theme.color.onImage,
  },
  takeDown: { minHeight: theme.target, justifyContent: "center", alignSelf: "flex-start" },
  takeDownWords: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small + 1,
    textDecorationLine: "underline",
    color: theme.color.onImage,
  },
  over: { position: "absolute", left: 0, top: 0, right: 0, bottom: 0 },
});
