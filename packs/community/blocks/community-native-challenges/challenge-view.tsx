// A challenge's page as it looks (stage 184): before joining, what counts, theirs so far, what they
// get and what it costs, with Join along the foot; once in, a ring of how far along they are, the
// board, what counted and what they added. Nobody is told they are behind. It holds no data:
// challenge-page.tsx gives it. Drawn from the mock-up
// .kim/mockups/gym/community/member-app.html.
import { dateIn, formatDay, type ShownPhoto } from "@composable-os/client";
import {
  amountWords,
  type Board,
  boardValue,
  type ChallengePage,
  correctionWords,
  countsWords,
  daysWords,
  goalWords,
  lastTitle,
  nounOf,
  numberTyped,
  onBoardWords,
  peopleWords,
  priceWords,
  prizeWords,
  progressWords,
  shareOf,
  toGoWords,
  whenWords,
} from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { type ReactNode, useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { DatePickerField } from "../native-base/date-picker.tsx";
import { Face } from "../native-base/face.tsx";
import { Fact } from "../native-base/fact.tsx";
import { Field } from "../native-base/field.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { NoticeCard } from "../native-base/notice-card.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { SwitchRow } from "../native-base/switch-row.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { TimerDial } from "../native-base/timer-dial.tsx";
import { useWholeScreen } from "../native-base/whole-screen.ts";
import { ChatRow } from "../native-chat/chat-row.tsx";

const RING = 112;
const PICTURE_WIDTH = 800;
const short = (day: string) => formatDay(day, { weekday: "short", year: false });

export interface ChallengeViewProps {
  back: string;
  onBack: () => void;
  /** Null while it loads, and when it could not. */
  page: ChallengePage | null;
  /** The pictures of those on the board, by id. */
  faces?: ReadonlyMap<string, ShownPhoto> | undefined;
  mediaUrl?: (id: string, width: number) => string;
  said?: string | null;
  problem?: string | null;
  busy: boolean;
  onTryAgain?: (() => void) | undefined;
  /** The press along the foot, for someone who is not in it. */
  join: ReactNode;
  /** It costs something and can't be paid for here. */
  atDesk: boolean;
  onShowMe: (on: boolean) => void;
  /** Adds a number for a day; false when it was refused. */
  onLog: (amount: number, date: string) => Promise<boolean>;
  onDelete: (logId: string) => void;
  /** Opens its group's chat, where the app has chats. */
  onChat?: ((id: string) => void) | undefined;
  onLeave: () => void;
}

export function ChallengeView(props: ChallengeViewProps) {
  useWholeScreen();
  const { back, onBack, page, mediaUrl, said, problem, onTryAgain, join } = props;
  const c = page?.challenge;
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <BackHeader
            back={back}
            onBack={onBack}
            title={c?.name ?? t("community.challenges.one")}
            line={c ? [daysWords(c), whenWords(c)].filter(Boolean).join(" · ") : null}
          />
          {problem ? (
            <View accessibilityRole="alert" accessibilityLiveRegion="polite">
              <Banner tone="attention" message={problem} />
            </View>
          ) : null}
          {said ? <NoticeCard title={said} /> : null}
          {page ? (
            <>
              {page.challenge.picture && mediaUrl ? (
                <Image
                  source={{ uri: mediaUrl(page.challenge.picture, PICTURE_WIDTH) }}
                  style={styles.picture}
                  resizeMode="cover"
                  accessibilityIgnoresInvertColors
                  alt=""
                />
              ) : null}
              {page.challenge.state === "in" ? (
                <Joined {...props} page={page} />
              ) : (
                <Deciding page={page} atDesk={props.atDesk} />
              )}
            </>
          ) : onTryAgain ? (
            <Button quiet label={t("community.challenges.tryAgain")} onPress={onTryAgain} />
          ) : (
            <PageSkeleton inPage shape="record" label={t("community.challenges.one")} />
          )}
        </Screen>
      </View>
      {join ? <ActionBar actions={join} /> : null}
    </View>
  );
}

/** What someone reads before they join. */
function Deciding({ page, atDesk }: { page: ChallengePage; atDesk: boolean }) {
  const c = page.challenge;
  const prize = prizeWords(c, c.currency);
  return (
    <>
      <Text size="body">{goalWords(c, page.test)}</Text>
      {c.about ? <Text tone="muted">{c.about}</Text> : null}
      <List>
        <Fact label={t("community.challenges.whatCounts")} value={countsWords(page)} />
        {c.counted ? (
          <Fact
            label={t("community.challenges.soFar")}
            value={amountWords(c, c.value, page.test)}
          />
        ) : null}
        {prize ? <Fact label={t("community.challenges.finishIt")} value={prize} /> : null}
        {page.program ? (
          <Fact
            label={t("community.challenges.program")}
            value={t("community.challenges.programLine")}
          />
        ) : null}
        <Fact label={t("community.challenges.price")} value={priceWords(c.price, c.currency)} />
        {c.joinUntil && c.joinUntil !== c.until ? (
          <Fact label={t("community.challenges.joinBy")} value={short(c.joinUntil)} />
        ) : null}
      </List>
      <Text tone="muted">
        {c.state === "closed" ? t("community.challenges.closed") : peopleWords(c.people)}
      </Text>
      {atDesk ? (
        <Text>
          {t("community.challenges.notByCard", { price: priceWords(c.price, c.currency) })}
        </Text>
      ) : null}
    </>
  );
}

function Joined({
  page,
  faces,
  busy,
  onShowMe,
  onLog,
  onDelete,
  onChat,
  onLeave,
}: ChallengeViewProps & { page: ChallengePage }) {
  const c = page.challenge;
  const [leaving, setLeaving] = useState(false);
  const [adding, setAdding] = useState(false);
  const prize = prizeWords(c, c.currency);
  const own = page.logs.filter((one) => one.yours);
  const putRight = page.logs.filter((one) => !one.yours);
  const { chat } = page;
  const canAdd = c.counts === "log" && c.started && !c.over;
  return (
    <>
      <Progress page={page} />
      {canAdd ? (
        <Button
          label={t("community.challenges.add", { noun: nounOf(c, 2) })}
          onPress={() => setAdding(true)}
        />
      ) : null}
      {chat && onChat ? (
        <List>
          <ChatRow
            name={page.group ?? c.name}
            line={t("community.challenges.chat")}
            unread={chat.unread}
            onPress={() => onChat(chat.id)}
          />
        </List>
      ) : null}
      {page.boardOf ? (
        <BoardPart page={page} board={page.boardOf} faces={faces} busy={busy} onShowMe={onShowMe} />
      ) : null}
      {c.counts !== "log" && page.last.length ? (
        <>
          <GroupHeading label={t("community.challenges.last")} hasCount={false} />
          <List>
            {page.last.map((one) => (
              <Fact
                key={`${one.at}-${one.title}-${one.amount}`}
                label={lastTitle(c, one.title)}
                value={
                  c.counts === "test"
                    ? `${amountWords(c, one.amount, page.test)} · ${short(dateIn(one.at, page.zone))}`
                    : short(dateIn(one.at, page.zone))
                }
              />
            ))}
          </List>
        </>
      ) : null}
      {putRight.length ? (
        <>
          <GroupHeading label={t("community.challenges.putRight")} hasCount={false} />
          <List>
            {putRight.map((one) => (
              <View key={one.id} style={styles.logged}>
                <View style={styles.words}>
                  <Text size="body">
                    {`${correctionWords(c, one.amount)} · ${short(one.date)}`}
                  </Text>
                  {one.note ? <Text tone="muted">{one.note}</Text> : null}
                </View>
              </View>
            ))}
          </List>
        </>
      ) : null}
      {own.length ? (
        <>
          <GroupHeading label={t("community.challenges.yours")} hasCount={false} />
          <List>
            {own.map((one) => (
              <View key={one.id} style={styles.logged}>
                <View style={styles.words}>
                  <Text size="body">{amountWords(c, one.amount)}</Text>
                  <Text tone="muted">{short(one.date)}</Text>
                </View>
                {c.over ? null : (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={t("community.challenges.deleteLabel", {
                      amount: amountWords(c, one.amount),
                      day: short(one.date),
                    })}
                    aria-disabled={busy}
                    disabled={busy}
                    style={styles.press}
                    onPress={() => onDelete(one.id)}
                  >
                    <Text size="body" style={styles.pressWords}>
                      {t("community.challenges.delete")}
                    </Text>
                  </Pressable>
                )}
              </View>
            ))}
          </List>
        </>
      ) : null}
      <List>
        <Fact label={t("community.challenges.whatCounts")} value={countsWords(page)} />
        {prize ? <Fact label={t("community.challenges.finishIt")} value={prize} /> : null}
        {page.program ? (
          <Fact
            label={t("community.challenges.program")}
            value={t("community.challenges.programLine")}
          />
        ) : null}
        {page.group ? (
          <Fact
            label={t("community.challenges.group")}
            value={t("community.challenges.groupLine", { group: page.group })}
          />
        ) : null}
      </List>
      {c.about ? <Text tone="muted">{c.about}</Text> : null}
      {c.over ? null : (
        <Button
          quiet
          disabled={busy}
          label={t("community.challenges.leave")}
          onPress={() => setLeaving(true)}
        />
      )}
      <Sheet
        open={leaving}
        title={t("community.challenges.leaveTitle", { name: c.name })}
        onClose={() => setLeaving(false)}
      >
        <Text>{t("community.challenges.leaveLine")}</Text>
        {c.price > 0 ? <Text>{t("community.challenges.leavePaid")}</Text> : null}
        <Button
          destructive
          label={t("community.challenges.leave")}
          onPress={() => {
            setLeaving(false);
            onLeave();
          }}
        />
        <Button quiet label={t("community.challenges.stay")} onPress={() => setLeaving(false)} />
      </Sheet>
      {adding ? (
        <AddNumber page={page} busy={busy} onLog={onLog} onClose={() => setAdding(false)} />
      ) : null}
    </>
  );
}

/** The ring, or for one with no target the number alone. */
function Progress({ page }: { page: ChallengePage }) {
  const c = page.challenge;
  const share = shareOf(c);
  const togo = toGoWords(c);
  const words = progressWords(c, page.test);
  const title = c.made ? t("community.challenges.didIt") : (togo?.title ?? words);
  const line = c.made ? words : togo ? togo.line : peopleWords(c.people);
  return (
    <View style={styles.progress}>
      {share === null || c.target === null ? null : (
        <TimerDial
          clock={false}
          size={RING}
          share={share}
          value={c.value.toLocaleString("en")}
          line={`of ${c.target.toLocaleString("en")}`}
          label={words}
        />
      )}
      <View style={styles.words}>
        <Text size="heading" weight="semibold">
          {title}
        </Text>
        {line ? <Text tone="muted">{line}</Text> : null}
        {share === null ? null : <Text tone="muted">{peopleWords(c.people)}</Text>}
      </View>
    </View>
  );
}

function BoardPart({
  page,
  board,
  faces,
  busy,
  onShowMe,
}: {
  page: ChallengePage;
  board: Board;
  faces: ReadonlyMap<string, ShownPhoto> | undefined;
  busy: boolean;
  onShowMe: (on: boolean) => void;
}) {
  const mine = board.rows.find((row) => row.you);
  const bands = page.challenge.bands;
  return (
    <>
      <GroupHeading label={t("community.challenges.board")} count={String(board.count)} />
      <View style={styles.board}>
        {board.rows.length ? (
          board.rows.map((row, i) => {
            const says = boardValue(page.challenge, row, page.test);
            const shown = row.you ? t("community.challenges.you") : row.name;
            return (
              <View
                // Two people may share a short name; the host's order is what tells them apart.
                // biome-ignore lint/suspicious/noArrayIndexKey: rows have no id by design.
                key={i}
                accessible
                accessibilityLabel={[row.place, shown, says].filter((x) => x !== null).join(", ")}
                style={[styles.rank, i > 0 ? styles.divided : null]}
              >
                {bands ? null : (
                  <Text tone="muted" style={styles.place}>
                    {row.place}
                  </Text>
                )}
                <Face
                  name={row.name}
                  source={row.picture ? faces?.get(row.picture)?.small : undefined}
                />
                <View style={styles.words}>
                  <Text size="body" weight={row.you ? "semibold" : "regular"}>
                    {shown}
                  </Text>
                </View>
                <Text size="body" style={styles.value}>
                  {says}
                </Text>
              </View>
            );
          })
        ) : (
          <View style={styles.rank}>
            <Text tone="muted">{t("community.challenges.boardEmpty")}</Text>
          </View>
        )}
      </View>
      <View style={styles.board}>
        <SwitchRow
          label={t("community.challenges.showMe")}
          detail={
            board.you ? onBoardWords(mine?.name ?? null) : t("community.challenges.showMeOff")
          }
          on={board.you}
          disabled={busy}
          onChange={onShowMe}
        />
      </View>
    </>
  );
}

/** A number for a day: today, or an earlier one of the challenge. */
function AddNumber({
  page,
  busy,
  onLog,
  onClose,
}: {
  page: ChallengePage;
  busy: boolean;
  onLog: ChallengeViewProps["onLog"];
  onClose: () => void;
}) {
  const noun = nounOf(page.challenge, 2);
  const [typed, setTyped] = useState("");
  const [date, setDate] = useState(page.today);
  const [wrong, setWrong] = useState(false);
  const save = async () => {
    const many = numberTyped(typed);
    if (!many) {
      setWrong(true);
      return;
    }
    // Refused or not, the page behind says what happened.
    await onLog(many, date);
    onClose();
  };
  return (
    <Sheet open title={t("community.challenges.add", { noun })} onClose={onClose}>
      <Field
        label={t("community.challenges.howMany", { noun })}
        value={typed}
        keyboardType="decimal-pad"
        maxLength={9}
        autoFocus
        error={wrong ? t("community.challenges.howManyMissing") : null}
        onChangeText={(next: string) => {
          setTyped(next);
          setWrong(false);
        }}
      />
      <DatePickerField
        mode="date"
        label={t("community.challenges.whichDay")}
        value={date}
        years={{
          from: Number((page.challenge.from ?? page.today).slice(0, 4)),
          to: Number(page.today.slice(0, 4)),
        }}
        onSave={setDate}
      />
      <Button
        busy={busy}
        label={t("community.challenges.add", { noun })}
        onPress={() => void save()}
      />
      <Button quiet label={t("community.challenges.notNow")} onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
  picture: { width: "100%", aspectRatio: 16 / 9, borderRadius: 14 },
  progress: {
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
    padding: theme.space.md,
    borderRadius: 14,
    backgroundColor: theme.color.surface,
  },
  words: { flex: 1, minWidth: 0, gap: 2 },
  board: { backgroundColor: theme.color.surface, borderRadius: 12, overflow: "hidden" },
  rank: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 56,
    paddingHorizontal: theme.space.md,
    paddingVertical: theme.space.sm,
  },
  divided: { borderTopWidth: 1, borderTopColor: theme.color.border },
  place: { width: 22, fontVariant: ["tabular-nums"] },
  value: { fontVariant: ["tabular-nums"] },
  press: { minHeight: theme.target, justifyContent: "center", paddingHorizontal: theme.space.md },
  pressWords: { color: theme.color.primaryText },
  logged: {
    flexDirection: "row",
    alignItems: "center",
    gap: theme.space.sm,
    paddingLeft: theme.space.md,
    minHeight: 56,
  },
});
