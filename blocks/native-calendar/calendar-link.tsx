// "Keep my phone calendar up to date" (stage 142, ADR 0890), a section of the account: a private
// link the phone's own calendar app follows, made, sent and turned off here. The link is a secret
// the host shows once, when it is made, so it is held only while this is on the screen.
import {
  CALENDAR_LINK_SAYS,
  type CalendarHooks,
  calendarLinkOpen,
  calendarLinkUrl,
} from "@composable-os/client";
import { useState } from "react";
import { Linking, Platform, Share } from "react-native";
import { Button } from "../native-base/button.tsx";
import { Text } from "../native-base/text.tsx";

type Hooks = Pick<
  CalendarHooks,
  "useCalendarLink" | "useMakeCalendarLink" | "useTurnOffCalendarLink"
>;

export function CalendarLink({ calendar, hostUrl }: { calendar: Hooks; hostUrl: string }) {
  const link = calendar.useCalendarLink();
  const make = calendar.useMakeCalendarLink();
  const turnOff = calendar.useTurnOffCalendarLink();
  const [url, setUrl] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [problem, setProblem] = useState(false);

  async function act(what: () => Promise<void>) {
    setProblem(false);
    setSaid(null);
    try {
      await what();
      link.refetch?.();
    } catch {
      setProblem(true);
    }
  }
  const newLink = () =>
    act(async () => {
      const made = await make.mutateAsync({});
      setUrl(calendarLinkUrl(made.path, hostUrl));
    });
  const off = () =>
    act(async () => {
      await turnOff.mutateAsync({});
      setUrl(null);
      setSaid(CALENDAR_LINK_SAYS.isOff);
    });

  const trouble = problem ? (
    <Text tone="danger" accessibilityRole="alert">
      {CALENDAR_LINK_SAYS.failed}
    </Text>
  ) : null;

  if (link.isPending) return <Text tone="muted">{CALENDAR_LINK_SAYS.loading}</Text>;
  if (!link.data) return <Text tone="danger">{CALENDAR_LINK_SAYS.failed}</Text>;

  if (url) {
    return (
      <>
        <Text>{CALENDAR_LINK_SAYS.secret}</Text>
        {/* An iPhone's calendar follows a webcal link it is asked to open; Android's does not. */}
        {Platform.OS === "ios" ? (
          <Button
            label={CALENDAR_LINK_SAYS.open}
            onPress={() =>
              void act(async () => void (await Linking.openURL(calendarLinkOpen(url))))
            }
          />
        ) : null}
        <Button
          quiet={Platform.OS === "ios"}
          label={CALENDAR_LINK_SAYS.share}
          onPress={() => void act(async () => void (await Share.share({ message: url })))}
        />
        {trouble}
        <Button
          destructive
          busy={turnOff.isPending}
          label={CALENDAR_LINK_SAYS.off}
          onPress={() => void off()}
        />
      </>
    );
  }
  if (link.data.active) {
    return (
      <>
        <Text>{CALENDAR_LINK_SAYS.on}</Text>
        <Text tone="muted">{CALENDAR_LINK_SAYS.replaceAbout}</Text>
        <Button
          quiet
          busy={make.isPending}
          label={CALENDAR_LINK_SAYS.replace}
          onPress={() => void newLink()}
        />
        <Text tone="muted">{CALENDAR_LINK_SAYS.offAbout}</Text>
        {trouble}
        <Button
          destructive
          busy={turnOff.isPending}
          label={CALENDAR_LINK_SAYS.off}
          onPress={() => void off()}
        />
      </>
    );
  }
  return (
    <>
      {said ? <Text accessibilityLiveRegion="polite">{said}</Text> : null}
      <Text>{CALENDAR_LINK_SAYS.about}</Text>
      {trouble}
      <Button
        busy={make.isPending}
        label={CALENDAR_LINK_SAYS.make}
        onPress={() => void newLink()}
      />
    </>
  );
}
