// One event (stage 183): its picture, when and where, who's coming with what each pays, and one
// press along the foot. Once booked, a tick beside everybody and "Can't make it". Follows the
// owner's drawing (.kim/mockups/gym/community/member-app.html#event). What it leaves out is under the
// list, drawn in .kim/mockups/gym/events/: paying what you like, a gift, and what pulling out gives
// back, before they pay.
import type {
  Coming,
  EventChoice,
  EventOnSale,
  TicketingHooks,
  TicketTypeOnSale,
} from "@composable-os/pack-ticketing/client";
import {
  asksAmount,
  bookWords,
  comingName,
  costsMajor,
  eventSpan,
  familyOf,
  notNow,
  notNowWords,
  priceLine,
  stepRows,
  useEventChoice,
} from "@composable-os/pack-ticketing/client";
import { t } from "@composable-os/pack-ticketing/messages";
import { type ReactNode, useState } from "react";
import { Image, Share, StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Fact } from "../native-base/fact.tsx";
import { Field } from "../native-base/field.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Banner, Notice } from "../native-base/notice.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { useWholeScreen } from "../native-base/whole-screen.ts";
import { BookInApp, type BookProps } from "./book-in-app.tsx";
import { PullOutSheet } from "./pull-out-sheet.tsx";
import { WhosComing } from "./whos-coming.tsx";

export type EventHooks = BookProps["ticketing"] &
  Pick<
    TicketingHooks,
    | "useEventsOnSale"
    | "useFamily"
    | "usePriceFor"
    | "usePlacesQuote"
    | "useComing"
    | "useGuestLink"
    | "usePullOut"
    | "useTellMe"
  >;

/** What a page says of an event whether or not it is still on sale. */
export type EventFacts = Pick<
  EventOnSale,
  "id" | "name" | "startsAt" | "endsAt" | "timeZone" | "venue" | "image" | "know" | "friend"
> & { description?: string | null };

export interface EventPageProps extends Pick<BookProps, "pay" | "agreements"> {
  ticketing: EventHooks;
  /** Opens a message to the business: for more people than the page books, and for a friend. */
  onMessage?: (() => void) | undefined;
  /** The child it was opened for, a grading they are invited to: chosen in place of the parent. */
  opensFor?: string | null;
}

type Shared = EventPageProps & {
  facts: EventFacts;
  back: string;
  onBack: () => void;
  /** "Add to phone calendar", where the app can. */
  toPhone?: { label: string; onPress: () => void } | null;
};

/** An event: booked, or to book. */
export function EventPage({
  ticketing,
  facts,
  sale,
  mayBook = true,
  onChanged,
  ...rest
}: Shared & {
  /** The event as it is on sale; null: it isn't. */
  sale: EventOnSale | null;
  /** False opens on what is booked, and says so when nothing is any more. */
  mayBook?: boolean;
  /** A place was booked or given up. */
  onChanged?: () => void;
}) {
  const coming = ticketing.useComing(facts.id);
  const [more, setMore] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const places = (coming.data?.people ?? []).filter((one) => one.state === "going");
  const changed = (words: string | null) => {
    setSaid(words);
    setMore(false);
    void coming.refetch?.();
    onChanged?.();
  };
  const shared = { ticketing, facts, said, ...rest };
  if (coming.error || coming.isPending) {
    return (
      <Page {...shared}>
        {coming.error ? (
          <>
            <Text tone="muted">{t("event.notLoaded")}</Text>
            <Button quiet label={t("event.tryAgain")} onPress={() => void coming.refetch?.()} />
          </>
        ) : (
          <PageSkeleton inPage shape="list" label={t("event.who")} />
        )}
      </Page>
    );
  }
  if (places.length && !more) {
    return (
      <Booked
        {...shared}
        places={places}
        onMore={
          sale?.ticketTypes.some((type) => notNow(sale, type) === null)
            ? () => {
                setSaid(null);
                setMore(true);
              }
            : null
        }
        onPulledOut={changed}
      />
    );
  }
  if (!sale || !mayBook) {
    return (
      <Page {...shared}>
        <Text tone="muted">{t("event.notOn")}</Text>
      </Page>
    );
  }
  return (
    <ToBook
      {...shared}
      {...(more ? { onBack: () => setMore(false) } : {})}
      sale={sale}
      places={places}
      onBooked={() => changed(null)}
      onPaying={changed}
    />
  );
}

/** The page's frame: the way back, the picture, the title, when and where, and the foot. */
function Page({
  facts,
  back,
  onBack,
  said,
  problem,
  children,
  foot,
  footLine,
}: Pick<Shared, "facts" | "back" | "onBack"> & {
  said?: string | null;
  problem?: string | null;
  children?: ReactNode;
  foot?: ReactNode;
  footLine?: string | null;
}) {
  useWholeScreen();
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <BackHeader
            back={back}
            onBack={onBack}
            title={facts.name ?? ""}
            line={[eventSpan(facts), facts.venue].filter(Boolean).join(" · ")}
            picture={
              facts.image ? (
                <Image
                  source={{ uri: facts.image }}
                  style={styles.picture}
                  resizeMode="cover"
                  accessibilityIgnoresInvertColors
                  alt=""
                />
              ) : null
            }
          />
          {said ? (
            <View accessibilityLiveRegion="polite">
              <Notice tone="done" message={said} hasAction={false} />
            </View>
          ) : null}
          {children}
          {problem ? (
            <View accessibilityRole="alert" accessibilityLiveRegion="polite">
              <Banner tone="attention" message={problem} />
            </View>
          ) : null}
        </Screen>
      </View>
      {foot ? (
        <ActionBar
          hasLine={Boolean(footLine)}
          {...(footLine ? { line: footLine } : {})}
          actions={foot}
        />
      ) : null}
    </View>
  );
}

function GoodToKnow({ facts }: { facts: EventFacts }) {
  if (!facts.know.length) return null;
  return (
    <>
      <GroupHeading label={t("event.goodToKnow")} hasCount={false} />
      {facts.know.map((line) => (
        <Text key={line}>{line}</Text>
      ))}
    </>
  );
}

// --- To book --------------------------------------------------------------------------------------

function ToBook({
  ticketing,
  facts,
  sale,
  places,
  pay,
  agreements,
  onMessage,
  said,
  opensFor,
  onBooked,
  onPaying,
  ...frame
}: Shared & {
  sale: EventOnSale;
  places: readonly Coming[];
  said: string | null;
  onBooked: () => void;
  onPaying: (words: string) => void;
}) {
  const family = familyOf(ticketing.useFamily().data);
  const choice = useEventChoice({ useState }, ticketing, sale, places, opensFor);
  const { type } = choice;
  const closed = type ? notNowWords(sale, type) : t("event.notOn");
  return (
    <BookInApp
      pay={pay}
      agreements={agreements}
      ticketing={ticketing}
      choice={choice}
      name={facts.name ?? ""}
      when={eventSpan(facts)}
      onBooked={onBooked}
      onPaying={onPaying}
    >
      {({ press, busy, problem }) => (
        <Page
          {...frame}
          facts={facts}
          said={said}
          problem={choice.said ?? problem}
          footLine={closed}
          foot={
            closed ? (
              type ? (
                <TellMe ticketing={ticketing} event={sale} type={type} />
              ) : null
            ) : (
              <Button size="large" label={bookWords(choice)} busy={busy} onPress={press} />
            )
          }
        >
          {facts.description ? <Text>{facts.description}</Text> : null}
          {sale.ticketTypes.length > 1 ? (
            <>
              <GroupHeading label={t("event.which")} hasCount={false} />
              <List>
                {sale.ticketTypes.map((one, i) => (
                  <OptionRow
                    key={one.id}
                    title={one.name ?? ""}
                    hasDetail
                    detail={notNowWords(sale, one) ?? priceLine(one)}
                    selected={one.id === type?.id}
                    onPress={() => choice.pick(one.id)}
                    divider={i > 0}
                  />
                ))}
              </List>
            </>
          ) : null}
          {type && closed ? <Text tone="muted">{priceLine(type)}</Text> : null}
          {type && !closed ? (
            <>
              <WhosComing
                ticketing={ticketing}
                event={sale}
                choice={choice}
                family={family}
                onMessage={onMessage}
              />
              <Giving event={sale} type={type} choice={choice} />
            </>
          ) : null}
          <GoodToKnow facts={facts} />
          {type ? <IfYouCant type={type} facts={facts} /> : null}
        </Page>
      )}
    </BookInApp>
  );
}

/** What they pay where they say it themselves, and something on top for the event's cause. */
function Giving({
  event,
  type,
  choice,
}: {
  event: EventOnSale;
  type: TicketTypeOnSale;
  choice: EventChoice;
}) {
  const least = type.payWhat?.least ?? 0;
  return (
    <>
      {asksAmount(type, choice) ? (
        <View style={styles.giving}>
          <Field
            label={t(choice.count > 1 ? "event.amountEach" : "event.amount")}
            value={choice.choice.amount}
            onChangeText={choice.setAmount}
            keyboardType="decimal-pad"
            placeholder={
              type.payWhat?.suggested ? costsMajor(type.payWhat.suggested, choice.currency) : ""
            }
          />
          {least > 0 ? (
            <Text tone="muted" size="small">
              {t("event.atLeast", { price: costsMajor(least, choice.currency) })}
            </Text>
          ) : null}
        </View>
      ) : null}
      {event.cause ? (
        <View style={styles.giving}>
          <Field
            label={t("event.gift", { cause: event.cause })}
            need="optional"
            value={choice.choice.gift}
            onChangeText={choice.setGift}
            keyboardType="decimal-pad"
          />
          <Text tone="muted" size="small">
            {t("event.giftHint")}
          </Text>
        </View>
      ) : null}
    </>
  );
}

/** What giving a place up gives back, by when: said before they pay. */
function IfYouCant({ type, facts }: { type: TicketTypeOnSale; facts: EventFacts }) {
  // What is free gives nothing back, so there is nothing to say of money.
  const rows = type.price === 0 ? [] : stepRows(type, facts.timeZone);
  if (!rows.length && !facts.friend) return null;
  return (
    <>
      <GroupHeading label={t("event.ifYouCant")} hasCount={false} />
      {rows.length ? (
        <List>
          {rows.map((row, i) => (
            <Fact key={row.when} label={row.when} value={row.what} divider={i > 0} />
          ))}
        </List>
      ) : null}
      {facts.friend ? <Text tone="muted">{t("event.friend")}</Text> : null}
    </>
  );
}

/** Full, or not on sale yet: be told once. Over: nothing to press. */
function TellMe({
  ticketing,
  event,
  type,
}: {
  ticketing: Pick<TicketingHooks, "useTellMe">;
  event: EventOnSale;
  type: TicketTypeOnSale;
}) {
  const tell = ticketing.useTellMe();
  const [asked, setAsked] = useState(type.asked);
  const [problem, setProblem] = useState(false);
  const why = notNow(event, type);
  if (why === "over") return null;
  const press = (on: boolean) => {
    setProblem(false);
    tell.mutateAsync({ ticketTypeId: type.id, on }).then(
      (answer) => setAsked(answer.asked),
      () => setProblem(true),
    );
  };
  return (
    <>
      {asked || problem ? (
        <View accessibilityLiveRegion="polite">
          <Text tone={problem ? "danger" : "muted"}>
            {t(problem ? "event.pullOutProblem" : "event.tellMeOn")}
          </Text>
        </View>
      ) : null}
      <Button
        size="large"
        quiet={asked}
        label={t(
          asked ? "event.tellMeOff" : why === "not_yet" ? "event.tellMeOpen" : "event.tellMe",
        )}
        busy={tell.isPending}
        onPress={() => press(!asked)}
      />
    </>
  );
}

// --- Booked ---------------------------------------------------------------------------------------

function Booked({
  ticketing,
  facts,
  places,
  onMore,
  onPulledOut,
  said,
  toPhone,
  onMessage,
  ...frame
}: Shared & {
  places: readonly Coming[];
  /** Book for somebody else too; null: it can't be booked now. */
  onMore: (() => void) | null;
  onPulledOut: (words: string) => void;
  said: string | null;
}) {
  const [asking, setAsking] = useState(false);
  const over = facts.startsAt !== null && Date.parse(facts.startsAt) <= Date.now();
  return (
    <>
      <Page
        {...frame}
        facts={facts}
        said={said}
        footLine={over ? null : t("event.inCalendar")}
        foot={
          over ? null : (
            <Button
              quiet
              size="large"
              label={t("event.cantMakeIt")}
              onPress={() => setAsking(true)}
            />
          )
        }
      >
        <GroupHeading label={t("event.who")} hasCount={false} />
        <List>
          {places.map((place, i) =>
            place.kind === "guest" && place.name && !over ? (
              <Guest
                key={place.id}
                ticketing={ticketing}
                place={place}
                event={facts.name ?? ""}
                divider={i > 0}
              />
            ) : (
              <Fact
                key={place.id}
                label={comingName(place)}
                value={t("event.isGoing")}
                tick
                divider={i > 0}
              />
            ),
          )}
        </List>
        {onMore && !over ? <Button quiet label={t("event.more")} onPress={onMore} /> : null}
        {toPhone && !over ? <Button quiet label={toPhone.label} onPress={toPhone.onPress} /> : null}
        <GoodToKnow facts={facts} />
        {onMessage && facts.friend && !over ? (
          <Button quiet label={t("event.message")} onPress={onMessage} />
        ) : null}
      </Page>
      <PullOutSheet
        open={asking}
        ticketing={ticketing}
        places={places}
        friend={facts.friend}
        onClose={() => setAsking(false)}
        onDone={(words) => {
          setAsking(false);
          onPulledOut(words);
        }}
      />
    </>
  );
}

/** A guest: whether they have their link to read and sign, and the press that sends it. */
function Guest({
  ticketing,
  place,
  event,
  divider,
}: {
  ticketing: Pick<TicketingHooks, "useGuestLink">;
  place: Coming;
  event: string;
  divider: boolean;
}) {
  const link = ticketing.useGuestLink();
  const [sent, setSent] = useState<string | null>(null);
  const send = async () => {
    try {
      const made = await link.mutateAsync({ id: place.id });
      if (made.url) {
        await Share.share({ message: t("event.linkText", { name: event, url: made.url }) });
        setSent(null);
      } else setSent(t("event.linkEmailed"));
    } catch {
      setSent(t("event.pullOutProblem"));
    }
  };
  if (place.link === "signed" || place.link === "none") {
    return (
      <Fact
        label={comingName(place)}
        value={t(place.link === "signed" ? "event.linkSigned" : "event.isGoing")}
        tick
        divider={divider}
      />
    );
  }
  return (
    <ItemRow
      title={comingName(place)}
      hasDetail
      detail={sent ?? t(place.link === "emailed" ? "event.linkEmailed" : "event.linkToSend")}
      hasStatus
      status={t(place.link === "emailed" ? "event.linkAgain" : "event.linkSend")}
      divider={divider}
      {...(link.isPending ? {} : { onPress: () => void send() })}
    />
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
  picture: { width: "100%", height: "100%" },
  giving: { gap: 6 },
});
