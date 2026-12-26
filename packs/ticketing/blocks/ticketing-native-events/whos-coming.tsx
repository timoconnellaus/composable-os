// Who's coming (stage 183): the buyer, their children and their guests, each with what their place
// costs, then the guests' names. Follows the owner's drawing (.kim/mockups/gym/community/
// member-app.html#event). A child on a plan has a price of their own, which the host answers.
import type {
  EventChoice,
  EventOnSale,
  Family,
  TicketingHooks,
  TicketTypeOnSale,
} from "@composable-os/pack-ticketing/client";
import { placeCosts } from "@composable-os/pack-ticketing/client";
import { t } from "@composable-os/pack-ticketing/messages";
import { StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { Field } from "../native-base/field.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { List } from "../native-base/list.tsx";
import { NoticeCard } from "../native-base/notice-card.tsx";
import { QuantityRow } from "../native-base/quantity-row.tsx";
import { Row } from "../native-base/row.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

export function WhosComing({
  ticketing,
  event,
  choice,
  family,
  onMessage,
}: {
  ticketing: Pick<TicketingHooks, "usePriceFor">;
  event: EventOnSale;
  choice: EventChoice;
  family: Family | null;
  onMessage?: (() => void) | undefined;
}) {
  const { type } = choice;
  if (!type) return null;
  const price = placeCosts(type, null);
  const guests = choice.choice.guests;
  return (
    <>
      <GroupHeading label={t("event.who")} hasCount={false} />
      <List>
        {choice.has("me") ? (
          <Row title={t("event.me")} detail={t("event.going")} />
        ) : (
          <Person
            name={t("event.me")}
            price={placeCosts(type, type.yours)}
            on={choice.choice.me}
            onChange={choice.setMe}
          />
        )}
        {(family?.children ?? []).map((child) => (
          <Child
            key={child.personId}
            ticketing={ticketing}
            type={type}
            child={child}
            choice={choice}
          />
        ))}
        {event.most.guests === 0 ? null : (
          <QuantityRow
            title={t("event.guests")}
            hasDetail={Boolean(price)}
            detail={price}
            value={guests.length}
            stepperLabel={t("event.guests")}
            stepperOnChange={choice.setGuests}
          />
        )}
      </List>
      {choice.past ? (
        <>
          <NoticeCard title={choice.past} />
          {onMessage ? <Button quiet label={t("event.message")} onPress={onMessage} /> : null}
        </>
      ) : null}
      {guests.length ? (
        <View style={styles.guests}>
          {guests.map((guest, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a guest is the place in the list they were added at.
            <View key={i} style={styles.guest}>
              <Field
                label={t("event.guestFirstName", { n: i + 1 })}
                need="required"
                missing={t("event.nameGuests")}
                error={choice.said && !guest.firstName.trim() ? t("event.nameGuests") : null}
                value={guest.firstName}
                onChangeText={(firstName) => choice.setGuest(i, { firstName })}
                autoCapitalize="words"
                autoComplete="off"
              />
              <Field
                label={t("event.guestLastName", { n: i + 1 })}
                need="required"
                missing={t("event.nameGuests")}
                error={choice.said && !guest.lastName.trim() ? t("event.nameGuests") : null}
                value={guest.lastName}
                onChangeText={(lastName) => choice.setGuest(i, { lastName })}
                autoCapitalize="words"
                autoComplete="off"
              />
              <Field
                label={t("event.guestEmail", { n: i + 1 })}
                need="optional"
                extra={t("event.guestEmailExtra")}
                value={guest.email}
                onChangeText={(email) => choice.setGuest(i, { email })}
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="off"
              />
            </View>
          ))}
          <Text tone="muted" size="small">
            {t("event.guestNote")}
          </Text>
        </View>
      ) : null}
    </>
  );
}

/** Somebody who has one place or none. */
function Person({
  name,
  price,
  on,
  onChange,
}: {
  name: string;
  price: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <QuantityRow
      title={name}
      hasDetail={Boolean(price)}
      detail={price}
      value={on ? 1 : 0}
      stepperLabel={name}
      stepperOnChange={(n) => onChange(n > 0)}
    />
  );
}

function Child({
  ticketing,
  type,
  child,
  choice,
}: {
  ticketing: Pick<TicketingHooks, "usePriceFor">;
  type: TicketTypeOnSale;
  child: Family["children"][number];
  choice: EventChoice;
}) {
  const price = ticketing.usePriceFor(type.id, child.personId).data?.items[0]?.yours ?? null;
  const name = child.name.split(" ")[0] ?? child.name;
  if (choice.has(child)) return <Row title={name} detail={t("event.going")} />;
  return (
    <Person
      name={name}
      price={price === null ? "" : placeCosts(type, price)}
      on={choice.choice.children.includes(child.personId)}
      onChange={(on) => choice.setChild(child.personId, on)}
    />
  );
}

const styles = StyleSheet.create({
  guests: { gap: theme.space.md },
  guest: { gap: theme.space.sm },
});
