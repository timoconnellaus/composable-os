// Adding one photo or private file (stage 150; the mock-ups
// .kim/mockups/gym/members-photos/community/member-app.html#newpost and
// running/index.html#health-3): "Add a photo" for a post or a profile picture, "Take a photo of it"
// and "Choose a file" for a private one. It is sent as soon as it is picked, with a mark of how far
// it has got; with no signal it stays here to try again. What the screen gets is the file's id
// (`onAdded`), for the record it then saves.
//
// The camera, the phone's photos and its files are the app's (`device`), and so is sending
// (`upload`, the typed client's createPhotoUpload): no device package is needed here. Nothing is
// kept on the phone, and leaving the screen stops one on its way (the host keeps none of it).
import {
  type PhotoUpload,
  type PhotoUse,
  photoErrorWords,
  photoMayRetry,
  type SentPhoto,
} from "@composable-os/client";
import { FileText, X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { Icon } from "../native-base/icon.tsx";
import { Notice } from "../native-base/notice.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

/** What the phone gave: a picture or a file, where it is, and its size when the phone says. */
export interface PickedFile {
  uri: string;
  name: string;
  type?: string | undefined;
  bytes?: number | undefined;
}

/** The phone's camera, photos and files, as the app opens them; null when the person backs out. */
export interface PhotoDevice {
  /** `square`: with the phone's own square crop. */
  take?: ((options: { square: boolean }) => Promise<PickedFile | null>) | undefined;
  choose?: ((options: { square: boolean }) => Promise<PickedFile | null>) | undefined;
  /** A picture or a PDF from the phone's files, for a private file. */
  chooseFile?: (() => Promise<PickedFile | null>) | undefined;
  /** Deletes the app's own copy of one it no longer shows. */
  forget?: ((file: PickedFile) => void) | undefined;
}

/** What `AddPhoto` holds: nothing, one on its way, one that did not go, or one the host has. */
type State =
  | { at: "none"; said?: string }
  | { at: "sending"; file: PickedFile; part: number }
  | { at: "waiting"; file: PickedFile; said: string }
  | { at: "sent"; file: PickedFile; photo: SentPhoto };

/** How long the sheet takes to slide away. */
const SHEET_CLOSES_MS = 400;

const isPdf = (file: PickedFile) => file.type === "application/pdf" || /\.pdf$/i.test(file.name);

export function AddPhoto({
  use,
  person,
  label = "Add a photo",
  device,
  upload,
  onAdded,
  onRemoved,
  onSending,
  asks = false,
  onEmpty,
}: {
  use: PhotoUse;
  /** Whose it is, when it is not the person's own: a child linked to them. */
  person?: string | undefined;
  /** What the button that adds a photo says: "Change photo" for a face already there. */
  label?: string | undefined;
  device: PhotoDevice;
  upload: PhotoUpload;
  /** The host has it: its id is what the record's field is set to. */
  onAdded: (photo: SentPhoto) => void;
  /** The person took it off again before saving: the app deletes it (`useDeletePhoto`). */
  onRemoved?: ((photo: SentPhoto) => void) | undefined;
  /** One is on its way, or no longer: a screen says so when its own button is pressed too soon. */
  onSending?: ((sending: boolean) => void) | undefined;
  /** Asks where from as soon as it is drawn: the screen's own button brought it here. */
  asks?: boolean;
  /** The person took off whatever was here, sent or not: a screen with several drops this one. */
  onEmpty?: (() => void) | undefined;
}) {
  const [state, setState] = useState<State>({ at: "none" });
  const [asking, setAsking] = useState(asks);
  const [opening, setOpening] = useState(false);
  /** The one on its way: leaving the screen, or taking it off, stops it. */
  const going = useRef<{ stop: () => void } | null>(null);
  /** The one drawn here, whose copy on the phone goes with it. */
  const held = useRef<PickedFile | null>(null);
  const hold = (file: PickedFile | null) => {
    if (held.current && held.current.uri !== file?.uri) device.forget?.(held.current);
    held.current = file;
  };
  const leave = useRef(() => {});
  leave.current = () => {
    going.current?.stop();
    hold(null);
  };
  useEffect(() => () => leave.current(), []);

  const send = async (file: PickedFile) => {
    const controller = new AbortController();
    const mine = { stopped: false, stop: () => {} };
    mine.stop = () => {
      mine.stopped = true;
      controller.abort();
    };
    going.current = mine;
    setState({ at: "sending", file, part: 0 });
    onSending?.(true);
    try {
      const photo = await upload(file, {
        use,
        ...(person ? { person } : {}),
        onProgress: (part) => {
          if (!mine.stopped) setState({ at: "sending", file, part });
        },
        signal: controller.signal,
      });
      if (mine.stopped) return;
      setState({ at: "sent", file, photo });
      onSending?.(false);
      onAdded(photo);
    } catch (error) {
      if (mine.stopped) return;
      const said = photoErrorWords(error);
      if (photoMayRetry(error)) setState({ at: "waiting", file, said });
      else {
        hold(null);
        setState({ at: "none", said });
      }
      onSending?.(false);
    }
  };

  const pick = async (from: () => Promise<PickedFile | null>, refusal: string) => {
    if (opening) return;
    setOpening(true);
    if (asking) {
      setAsking(false);
      // iOS opens nothing over a sheet that is still closing.
      await new Promise<void>((closed) => setTimeout(() => closed(), SHEET_CLOSES_MS));
    }
    setState({ at: "none" });
    let file: PickedFile | null = null;
    try {
      file = await from();
    } catch {
      setState({ at: "none", said: refusal });
    }
    setOpening(false);
    if (file) {
      hold(file);
      await send(file);
    }
  };
  const remove = () => {
    going.current?.stop();
    if (state.at === "sending") onSending?.(false);
    if (state.at === "sent") onRemoved?.(state.photo);
    hold(null);
    setState({ at: "none" });
    onEmpty?.();
  };

  const square = use === "profile";
  const { take, choose, chooseFile } = device;
  const noCamera = "We couldn't open the camera. Allow it in your phone's settings.";
  const noPhotos = "We couldn't open your photos. Allow them in your phone's settings.";
  const fromCamera = take && (() => void pick(() => take({ square }), noCamera));
  const fromPhotos = choose && (() => void pick(() => choose({ square }), noPhotos));

  if (state.at !== "none") {
    const { file } = state;
    return (
      <View style={styles.stack}>
        <View
          style={[
            styles.shot,
            isPdf(file) ? styles.file : styles.framed,
            square ? styles.square : null,
          ]}
        >
          {isPdf(file) ? (
            <View style={styles.named}>
              <Icon icon={FileText} tone="muted" />
              <Text style={styles.name} numberOfLines={2}>
                {file.name}
              </Text>
            </View>
          ) : (
            <Image
              source={{ uri: file.uri }}
              resizeMode="cover"
              accessible
              accessibilityRole="image"
              accessibilityLabel="Your photo"
              style={[styles.picture, state.at === "sent" ? null : styles.faint]}
            />
          )}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={isPdf(file) ? "Remove this file" : "Remove this photo"}
            onPress={remove}
            style={styles.remove}
          >
            <View style={styles.removeMark}>
              <Icon icon={X} size={20} />
            </View>
          </Pressable>
        </View>
        {state.at === "sending" ? (
          <Going part={state.part} what={isPdf(file) ? "file" : "photo"} />
        ) : null}
        {state.at === "waiting" ? (
          <View accessibilityRole="alert">
            <Notice
              tone="failed"
              message={state.said}
              action="Try again"
              onAction={() => void send(file)}
            />
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <View style={styles.stack}>
      {state.said ? (
        <Text tone="danger" accessibilityRole="alert">
          {state.said}
        </Text>
      ) : null}
      {use === "private" ? (
        <>
          {fromCamera ? (
            <Button label="Take a photo of it" busy={opening} onPress={fromCamera} />
          ) : null}
          {chooseFile ? (
            <Button
              label="Choose a file"
              quiet
              disabled={opening}
              onPress={() =>
                void pick(chooseFile, "We couldn't open your files. Try again in a moment.")
              }
            />
          ) : null}
        </>
      ) : (
        <>
          <Button label={label} quiet busy={opening} onPress={() => setAsking(true)} />
          <Sheet open={asking} title={label} onClose={() => setAsking(false)}>
            {fromCamera ? <Button label="Take a photo" onPress={fromCamera} /> : null}
            {fromPhotos ? (
              <Button label="Choose from your photos" quiet onPress={fromPhotos} />
            ) : null}
          </Sheet>
        </>
      )}
    </View>
  );
}

/** How much of it has gone, as a bar and in words. */
function Going({ part, what }: { part: number; what: "photo" | "file" }) {
  const percent = Math.round(part * 100);
  // All of it has gone and the host is making its sizes: no number says how long that takes.
  const words = percent >= 100 ? "Nearly done…" : `Adding your ${what}, ${percent}%`;
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Adding your ${what}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      style={styles.going}
    >
      <View style={styles.track}>
        <View style={[styles.bar, { width: `${percent}%` }]} />
      </View>
      <Text size="small" tone="muted">
        {words}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: theme.space.sm, alignSelf: "stretch" },
  shot: {
    alignSelf: "stretch",
    overflow: "hidden",
    borderRadius: theme.radius * 1.5,
    backgroundColor: theme.color.surface,
  },
  square: { alignSelf: "center", width: 200, aspectRatio: 1, borderRadius: 100 },
  framed: { aspectRatio: 4 / 3 },
  file: { borderWidth: 1, borderColor: theme.color.border },
  picture: { width: "100%", height: "100%" },
  faint: { opacity: 0.6 },
  named: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.space.sm,
    minHeight: 64,
    paddingLeft: theme.space.md,
    paddingRight: theme.target + theme.space.sm,
  },
  name: {
    flex: 1,
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    color: theme.color.text,
  },
  remove: {
    position: "absolute",
    top: theme.space.sm,
    right: theme.space.sm,
    width: theme.target,
    height: theme.target,
    alignItems: "center",
    justifyContent: "center",
  },
  removeMark: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.color.background,
  },
  going: { gap: theme.space.xs },
  track: {
    height: 6,
    borderRadius: 3,
    overflow: "hidden",
    backgroundColor: theme.color.surface,
  },
  bar: { height: 6, borderRadius: 3, backgroundColor: theme.color.primary },
});
