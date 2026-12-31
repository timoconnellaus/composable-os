// What's changed (stage 188, ADR 2480), for the mobile app: what the business told the signed-in
// customer in the last year, the newest first, each opening on its words. Opening one tells the
// business it was read, so it isn't sent again. A new price says what they pay now, what they will
// pay and by when they can leave with no fee, all in the host's words (me.notices.list), with the
// way to their plan. A pressed alert opens the one it is about (`at`).
import {
  type AccountHooks,
  type AccountNotice,
  accountDay,
  formatDay,
} from "@composable-os/client";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { theme } from "../native-base/theme.ts";
import { useBack } from "../native-base/use-back.ts";

type Hooks = Pick<AccountHooks, "useNotices" | "useOpenNotice">;

/** Two memberships of theirs may be in one message: each is a row of its own. */
const keyOf = (notice: AccountNotice) => `${notice.id}:${notice.price?.subscriptionId ?? ""}`;

export function WhatsChanged({
  account,
  at,
  onPlan,
}: {
  account: Hooks;
  /** The notice to open first, by its id: a pressed alert's. */
  at?: string | undefined;
  /** Goes to where a plan is changed or cancelled; undefined for one with nowhere in the app. */
  onPlan?: (notice: AccountNotice) => (() => void) | undefined;
}) {
  const notices = account.useNotices();
  const read = account.useOpenNotice();
  const [open, setOpen] = useState<string | null>(null);
  const items = notices.data?.items;
  const first = useRef(at);

  function show(notice: AccountNotice) {
    setOpen(keyOf(notice));
    // Not counted as read is no fault of theirs: it opens all the same.
    if (notice.isNew) {
      read
        .mutateAsync({ id: notice.id })
        .then(() => notices.refetch?.())
        .catch(() => undefined);
    }
  }
  useEffect(() => {
    const wanted = first.current && items?.find((n) => n.id === first.current);
    if (!wanted) return;
    first.current = undefined;
    show(wanted);
  });
  const shown = items?.find((n) => keyOf(n) === open);
  useBack(shown ? () => setOpen(null) : null);

  if (notices.isPending) return <PageSkeleton shape="list" label="what's changed" />;
  if (notices.error || !items) {
    return (
      <Text style={styles.body} accessibilityRole="alert">
        We could not load what's changed. Try again in a minute.
      </Text>
    );
  }
  if (shown) {
    const toPlan = shown.price ? onPlan?.(shown) : undefined;
    return (
      <View style={styles.part}>
        <Text style={styles.title} accessibilityRole="header">
          {shown.title}
        </Text>
        <Text style={styles.detail}>{accountDay(shown.at)}</Text>
        {shown.words ? <Text style={styles.body}>{shown.words}</Text> : null}
        {shown.price?.lines.map((line) => (
          <Text key={line} style={styles.body}>
            {line}
          </Text>
        ))}
        {!shown.price && shown.startsOn ? (
          <Text style={styles.detail}>
            {`Starts on ${formatDay(`${shown.startsOn}T12:00:00.000Z`, { zone: "UTC", weekday: "short" })}`}
          </Text>
        ) : null}
        {toPlan ? <Button label="Change or cancel your plan" onPress={toPlan} /> : null}
        <Button quiet label="Back to what's changed" onPress={() => setOpen(null)} />
      </View>
    );
  }
  return (
    <List empty="Nothing has changed.">
      {items.map((notice) => (
        <ItemRow
          key={keyOf(notice)}
          title={notice.title}
          detail={accountDay(notice.at)}
          hasStatus={notice.isNew}
          status="New"
          onPress={() => show(notice)}
        />
      ))}
    </List>
  );
}

const styles = StyleSheet.create({
  part: { gap: theme.space.md },
  title: {
    fontSize: theme.font.body,
    fontWeight: "600",
    color: theme.color.text,
    fontFamily: theme.font.family,
  },
  detail: { fontSize: theme.font.small, color: theme.color.muted, fontFamily: theme.font.family },
  body: { fontSize: theme.font.body, color: theme.color.text, fontFamily: theme.font.family },
});
