// The membership plans in the gym's app (stage 151): the plans on sale under their headings, and
// one plan's page with its prices to compare and what the one chosen comes to today and after, in
// the host's words (`subscription.quote`). Joining is done on the website, which `onJoin` opens:
// no operation here starts or changes a subscription. A plan with no price shown says to ask.
//
// A plan or a price may be for some people only and may have an offer (stage 170; agreed mock-up:
// .kim/mockups/gym/offers/member.html): what is for others is left out, what they could open asks for
// their card or postcode here, and an offer's price is said with the usual one and what follows it.
import {
  askFor,
  formatDay,
  forWords,
  openWords,
  priceWords,
  type WhoAsk,
} from "@composable-os/client";
import type { MembershipsHooks, Plan } from "@composable-os/pack-memberships/client";
import {
  afterWords,
  allowsWords,
  everyOf,
  feeRows,
  leadPrice,
  leadPriceWords,
  lengthWords,
  needOf,
  needsLineOf,
  offered,
  paymentRows,
  planOffer,
  plansShown,
  rateWords,
  shownPrice,
  thenWords,
  todayWords,
  worksWhere,
} from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { type ReactNode, useState } from "react";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Fact } from "../native-base/fact.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { WhoFor } from "../native-family/who-for.tsx";
import { WhoCanStep } from "../native-who-can/who-can-step.tsx";

/**
 * The optional ones are a signed-in member's. `useFamily` (stage 163): someone with children on
 * their account is asked who it is for.
 */
type Hooks = Pick<MembershipsHooks, "usePlans" | "useQuote"> &
  Partial<Pick<MembershipsHooks, "useFamily" | "useSendProof" | "useGivePostcode">>;
type WhoCanPhotos = Parameters<typeof WhoCanStep>[0]["photos"];
type Join = (plan: { planId: string; priceId: string; personId?: string }) => void;

/** What a plan gives, in a line, with who it is for and what they need first. */
const linesOf = (plan: Plan) =>
  [
    plan.summary ?? allowsWords(plan),
    forWords(plan.who),
    plan.ages,
    needsLineOf(plan),
    worksWhere(plan),
  ]
    .filter(Boolean)
    .join(" · ");

export function PlansScreen({
  memberships,
  photos,
  planId,
  onJoin,
  onContact,
}: {
  memberships: Hooks;
  /** The phone's camera and how a photo is sent, for a card a price asks for. */
  photos?: WhoCanPhotos;
  /** The plan open first. */
  planId?: string;
  /** Opens the plan's page on the business's website, where people join; `personId`: the child. */
  onJoin?: Join;
  /** Opens the way to ask the business, for a plan whose price is not shown. */
  onContact?: () => void;
}) {
  const [childId, setChildId] = useState<string | null>(null);
  const { data, isPending, error, refetch } = memberships.usePlans(
    childId ? { personId: childId } : {},
  );
  const [open, setOpen] = useState<string | null>(planId ?? null);
  const plans = plansShown(data?.plans ?? []);
  const plan = plans.find((p) => p.id === open);
  const child = data?.for && !data.for.self ? data.for : null;
  // A child's list holds only the plans that are for them, by age.
  const shown = plans.filter((p) => !child || p.fits !== false);
  const who = memberships.useFamily ? (
    <Who useFamily={memberships.useFamily} value={childId} onChange={setChildId} />
  ) : null;
  if (data && plan) {
    return (
      <PlanPage
        key={plan.id}
        memberships={memberships}
        photos={photos}
        plan={plan}
        currency={data.currency}
        person={data.for}
        onChanged={() => void refetch?.()}
        who={who}
        onBack={() => setOpen(null)}
        onJoin={onJoin}
        onContact={onContact}
      />
    );
  }
  const groups = [...new Set(shown.map((p) => p.group))];
  return (
    <Screen title={t("gym.memberships.plans.plans")}>
      {who}
      {isPending ? (
        <Text tone="muted" accessibilityRole="progressbar">
          {t("gym.memberships.plans.loading")}
        </Text>
      ) : null}
      {error ? <Text accessibilityRole="alert">{t("gym.memberships.plans.notLoaded")}</Text> : null}
      {data && !shown.length ? (
        <List empty={t("gym.memberships.plans.noneOnSale")}>{[]}</List>
      ) : null}
      {groups.map((group) => (
        <Group
          key={group ?? ""}
          group={group}
          plans={shown.filter((p) => p.group === group)}
          currency={data?.currency ?? null}
          onOpen={setOpen}
        />
      ))}
    </Screen>
  );
}

/** The offer on a plan, with what follows it; null: none. */
function offerLine(plan: Plan, currency: string | null): string | null {
  const offer = planOffer(plan.prices, currency);
  if (!offer) return null;
  const free = offer.gift ? `Free: ${offer.gift}` : null;
  return `${offer.title}: ${[offer.cheaper ? offer.now : null, free].filter(Boolean).join(". ")}`;
}

/** Their children, asked for only where the app can read the family. */
function Who({
  useFamily,
  value,
  onChange,
}: {
  useFamily: MembershipsHooks["useFamily"];
  value: string | null;
  onChange: (personId: string | null) => void;
}) {
  return <WhoFor people={useFamily().data?.dependants ?? []} value={value} onChange={onChange} />;
}

function Group({
  group,
  plans,
  currency,
  onOpen,
}: {
  group: string | null;
  plans: readonly Plan[];
  currency: string | null;
  onOpen: (id: string) => void;
}) {
  return (
    <>
      {group ? <GroupHeading label={group} hasCount={false} /> : null}
      <List>
        {plans.map((p) => (
          <ItemRow
            key={p.id}
            title={p.title ?? ""}
            detail={[linesOf(p), offerLine(p, currency)].filter(Boolean).join("\n")}
            status={
              (planOffer(p.prices, currency)?.crossed ? "Usually " : "") +
              leadPriceWords(leadPrice(p.prices, currency, p.showAs))
            }
            hasStatus={false}
            strongStatus
            onPress={() => onOpen(p.id)}
          />
        ))}
      </List>
    </>
  );
}

function PlanPage({
  memberships,
  photos,
  plan,
  currency,
  person,
  who,
  onChanged,
  onBack,
  onJoin,
  onContact,
}: {
  memberships: Hooks;
  photos: WhoCanPhotos;
  plan: Plan;
  currency: string | null;
  /** Whom the list is for; null: a visitor. */
  person: { personId: string; name: string | null; self: boolean } | null;
  who: ReactNode;
  /** They sent a card or gave a postcode: the list is read again. */
  onChanged: () => void;
  onBack: () => void;
  onJoin?: Join;
  onContact?: () => void;
}) {
  const [priceId, setPriceId] = useState(
    (plan.prices.find((p) => p.who.fits) ?? plan.prices[0])?.id ?? null,
  );
  const [opening, setOpening] = useState<WhoAsk | null>(null);
  const price = plan.prices.find((p) => p.id === priceId) ?? null;
  // The child who will hold it; null: the reader.
  const child = person && !person.self ? person : null;
  // What must come first for this price: signing in, a card, a postcode.
  const need = needOf(plan, price);
  const quote = memberships.useQuote(
    plan.id,
    price && !need ? { id: price.id, once: price.unit === "once" } : null,
    child?.personId,
  );
  const comes = quote.data && quote.data.priceId === price?.id ? quote.data : null;
  const rows = comes ? paymentRows(comes) : [];
  const then = comes ? thenWords(comes) : null;
  const ask = need
    ? askFor(
        need,
        need === plan.who
          ? (plan.title ?? "")
          : `${plan.title ?? ""} ${forWords(need) ?? ""}`.trim(),
        person,
      )
    : null;
  if (opening && memberships.useSendProof && memberships.useGivePostcode) {
    return (
      <WhoCanStep
        asked={opening}
        hooks={{
          useSendProof: memberships.useSendProof,
          useGivePostcode: memberships.useGivePostcode,
        }}
        photos={photos}
        back={plan.title ?? ""}
        onBack={() => setOpening(null)}
        onSent={onChanged}
        onGiven={() => {
          setOpening(null);
          onChanged();
        }}
      />
    );
  }
  return (
    <Screen>
      <BackHeader
        back={t("gym.memberships.plans.backToPlans")}
        onBack={onBack}
        title={plan.title ?? ""}
        line={linesOf(plan)}
      />
      {plan.description ? <Text>{plan.description}</Text> : null}
      {who}
      {price ? (
        <>
          <List>
            {plan.prices.map((p) => {
              const shown = shownPrice(p, currency, plan.showAs);
              const offer = offered(p, currency);
              return (
                <OptionRow
                  key={p.id}
                  selected={p.id === price.id}
                  title={`${lengthWords(p)}, ${shown.amount} ${shown.per}`}
                  detail={[
                    [forWords(p.who), afterWords(p, p.next, currency)].filter(Boolean).join(" · "),
                    offer?.cheaper ? `${offer.title}: ${offer.now}` : null,
                    offer?.gift ? `Free with it: ${offer.gift}` : null,
                    openWords(p.who.needs),
                  ]
                    .filter(Boolean)
                    .join("\n")}
                  onPress={() => setPriceId(p.id)}
                />
              );
            })}
          </List>
          {comes ? (
            <List>
              {rows.map((r) => (
                <Fact key={r.label} label={r.label} value={r.value} />
              ))}
              {rows.length === 0 && everyOf(price) ? (
                <Fact
                  label={t("gym.memberships.plans.youPay")}
                  value={priceWords(price.amount, currency, everyOf(price))}
                />
              ) : null}
              {feeRows(comes).map((r, at) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: two fees may share a name.
                <Fact key={at} label={r.label} value={r.value} />
              ))}
              {comes.offer ? (
                <Fact
                  label={comes.offer.title}
                  value={
                    comes.offer.usual > comes.amount
                      ? `Usually ${rateWords(comes.offer.usual, comes.currency, comes.every)}`
                      : "On"
                  }
                />
              ) : null}
              {comes.offer?.standing ? (
                <Fact
                  label={
                    comes.offer.standing.until
                      ? `Until ${formatDay(comes.offer.standing.until)}`
                      : "If it stops being yours"
                  }
                  value={`then ${rateWords(comes.offer.standing.after.amount, comes.currency, comes.offer.standing.after.every)}`}
                />
              ) : null}
              {comes.freeUntil ? (
                <Fact
                  label={t("gym.memberships.plans.freeUntil")}
                  value={formatDay(comes.freeUntil)}
                />
              ) : null}
              {comes.committedUntil ? (
                <Fact
                  label={t("gym.memberships.plans.contract")}
                  value={t("gym.memberships.plans.contractToDay", {
                    day: formatDay(comes.committedUntil),
                  })}
                />
              ) : null}
              {comes.endsAt ? (
                <Fact label={t("gym.memberships.plans.endsOn")} value={formatDay(comes.endsAt)} />
              ) : null}
            </List>
          ) : null}
          {quote.error ? (
            <Text accessibilityRole="alert">{t("gym.memberships.plans.noQuote")}</Text>
          ) : null}
          {comes ? (
            <Text weight="semibold">{[todayWords(comes), then].filter(Boolean).join(", ")}</Text>
          ) : null}
          {need ? (
            ask && memberships.useSendProof ? (
              <Button
                size="large"
                label={openWords(need.needs) ?? ""}
                onPress={() => setOpening(ask)}
              />
            ) : (
              <Text tone="muted">{openWords(need.needs)}</Text>
            )
          ) : plan.needs?.met === false ? (
            <Text>{plan.needs.message ?? plan.needs.words}</Text>
          ) : onJoin ? (
            <Button
              size="large"
              label={t("gym.memberships.plans.joinOnWebsite")}
              onPress={() =>
                onJoin({
                  planId: plan.id,
                  priceId: price.id,
                  ...(child ? { personId: child.personId } : {}),
                })
              }
            />
          ) : (
            <Text tone="muted">{t("gym.memberships.plans.joinOnWebsiteSays")}</Text>
          )}
        </>
      ) : (
        <>
          <Text>{t("gym.memberships.plans.contactUsLine")}</Text>
          {onContact ? (
            <Button size="large" label={t("gym.memberships.plans.contactUs")} onPress={onContact} />
          ) : null}
        </>
      )}
    </Screen>
  );
}
