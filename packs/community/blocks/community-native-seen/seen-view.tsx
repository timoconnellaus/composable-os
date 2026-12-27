// What others see of the signed-in person (stage 156, ADR 2160): their picture and the name others
// read, and the three places they choose to be shown, each off until they turn it on. Drawn to
// match .kim/mockups/gym/home-feed/member-app.html (What others see). It holds no data:
// seen-screen.tsx gives it.
import type { ShownWhere, WhatOthersSee } from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Banner } from "../native-base/notice.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { SwitchRow } from "../native-base/switch-row.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

const PLACES: { name: ShownWhere; label: string }[] = [
  { name: "onClassLists", label: "community.seen.classLists" },
  { name: "onChallengeBoards", label: "community.seen.boards" },
  { name: "inShoutOuts", label: "community.seen.shoutOuts" },
];

export interface SeenViewProps {
  /** Where the way back goes: "Account". */
  back: string;
  onBack: () => void;
  /** Null while it loads, and when it could not. */
  seen: Pick<WhatOthersSee, "name" | ShownWhere> | null;
  /** Their picture and how to change it, around the name others see. */
  picture?: ((name: ReactNode) => ReactNode) | undefined;
  onShow: (where: ShownWhere, on: boolean) => void;
  refused?: string | null;
  onTryAgain?: (() => void) | undefined;
}

export function SeenView({
  back,
  onBack,
  seen,
  picture,
  onShow,
  refused,
  onTryAgain,
}: SeenViewProps) {
  const name = seen ? (
    <View style={styles.name}>
      <Text weight="semibold" size="heading">
        {seen.name}
      </Text>
      <Text tone="muted">{t("community.seen.line")}</Text>
    </View>
  ) : null;
  return (
    <Screen>
      <BackHeader back={back} onBack={onBack} title={t("community.seen.title")} />
      {refused ? <Banner tone="attention" message={refused} /> : null}
      {seen ? (
        <>
          {picture ? picture(name) : name}
          <View style={styles.list}>
            {PLACES.map(({ name: where, label }, i) => (
              <SwitchRow
                key={where}
                divider={i > 0}
                label={t(label)}
                on={seen[where]}
                onChange={(on) => onShow(where, on)}
              />
            ))}
          </View>
        </>
      ) : onTryAgain ? (
        <Button quiet label={t("community.app.tryAgain")} onPress={onTryAgain} />
      ) : (
        <PageSkeleton inPage shape="list" label={t("community.seen.title")} />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  name: { gap: 2 },
  list: { backgroundColor: theme.color.surface, borderRadius: 12, overflow: "hidden" },
});
