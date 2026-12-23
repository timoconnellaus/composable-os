import { formatDay } from "@composable-os/client";
import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps, ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { ActionBar } from "../../../../blocks/native-base/action-bar.tsx";
import { BackHeader } from "../../../../blocks/native-base/back-header.tsx";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { Camera } from "../../../../blocks/native-base/camera.tsx";
import { Fact } from "../../../../blocks/native-base/fact.tsx";
import { Banner } from "../../../../blocks/native-base/notice.tsx";
import { Photo } from "../../../../blocks/native-base/photo.tsx";
import { Row } from "../../../../blocks/native-base/row.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { theme } from "../../../../blocks/native-base/theme.ts";

export interface ProgressPhotoItemViewProps {
  first?: boolean;
  camera?: boolean;
  notSent?: boolean;
  storageFull?: boolean;
  programName: string;
  line: string;
  exerciseName: string;
  value: string;
  value2: string;
  day: string;
  nativeBackHeaderBack: ComponentProps<typeof BackHeader>["onBack"];
  yourPhotosBack: ComponentProps<typeof BackHeader>["onBack"];
  takeYourPhotoBack: ComponentProps<typeof BackHeader>["onBack"];
  nativeCameraChildren?: ReactNode;
  nativeCameraShutter: ComponentProps<typeof Camera>["onShutter"];
  nativeCameraLabel: ComponentProps<typeof Camera>["label"];
  nativePhotoLabel: ComponentProps<typeof Photo>["label"];
  nativePhotoUri: ComponentProps<typeof Photo>["uri"];
  takeYourPhotoPress: ComponentProps<typeof Button>["onPress"];
  chooseFromYourLibraryPress: ComponentProps<typeof Button>["onPress"];
  agreeAndTakeAPhotoPress: ComponentProps<typeof Button>["onPress"];
  notNowPress: ComponentProps<typeof Button>["onPress"];
  sendAgainPress: ComponentProps<typeof Button>["onPress"];
  discardPress: ComponentProps<typeof Button>["onPress"];
}

export function ProgressPhotoItemView({
  first = false,
  camera = false,
  notSent = false,
  storageFull = false,
  programName,
  line,
  exerciseName,
  value,
  value2,
  day,
  nativeBackHeaderBack,
  yourPhotosBack,
  takeYourPhotoBack,
  nativeCameraChildren,
  nativeCameraShutter,
  nativeCameraLabel,
  nativePhotoLabel,
  nativePhotoUri,
  takeYourPhotoPress,
  chooseFromYourLibraryPress,
  agreeAndTakeAPhotoPress,
  notNowPress,
  sendAgainPress,
  discardPress,
}: ProgressPhotoItemViewProps) {
  return (
    <View style={styles.root}>
      {!first && !camera && !notSent && !storageFull ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={programName}
                    onBack={nativeBackHeaderBack}
                    title={exerciseName}
                    line={line}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Fact label={t("gym.photos.yourLastPhoto")} value={value} divider={false} />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Fact label={t("gym.photos.seenBy")} value={value2} divider />
                </View>
              </>
            }
          </Screen>
        </View>
      ) : first ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={exerciseName}
                    onBack={yourPhotosBack}
                    title={t("gym.photos.yourPhotos")}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Row title={t("gym.photos.onlyYouSeeThem")} detail={t("gym.photos.notSeenBy")} />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Row
                    title={t("gym.photos.youShareOnePhotoAtATime")}
                    detail={t("gym.photos.shareWithCoach")}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Row
                    title={t("gym.photos.aDeletedPhotoIsGoneForGood")}
                    detail={t("gym.photos.noTrash")}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Row
                    title={t("gym.photos.aPhotoYourCoachTakesIsYours")}
                    detail={t("gym.photos.seenUntilYouStop")}
                  />
                </View>
              </>
            }
          </Screen>
        </View>
      ) : camera ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={exerciseName}
                    onBack={takeYourPhotoBack}
                    title={t("gym.photos.takeYourPhoto")}
                    line={t("gym.photos.overPhotoOf", {
                      day: formatDay(day, { weekday: "short", year: false }),
                    })}
                  />
                </View>
                <View style={{ alignSelf: "stretch", height: 500 }}>
                  <Camera
                    subject="position"
                    ghost
                    label={nativeCameraLabel}
                    onShutter={nativeCameraShutter}
                  >
                    {nativeCameraChildren}
                  </Camera>
                </View>
              </>
            }
          </Screen>
        </View>
      ) : notSent ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <View style={styles.body}>
                <View style={{ alignSelf: "stretch" }}>
                  <BackHeader
                    back={exerciseName}
                    onBack={takeYourPhotoBack}
                    title={t("gym.photos.takeYourPhoto")}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Banner tone="attention" message={t("gym.photos.notSentNoSignal")} />
                </View>
                <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
                  <Photo subject="position" uri={nativePhotoUri} label={nativePhotoLabel} />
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
                    onBack={takeYourPhotoBack}
                    title={t("gym.photos.takeYourPhoto")}
                  />
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Banner tone="attention" message={t("gym.photos.notSentTheGymsStorageIs")} />
                </View>
                <View style={{ alignSelf: "stretch", height: 300 }}>
                  <Photo subject="position" uri={nativePhotoUri} label={nativePhotoLabel} />
                </View>
              </>
            }
          </Screen>
        </View>
      )}
      {!camera &&
        (!first && !camera && !notSent && !storageFull ? (
          <View style={{ alignSelf: "stretch" }}>
            <ActionBar
              hasLine={false}
              actions={
                <>
                  <View style={{ alignSelf: "stretch" }}>
                    <Button label={t("gym.photos.takeYourPhoto")} onPress={takeYourPhotoPress} />
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <Button
                      label={t("gym.photos.chooseFromYourLibrary")}
                      quiet
                      onPress={chooseFromYourLibraryPress}
                    />
                  </View>
                </>
              }
            />
          </View>
        ) : first ? (
          <View style={{ alignSelf: "stretch" }}>
            <ActionBar
              hasLine={false}
              actions={
                <>
                  <View style={{ alignSelf: "stretch" }}>
                    <Button
                      label={t("gym.photos.agreeAndTakeAPhoto")}
                      onPress={agreeAndTakeAPhotoPress}
                    />
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <Button label={t("gym.photos.notNow")} quiet onPress={notNowPress} />
                  </View>
                </>
              }
            />
          </View>
        ) : notSent ? (
          <View style={{ alignSelf: "stretch" }}>
            <ActionBar
              hasLine={false}
              actions={
                <>
                  <View style={{ alignSelf: "stretch" }}>
                    <Button label={t("gym.photos.sendAgain")} onPress={sendAgainPress} />
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <Button label={t("gym.photos.discard")} quiet onPress={discardPress} />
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
                <View style={{ alignSelf: "stretch" }}>
                  <Button label={t("gym.photos.discard")} quiet onPress={discardPress} />
                </View>
              }
            />
          </View>
        ))}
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
});
