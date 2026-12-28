// A person's levels in the business's app (agreed mock-up:
// .kim/mockups/gym/levels-and-skills/mock.html, #a-childs-level): the level they are at, what is
// left for the next, and a parent's children under their names. Staff tick and move.
//
// Above it, a grading they or a child are invited to (stage 175); under a level, its certificate, how
// the last grading went, and the classes it opens. Who sees a child's is the host's answer.
//
// Two ways in: `MyLevelsScreen` is the Levels section of My account, and `levelsPart` is the part
// an app passes to its Training tab (stage 141, the slots), which draws nothing for someone with no
// level.
import {
  certificateOf,
  type InSet,
  type LevelsHooks,
  lastWords,
  skillWords,
  timeWords,
  underLevel,
} from "@composable-os/pack-levels/client";
import { t } from "@composable-os/pack-levels/messages";
import { Check } from "lucide-react-native";
import { type ReactNode, useState } from "react";
import { Linking, Pressable, StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { Icon } from "../native-base/icon.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import type { TabPart, TabPartContext } from "../native-base/tab-parts.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { CertificateScreen, type SaveFile } from "./certificate-screen.tsx";
import { type GradingHooks, Invitations, type OpenEvent } from "./gradings.tsx";
import { Mark } from "./mark.tsx";

export type MineHooks = Pick<LevelsHooks, "useMine"> &
  // Only where the business has events, classes or certificates.
  Partial<GradingHooks & Pick<LevelsHooks, "useNextClasses" | "useCertificate">>;

const hasGradings = (levels: MineHooks): levels is MineHooks & GradingHooks =>
  Boolean(levels.useMyGradings && levels.useAnswerInvitation);
const hasNext = (levels: MineHooks): levels is MineHooks & Pick<LevelsHooks, "useNextClasses"> =>
  Boolean(levels.useNextClasses);
const hasCertificate = (
  levels: MineHooks,
): levels is MineHooks & Pick<LevelsHooks, "useCertificate"> => Boolean(levels.useCertificate);

/** What the app gives the levels beside the hooks. */
export interface LevelsOptions {
  /** An event's own page, to book a grading on: `openEvent(events)` of ticketing-native-events. */
  event?: OpenEvent;
  /** Saves a file of the host's, by its path on the host's address, with the phone's share sheet. */
  saveFile?: SaveFile;
}

/** How a screen opens another over it, and the classes. */
interface Goes {
  from: string;
  show: TabPartContext["show"];
  /** Opens the classes to book. Left out outside the tabs. */
  book?: (() => void) | undefined;
}
interface Person {
  personId: string;
  name: string;
  self: boolean;
}

/** A line with its name on the left and how it stands on the right; one with a video opens it. */
function Line({
  name,
  words,
  done = false,
  video,
}: {
  name: string;
  words: string;
  done?: boolean;
  video?: string | null;
}) {
  const line = (
    <>
      <View style={styles.grow}>
        <Text size="body">{name}</Text>
        {video ? (
          <Text size="body" style={styles.link}>
            {t("levels.video")}
          </Text>
        ) : null}
      </View>
      {done ? <Icon icon={Check} /> : null}
      <Text size="body" tone={done ? "default" : "muted"}>
        {words}
      </Text>
    </>
  );
  return video ? (
    <Pressable
      style={styles.line}
      accessibilityRole="link"
      accessibilityLabel={`${name}: ${words}. ${t("levels.video")}`}
      onPress={() => void Linking.openURL(video)}
    >
      {line}
    </Pressable>
  ) : (
    <View style={styles.line} accessible accessibilityLabel={`${name}: ${words}`}>
      {line}
    </View>
  );
}

/** The classes a level they are at has opened. */
function Opens({
  levels,
  person,
  levelId,
  book,
}: {
  levels: Pick<LevelsHooks, "useNextClasses">;
  person: Person;
  levelId: string;
  book?: (() => void) | undefined;
}) {
  const asked = levels.useNextClasses();
  const classes =
    asked.data?.opens.find((one) => one.personId === person.personId && one.levelId === levelId)
      ?.classes ?? [];
  if (!classes.length) return null;
  return (
    <>
      <Text size="body" weight="semibold" accessibilityRole="header">
        {person.self ? t("levels.opensYou") : t("levels.opens", { name: person.name })}
      </Text>
      <Text size="body">{classes.map((one) => one.name).join(", ")}</Text>
      {book ? <Button quiet label={t("levels.bookNext")} onPress={book} /> : null}
    </>
  );
}

function MySet({
  set,
  person,
  levels,
  options,
  goes,
}: {
  set: InSet;
  person: Person;
  levels: MineHooks;
  options: LevelsOptions;
  goes: Goes;
}) {
  const { level, next, skill, lastGrading: last } = set;
  const certificate = certificateOf(set);
  if (skill) {
    return (
      <View style={styles.card}>
        <Text size="body" weight="semibold">
          {set.set}
        </Text>
        <Text size="body" tone="muted">
          {skillWords(skill)}
        </Text>
      </View>
    );
  }
  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.grow}>
          <Text size="heading" weight="semibold">
            {level?.name ?? set.set}
          </Text>
          <Text size="body" tone="muted">
            {underLevel(set)}
          </Text>
        </View>
        {level ? <Mark paint={level.color} stripes={level.stripes} look={set.style} /> : null}
      </View>
      {last ? (
        <View>
          <Text size="body">{[lastWords(last), last.by].filter(Boolean).join(" · ")}</Text>
          {last.note ? (
            <Text size="body" tone="muted">
              {last.note}
            </Text>
          ) : null}
        </View>
      ) : null}
      {certificate && hasCertificate(levels) ? (
        <Button
          quiet
          label={t("levels.seeCertificate")}
          onPress={() =>
            goes.show((onBack) => (
              <CertificateScreen
                levels={levels}
                standingId={certificate.standingId}
                look={set.style}
                saveFile={options.saveFile}
                back={goes.from}
                onBack={onBack}
              />
            ))
          }
        />
      ) : null}
      {level && hasNext(levels) ? (
        <Opens levels={levels} person={person} levelId={level.id} book={goes.book} />
      ) : null}
      {next ? (
        <>
          <Text size="body" weight="semibold" accessibilityRole="header">
            {next.ready
              ? `${t("levels.for", { level: next.name })} · ${t("levels.ready")}`
              : t("levels.for", { level: next.name })}
          </Text>
          {next.classes ? (
            <>
              <Line name={t("levels.classes")} words={t("levels.classesOf", next.classes)} />
              <View style={styles.track} accessibilityElementsHidden importantForAccessibility="no">
                <View
                  style={[
                    styles.along,
                    { width: `${(100 * next.classes.attended) / next.classes.needed}%` },
                  ]}
                />
              </View>
            </>
          ) : null}
          {next.time ? <Line name={t("levels.time")} words={timeWords(next.time)} /> : null}
          {next.skills.map((one) => (
            <Line
              key={one.id}
              name={one.name}
              words={t(one.done ? "levels.done" : "levels.notYet")}
              done={one.done}
              video={one.video}
            />
          ))}
        </>
      ) : null}
    </View>
  );
}

function People({
  levels,
  options,
  goes,
  quiet,
}: {
  levels: MineHooks;
  options: LevelsOptions;
  goes: Goes;
  quiet: boolean;
}) {
  const { data, isPending, error } = levels.useMine();
  const invitations = hasGradings(levels) ? (
    <Invitations levels={levels} event={options.event} from={goes.from} show={goes.show} />
  ) : null;
  if (isPending) {
    return quiet ? null : <PageSkeleton inPage shape="cards" label="your levels" />;
  }
  if (error || !data) return <Text accessibilityRole="alert">{t("levels.mineNotLoaded")}</Text>;
  return (
    <View style={styles.people}>
      {invitations}
      {data.people.length || quiet ? null : <Text>{t("levels.mineEmpty")}</Text>}
      {quiet && data.people.length ? (
        <GroupHeading label={t("levels.level")} hasCount={false} />
      ) : null}
      {data.people.map((person) => (
        <View key={person.personId} style={styles.person}>
          {person.self && data.people.length === 1 ? null : (
            <Text size="heading" weight="semibold" accessibilityRole="header">
              {person.name}
            </Text>
          )}
          {person.sets.map((set) => (
            <MySet
              key={set.setId}
              set={set}
              person={person}
              levels={levels}
              options={options}
              goes={goes}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

export function MyLevelsScreen({ levels, ...options }: { levels: MineHooks } & LevelsOptions) {
  // A certificate or an event opens over the section, and comes back to it.
  const [over, setOver] = useState<((onBack: () => void) => ReactNode) | null>(null);
  if (over) return over(() => setOver(null));
  const goes: Goes = { from: t("levels.mineTitle"), show: (screen) => setOver(() => screen) };
  return (
    <Screen title={t("levels.mineTitle")}>
      <People levels={levels} options={options} goes={goes} quiet={false} />
    </Screen>
  );
}

/**
 * The "Level" part of an app's Training tab:
 * `trainingParts={[levelsPart(levels, { event: openEvent(events), saveFile })]}`.
 */
export function levelsPart(levels: MineHooks, options: LevelsOptions = {}): TabPart {
  return {
    key: "levels",
    render: (context) => (
      <People
        levels={levels}
        options={options}
        goes={{ from: context.from, show: context.show, book: () => context.open("book") }}
        quiet
      />
    ),
  };
}

const styles = StyleSheet.create({
  people: { gap: theme.space.md },
  person: { gap: theme.space.sm },
  card: {
    gap: theme.space.sm,
    padding: theme.space.md,
    borderRadius: 12,
    backgroundColor: theme.color.surface,
  },
  head: { flexDirection: "row", alignItems: "center", gap: theme.space.md },
  grow: { flex: 1, minWidth: 0 },
  line: { flexDirection: "row", alignItems: "center", gap: theme.space.sm, minHeight: 44 },
  link: { textDecorationLine: "underline" },
  track: {
    height: 8,
    borderRadius: 4,
    overflow: "hidden",
    backgroundColor: theme.color.border,
  },
  along: { height: 8, borderRadius: 4, backgroundColor: theme.color.primary },
});
