// Getting in, for a customer's phone app (stage 169, ADRs 2291 and 2292): the door code while the
// host says they may come in, or the first reason why not with the step that fixes it, and what to
// know when nobody is on. Agreed drawing: .kim/mockups/gym/getting-in/index.html, screens 2 to 5.
//
// The code is never kept. The host is asked again every 20 seconds and whenever the app comes back
// to the front, and a code goes from the screen when the answer changes, when it has been up for as
// long as the host allows without a fresh answer (no signal), and when the app is put away.
import {
  type AgreementsHooks,
  type DoorHelp,
  type DoorHooks,
  type DoorReason,
  type DoorStep,
  type GetIn,
  type OpeningHoursHooks,
  staffedLine,
  thingHoursLine,
} from "@composable-os/client";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, Linking, StyleSheet, Text, View } from "react-native";
import { BeforeYouGoOnScreen } from "../native-agreements-due/before-you-go-on-screen.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { List } from "../native-base/list.tsx";
import { Row } from "../native-base/row.tsx";
import { Screen } from "../native-base/screen.tsx";
import { theme } from "../native-base/theme.ts";
import { type BirthDateHooks, BirthDateStep } from "../native-birth-date/birth-date-step.tsx";

/** How often the code is asked for again while it is on the screen. */
const ASK_AGAIN_MS = 20_000;

/** The word on the button that puts a reason right. */
const STEP_WORDS: Partial<Record<DoorStep, string>> = {
  sign: "Read and sign",
  birth_date: "Add your date of birth",
  pay: "See what to pay",
  book: "Book something",
  plans: "See plans",
};

export interface GetInScreenProps {
  door: DoorHooks;
  /** Which location's door, for a business with more than one; left out, the member's own. */
  location?: string | null;
  /** Where the way back goes: the tab it was opened from. */
  back: string;
  onBack: () => void;
  /** With it, a document is read and signed here. */
  agreements?: Pick<AgreementsHooks, "useDue" | "useAccept">;
  /** With it, a date of birth is given here. */
  birthDate?: BirthDateHooks;
  /** With it, the rooms that keep hours are listed under the code. */
  hours?: OpeningHoursHooks;
  /** Their own code to hold up, where a tablet lets them in. */
  ownCode?: (onBack: () => void) => ReactNode;
  /** The app's own way to pay, to book and to see plans. */
  steps?: Partial<Record<"pay" | "book" | "plans", () => void>>;
}

export function GetInScreen(props: GetInScreenProps) {
  const { door, back, onBack, agreements, birthDate, ownCode, steps } = props;
  const location = props.location ?? undefined;
  const asked = door.useGetIn(location);
  const { data, refetch } = asked;
  const shown = useDoorCode(door, data?.way === "code", location);
  // A document or a date of birth, over this screen.
  const [fixing, setFixing] = useState<"sign" | "birth_date" | null>(null);
  const again = useCallback(() => {
    void refetch?.();
    shown.ask();
  }, [refetch, shown.ask]);
  const fixed = useCallback(() => {
    setFixing(null);
    again();
  }, [again]);

  if (fixing === "sign" && agreements) {
    return <BeforeYouGoOnScreen agreements={agreements} onDone={fixed} />;
  }
  if (fixing === "birth_date" && birthDate) {
    return (
      <BirthDateStep
        asked={{
          rule: "birth_date_needed",
          message: "",
          personId: "",
          name: null,
          self: true,
          title: "",
          words: "",
          signIn: false,
        }}
        hooks={birthDate}
        back="Get in"
        onBack={() => setFixing(null)}
        onGiven={fixed}
      />
    );
  }

  // The code's own answer is the fresher of the two.
  const reason = data?.way === "code" ? (shown.answer?.reason ?? null) : (data?.reason ?? null);
  if (data?.way === "tablet" && data.comeIn && ownCode) return <>{ownCode(onBack)}</>;
  const fix = reason ? stepOf(reason) : undefined;

  function stepOf({ step }: DoorReason): (() => void) | undefined {
    if (step === "sign") return agreements ? () => setFixing("sign") : undefined;
    if (step === "birth_date") return birthDate ? () => setFixing("birth_date") : undefined;
    if (step === "pay" || step === "book" || step === "plans") return steps?.[step];
    return undefined;
  }

  return (
    <Screen>
      <BackHeader back={back} onBack={onBack} title="Get in" />
      {!data ? (
        asked.isPending ? (
          <ActivityIndicator color={theme.color.muted} accessibilityLabel="Loading" />
        ) : (
          <NotLoaded onAgain={again} />
        )
      ) : (
        <>
          {shown.answer?.code ? (
            <Code place={data.location.name} code={shown.answer.code} warning={shown.warning} />
          ) : (
            <>
              <PlaceNow now={data} />
              {reason ? (
                <Reason
                  reason={reason}
                  {...(fix
                    ? { action: { label: STEP_WORDS[reason.step] ?? "", onPress: fix } }
                    : {})}
                />
              ) : shown.failed ? (
                <NotLoaded onAgain={again} />
              ) : data.way === "code" ? (
                <ActivityIndicator color={theme.color.muted} accessibilityLabel="Loading" />
              ) : (
                <EmptyState title="Please see the desk" line="Staff let you in here." />
              )}
            </>
          )}
          {props.hours ? <Rooms hours={props.hours} location={location} /> : null}
          {data.help ? <Help help={data.help} /> : null}
        </>
      )}
    </Screen>
  );
}

/** Asks for the code while `on`, and holds it no longer than the host allows. */
function useDoorCode(door: DoorHooks, on: boolean, location: string | undefined) {
  const { mutateAsync } = door.useDoorCode();
  const call = useRef(mutateAsync);
  call.current = mutateAsync;
  const [answer, setAnswer] = useState<{ code: string | null; reason: DoorReason | null } | null>(
    null,
  );
  const [warning, setWarning] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const asked = useRef(0);
  const goes = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hide = useCallback(() => {
    // An answer still on its way is for the screen as it was.
    asked.current++;
    clearTimeout(goes.current);
    setAnswer(null);
  }, []);
  const ask = useCallback(() => {
    if (!on) return;
    const mine = ++asked.current;
    const from = Date.now();
    call.current(location ? { location } : {}).then(
      (said) => {
        if (mine !== asked.current) return;
        clearTimeout(goes.current);
        setFailed(false);
        setAnswer({ code: said.code, reason: said.reason });
        if (said.warning) setWarning(said.warning);
        if (said.code) {
          const left = (said.showFor ?? 0) * 1000 - (Date.now() - from);
          goes.current = setTimeout(() => setAnswer(null), Math.max(left, 0));
        }
      },
      () => {
        // One on the screen stays until its time is up: the next try may answer.
        if (mine === asked.current) setFailed(true);
      },
    );
  }, [on, location]);
  useEffect(() => {
    if (!on) return hide();
    ask();
    const timer = setInterval(ask, ASK_AGAIN_MS);
    const watch = AppState.addEventListener("change", (state) => {
      if (state === "active") ask();
      else hide();
    });
    return () => {
      clearInterval(timer);
      watch.remove();
      hide();
    };
  }, [on, ask, hide]);
  return { answer, warning, failed, ask };
}

/** The code, in figures to read from a step away. */
function Code({ place, code, warning }: { place: string; code: string; warning: string | null }) {
  return (
    <>
      <View
        style={[styles.card, styles.code]}
        accessible
        accessibilityLiveRegion="polite"
        accessibilityLabel={`Door code ${[...code].map(spoken).join(" ")}. Don't pass it on.`}
      >
        <Text style={styles.quiet}>{`${place}, door code`}</Text>
        <Text style={styles.figures} adjustsFontSizeToFit numberOfLines={1}>
          {code}
        </Text>
        <Text style={styles.quiet}>Don't pass it on</Text>
      </View>
      {warning ? (
        <View style={styles.warning} accessibilityRole="alert">
          <Text style={styles.words}>{warning}</Text>
        </View>
      ) : null}
    </>
  );
}

const spoken = (key: string) => (key === "#" ? "hash" : key === "*" ? "star" : key);

/** Whether the place is open, and when someone is next on. */
function PlaceNow({ now }: { now: GetIn }) {
  const open = now.open === null ? null : now.open ? "Open" : "Closed";
  const line = !open || now.open === false ? open : now.nobodyOn ? "Open, nobody on" : open;
  const staffed = now.staffFrom
    ? staffedLine({ now: false, changesAt: now.staffFrom }, now.at, now.location.timezone)
    : null;
  return (
    <View style={styles.card} accessible>
      <Text style={styles.quiet}>{now.location.name}</Text>
      {line ? <Text style={styles.big}>{line}</Text> : null}
      {staffed ? <Text style={styles.quiet}>{staffed}</Text> : null}
    </View>
  );
}

/** Why the door won't open, and the one step that puts it right. */
function Reason({
  reason,
  action,
}: {
  reason: DoorReason;
  action?: { label: string; onPress: () => void };
}) {
  return (
    <>
      <View style={styles.warning} accessibilityRole="alert">
        <Text style={styles.title}>The door won't open yet</Text>
        <Text style={styles.words}>{reason.words}</Text>
      </View>
      {action ? <Button size="large" {...action} /> : null}
    </>
  );
}

function NotLoaded({ onAgain }: { onAgain: () => void }) {
  return (
    <EmptyState
      title="We could not check the door"
      line="Check your connection and try again."
      action={{ label: "Try again", onPress: onAgain }}
    />
  );
}

/** The rooms that go by hours of their own, open or not. */
function Rooms({ hours, location }: { hours: OpeningHoursHooks; location: string | undefined }) {
  const { data } = hours.useOpeningNow(location);
  const rooms = data?.things.filter((t) => t.as !== "business" && t.now !== null) ?? [];
  if (!data || !rooms.length) return null;
  return (
    <>
      <GroupHeading label="Rooms now" hasCount={false} />
      <List>
        {rooms.map((room) => (
          <Row
            key={room.id}
            title={room.name}
            detail={thingHoursLine(room, data.at, data.location.timezone)}
          />
        ))}
      </List>
    </>
  );
}

const dial = (number: string) => void Linking.openURL(`tel:${number.replace(/[^\d+]/g, "")}`);

/** What to know when nobody is on, on the same screen as the code. */
function Help({ help }: { help: DoorHelp }) {
  const { emergency, phone } = help;
  const facts = [
    { title: "Defibrillator", detail: help.defibrillator },
    { title: "First aid kit", detail: help.firstAid },
    { title: "Address to give", detail: help.address },
  ].filter((f) => f.detail);
  if (!emergency && !phone && !facts.length) return null;
  return (
    <>
      <GroupHeading label="Nobody is on" hasCount={false} />
      {emergency ? (
        <>
          <Text style={styles.words}>{`Need help now? Call ${emergency}.`}</Text>
          <Button destructive label={`Call ${emergency}`} onPress={() => dial(emergency)} />
        </>
      ) : null}
      {phone ? <Button quiet label="Call us after hours" onPress={() => dial(phone)} /> : null}
      {facts.length ? (
        <List>
          {facts.map((fact) => (
            <Row key={fact.title} title={fact.title} detail={fact.detail} />
          ))}
        </List>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: theme.space.xs,
    padding: theme.space.md,
    borderRadius: theme.radius,
    backgroundColor: theme.color.surface,
  },
  code: { alignItems: "center", paddingVertical: theme.space.lg },
  figures: {
    fontSize: 56,
    lineHeight: 68,
    fontWeight: "700",
    letterSpacing: 6,
    color: theme.color.text,
    fontFamily: theme.font.family,
    fontVariant: ["tabular-nums"],
  },
  big: {
    fontSize: theme.font.title,
    fontWeight: "700",
    color: theme.color.text,
    fontFamily: theme.font.family,
  },
  quiet: {
    fontSize: theme.font.small,
    color: theme.color.muted,
    fontFamily: theme.font.family,
  },
  // Orange is for what stops them or is a warning (look.md); the words stay the text's colour.
  warning: {
    gap: theme.space.xs,
    padding: 14,
    borderWidth: 1,
    borderColor: theme.color.warning,
    borderRadius: theme.radius,
    backgroundColor: theme.color.surface,
  },
  title: {
    fontSize: theme.font.body,
    fontWeight: "600",
    color: theme.color.text,
    fontFamily: theme.font.family,
  },
  words: {
    fontSize: theme.font.body,
    lineHeight: Math.round(theme.font.body * 1.4),
    color: theme.color.text,
    fontFamily: theme.font.family,
  },
});
