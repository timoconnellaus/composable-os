import { useState } from "react";
import { Image, StyleSheet, View } from "react-native";
import { theme } from "./theme.ts";

// Photo and Camera are written by hand: the figure is a drawing placed by position, which the
// generator does not do. Both follow the coach's path of stage 93 (step 3a): a picture is taken in
// the app and uploaded at once. Nothing here opens the phone's photo library, saves to it, keeps a
// picture on the phone or holds one to send later.

/** What a picture is of: a position of an exercise, or the member's body. */
export type PhotoSubject = "position" | "body";

// The figure on the design's 171 by 228 frame: [left, top, width, height, corner].
const FIGURE: Record<PhotoSubject, readonly (readonly [number, number, number, number, number])[]> =
  {
    position: [
      [71, 92, 28, 28, 14],
      [71, 124, 28, 48, 12],
      [16, 166, 138, 16, 8],
      [52, 128, 10, 48, 5],
      [108, 128, 10, 48, 5],
    ],
    body: [
      [69, 30, 32, 32, 16],
      [60, 68, 50, 78, 14],
      [62, 140, 21, 70, 10],
      [87, 140, 21, 70, 10],
      [44, 70, 12, 66, 6],
      [114, 70, 12, 66, 6],
    ],
  };
const FRAME = { width: 171, height: 228 } as const;

/** The figure of a subject (shared with Camera), drawn `width` across in `colour`: where a picture will be, or how to stand. */
export function PhotoFigure({
  subject,
  width,
  colour,
}: {
  subject: PhotoSubject;
  width: number;
  colour: string;
}) {
  const scale = width / FRAME.width;
  return (
    <View
      style={{ width, height: FRAME.height * scale }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {FIGURE[subject].map(([left, top, w, h, corner]) => (
        <View
          key={`${left}-${top}`}
          style={[
            styles.figure,
            {
              left: left * scale,
              top: top * scale,
              width: w * scale,
              height: h * scale,
              borderRadius: corner * scale,
              backgroundColor: colour,
            },
          ]}
        />
      ))}
    </View>
  );
}

/**
 * A picture of a position or of a member's body. It fills its container (the container gives its
 * size), the picture at `uri` cropped to cover it (the host's address for it, read each time and
 * not kept on the phone), or the subject's figure, whole and centred, while there is none. `label`
 * says what it is of to a screen reader.
 */
export function Photo({
  subject = "position",
  uri,
  label,
}: {
  subject?: PhotoSubject;
  uri?: string | null;
  label?: string;
}) {
  const [size, setSize] = useState<{ width: number; height: number }>(FRAME);
  // The figure keeps its own shape: as wide as the photo, unless that makes it taller.
  const width = Math.min(size.width, (size.height * FRAME.width) / FRAME.height);
  return (
    <View
      style={styles.photo}
      onLayout={(event) =>
        setSize({
          width: event.nativeEvent.layout.width,
          height: event.nativeEvent.layout.height,
        })
      }
      {...(label
        ? { accessible: true, accessibilityRole: "image" as const, accessibilityLabel: label }
        : {})}
    >
      {uri ? (
        <Image source={{ uri, cache: "reload" }} resizeMode="cover" style={styles.picture} />
      ) : (
        <PhotoFigure subject={subject} width={width} colour={theme.color.muted} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  photo: {
    flex: 1,
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    backgroundColor: theme.color.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.color.border,
  },
  picture: { width: "100%", height: "100%" },
  figure: { position: "absolute", opacity: 0.5 },
});
