// A certificate as it is on paper, and the way to save it (drawn in
// .kim/mockups/gym/coaching/mock.html, #a-childs-level). Read from the record each time, so the name
// is the one they have today, and it opens for whoever may see the level (ADR 2351). It is white in
// the dark too: it is the page that will be printed.
import { certificatePath, type LevelsHooks } from "@composable-os/pack-levels/client";
import { t } from "@composable-os/pack-levels/messages";
import { Award } from "lucide-react-native";
import { useState } from "react";
import { Image, StyleSheet, View, Text as Words } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { Mark } from "./mark.tsx";

/** Saves a file of the host's, by its path on the host's address. */
export type SaveFile = (path: string) => Promise<void>;

/** The pictures a phone draws. */
const drawn = (logo: string | null): logo is string =>
  logo !== null && /^data:image\/(png|jpe?g|webp|gif)/.test(logo);

export function CertificateScreen({
  levels,
  standingId,
  look,
  saveFile,
  back,
  onBack,
}: {
  levels: Pick<LevelsHooks, "useCertificate">;
  standingId: string;
  look: "belt" | "mark";
  saveFile?: SaveFile | undefined;
  back: string;
  onBack: () => void;
}) {
  const asked = levels.useCertificate(standingId);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const says = asked.data?.certificate;
  const logo = asked.data?.logo ?? null;
  const save = async () => {
    setSaving(true);
    setFailed(false);
    try {
      await saveFile?.(certificatePath(standingId));
    } catch {
      setFailed(true);
    }
    setSaving(false);
  };
  return (
    <Screen>
      <BackHeader back={back} onBack={onBack} title={t("levels.certificate")} />
      {asked.error ? (
        <Text accessibilityRole="alert">{t("levels.certificateNotLoaded")}</Text>
      ) : null}
      {says ? (
        <>
          <View style={styles.paper}>
            {drawn(logo) ? (
              <Image source={{ uri: logo }} style={styles.logo} resizeMode="contain" alt="" />
            ) : (
              <Award size={44} strokeWidth={1.6} color={INK} />
            )}
            <Words style={styles.strong}>{says.business}</Words>
            <Words style={styles.name}>{says.name}</Words>
            <Words style={styles.words}>{says.says}</Words>
            <Words style={styles.what}>{says.what}</Words>
            {says.colour ? <Mark paint={says.colour} stripes={0} look={look} wide /> : null}
            <Words style={styles.on}>{says.on}</Words>
            {says.by ? <Words style={styles.strong}>{says.by}</Words> : null}
          </View>
          {failed ? <Text accessibilityRole="alert">{t("levels.certificateNotSaved")}</Text> : null}
          {saveFile ? (
            <Button label={t("levels.saveCertificate")} busy={saving} onPress={() => void save()} />
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const INK = "#0b1437";
const words = {
  fontFamily: theme.font.family,
  fontSize: theme.font.body,
  color: INK,
  textAlign: "center",
} as const;
const styles = StyleSheet.create({
  paper: {
    alignItems: "center",
    gap: theme.space.sm,
    paddingVertical: theme.space.lg,
    paddingHorizontal: theme.space.md,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.color.border,
    backgroundColor: "#ffffff",
  },
  logo: { width: 160, height: 56 },
  words,
  strong: { ...words, fontWeight: "600" },
  name: { ...words, fontSize: 30, fontWeight: "700", marginTop: theme.space.md },
  what: { ...words, fontSize: 21, fontWeight: "700" },
  on: { ...words, marginTop: theme.space.md },
});
