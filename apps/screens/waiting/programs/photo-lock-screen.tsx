import { formatDay } from "@composable-os/client";
import { t } from "@composable-os/pack-programs/messages";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { Notice } from "../../../../blocks/native-base/notice.tsx";
import { Screen } from "../../../../blocks/native-base/screen.tsx";
import { Text } from "../../../../blocks/native-base/text.tsx";
import { theme } from "../../../../blocks/native-base/theme.ts";

export interface PhotoLockScreenViewProps {
  coachShared?: boolean;
  text: string;
  business: string;
  coachName: string;
  name: string;
  pose: string;
  coachTookAPhotoAction: ComponentProps<typeof Notice>["onAction"];
  memberSharedAPhotoAction: ComponentProps<typeof Notice>["onAction"];
}

export function PhotoLockScreenView({
  coachShared = false,
  text,
  business,
  coachName,
  name,
  pose,
  coachTookAPhotoAction,
  memberSharedAPhotoAction,
}: PhotoLockScreenViewProps) {
  return (
    <View style={styles.root}>
      {/* The phone draws its own status bar. */}
      {!coachShared ? (
        <View style={{ flex: 1, minHeight: 0, alignSelf: "stretch" }}>
          <Screen>
            {
              <>
                <View style={{ alignSelf: "stretch" }}>
                  <Text size="heading" tone="default" weight="semibold">
                    {formatDay(text, { weekday: "long", month: "long", year: false })}
                  </Text>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Notice
                    tone="done"
                    message={t("gym.photos.coachTookAPhoto", { business, coachName })}
                    hasAction={false}
                    onAction={coachTookAPhotoAction}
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
                  <Text size="heading" tone="default" weight="semibold">
                    {formatDay(text, { weekday: "long", month: "long", year: false })}
                  </Text>
                </View>
                <View style={{ alignSelf: "stretch" }}>
                  <Notice
                    tone="done"
                    message={t("gym.photos.memberSharedAPhoto", { business, name, pose })}
                    hasAction={false}
                    onAction={memberSharedAPhotoAction}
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
  root: {
    flexDirection: "column",
    alignItems: "flex-start",
    flex: 1,
    backgroundColor: theme.color.background,
    overflow: "hidden",
  },
});
