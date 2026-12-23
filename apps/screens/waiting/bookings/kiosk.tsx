import { formatClock } from "@composable-os/client";
import { t } from "@composable-os/pack-bookings/messages";
import type { ComponentProps, ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { Display } from "../../../../blocks/native-base/display.tsx";
import { ItemRow } from "../../../../blocks/native-base/item-row.tsx";
import { Keypad } from "../../../../blocks/native-base/keypad.tsx";
import { List } from "../../../../blocks/native-base/list.tsx";
import { PinDots } from "../../../../blocks/native-base/pin-dots.tsx";
import { SearchField } from "../../../../blocks/native-base/search-field.tsx";
import { Text } from "../../../../blocks/native-base/text.tsx";

export interface KioskViewItemRow extends Pick<ComponentProps<typeof ItemRow>, "onPress"> {
  id: string;
  title: string;
  divider: boolean;
}

export interface KioskViewProps {
  notFound?: boolean;
  off?: boolean;
  ready?: boolean;
  checkedIn?: boolean;
  desk?: boolean;
  name?: boolean;
  notWorking?: boolean;
  personName: string;
  time: string;
  timeZone: string | null;
  scanCamera: ReactNode;
  firstName: string;
  booking: string;
  pin: string;
  itemRows: KioskViewItemRow[];
  nativeSearchFieldChangeText: ComponentProps<typeof SearchField>["onChangeText"];
  useMyNameAndPinPress: ComponentProps<typeof Button>["onPress"];
  pinDotsEntered: ComponentProps<typeof PinDots>["entered"];
  nativeKeypadDeleteLabel: ComponentProps<typeof Keypad>["deleteLabel"];
  nativeKeypadKey: ComponentProps<typeof Keypad>["onKey"];
}

export function KioskView({
  notFound = false,
  off = false,
  ready = false,
  checkedIn = false,
  desk = false,
  name = false,
  notWorking = false,
  personName,
  time,
  timeZone,
  scanCamera,
  firstName,
  booking,
  pin,
  itemRows,
  nativeSearchFieldChangeText,
  useMyNameAndPinPress,
  pinDotsEntered,
  nativeKeypadDeleteLabel,
  nativeKeypadKey,
}: KioskViewProps) {
  return (
    <View style={styles.root}>
      {(!notFound && !off && !ready && !checkedIn && !desk && !name && !notWorking) ||
      (notFound && !off && !ready && !checkedIn && !desk && !name && !notWorking) ? (
        <View style={{ alignSelf: "stretch" }}>
          <Display size="40" text={personName} />
        </View>
      ) : off ? (
        <View style={{ alignSelf: "stretch" }}>
          <Display
            size="64"
            text={t("gym.door.nameAndPinAreOffUntil", { time: formatClock(time, timeZone) })}
          />
        </View>
      ) : ready ? (
        <View style={{ alignSelf: "stretch" }}>
          <Display size="64" text={t("gym.door.checkIn")} />
        </View>
      ) : checkedIn ? (
        <View style={{ alignSelf: "stretch" }}>
          <Display size="64" text={t("gym.door.welcome", { firstName })} />
        </View>
      ) : desk ? (
        <View style={{ alignSelf: "stretch" }}>
          <Display size="64" text={t("gym.door.pleaseSeeTheDesk")} />
        </View>
      ) : name ? (
        <View style={{ alignSelf: "stretch" }}>
          <Display size="40" text={t("gym.door.yourName")} />
        </View>
      ) : (
        <View style={{ alignSelf: "stretch" }}>
          <Display size="64" text={t("gym.door.checkInIsNotWorking")} />
        </View>
      )}
      {name && (
        <View style={{ width: 420 }}>
          <SearchField value={pin} onChangeText={nativeSearchFieldChangeText} />
        </View>
      )}
      {name && (
        <View style={{ width: 420 }}>
          <List>
            {itemRows.map((itemRow) => (
              <View key={itemRow.id} style={{ alignSelf: "stretch" }}>
                <ItemRow
                  title={itemRow.title}
                  hasAttention={false}
                  hasDetail={false}
                  hasStatus={false}
                  strongStatus={false}
                  divider={itemRow.divider}
                  onPress={itemRow.onPress}
                />
              </View>
            ))}
          </List>
        </View>
      )}
      {ready && <View style={styles.scanCamera}>{scanCamera}</View>}
      {((!notFound && !off && !ready && !checkedIn && !desk && !name && !notWorking) ||
        (notFound && !off && !ready && !checkedIn && !desk && !name && !notWorking) ||
        (!notFound && off && !ready && !checkedIn && !desk && !name && !notWorking) ||
        (!notFound && !off && ready && !checkedIn && !desk && !name && !notWorking) ||
        (!notFound && !off && !ready && checkedIn && !desk && !name && !notWorking) ||
        (!notFound && !off && !ready && !checkedIn && !desk && !name && notWorking)) &&
        (!notFound && !off && !ready && !checkedIn && !desk && !name && !notWorking ? (
          <Text size="title" tone="muted" weight="regular">
            {t("gym.door.yourPin")}
          </Text>
        ) : notFound ? (
          <Text size="title" tone="danger" weight="regular">
            {t("gym.door.notFoundTryAgain")}
          </Text>
        ) : off ? (
          <Text size="title" tone="muted" weight="regular">
            {t("gym.door.useCodeOrSeeDesk")}
          </Text>
        ) : ready ? (
          <Text size="title" tone="muted" weight="regular">
            {t("gym.door.holdYourCodeToTheCamera")}
          </Text>
        ) : checkedIn ? (
          <Text size="title" tone="muted" weight="regular">
            {booking}
          </Text>
        ) : (
          <Text size="title" tone="muted" weight="regular">
            {t("gym.door.pleaseSeeTheDesk")}
          </Text>
        ))}
      {ready && (
        <View style={{ width: 420 }}>
          <Button
            label={t("gym.door.useMyNameAndPin")}
            quiet
            size="large"
            onPress={useMyNameAndPinPress}
          />
        </View>
      )}
      {((!notFound && !off && !ready && !checkedIn && !desk && !name && !notWorking) ||
        (notFound && !off && !ready && !checkedIn && !desk && !name && !notWorking)) && (
        <PinDots entered={pinDotsEntered} />
      )}
      {((!notFound && !off && !ready && !checkedIn && !desk && !name && !notWorking) ||
        (notFound && !off && !ready && !checkedIn && !desk && !name && !notWorking)) && (
        <View style={{ width: 420 }}>
          <Keypad onKey={nativeKeypadKey} deleteLabel={nativeKeypadDeleteLabel} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flexDirection: "column",
    gap: 32,
    justifyContent: "center",
    alignItems: "center",
    flex: 1,
    overflow: "hidden",
  },
  scanCamera: { height: 420, flexShrink: 0, width: 420 },
});
