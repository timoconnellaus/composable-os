// Groups, the people someone blocked, and how to reach the business about a post (stage 149). It
// holds no data: feed-screen.tsx gives it.
import type { Group } from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { StyleSheet, View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Banner, Notice } from "../native-base/notice.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

function Row({
  title,
  line,
  action,
  divider,
}: {
  title: string;
  line?: string | null;
  action?: { label: string; onPress: () => void } | null;
  divider: boolean;
}) {
  return (
    <View style={[styles.row, divider ? styles.divider : null]}>
      <View style={styles.words}>
        <Text weight="semibold" size="body">
          {title}
        </Text>
        {line ? (
          <Text tone="muted" size="small">
            {line}
          </Text>
        ) : null}
      </View>
      {action ? (
        <View accessible={false}>
          <Button quiet label={action.label} onPress={action.onPress} />
        </View>
      ) : null}
    </View>
  );
}

function Heading({ children }: { children: string }) {
  return (
    <Text accessibilityRole="header" style={styles.heading}>
      {children}
    </Text>
  );
}

export function GroupsView({
  back,
  onBack,
  groups,
  blocked,
  contact,
  problem,
  toast,
  onJoin,
  onLeave,
  onUnblock,
}: {
  back: string;
  onBack: () => void;
  /** Null while they load. */
  groups: Group[] | null;
  blocked: { blockId: string; name: string }[];
  contact: string | null;
  problem?: string | null;
  toast?: string | null;
  onJoin: (group: Group) => void;
  onLeave: (group: Group) => void;
  onUnblock: (blockId: string) => void;
}) {
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <BackHeader back={back} onBack={onBack} title={t("community.app.groups")} />
          {problem ? <Banner tone="attention" message={problem} /> : null}
          {groups === null ? (
            <PageSkeleton shape="list" label={t("community.app.groups")} />
          ) : groups.length ? (
            <View style={styles.list}>
              {groups.map((group, i) => (
                <Row
                  key={group.id}
                  divider={i > 0}
                  title={group.name}
                  line={group.lead ? t("community.app.runs", { name: group.lead }) : null}
                  action={
                    group.people === "everyone"
                      ? null
                      : group.youAreIn
                        ? {
                            label: t("community.app.leave"),

                            onPress: () => onLeave(group),
                          }
                        : {
                            label: t("community.app.join"),

                            onPress: () => onJoin(group),
                          }
                  }
                />
              ))}
            </View>
          ) : (
            <Text tone="muted">{t("community.app.noGroups")}</Text>
          )}
          {blocked.length ? (
            <>
              <Heading>{t("community.app.blockedPeople")}</Heading>
              <View style={styles.list}>
                {blocked.map((person, i) => (
                  <Row
                    key={person.blockId}
                    divider={i > 0}
                    title={person.name}
                    action={{
                      label: t("community.app.unblock"),

                      onPress: () => onUnblock(person.blockId),
                    }}
                  />
                ))}
              </View>
            </>
          ) : null}
          <Heading>{t("community.app.worried")}</Heading>
          <Text size="body" selectable>
            {contact ? t("community.app.contact", { contact }) : t("community.app.contactNone")}
          </Text>
        </Screen>
      </View>
      {toast ? (
        <View style={styles.toast} accessibilityLiveRegion="polite">
          <Notice message={toast} hasAction={false} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.color.background },
  page: { flex: 1, minHeight: 0 },
  list: { backgroundColor: theme.color.surface, borderRadius: 12, overflow: "hidden" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 60,
    paddingHorizontal: 14,
    paddingVertical: theme.space.sm,
  },
  divider: { borderTopWidth: 1, borderTopColor: theme.color.border },
  words: { flex: 1, minWidth: 0, gap: 2 },
  heading: {
    marginTop: theme.space.sm,
    fontSize: theme.font.sectionHead,
    fontWeight: theme.font.headingWeight,
    textTransform: theme.font.headingCase,
    fontFamily: theme.font.headingFamily,
  },
  toast: { paddingHorizontal: theme.space.md, paddingTop: theme.space.sm, paddingBottom: 12 },
});
