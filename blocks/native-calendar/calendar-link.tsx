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
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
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

  if (link.isPending) return <PageSkeleton inPage shape="form" label="your calendar link" />;
  if (!link.data) return <Text tone="danger">{CALENDAR_LINK_SAYS.failed}</Text>;
  return (
    <CalendarLinkView
      url={url}
      active={link.data.active}
      said={said}
      problem={problem}
      making={make.isPending}
      turningOff={turnOff.isPending}
      onMake={() => void newLink()}
      onTurnOff={() => void off()}
      onOpen={(made) => void act(async () => void (await Linking.openURL(calendarLinkOpen(made))))}
      onShare={(made) => void act(async () => void (await Share.share({ message: made })))}
    />
  );
}

/** The link's part of the account as it is drawn: none yet, one just made, or one already going. */
export function CalendarLinkView({
  url,
  active,
  said,
  problem,
  making,
  turningOff,
  onMake,
  onTurnOff,
  onOpen,
  onShare,
}: {
  /** The link just made, which the host shows once. */
  url: string | null;
  active: boolean;
  said: string | null;
  problem: boolean;
  making: boolean;
  turningOff: boolean;
  onMake: () => void;
  onTurnOff: () => void;
  onOpen: (url: string) => void;
  onShare: (url: string) => void;
}) {
  const trouble = problem ? (
    <Text tone="danger" accessibilityRole="alert">
      {CALENDAR_LINK_SAYS.failed}
    </Text>
  ) : null;

  if (url) {
    return (
      <>
        <Text>{CALENDAR_LINK_SAYS.secret}</Text>
        {/* An iPhone's calendar follows a webcal link it is asked to open; Android's does not. */}
        {Platform.OS === "ios" ? (
          <Button label={CALENDAR_LINK_SAYS.open} onPress={() => onOpen(url)} />
        ) : null}
        <Button
          quiet={Platform.OS === "ios"}
          label={CALENDAR_LINK_SAYS.share}
          onPress={() => onShare(url)}
        />
        {trouble}
        <Button destructive busy={turningOff} label={CALENDAR_LINK_SAYS.off} onPress={onTurnOff} />
      </>
    );
  }
  if (active) {
    return (
      <>
        <Text>{CALENDAR_LINK_SAYS.on}</Text>
        <Text tone="muted">{CALENDAR_LINK_SAYS.replaceAbout}</Text>
        <Button quiet busy={making} label={CALENDAR_LINK_SAYS.replace} onPress={onMake} />
        <Text tone="muted">{CALENDAR_LINK_SAYS.offAbout}</Text>
        {trouble}
        <Button destructive busy={turningOff} label={CALENDAR_LINK_SAYS.off} onPress={onTurnOff} />
      </>
    );
  }
  return (
    <>
      {said ? <Text accessibilityLiveRegion="polite">{said}</Text> : null}
      <Text>{CALENDAR_LINK_SAYS.about}</Text>
      {trouble}
      <Button busy={making} label={CALENDAR_LINK_SAYS.make} onPress={onMake} />
    </>
  );
}
