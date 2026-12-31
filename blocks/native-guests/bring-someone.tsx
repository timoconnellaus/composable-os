// "Bring someone" (stage 181), for the phone app: who, what to, what it costs, and the one press that
// books. Opened from a class or a room it is about that one; from "Bring a friend" they choose. Then
// the guest's link, emailed for them or theirs to send. Built from the drawing
// (.kim/mockups/gym/guests/member-app.html, screen "guest"). Who may come and what it costs are the
// host's answers.
import {
  type GuestBrought,
  type GuestsHooks,
  type GuestTarget,
  guestBroughtLine,
  guestCostLine,
  guestDays,
  guestInvite,
  guestRules,
  guestWhen,
  useBringing,
} from "@composable-os/client";
import { type ReactNode, useState } from "react";
import { Share, StyleSheet, View } from "react-native";
import { ActionBar } from "../native-base/action-bar.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Field, Form } from "../native-base/field.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { useWholeScreen } from "../native-base/whole-screen.ts";

export type BringHooks = Pick<GuestsHooks, "useGuests" | "useGuestCheck" | "useBringGuest">;

/**
 * The row a class or a room has for it, and the page it opens: nothing where they can't bring
 * anybody. While `page` is there, draw it in place of the screen the row is on.
 */
export function useBringSomeone(
  guests: BringHooks | undefined,
  to: GuestTarget | null,
  back: string,
  onBooked?: () => void,
): { rows: { label: string; onPress: () => void }[]; page: ReactNode } {
  const [open, setOpen] = useState(false);
  const mine = guests?.useGuests();
  if (!guests || !to || !mine?.data?.on) return { rows: [], page: null };
  return {
    rows: [{ label: "Bring someone", onPress: () => setOpen(true) }],
    page: open ? (
      <BringSomeone
        guests={guests}
        to={to}
        back={back}
        onBack={() => setOpen(false)}
        onBooked={onBooked}
      />
    ) : null,
  };
}

export function BringSomeone({
  guests,
  to = null,
  back,
  onBack,
  onBooked,
}: {
  guests: BringHooks;
  /** What they are brought to. Left out, it is chosen here. */
  to?: GuestTarget | null;
  back: string;
  onBack: () => void;
  onBooked?: (() => void) | undefined;
}) {
  useWholeScreen();
  const run = useBringing({ useState }, guests, to, onBooked);
  if (run.done) return <Brought done={run.done} back={back} onBack={onBack} />;
  const { data } = run.mine;
  if (!data) {
    return (
      <Screen>
        <BackHeader back={back} onBack={onBack} title="Who are you bringing?" />
        {run.mine.error ? (
          <Banner tone="attention" message="We could not load this. Go back and try again." />
        ) : (
          <PageSkeleton shape="form" label="bringing someone" />
        )}
      </Screen>
    );
  }
  const { check } = run;
  const rules = guestRules(data);
  return (
    <Form onSubmit={() => void run.book()}>
      <View style={styles.root}>
        <View style={styles.page}>
          <Screen>
            <BackHeader
              back={back}
              onBack={onBack}
              title="Who are you bringing?"
              line={run.fixed && check ? `${check.title}, ${guestWhen(check)}` : null}
            />
            {run.problem ? (
              <View accessibilityRole="alert" accessibilityLiveRegion="polite">
                <Banner tone="attention" message={run.problem} />
              </View>
            ) : null}
            {data.before.length ? (
              <List>
                {data.before.map((one, i) => (
                  <OptionRow
                    key={one.visitId}
                    title={one.name}
                    hasDetail={false}
                    divider={i > 0}
                    selected={run.before === one.visitId}
                    onPress={() => run.pickBefore(one.visitId)}
                  />
                ))}
                <OptionRow
                  title="Someone new"
                  hasDetail={false}
                  divider
                  selected={run.before === null}
                  onPress={() => run.pickBefore(null)}
                />
              </List>
            ) : null}
            {run.before ? null : (
              <>
                <Field
                  label="First name"
                  need="required"
                  missing="Add their first name"
                  value={run.typed.firstName}
                  maxLength={60}
                  autoCapitalize="words"
                  onChangeText={(firstName) => run.type({ firstName })}
                />
                <Field
                  label="Last name"
                  need="optional"
                  value={run.typed.lastName}
                  maxLength={60}
                  autoCapitalize="words"
                  onChangeText={(lastName) => run.type({ lastName })}
                />
                <Field
                  label="Mobile"
                  need="required"
                  missing="Add their mobile"
                  value={run.typed.mobile}
                  maxLength={40}
                  keyboardType="phone-pad"
                  onChangeText={(mobile) => run.type({ mobile })}
                />
                <Field
                  label="Email, so we can send them the link"
                  need="optional"
                  value={run.typed.email}
                  maxLength={200}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  onChangeText={(email) => run.type({ email })}
                />
              </>
            )}
            {run.fixed ? null : (
              <View style={styles.group}>
                <GroupHeading label="What for?" />
                {data.visits || data.to.length ? (
                  <List>
                    {data.to.map((one, i) => (
                      <OptionRow
                        key={one.to.id}
                        title={one.title}
                        detail={guestWhen(one)}
                        divider={i > 0}
                        selected={run.to !== null && "id" in run.to && run.to.id === one.to.id}
                        onPress={() => run.pick(one.to)}
                      />
                    ))}
                    {(data.visits ? guestDays() : []).map(({ day, label }, i) => (
                      <OptionRow
                        key={day}
                        title={`A visit, ${i < 2 ? label.toLowerCase() : label}`}
                        hasDetail={false}
                        divider={i > 0 || data.to.length > 0}
                        selected={run.to !== null && "day" in run.to && run.to.day === day}
                        onPress={() => run.pick({ day })}
                      />
                    ))}
                  </List>
                ) : null}
                <Text tone="muted">
                  To bring them to a class you haven't booked, open the class in Book.
                </Text>
              </View>
            )}
            {check?.bookBoth ? (
              <Text tone="muted">You'll be there too, so this books both of you.</Text>
            ) : null}
            {rules ? <Text tone="muted">{rules}</Text> : null}
          </Screen>
        </View>
        <ActionBar
          hasLine={Boolean(check)}
          {...(check ? { line: guestCostLine(check.cost) } : {})}
          actions={
            <Button
              submit
              size="large"
              label={
                check?.bookBoth ? "Book both and send the link" : "Book them and send the link"
              }
              busy={run.busy}
              disabled={run.refused}
            />
          }
        />
      </View>
    </Form>
  );
}

/** They are booked: the link was emailed, or is the member's to send. */
function Brought({ done, back, onBack }: { done: GuestBrought; back: string; onBack: () => void }) {
  const { url } = done.link;
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <BackHeader back={back} onBack={onBack} title={`${done.name} is coming`} />
          <Text>{guestBroughtLine(done)}</Text>
        </Screen>
      </View>
      <ActionBar
        hasLine={false}
        actions={
          url ? (
            <>
              <SendLink name={done.name} url={url} />
              <Button quiet size="large" label="Done" onPress={onBack} />
            </>
          ) : (
            <Button size="large" label="Done" onPress={onBack} />
          )
        }
      />
    </View>
  );
}

/** Opens the phone's own way to send something, with the guest's link in it. */
export function SendLink({ name, url }: { name: string; url: string }) {
  return (
    <Button
      size="large"
      label={`Send ${name} the link`}
      onPress={() =>
        void Share.share({ message: guestInvite({ name, url }) }).catch(() => undefined)
      }
    />
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  page: { flex: 1, minHeight: 0 },
  group: { gap: 8 },
});
