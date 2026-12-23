import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../../../../blocks/native-base/action-bar.tsx";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { EmptyState } from "../../../../blocks/native-base/empty-state.tsx";
import { GroupHeading } from "../../../../blocks/native-base/group-heading.tsx";
import { Notice } from "../../../../blocks/native-base/notice.tsx";
import { Photo } from "../../../../blocks/native-base/photo.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { Text } from "../../../../blocks/native-base/text.tsx";
import { PhotoRow } from "../../../../packs/programs/blocks/programs-native-parts/photo-row.tsx";
import { PhotoTile } from "../../../../packs/programs/blocks/programs-native-parts/photo-tile.tsx";

export interface ProgressPhotosViewPhotoTile
  extends Pick<ComponentProps<typeof Photo>, "label" | "uri"> {
  id: string;
  summary: string;
}

export interface ProgressPhotosViewProps {
  none?: boolean;
  one?: boolean;
  deleted?: boolean;
  exerciseName: string;
  summary: string;
  summary2: string;
  coachName: string;
  exerciseName2: string;
  photoTiles: ProgressPhotosViewPhotoTile[];
  trainingBack: ComponentProps<typeof BackHeader>["onBack"];
  nativePhotoLabel: ComponentProps<typeof Photo>["label"];
  nativePhotoUri: ComponentProps<typeof Photo>["uri"];
  nativePhotoLabel2: ComponentProps<typeof Photo>["label"];
  nativePhotoUri2: ComponentProps<typeof Photo>["uri"];
  comparePress: ComponentProps<typeof Button>["onPress"];
  nativePhotoLabel3: ComponentProps<typeof Photo>["label"];
  nativePhotoUri3: ComponentProps<typeof Photo>["uri"];
  photoDeletedForGoodAction: ComponentProps<typeof Notice>["onAction"];
  takeAPhotoPress: ComponentProps<typeof Button>["onPress"];
}

export function ProgressPhotosView({
  none = false,
  one = false,
  deleted = false,
  exerciseName,
  summary,
  summary2,
  coachName,
  exerciseName2,
  photoTiles,
  trainingBack,
  nativePhotoLabel,
  nativePhotoUri,
  nativePhotoLabel2,
  nativePhotoUri2,
  comparePress,
  nativePhotoLabel3,
  nativePhotoUri3,
  photoDeletedForGoodAction,
  takeAPhotoPress,
}: ProgressPhotosViewProps) {
  return (
    <View style={styles.root}>
      {!none && !one && !deleted ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("gym.photos.training")}
                    onBack={trainingBack}
                    title={t("gym.photos.photos")}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading tone="default" label={exerciseName} hasCount={false} />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <PhotoRow
                    content={
                      <>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <PhotoTile
                            content={
                              <>
                                <View style={{ alignSelf: "stretch", height: 228 }}>
                                  <Photo
                                    subject="position"
                                    uri={nativePhotoUri}
                                    label={nativePhotoLabel}
                                  />
                                </View>
                                <View style={{ alignSelf: "stretch" }}>
                                  <Text size="small" tone="default" weight="semibold">
                                    {summary}
                                  </Text>
                                </View>
                                <View style={{ alignSelf: "stretch" }}>
                                  <Text size="small" tone="muted" weight="regular">
                                    {t("gym.photos.takenByYou")}
                                  </Text>
                                </View>
                              </>
                            }
                          />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <PhotoTile
                            content={
                              <>
                                <View style={{ alignSelf: "stretch", height: 228 }}>
                                  <Photo
                                    subject="position"
                                    uri={nativePhotoUri2}
                                    label={nativePhotoLabel2}
                                  />
                                </View>
                                <View style={{ alignSelf: "stretch" }}>
                                  <Text size="small" tone="default" weight="semibold">
                                    {summary2}
                                  </Text>
                                </View>
                                <View style={{ alignSelf: "stretch" }}>
                                  <Text size="small" tone="muted" weight="regular">
                                    {t("gym.photos.sharedWith", { coachName })}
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
                <View style={{ alignSelf: "stretch" }}>
                  <Button label={t("gym.photos.compare")} quiet onPress={comparePress} />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading tone="default" label={exerciseName2} hasCount={false} />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <PhotoRow
                    content={photoTiles.map((photoTile) => (
                      <View key={photoTile.id} style={{ flex: 1, minWidth: 0 }}>
                        <PhotoTile
                          content={
                            <>
                              <View style={{ alignSelf: "stretch", height: 228 }}>
                                <Photo subject="body" uri={photoTile.uri} label={photoTile.label} />
                              </View>
                              <View style={{ alignSelf: "stretch" }}>
                                <Text size="small" tone="default" weight="semibold">
                                  {photoTile.summary}
                                </Text>
                              </View>
                              <View style={{ alignSelf: "stretch" }}>
                                <Text size="small" tone="muted" weight="regular">
                                  {t("gym.photos.takenByYou")}
                                </Text>
                              </View>
                            </>
                          }
                        />
                      </View>
                    ))}
                  />
                </View>
              </>
            }
          </Screen>
        </View>
      ) : none ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("gym.photos.training")}
                    onBack={trainingBack}
                    title={t("gym.photos.photos")}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <EmptyState title={t("gym.photos.noPhotosYet")} />
                </View>
              </>
            }
          </Screen>
        </View>
      ) : one ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("gym.photos.training")}
                    onBack={trainingBack}
                    title={t("gym.photos.photos")}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading tone="default" label={exerciseName} hasCount={false} />
                </View>
                <View style={{ width: 171 }}>
                  <PhotoTile
                    content={
                      <>
                        <View style={{ alignSelf: "stretch", height: 228 }}>
                          <Photo
                            subject="position"
                            uri={nativePhotoUri3}
                            label={nativePhotoLabel3}
                          />
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <Text size="small" tone="default" weight="semibold">
                            {summary}
                          </Text>
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <Text size="small" tone="muted" weight="regular">
                            {t("gym.photos.takenByYou")}
                          </Text>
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
                    back={t("gym.photos.training")}
                    onBack={trainingBack}
                    title={t("gym.photos.photos")}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Notice
                    tone="done"
                    message={t("gym.photos.photoDeletedForGood")}
                    hasAction={false}
                    onAction={photoDeletedForGoodAction}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <GroupHeading tone="default" label={exerciseName} hasCount={false} />
                </View>
                <View style={{ width: 171 }}>
                  <PhotoTile
                    content={
                      <>
                        <View style={{ alignSelf: "stretch", height: 228 }}>
                          <Photo
                            subject="position"
                            uri={nativePhotoUri3}
                            label={nativePhotoLabel3}
                          />
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <Text size="small" tone="default" weight="semibold">
                            {summary}
                          </Text>
                        </View>
                        <View style={{ alignSelf: "stretch" }}>
                          <Text size="small" tone="muted" weight="regular">
                            {t("gym.photos.takenByYou")}
                          </Text>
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
      {none && (
        <View style={{ alignSelf: "stretch" }}>
          <ActionBar
            hasLine={false}
            actions={
              <View style={{ alignSelf: "stretch" }}>
                <Button label={t("gym.photos.takeAPhoto")} onPress={takeAPhotoPress} />
              </View>
            }
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
});
