// The membership plans in the gym's app (stage 151): the plans on sale under their headings, and
// one plan's page with its prices to compare and what the one chosen comes to today and after, in
// the host's words (`subscription.quote`), and the passes with theirs. Joining and buying are done
// here where the app was given `pay` and the business takes cards in it (stage 171, sell-in-app.tsx);
// else, and for a plan with online courses in it, on the website, which `onJoin` opens. Nothing here
// changes a subscription somebody has. A plan with no price shown says to ask.
import { formatDay, formatMinor, priceWords } from "@composable-os/client";
import type { MembershipsHooks, PassType, Plan } from "@composable-os/pack-memberships/client";
import {
  afterWords,
  allowsWords,
  everyOf,
  formatPrice,
  leadPrice,
  leadPriceWords,
  lengthWords,
  paymentRows,
  shownPrice,
  thenWords,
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
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { usePayOffer } from "../native-pay/pay-step.tsx";
import { SellInApp, type SellProps } from "./sell-in-app.tsx";

type Hooks = Pick<MembershipsHooks, "usePlans" | "useQuote"> &
  Partial<Pick<MembershipsHooks, "usePassTypes" | "useGiveBirthDate">>;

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

export function PlansScreen({
  memberships,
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
  pay?: SellProps["pay"];
  /** For what must be agreed to before joining or buying. */
  agreements?: SellProps["agreements"];
  /** The way back, where this is opened from another screen: "Account". */
  back?: string;
  onBack?: () => void;
  /** The plan open first. */
  planId?: string;
  /** Opens the plan's page on the business's website, where people join. */
  onJoin?: (plan: { planId: string; priceId: string }) => void;
  /** Opens the way to ask the business, for a plan whose price is not shown. */
  onContact?: () => void;
}) {
  const { data, isPending, error } = memberships.usePlans();
  const [open, setOpen] = useState<string | null>(planId ?? null);
  const { usePassTypes } = { usePassTypes: memberships.usePassTypes ?? NO_PASSES };
  const passes = usePassTypes().data?.passTypes ?? [];
  const [said, setSaid] = useState<string | null>(null);
  const on = usePayOffer(pay)?.on ?? false;
  const { useGiveBirthDate } = memberships;
  const sells: Sells =
    on && pay && useGiveBirthDate ? { pay, agreements, memberships: { useGiveBirthDate } } : null;
  const over = (words: string) => {
    setOpen(null);
    setSaid(words);
  };
  const look = (id: string) => {
    setSaid(null);
    setOpen(id);
  };
  const plan = data?.plans.find((p) => p.id === open);
  const pass = passes.find((p) => p.id === open);
  if (data && plan) {
    return (
      <PlanPage
        key={plan.id}
        memberships={memberships}
        plan={plan}
        currency={data.currency}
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
        onBack={() => setOpen(null)}
        sells={sells}
        onSaid={over}
      />
    );
  }
  const groups = [...new Set((data?.plans ?? []).map((p) => p.group))];
  const title = t(passes.length ? "gym.memberships.plans.title" : "gym.memberships.plans.plans");
  return (
    <Screen {...(onBack ? {} : { title })}>
      {onBack ? <BackHeader back={back ?? ""} onBack={onBack} title={title} line={null} /> : null}
      {said ? <Banner message={said} /> : null}
      {isPending ? (
        <Text tone="muted" accessibilityRole="progressbar">
          {t("gym.memberships.plans.loading")}
        </Text>
      ) : null}
      {error ? <Text accessibilityRole="alert">{t("gym.memberships.plans.notLoaded")}</Text> : null}
      {data && !data.plans.length && !passes.length ? (
        <List empty={t("gym.memberships.plans.noneOnSale")}>{[]}</List>
      ) : null}
      {groups.map((group) => (
        <Group
          key={group ?? ""}
          group={group}
          plans={(data?.plans ?? []).filter((p) => p.group === group)}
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
                status={formatPrice(p.price, data.currency)}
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

/** "10 classes · 18 and over": what a pass gives, in a line. */
const passLine = (p: PassType): string =>
  [p.summary ?? allowsWords({ ...p, per: "total" }), p.ages].filter(Boolean).join(" · ");

/** One pass: what it gives, how long it lasts, and paying for it where that is done in the app. */
function PassPage({
  pass,
  currency,
  onBack,
  sells,
  onSaid,
}: {
  pass: PassType;
  currency: string | null;
  onBack: () => void;
  sells: Sells;
  onSaid: (words: string) => void;
}) {
  const name = pass.title ?? "";
  const price = formatPrice(pass.price, currency);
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
      <List>
        <Fact label={t("gym.memberships.plans.price")} value={price} />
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
      {pass.onePerPerson ? <Text tone="muted">{t("gym.memberships.app.oneEach")}</Text> : null}
      {button}
    </Screen>
  );
  if (!sells) {
    return page(null, <Text tone="muted">{t("gym.memberships.plans.buyOnWebsiteSays")}</Text>);
  }
  return (
    <SellInApp
      {...sells}
      what={{ object: PASSTYPE, id: pass.id, once: true, name, detail: passLine(pass) }}
      onSaid={onSaid}
    >
      {({ press, busy, problem }) =>
        page(
          problem,
          <Button
            size="large"
            label={t("gym.memberships.app.pay", { price })}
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
            detail={[p.summary ?? allowsWords(p), p.ages].filter(Boolean).join(" · ")}
            status={leadPriceWords(leadPrice(p.prices, currency, p.showAs))}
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
  plan,
  currency,
  onBack,
  onJoin,
  onContact,
  sells,
  onSaid,
}: {
  memberships: Hooks;
  plan: Plan;
  currency: string | null;
  onBack: () => void;
  onJoin?: (plan: { planId: string; priceId: string }) => void;
  onContact?: () => void;
  /** Joining here; null where it is done on the website. */
  sells: Sells;
  onSaid: (words: string) => void;
}) {
  const [priceId, setPriceId] = useState(plan.prices[0]?.id ?? null);
  const price = plan.prices.find((p) => p.id === priceId) ?? null;
  const quote = memberships.useQuote(
    plan.id,
    price ? { id: price.id, once: price.unit === "once" } : null,
  );
  const comes = quote.data && quote.data.priceId === price?.id ? quote.data : null;
  const rows = comes ? paymentRows(comes) : [];
  const then = comes ? thenWords(comes) : null;
  const page = (problem: string | null, join: ReactNode) => (
    <Screen>
      <BackHeader
        back={t("gym.memberships.plans.backToPlans")}
        onBack={onBack}
        title={plan.title ?? ""}
        line={[plan.summary ?? allowsWords(plan), plan.ages].filter(Boolean).join(" · ")}
      />
      {problem ? <Problem words={problem} /> : null}
      {plan.description ? <Text>{plan.description}</Text> : null}
      {price ? (
        <>
          <List>
            {plan.prices.map((p) => {
              const shown = shownPrice(p, currency, plan.showAs);
              return (
                <OptionRow
                  key={p.id}
                  selected={p.id === price.id}
                  title={`${lengthWords(p)}, ${shown.amount} ${shown.per}`}
                  detail={afterWords(p, p.next, currency)}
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
            <Text weight="semibold">
              {[
                t("gym.memberships.plans.today", {
                  amount: formatMinor(comes.today, comes.currency),
                }),
                then,
              ]
                .filter(Boolean)
                .join(", ")}
            </Text>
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
      {plan.includesOnline ? (
        <Text tone="muted">{t("gym.memberships.app.onWebsite")}</Text>
      ) : null}
      {onJoin && price ? (
        <Button
          size="large"
          label={t("gym.memberships.plans.joinOnWebsite")}
          onPress={() => onJoin({ planId: plan.id, priceId: price.id })}
        />
      ) : plan.includesOnline ? null : (
        <Text tone="muted">{t("gym.memberships.plans.joinOnWebsiteSays")}</Text>
      )}
    </>,
  );
}
