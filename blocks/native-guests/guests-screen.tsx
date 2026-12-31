// "Bring a friend" (stage 181), from the phone app's Account: the free guest visits left and when they
// start again, who is coming and what they have still to do, and the way to bring somebody. Built from
// the drawing (.kim/mockups/gym/guests/member-app.html, screen "friends"). Shown when the host lists
// the section (`me.portal`), which it does for somebody whose plan lets them. With `friends` it also
// holds what a member gets when a friend joins, and a visit to give away (friends-part.tsx).
import {
  type ComingGuest,
  type FriendsHooks,
  type GuestsHooks,
  guestErrorWords,
  guestFreeAgain,
  guestStands,
  guestWhen,
} from "@composable-os/client";
import { type ReactNode, useState } from "react";
import { StyleSheet, View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Fact } from "../native-base/fact.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { useWholeScreen } from "../native-base/whole-screen.ts";
import { BringSomeone, SendLink } from "./bring-someone.tsx";
import { FriendsWhoJoin, GivenToYou, GiveVisit } from "./friends-part.tsx";

const TITLE = "Bring a friend";

interface Props {
  guests: GuestsHooks;
  back: string;
  onBack: () => void;
}

export function GuestsScreen({
  friends,
  ...props
}: Props & { friends?: FriendsHooks | undefined }) {
  return friends ? <WithFriends {...props} friends={friends} /> : <Guests {...props} />;
}

function WithFriends({ friends, ...props }: Props & { friends: FriendsHooks }) {
  const read = friends.useFriends();
  const given = friends.useRewards();
  const { data } = read;
  return (
    <Guests
      {...props}
      pending={read.isPending}
      other={Boolean(data?.on || data?.visit)}
      visit={
        data?.visit ? (
          <GiveVisit visit={data.visit} friends={friends} timezone={data.timezone} />
        ) : null
      }
    >
      {read.error && !data ? (
        <>
          <Banner tone="attention" message="We could not load your invites." />
          <Button quiet label="Try again" onPress={() => read.refetch?.()} />
        </>
      ) : null}
      {data ? <FriendsWhoJoin data={data} friends={friends} /> : null}
      {data && given.data ? <GivenToYou mine={given.data} timezone={data.timezone} /> : null}
    </Guests>
  );
}

function Guests({
  guests,
  back,
  onBack,
  pending = false,
  other = false,
  visit,
  children,
}: Props & {
  /** What follows is still being read. */
  pending?: boolean;
  /** There is something here besides guests: say nothing of a plan that has none. */
  other?: boolean;
  /** A visit to give away, with what else is for a visit. */
  visit?: ReactNode;
  children?: ReactNode;
}) {
  useWholeScreen();
  const mine = guests.useGuests();
  const [bringing, setBringing] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const { data } = mine;
  const opened = data?.coming.find((guest) => guest.id === openId);
  if (bringing) {
    return <BringSomeone guests={guests} back={TITLE} onBack={() => setBringing(false)} />;
  }
  if (opened) {
    return (
      <OneGuest
        guest={opened}
        guests={guests}
        onBack={() => setOpenId(null)}
        onCancelled={() => {
          setOpenId(null);
          setSaid(`${opened.name} is no longer coming.`);
          mine.refetch?.();
        }}
      />
    );
  }
  return (
    <Screen>
      <BackHeader back={back} onBack={onBack} title={TITLE} />
      {mine.isPending || pending ? <PageSkeleton shape="list" label="your guests" /> : null}
      {mine.error && !data ? (
        <>
          <Banner tone="attention" message="We could not load your guests." />
          <Button quiet label="Try again" onPress={() => mine.refetch?.()} />
        </>
      ) : null}
      {said ? (
        <View accessibilityLiveRegion="polite">
          <Text>{said}</Text>
        </View>
      ) : null}
      {data && !pending ? (
        <>
          {other && (data.on || visit) ? <GroupHeading label="For a visit" /> : null}
          {data.free.map((one) => (
            <View key={one.plan} style={styles.group}>
              <List>
                <Fact
                  label={data.free.length > 1 ? `Free visits, ${one.plan}` : "Free guest visits"}
                  value={`${one.left} left`}
                />
              </List>
              <Text tone="muted">{guestFreeAgain(one.again)}</Text>
            </View>
          ))}
          {data.on ? (
            <Button
              size="large"
              label="Bring someone"
              onPress={() => {
                setSaid(null);
                setBringing(true);
              }}
            />
          ) : other ? null : (
            <Text tone="muted">Your plan doesn't let you bring a guest.</Text>
          )}
          {visit}
          {data.coming.length ? (
            <View style={styles.group}>
              <GroupHeading label="Coming with you" />
              <List>
                {data.coming.map((guest, i) => (
                  <ItemRow
                    key={guest.id}
                    title={guest.name}
                    detail={`${guest.title ?? "A visit"}, ${guestWhen(guest)}`}
                    status={guest.ready ? "Ready" : "To sign"}
                    divider={i > 0}
                    onPress={() => {
                      setSaid(null);
                      setOpenId(guest.id);
                    }}
                  />
                ))}
              </List>
            </View>
          ) : null}
        </>
      ) : null}
      {pending ? null : children}
    </Screen>
  );
}

function OneGuest({
  guest,
  guests,
  onBack,
  onCancelled,
}: {
  guest: ComingGuest;
  guests: GuestsHooks;
  onBack: () => void;
  onCancelled: () => void;
}) {
  const cancel = guests.useCancelGuest();
  const link = guests.useGuestLink();
  const [asking, setAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const busy = cancel.isPending || link.isPending;

  async function act(run: () => Promise<void>) {
    setProblem(null);
    setSaid(null);
    try {
      await run();
    } catch (error) {
      setProblem(guestErrorWords(error));
    }
  }
  return (
    <Screen>
      <BackHeader
        back={TITLE}
        onBack={onBack}
        title={guest.name}
        line={`${guest.title ?? "A visit"}, ${guestWhen(guest)}`}
      />
      {problem ? (
        <View accessibilityRole="alert">
          <Banner tone="attention" message={problem} />
        </View>
      ) : null}
      <Text>{said ?? guestStands(guest)}</Text>
      {url ? <SendLink name={guest.name} url={url} /> : null}
      {guest.ready || url ? null : (
        <Button
          size="large"
          label={guest.emailed ? "Email the link again" : "Get a new link to send"}
          busy={link.isPending}
          disabled={busy}
          onPress={() =>
            void act(async () => {
              const made = await link.mutateAsync({ id: guest.id });
              setUrl(made.url);
              setSaid(
                made.url
                  ? "Here is a new link. The one before it no longer works."
                  : made.sent === "email"
                    ? `We've emailed ${guest.name} again.`
                    : `${guest.name} gives their details at the desk.`,
              );
            })
          }
        />
      )}
      {asking ? (
        <>
          <Text>
            {guest.title
              ? `Cancel ${guest.name}'s place? You keep yours.`
              : `Cancel ${guest.name}'s visit?`}
          </Text>
          <Button
            destructive
            size="large"
            label={`Cancel for ${guest.name}`}
            busy={cancel.isPending}
            disabled={busy}
            onPress={() =>
              void act(async () => {
                await cancel.mutateAsync({ id: guest.id });
                onCancelled();
              })
            }
          />
          <Button quiet size="large" label="Keep it" onPress={() => setAsking(false)} />
        </>
      ) : (
        <Button
          quiet
          destructive
          size="large"
          label="They aren't coming"
          disabled={busy}
          onPress={() => setAsking(true)}
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ group: { gap: 8 } });
