import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../../../../blocks/native-base/action-bar.tsx";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { Fact } from "../../../../blocks/native-base/fact.tsx";
import { Photo } from "../../../../blocks/native-base/photo.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { Text } from "../../../../blocks/native-base/text.tsx";
import { theme } from "../../../../blocks/native-base/theme.ts";

export interface ProgressPhotoViewButton extends Pick<ComponentProps<typeof Button>, "onPress"> {
  id: string;
  shareLabel: string;
}

export interface ProgressPhotoViewProps {
  shared?: boolean;
  coachTook?: boolean;
  deleting?: boolean;
  summary: string;
  exerciseName: string;
  value: string;
  value2: string;
  buttons: ProgressPhotoViewButton[];
  coachName: string;
  photosBack: ComponentProps<typeof BackHeader>["onBack"];
  nativePhotoLabel: ComponentProps<typeof Photo>["label"];
  nativePhotoUri: ComponentProps<typeof Photo>["uri"];
  stopSharingWithPress: ComponentProps<typeof Button>["onPress"];
  deleteThisPhotoBack: ComponentProps<typeof BackHeader>["onBack"];
  comparePress: ComponentProps<typeof Button>["onPress"];
  deletePhotoPress: ComponentProps<typeof Button>["onPress"];
  deleteForGoodPress: ComponentProps<typeof Button>["onPress"];
  keepPress: ComponentProps<typeof Button>["onPress"];
}

export function ProgressPhotoView({
  shared = false,
  coachTook = false,
  deleting = false,
  summary,
  exerciseName,
  value,
  value2,
  buttons,
  coachName,
  photosBack,
  nativePhotoLabel,
  nativePhotoUri,
  stopSharingWithPress,
  deleteThisPhotoBack,
  comparePress,
  deletePhotoPress,
  deleteForGoodPress,
  keepPress,
}: ProgressPhotoViewProps) {
  return (
    <View style={styles.root}>
      {!shared && !coachTook && !deleting ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("gym.photos.photos")}
                    onBack={photosBack}
                    title={exerciseName}
                    line={summary}
                  />
                </View>
                <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
                  <Photo subject="position" uri={nativePhotoUri} label={nativePhotoLabel} />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Fact label={t("gym.photos.takenBy")} value={value} divider={false} />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Fact label={t("gym.photos.seenBy")} value={value2} divider />
                </View>
                {buttons.map((button) => (
                  <View key={button.id} style={{ alignSelf: "stretch" }}>
                    <Button label={button.shareLabel} quiet onPress={button.onPress} />
                  </View>
                ))}
              </>
            }
          </Screen>
        </View>
      ) : shared ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <View style={styles.body}>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("gym.photos.photos")}
                    onBack={photosBack}
                    title={exerciseName}
                    line={summary}
                  />
                </View>
                <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
                  <Photo subject="position" uri={nativePhotoUri} label={nativePhotoLabel} />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Fact label={t("gym.photos.takenBy")} value={value} divider={false} />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Fact label={t("gym.photos.seenBy")} value={value2} divider />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Button
                    label={t("gym.photos.stopSharingWith", { coachName })}
                    quiet
                    onPress={stopSharingWithPress}
                  />
                </View>
              </View>
            }
          </Screen>
        </View>
      ) : coachTook ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <View style={styles.body2}>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={t("gym.photos.photos")}
                    onBack={photosBack}
                    title={exerciseName}
                    line={summary}
                  />
                </View>
                <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
                  <Photo subject="body" uri={nativePhotoUri} label={nativePhotoLabel} />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Fact label={t("gym.photos.takenBy")} value={value} divider={false} />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Fact label={t("gym.photos.seenBy")} value={value2} divider />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Button
                    label={t("gym.photos.stopSharingWith", { coachName })}
                    quiet
                    onPress={stopSharingWithPress}
                  />
                </View>
              </View>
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
                    back={exerciseName}
                    onBack={deleteThisPhotoBack}
                    title={t("gym.photos.deleteThisPhoto")}
                    line={summary}
                  />
                </View>
                <View style={{ width: 171, aspectRatio: 3 / 4 }}>
                  <Photo subject="position" uri={nativePhotoUri} label={nativePhotoLabel} />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Text size="body" tone="default" weight="regular">
                    {t("gym.photos.deletedForGood")}
                  </Text>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Text size="body" tone="muted" weight="regular">
                    {t("gym.photos.willNoLongerSee", { coachName })}
                  </Text>
                </View>
              </>
            }
          </Screen>
        </View>
      )}
      {!deleting ? (
        <View style={{ alignSelf: "stretch" }}>
          <ActionBar
            hasLine={false}
            actions={
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <Button label={t("gym.photos.compare")} quiet onPress={comparePress} />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Button
                    label={t("gym.photos.deletePhoto")}
                    destructive
                    onPress={deletePhotoPress}
                  />
                </View>
              </>
            }
          />
        </View>
      ) : (
        <View style={{ alignSelf: "stretch" }}>
          <ActionBar
            hasLine={false}
            actions={
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <Button
                    label={t("gym.photos.deleteForGood")}
                    destructive
                    onPress={deleteForGoodPress}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Button label={t("gym.photos.keep")} quiet onPress={keepPress} />
                </View>
              </>
            }
          />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  body: {
    flexDirection: "column",
    gap: theme.space.md,
    alignItems: "stretch",
    flex: 1,
    minHeight: 0,
    alignSelf: "stretch",
  },
  body2: {
    flexDirection: "column",
    gap: theme.space.md,
    alignItems: "stretch",
    flex: 1,
    minHeight: 0,
    alignSelf: "stretch",
  },
});
