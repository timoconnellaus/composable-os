// Who's coming, on a site (stage 183): a tick for the buyer and each of their children, with what
// their place costs, and a name for each guest. A child on a plan has a price of their own, which the
// host answers.
import type {
  EventChoice,
  EventOnSale,
  Family,
  TicketingHooks,
  TicketTypeOnSale,
} from "@composable-os/pack-ticketing/client";
import { placeCosts } from "@composable-os/pack-ticketing/client";
import { t } from "@composable-os/pack-ticketing/messages";
import { PlusIcon } from "lucide-react";
import { useId } from "react";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import { Field, FieldLabel, FieldLegend, FieldSet } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";

export type PriceFor = Partial<Pick<TicketingHooks, "usePriceFor">>;

export function WhoIsBooked({
  ticketing,
  event,
  type,
  choice,
  family,
  messageUrl,
}: {
  ticketing: PriceFor;
  event: EventOnSale;
  type: TicketTypeOnSale;
  choice: EventChoice;
  family: Family | null;
  messageUrl?: string | undefined;
}) {
  const id = useId();
  const { usePriceFor } = ticketing;
  const { guests } = choice.choice;
  return (
    <FieldSet className="gap-1">
      <FieldLegend variant="label" className="mb-0">
        {t("event.who")}
      </FieldLegend>
      <Person
        name={t("event.me")}
        price={placeCosts(type, type.yours)}
        going={choice.has("me")}
        on={choice.choice.me}
        onChange={choice.setMe}
      />
      {usePriceFor
        ? (family?.children ?? []).map((child) => (
            <Child
              key={child.personId}
              usePriceFor={usePriceFor}
              type={type}
              child={child}
              choice={choice}
            />
          ))
        : null}
      {guests.length ? (
        <div className="mt-2 grid gap-4">
          {guests.map((guest, i) => (
            <div
              // biome-ignore lint/suspicious/noArrayIndexKey: a guest is the place in the list they were added at.
              key={i}
              className="grid gap-3 rounded-md border p-3 sm:grid-cols-2 sm:items-end"
            >
              <Field need="required" missing={t("event.nameGuests")} className="gap-1">
                <FieldLabel htmlFor={`${id}-first-${i}`}>
                  {t("event.guestFirstName", { n: i + 1 })}
                </FieldLabel>
                <Input
                  id={`${id}-first-${i}`}
                  className="max-md:h-11"
                  maxLength={40}
                  autoComplete="off"
                  value={guest.firstName}
                  onChange={(e) => choice.setGuest(i, { firstName: e.target.value })}
                />
              </Field>
              <Field need="required" missing={t("event.nameGuests")} className="gap-1">
                <FieldLabel htmlFor={`${id}-last-${i}`}>
                  {t("event.guestLastName", { n: i + 1 })}
                </FieldLabel>
                <Input
                  id={`${id}-last-${i}`}
                  className="max-md:h-11"
                  maxLength={40}
                  autoComplete="off"
                  value={guest.lastName}
                  onChange={(e) => choice.setGuest(i, { lastName: e.target.value })}
                />
              </Field>
              <Field need="optional" className="gap-1">
                <FieldLabel htmlFor={`${id}-email-${i}`}>
                  {t("event.guestEmail", { n: i + 1 })}
                </FieldLabel>
                <Input
                  id={`${id}-email-${i}`}
                  className="max-md:h-11"
                  type="email"
                  maxLength={320}
                  autoComplete="off"
                  value={guest.email}
                  onChange={(e) => choice.setGuest(i, { email: e.target.value })}
                />
              </Field>
              <Button
                type="button"
                variant="ghost"
                className="w-fit max-md:h-11"
                aria-label={t("event.removeGuest", { n: i + 1 })}
                onClick={() => choice.removeGuest(i)}
              >
                {t("event.remove")}
              </Button>
            </div>
          ))}
          <p className="text-sm text-muted-foreground">{t("event.guestNote")}</p>
        </div>
      ) : null}
      {event.most.guests === 0 ? null : (
        <Button
          type="button"
          variant="ghost"
          className="w-fit max-md:h-11"
          onClick={() => choice.setGuests(guests.length + 1)}
        >
          <PlusIcon />
          {[t("event.addGuest"), placeCosts(type, null)].filter(Boolean).join(" · ")}
        </Button>
      )}
      {choice.past ? (
        <p role="status" className="text-sm">
          {choice.past}{" "}
          {messageUrl ? (
            <a href={messageUrl} className="underline">
              {t("event.message")}
            </a>
          ) : null}
        </p>
      ) : null}
    </FieldSet>
  );
}

function Person({
  name,
  price,
  going,
  on,
  onChange,
}: {
  name: string;
  price: string;
  /** They have a place already. */
  going: boolean;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  const id = useId();
  return (
    <Field orientation="horizontal" className="min-h-11">
      <Checkbox
        id={id}
        size="touch"
        checked={on || going}
        disabled={going}
        onCheckedChange={(next) => onChange(next === true)}
      />
      <FieldLabel htmlFor={id} className="flex-1 font-normal">
        {name}
      </FieldLabel>
      <span className="text-sm text-muted-foreground">{going ? t("event.isGoing") : price}</span>
    </Field>
  );
}

function Child({
  usePriceFor,
  type,
  child,
  choice,
}: {
  usePriceFor: TicketingHooks["usePriceFor"];
  type: TicketTypeOnSale;
  child: Family["children"][number];
  choice: EventChoice;
}) {
  const price = usePriceFor(type.id, child.personId).data?.items[0]?.yours ?? null;
  return (
    <Person
      name={child.name.split(" ")[0] ?? child.name}
      price={price === null ? "" : placeCosts(type, price)}
      going={choice.has(child)}
      on={choice.choice.children.includes(child.personId)}
      onChange={(on) => choice.setChild(child.personId, on)}
    />
  );
}
