import { formatDay } from "@composable-os/client";
import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { Photo } from "../../../../blocks/native-base/photo.tsx";
import { PickRow } from "../../../../blocks/native-base/pick-row.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { Text } from "../../../../blocks/native-base/text.tsx";
import { PhotoRow } from "../../../../packs/programs/blocks/programs-native-parts/photo-row.tsx";
import { PhotoTile } from "../../../../packs/programs/blocks/programs-native-parts/photo-tile.tsx";

export interface ProgressCompareViewPhotoTile
  extends Pick<ComponentProps<typeof Photo>, "label" | "uri"> {
  id: string;
  text: string;
  week: string;
}

export interface ProgressCompareViewProps {
  body?: boolean;
  line: string;
  exerciseName: string;
  value: string;
  value2: string;
  photoTiles: ProgressCompareViewPhotoTile[];
  photosBack: ComponentProps<typeof BackHeader>["onBack"];
  leftPress: ComponentProps<typeof PickRow>["onPress"];
  rightPress: ComponentProps<typeof PickRow>["onPress"];
  nativePhotoLabel: ComponentProps<typeof Photo>["label"];
  nativePhotoUri: ComponentProps<typeof Photo>["uri"];
}

export function ProgressCompareView({
  body = false,
  line,
  exerciseName,
  value,
  value2,
  photoTiles,
  photosBack,
  leftPress,
  rightPress,
  nativePhotoLabel,
  nativePhotoUri,
}: ProgressCompareViewProps) {
  return (
    <View style={styles.root}>
      {!body ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("gym.photos.photos")}
                    onBack={photosBack}
                    title={exerciseName}
                    line={line}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <PickRow
                    label={t("gym.photos.left")}
                    value={formatDay(value, { weekday: "short", year: false })}
                    hasDetail={false}
                    divider={false}
                    onPress={leftPress}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <PickRow
                    label={t("gym.photos.right")}
                    value={formatDay(value2, { weekday: "short", year: false })}
                    hasDetail={false}
                    divider
                    onPress={rightPress}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <PhotoRow
                    content={
                      <>
                        {photoTiles.map((photoTile) => (
                          <View key={photoTile.id} style={{ flex: 1, minWidth: 0 }}>
                            <PhotoTile
                              content={
                                <>
                                  <View style={{ alignSelf: "stretch", aspectRatio: 3 / 4 }}>
                                    <Photo
                                      subject="position"
                                      uri={photoTile.uri}
                                      label={photoTile.label}
                                    />
                                  </View>
                                  <View style={{ alignSelf: "stretch" }}>
                                    <Text size="small" tone="default" weight="semibold">
                                      {formatDay(photoTile.text, { weekday: "short", year: false })}
                                    </Text>
                                  </View>
                                  <View style={{ alignSelf: "stretch" }}>
                                    <Text size="small" tone="muted" weight="regular">
                                      {photoTile.week}
                                    </Text>
                                  </View>
                                </>
                              }
                            />
                          </View>
                        ))}
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <PhotoTile
                            content={
                              <>
                                <View style={{ alignSelf: "stretch", aspectRatio: 3 / 4 }}>
                                  <Photo
                                    subject="position"
                                    uri={nativePhotoUri}
                                    label={nativePhotoLabel}
                                  />
                                </View>
                                <View style={{ alignSelf: "stretch" }}>
                                  <Text size="small" tone="default" weight="semibold">
                                    {t("gym.photos.theGymsGuide")}
                                  </Text>
                                </View>
                              </>
                            }
                          />
                        </View>
                      </>
                    }
                  />
                </View>
              </>
            }
          </Screen>
        </View>
      ) : (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("gym.photos.photos")}
                    onBack={photosBack}
                    title={exerciseName}
                    line={line}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <PickRow
                    label={t("gym.photos.left")}
                    value={formatDay(value, { weekday: "short", year: false })}
                    hasDetail={false}
                    divider={false}
                    onPress={leftPress}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <PickRow
                    label={t("gym.photos.right")}
                    value={formatDay(value2, { weekday: "short", year: false })}
                    hasDetail={false}
                    divider
                    onPress={rightPress}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <PhotoRow
                    content={
                      <>
                        {photoTiles.map((photoTile) => (
                          <View key={photoTile.id} style={{ flex: 1, minWidth: 0 }}>
                            <PhotoTile
                              content={
                                <>
                                  <View style={{ alignSelf: "stretch", aspectRatio: 3 / 4 }}>
                                    <Photo
                                      subject="body"
                                      uri={photoTile.uri}
                                      label={photoTile.label}
                                    />
                                  </View>
                                  <View style={{ alignSelf: "stretch" }}>
                                    <Text size="small" tone="default" weight="semibold">
                                      {formatDay(photoTile.text, { weekday: "short", year: false })}
                                    </Text>
                                  </View>
                                  <View style={{ alignSelf: "stretch" }}>
                                    <Text size="small" tone="muted" weight="regular">
                                      {photoTile.week}
                                    </Text>
                                  </View>
                                </>
                              }
                            />
                          </View>
                        ))}
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <PhotoTile
                            content={
                              <>
                                <View style={{ alignSelf: "stretch", aspectRatio: 3 / 4 }}>
                                  <Photo
                                    subject="body"
                                    uri={nativePhotoUri}
                                    label={nativePhotoLabel}
                                  />
                                </View>
                                <View style={{ alignSelf: "stretch" }}>
                                  <Text size="small" tone="default" weight="semibold">
                                    {t("gym.photos.theGymsGuide")}
                                  </Text>
                                </View>
                              </>
                            }
                          />
                        </View>
                      </>
                    }
                  />
                </View>
              </>
            }
          </Screen>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
});
