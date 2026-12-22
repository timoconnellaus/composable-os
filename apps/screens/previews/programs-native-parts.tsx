import { View } from "react-native";
import { Photo } from "../../../blocks/native-base/photo.tsx";
import { Text } from "../../../blocks/native-base/text.tsx";
import { PhotoRow } from "../../../packs/programs/blocks/programs-native-parts/photo-row.tsx";
import { PhotoTile } from "../../../packs/programs/blocks/programs-native-parts/photo-tile.tsx";

const tile = (when: string, by: string) => (
  <View style={{ flex: 1, minWidth: 0 }}>
    <PhotoTile
      content={
        <>
          <View style={{ alignSelf: "stretch", height: 220 }}>
            <Photo subject="position" />
          </View>
          <Text size="small" weight="semibold">
            {when}
          </Text>
          <Text size="small" tone="muted">
            {by}
          </Text>
        </>
      }
    />
  </View>
);

export default function Preview() {
  return (
    <View style={{ padding: 16 }}>
      <PhotoRow
        content={
          <>
            {tile("Week 1 · Mon 2 Nov", "Taken by you")}
            {tile("Week 6 · Mon 7 Dec", "Shared with your coach")}
          </>
        }
      />
    </View>
  );
}
