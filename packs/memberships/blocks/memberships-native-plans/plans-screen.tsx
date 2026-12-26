// The membership plans in the gym's app (stage 151): the plans on sale under their headings, and
// one plan's page with its prices to compare and what the one chosen comes to today and after, in
// the host's words (`subscription.quote`). Joining is done on the website, which `onJoin` opens:
// no operation here starts or changes a subscription. A plan with no price shown says to ask.
import { formatDay, priceWords } from "@composable-os/client";
import type { MembershipsHooks, Plan } from "@composable-os/pack-memberships/client";
import {
  afterWords,
  allowsWords,
  everyOf,
  feeRows,
  leadPrice,
  leadPriceWords,
  lengthWords,
  paymentRows,
  shownPrice,
  thenWords,
  todayWords,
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

/** `useFamily` (stage 163): someone with children on their account is asked who it is for. */
type Hooks = Pick<MembershipsHooks, "usePlans" | "useQuote"> &
  Partial<Pick<MembershipsHooks, "useFamily">>;
type Join = (plan: { planId: string; priceId: string; personId?: string }) => void;

export function PlansScreen({
  memberships,
  planId,
  onJoin,
  onContact,
}: {
  memberships: Hooks;
  /** The plan open first. */
  planId?: string;
  /** Opens the plan's page on the business's website, where people join; `personId`: the child. */
  onJoin?: Join;
  /** Opens the way to ask the business, for a plan whose price is not shown. */
  onContact?: () => void;
}) {
  const [childId, setChildId] = useState<string | null>(null);
  const { data, isPending, error } = memberships.usePlans(childId ? { personId: childId } : {});
  const [open, setOpen] = useState<string | null>(planId ?? null);
  const plan = data?.plans.find((p) => p.id === open);
  const child = data?.for && !data.for.self ? data.for : null;
  // A child's list holds only the plans that are for them, by age.
  const shown = (data?.plans ?? []).filter((p) => !child || p.fits !== false);
  const who = memberships.useFamily ? (
    <Who useFamily={memberships.useFamily} value={childId} onChange={setChildId} />
  ) : null;
  if (data && plan) {
    return (
      <PlanPage
        key={plan.id}
        memberships={memberships}
        plan={plan}
        currency={data.currency}
        child={child}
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
  child,
  who,
  onBack,
  onJoin,
  onContact,
}: {
  memberships: Hooks;
  plan: Plan;
  currency: string | null;
  /** The child who will hold it; null: the reader. */
  child: { personId: string; name: string } | null;
  who: ReactNode;
  onBack: () => void;
  onJoin?: Join;
  onContact?: () => void;
}) {
  const [priceId, setPriceId] = useState(plan.prices[0]?.id ?? null);
  const price = plan.prices.find((p) => p.id === priceId) ?? null;
  const quote = memberships.useQuote(
    plan.id,
    price ? { id: price.id, once: price.unit === "once" } : null,
    child?.personId,
  );
  const comes = quote.data && quote.data.priceId === price?.id ? quote.data : null;
  const rows = comes ? paymentRows(comes) : [];
  const then = comes ? thenWords(comes) : null;
  return (
    <Screen>
      <BackHeader
        back={t("gym.memberships.plans.backToPlans")}
        onBack={onBack}
        title={plan.title ?? ""}
        line={[plan.summary ?? allowsWords(plan), plan.ages].filter(Boolean).join(" · ")}
      />
      {plan.description ? <Text>{plan.description}</Text> : null}
      {who}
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
              {feeRows(comes).map((r, at) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: two fees may share a name.
                <Fact key={at} label={r.label} value={r.value} />
              ))}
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
          {onJoin ? (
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
