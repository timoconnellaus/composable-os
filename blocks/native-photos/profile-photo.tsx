// The person's own profile picture, or a linked child's (stage 150, ADR 2100): their face or a
// blank, "Add a photo" with the phone's square crop, and "Remove". Only they, a parent and staff
// see it, unless a screen says otherwise (`seenBy`): where posts are on, others see an adult's.
import type { PhotosHooks, PhotoUpload } from "@composable-os/client";
import { User } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { Icon } from "../native-base/icon.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { AddPhoto, type PhotoDevice } from "./add-photo.tsx";
import { MemberPhoto } from "./member-photo.tsx";

export function ProfilePhoto({
  hooks,
  person,
  device,
  upload,
  beside,
  seenBy,
}: {
  hooks: Pick<PhotosHooks, "useProfilePhotos" | "useRemoveProfilePhoto">;
  /** A child linked to them; the person themselves when not given. */
  person?: { id: string; name: string } | undefined;
  device: PhotoDevice;
  upload: PhotoUpload;
  /** Drawn beside the face, which then sits at the left: their name as others see it. */
  beside?: ReactNode;
  /** Who sees it, in the screen's words, when it is more than they and staff. */
  seenBy?: string | undefined;
}) {
  const faces = hooks.useProfilePhotos(person ? [person.id] : undefined);
  const remove = hooks.useRemoveProfilePhoto();
  /** Made again after each one added, so it is ready for the next. */
  const [turn, setTurn] = useState(0);
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const close = () => {
    setAsking(false);
    setFailed(false);
  };
  const face = [...(faces.data?.values() ?? [])][0];
  const whose = person ? `${person.name}'s photo` : "Your photo";
  if (faces.isPending) return <ActivityIndicator color={theme.color.muted} />;
  return (
    <View style={styles.stack}>
      <View style={beside ? styles.row : styles.alone}>
        <View style={styles.face}>
          {face ? (
            <MemberPhoto photo={face} round label={whose} onLapsed={() => faces.refetch?.()} />
          ) : (
            <View style={styles.blank}>
              <Icon icon={User} size={40} tone="muted" label="No photo yet" />
            </View>
          )}
        </View>
        {beside ? <View style={styles.beside}>{beside}</View> : null}
      </View>
      <Text size="small" tone="muted" style={beside ? null : styles.who}>
        {seenBy ??
          (person
            ? `Only you, ${person.name} and staff can see it.`
            : "Only you and staff can see it.")}
      </Text>
      <AddPhoto
        key={turn}
        use="profile"
        label={face ? "Change photo" : undefined}
        person={person?.id}
        device={device}
        upload={upload}
        onAdded={() => {
          setTurn((n) => n + 1);
          faces.refetch?.();
        }}
      />
      {face ? <Button label="Remove" quiet onPress={() => setAsking(true)} /> : null}
      <Sheet
        open={asking}
        title={person ? `Remove ${person.name}'s photo?` : "Remove your photo?"}
        onClose={close}
      >
        <Text>It's deleted for good.</Text>
        {failed ? (
          <Text tone="danger" accessibilityRole="alert">
            That didn't work. Check your signal and try again.
          </Text>
        ) : null}
        <Button
          label="Remove photo"
          busy={remove.isPending}
          onPress={() => {
            setFailed(false);
            remove.mutateAsync(person ? { person: person.id } : {}).then(
              () => {
                setAsking(false);
                faces.refetch?.();
              },
              () => setFailed(true),
            );
          }}
        />
        <Button label="Cancel" quiet onPress={close} />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: theme.space.sm, alignSelf: "stretch" },
  alone: { alignItems: "center" },
  row: { flexDirection: "row", alignItems: "center", gap: 14 },
  beside: { flex: 1, minWidth: 0 },
  face: { width: 96, height: 96 },
  who: { textAlign: "center" },
  blank: {
    flex: 1,
    borderRadius: 48,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.color.surface,
  },
});
