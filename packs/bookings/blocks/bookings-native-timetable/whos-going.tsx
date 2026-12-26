// Who is going to a class (stage 156, ADR 2160): up to five faces and "8 going", of those who chose
// to be on class lists. The host says who and how many, and gives nobody to someone who could not
// book the class; with nobody to show there is nothing here.
import type { PhotosHooks } from "@composable-os/client";
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { StyleSheet, View } from "react-native";
import { Face } from "../native-base/face.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

/** What opens their pictures; initials alone without it. */
export type FaceHooks = Pick<PhotosHooks, "usePhotos">;
const NO_FACES: FaceHooks = {
  usePhotos: () => ({ data: undefined, isPending: false, error: null }),
};

export function WhosGoing({
  bookings,
  photos = NO_FACES,
  klass,
  now,
}: {
  bookings: Pick<BookingsHooks, "useGoing">;
  photos?: FaceHooks | undefined;
  /** The class; its list is not shown once it is off or over. */
  klass: { id: string | null; state: string | null; endsAt: string | null };
  /** The time now, as the screen's clock has it (`useClock`). */
  now: number;
}) {
  const over = klass.state === "cancelled" || (klass.endsAt && Date.parse(klass.endsAt) <= now);
  const classId = over ? null : klass.id;
  const read = bookings.useGoing(classId);
  const going = classId ? read.data?.going : null;
  const people = going?.people ?? [];
  const pictures = photos.usePhotos(people.flatMap(({ picture }) => picture ?? []));
  if (!going?.count) return null;
  const said = t("gym.classes.going", { count: going.count });
  const more = going.count - people.length;
  const names = people.map(({ name }) => name).join(", ");
  return (
    <View
      accessible
      accessibilityLabel={`${said}: ${more ? t("gym.classes.goingMore", { names, count: more }) : names}`}
      style={styles.row}
    >
      <View style={styles.faces}>
        {people.map(({ name, picture }, i) => (
          // Two people may have one name and no picture: their place in the row tells them apart.
          <View key={picture ?? `${name}-${i}`} style={i > 0 ? styles.over : null}>
            <Face
              name={name}
              source={picture ? pictures.data?.get(picture)?.small : undefined}
              onLapsed={() => pictures.refetch?.()}
            />
          </View>
        ))}
      </View>
      <Text size="body">{said}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: theme.target },
  faces: { flexDirection: "row" },
  over: { marginLeft: -10 },
});
