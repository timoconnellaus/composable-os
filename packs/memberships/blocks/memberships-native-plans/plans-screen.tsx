// The membership plans in the gym's app (stage 151): the plans on sale under their headings, and
// one plan's page with its prices to compare and what the one chosen comes to today and after, in
// the host's words (`subscription.quote`), and the passes with theirs. Joining and buying are done
// here where the app was given `pay` and the business takes cards in it (stage 171, sell-in-app.tsx);
// else, and for a plan with online courses in it, on the website, which `onJoin` opens. Nothing here
// changes a subscription somebody has. A plan with no price shown says to ask.
//
// A plan, a price or a pass may be for some people only and may have an offer (stage 170; agreed
// mock-up: .kim/mockups/gym/offers/member.html): what is for others is left out, what they could open
// asks for their card or postcode here, and an offer's price is said with the usual one and what
// follows it.
import {
  askFor,
  formatDay,
  formatMinor,
  forWords,
  openWords,
  priceWords,
  showsWho,
  type WhoAnswer,
  type WhoAsk,
} from "@composable-os/client";
import type { MembershipsHooks, PassType, Plan } from "@composable-os/pack-memberships/client";
import {
  afterWords,
  allowsWords,
  cancelWords,
  comesWithWords,
  everyOf,
  feeRows,
  formatPrice,
  isFreePass,
  joinRows,
  leadPrice,
  leadPriceWords,
  lengthWords,
  needOf,
  needsLineOf,
  offered,
  oneEachWords,
  openPrice,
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
import { View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Fact } from "../native-base/fact.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { WhoFor } from "../native-family/who-for.tsx";
import { usePayOffer } from "../native-pay/pay-step.tsx";
import { WhoCanStep } from "../native-who-can/who-can-step.tsx";
import { SellInApp, type SellProps } from "./sell-in-app.tsx";

/**
 * The optional ones are a signed-in member's. `useFamily` (stage 163): someone with children on
 * their account is asked who it is for.
 */
type Hooks = Pick<MembershipsHooks, "usePlans" | "useQuote"> &
  Partial<
    Pick<
      MembershipsHooks,
      "useFamily" | "useSendProof" | "useGivePostcode" | "usePassTypes" | "useTakePass"
    >
  > &
  Partial<SellProps["memberships"]>;
type WhoCanPhotos = Parameters<typeof WhoCanStep>[0]["photos"];
type Join = (plan: { planId: string; priceId: string; personId?: string }) => void;
/** Whom a list is for; null: a visitor. */
type Person = { personId: string; name: string | null; self: boolean } | null;

/** What selling takes, once the app gave it all and the business takes cards in the app. */
type Sells = SellProps | null;

const PLAN = "memberships.plan";
const PASSTYPE = "memberships.passtype";

/** Without `usePassTypes` there are no passes to show. */
const NO_PASSES: MembershipsHooks["usePassTypes"] = () => ({
  data: undefined,
  isPending: false,
  error: null,
});

/** What a plan gives, in a line, with who it is for and what they need first. */
const linesOf = (plan: Plan) =>
  [
    plan.summary ?? allowsWords(plan),
    comesWithWords(plan),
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
  pay,
  agreements,
  back,
  onBack,
}: {
  memberships: Hooks;
  /** Paying by card in the app. Without it a plan is joined on the website. */
  pay?: NonNullable<SellProps["pay"]>;
  /** For what must be agreed to before joining or buying. */
  agreements?: SellProps["agreements"];
  /** The way back, where this is opened from another screen: "Account". */
  back?: string;
  onBack?: () => void;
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
  const { usePassTypes } = { usePassTypes: memberships.usePassTypes ?? NO_PASSES };
  const passTypes = usePassTypes(childId ? { personId: childId } : {});
  const [said, setSaid] = useState<string | null>(null);
  const on = usePayOffer(pay)?.on ?? false;
  const { useGiveBirthDate } = memberships;
  const sells: Sells =
    on && pay && useGiveBirthDate
      ? { pay, agreements, memberships: { ...memberships, useGiveBirthDate } }
      : null;
  const over = (words: string) => {
    setOpen(null);
    setSaid(words);
    // Somebody who has just bought is not new any more: what is on offer to them is asked again.
    void refetch?.();
    void passTypes.refetch?.();
  };
  const look = (id: string) => {
    setSaid(null);
    setOpen(id);
  };
  const plans = plansShown(data?.plans ?? []);
  const plan = plans.find((p) => p.id === open);
  const child = data?.for && !data.for.self ? data.for : null;
  // A child's list holds only what is for them, by age.
  const shown = plans.filter((p) => !child || p.fits !== false);
  const passes = (passTypes.data?.passTypes ?? []).filter(
    (p) => showsWho(p.who) && (!child || p.fits !== false),
  );
  const pass = passes.find((p) => p.id === open);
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
        sells={plan.includesOnline ? null : sells}
        onSaid={over}
      />
    );
  }
  if (data && pass) {
    return (
      <PassPage
        key={pass.id}
        pass={pass}
        currency={data.currency}
        memberships={memberships}
        photos={photos}
        person={passTypes.data?.for ?? null}
        who={who}
        onChanged={() => void passTypes.refetch?.()}
        onBack={() => setOpen(null)}
        sells={sells}
        onSaid={over}
      />
    );
  }
  const groups = [...new Set(shown.map((p) => p.group))];
  // The button that opened this says both, so it says so too until there are no passes to show.
  const title = t(
    passTypes.data && !passes.length
      ? "gym.memberships.plans.plans"
      : "gym.memberships.plans.title",
  );
  return (
    <Screen {...(onBack ? {} : { title })}>
      {onBack ? <BackHeader back={back ?? ""} onBack={onBack} title={title} line={null} /> : null}
      {said ? <Banner message={said} /> : null}
      {who}
      {isPending ? <PageSkeleton shape="cards" label="the plans" /> : null}
      {error ? <Text accessibilityRole="alert">{t("gym.memberships.plans.notLoaded")}</Text> : null}
      {data && !shown.length && !passes.length ? (
        <List empty={t("gym.memberships.plans.noneOnSale")}>{[]}</List>
      ) : null}
      {groups.map((group) => (
        <Group
          key={group ?? ""}
          group={group}
          plans={shown.filter((p) => p.group === group)}
          currency={data?.currency ?? null}
          onOpen={look}
        />
      ))}
      {data && passes.length ? (
        <>
          <GroupHeading label={t("gym.memberships.plans.passes")} hasCount={false} />
          <List>
            {passes.map((p) => (
              <ItemRow
                key={p.id}
                title={p.title ?? ""}
                detail={passLine(p)}
                status={passPrice(p, data.currency)}
                hasStatus={false}
                strongStatus
                onPress={() => look(p.id)}
              />
            ))}
          </List>
        </>
      ) : null}
    </Screen>
  );
}

/** What a member does here first for a price that is not open to them yet: their card, or a postcode. */
function useOpening(
  memberships: Hooks,
  photos: WhoCanPhotos,
  back: string,
  onChanged: () => void,
): { step: ReactNode; button: (need: WhoAnswer, ask: WhoAsk | null) => ReactNode } {
  const [opening, setOpening] = useState<WhoAsk | null>(null);
  const { useSendProof, useGivePostcode } = memberships;
  return {
    step:
      opening && useSendProof && useGivePostcode ? (
        <WhoCanStep
          asked={opening}
          hooks={{ useSendProof, useGivePostcode }}
          photos={photos}
          back={back}
          onBack={() => setOpening(null)}
          onSent={onChanged}
          onGiven={() => {
            setOpening(null);
            onChanged();
          }}
        />
      ) : null,
    button: (need, ask) => {
      const label = openWords(need.needs) ?? "";
      return ask && useSendProof ? (
        <Button size="large" label={label} onPress={() => setOpening(ask)} />
      ) : (
        <Text tone="muted">{label}</Text>
      );
    },
  };
}

/** "10 classes · 18 and over": what a pass gives, in a line, with who it is for. */
const passLine = (p: PassType): string =>
  [
    p.summary ?? allowsWords({ ...p, per: "total" }),
    forWords(p.who),
    p.ages,
    needsLineOf(p),
    worksWhere(p),
  ]
    .filter(Boolean)
    .join(" · ");

/** What a pass costs them now: the offer's price where one takes something off. */
const passPrice = (p: PassType, currency: string | null): string =>
  isFreePass(p)
    ? t("gym.memberships.passes.free")
    : p.offer && p.offer.amount < p.offer.usual
      ? formatMinor(p.offer.amount, currency)
      : formatPrice(p.price, currency);

/** One pass: what it gives, how long it lasts, and paying for it where that is done in the app. */
function PassPage({
  memberships,
  photos,
  pass,
  currency,
  person,
  who,
  onChanged,
  onBack,
  sells,
  onSaid,
}: {
  memberships: Hooks;
  photos: WhoCanPhotos;
  pass: PassType;
  currency: string | null;
  person: Person;
  who: ReactNode;
  onChanged: () => void;
  onBack: () => void;
  sells: Sells;
  onSaid: (words: string) => void;
}) {
  const name = pass.title ?? "";
  const price = passPrice(pass, currency);
  const { offer } = pass;
  const child = person && !person.self ? person : null;
  const opening = useOpening(memberships, photos, name, onChanged);
  if (opening.step) return opening.step;
  const page = (problem: string | null, button: ReactNode) => (
    <Screen>
      <BackHeader
        back={t("gym.memberships.plans.title")}
        onBack={onBack}
        title={name}
        line={passLine(pass)}
      />
      {problem ? <Problem words={problem} /> : null}
      {pass.description ? <Text>{pass.description}</Text> : null}
      {who}
      <List>
        <Fact label={t("gym.memberships.plans.price")} value={price} />
        {offer ? (
          <Fact
            divider
            label={offer.title}
            value={
              offer.amount < offer.usual
                ? `Usually ${formatPrice(pass.price, currency)}`
                : `Free with it: ${offer.gift ?? ""}`
            }
          />
        ) : null}
        <Fact
          divider
          label={t("gym.memberships.plans.howLong")}
          value={
            pass.validDays
              ? t("gym.memberships.app.validFor", { days: pass.validDays })
              : t("gym.memberships.plans.passKeeps")
          }
        />
      </List>
      {pass.onePerPerson ? <Text tone="muted">{oneEachWords(pass)}</Text> : null}
      {button}
    </Screen>
  );
  if (pass.who.needs) {
    return page(null, opening.button(pass.who, askFor(pass.who, name, person)));
  }
  if (pass.needs?.met === false) {
    return page(null, <Text>{pass.needs.message ?? pass.needs.words}</Text>);
  }
  // One that costs nothing is taken here whether or not the app takes cards (ADR 2471).
  const free = isFreePass(pass) && Boolean(memberships.useTakePass);
  const selling = sells ?? (free ? { pay: null, memberships: memberships } : null);
  if (!selling) {
    return page(null, <Text tone="muted">{t("gym.memberships.plans.buyOnWebsiteSays")}</Text>);
  }
  return (
    <SellInApp
      {...selling}
      what={{
        free,
        object: PASSTYPE,
        id: pass.id,
        once: true,
        name,
        detail: passLine(pass),
        ...(child ? { personId: child.personId, personName: child.name } : {}),
      }}
      onSaid={onSaid}
    >
      {({ press, busy, problem }) =>
        page(
          problem,
          <Button
            size="large"
            label={
              free ? t("gym.memberships.passes.getFree") : t("gym.memberships.app.pay", { price })
            }
            busy={busy}
            onPress={press}
          />,
        )
      }
    </SellInApp>
  );
}

function Problem({ words }: { words: string }) {
  return (
    <View accessibilityRole="alert" accessibilityLiveRegion="assertive">
      <Banner tone="attention" message={words} />
    </View>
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
              planOffer(p.prices, currency)?.crossed
                ? `Usually ${leadPriceWords(leadPrice(p.prices, currency, p.showAs)).replace(/^From /, "from ")}`
                : leadPriceWords(leadPrice(p.prices, currency, p.showAs))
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
  sells,
  onSaid,
}: {
  memberships: Hooks;
  photos: WhoCanPhotos;
  plan: Plan;
  currency: string | null;
  /** Whom the list is for; null: a visitor. */
  person: Person;
  who: ReactNode;
  /** They sent a card or gave a postcode: the list is read again. */
  onChanged: () => void;
  onBack: () => void;
  onJoin?: Join;
  onContact?: () => void;
  /** Joining here; null where it is done on the website. */
  sells: Sells;
  onSaid: (words: string) => void;
}) {
  const [priceId, setPriceId] = useState(
    (plan.prices.find((p) => p.who.fits) ?? plan.prices[0])?.id ?? null,
  );
  const opening = useOpening(memberships, photos, plan.title ?? "", onChanged);
  const price = plan.prices.find((p) => p.id === priceId) ?? null;
  // The child who will hold it; null: the reader.
  const child = person && !person.self ? person : null;
  // What must come first for this price: signing in, a card, a postcode.
  const need = needOf(plan, price);
  const quote = memberships.useQuote(
    plan.id,
    price && !need ? { id: price.id, once: price.unit === "once" } : null,
    { forPersonId: child?.personId },
  );
  // The notice is the plan's: the price with no length says it, whichever price is chosen.
  const open = memberships.useQuote(
    plan.id,
    openPrice(plan.prices.filter((p) => !needOf(plan, p))),
  );
  const cancel = open.data ? cancelWords(open.data.leaving) : "";
  const comes = quote.data && quote.data.priceId === price?.id ? quote.data : null;
  const rows = comes ? paymentRows(comes) : [];
  const then = comes ? thenWords(comes) : null;
  if (opening.step) return opening.step;
  const page = (problem: string | null, join: ReactNode) => (
    <Screen>
      <BackHeader
        back={t("gym.memberships.plans.backToPlans")}
        onBack={onBack}
        title={plan.title ?? ""}
        line={linesOf(plan)}
      />
      {problem ? <Problem words={problem} /> : null}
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
                    [forWords(p.who), afterWords(p, p.next, currency, cancel)]
                      .filter(Boolean)
                      .join(" · "),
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
              {joinRows(comes).map((row) => (
                <Fact key={row.label} label={row.label} value={row.value} />
              ))}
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
          {join}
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
  // What has to come first, in place of any way to pay: the host refuses them until it is so.
  if (price && need) {
    const title = [plan.title, need === plan.who ? null : forWords(need)].filter(Boolean).join(" ");
    return page(null, opening.button(need, askFor(need, title, person)));
  }
  if (price && plan.needs?.met === false) {
    return page(null, <Text>{plan.needs.message ?? plan.needs.words}</Text>);
  }
  if (sells && price) {
    // The first payment and the contract are said above the press, and again on the payment page.
    return (
      <SellInApp
        {...sells}
        what={{
          object: PLAN,
          id: plan.id,
          priceId: price.id,
          once: price.unit === "once",
          name: plan.title ?? "",
          detail: plan.summary ?? allowsWords(plan),
          ...(child ? { personId: child.personId, personName: child.name } : {}),
        }}
        onSaid={onSaid}
      >
        {({ press, busy, problem }) =>
          page(
            problem,
            comes ? (
              <Button
                size="large"
                label={
                  comes.freeUntil
                    ? t("gym.memberships.app.join")
                    : t("gym.memberships.plans.joinToday", {
                        amount: formatMinor(comes.today, comes.currency),
                      })
                }
                busy={busy}
                onPress={press}
              />
            ) : null,
          )
        }
      </SellInApp>
    );
  }
  return page(
    null,
    <>
      {plan.includesOnline ? <Text tone="muted">{t("gym.memberships.app.onWebsite")}</Text> : null}
      {onJoin && price ? (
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
      ) : plan.includesOnline ? null : (
        <Text tone="muted">{t("gym.memberships.plans.joinOnWebsiteSays")}</Text>
      )}
    </>,
  );
}
