// Plans and passes (stage 151): every membership plan with its price and how many hold it, and the
// passes under them. A plan opens in the plan editor at the screen's own address (`?record=`, `new`
// for a new one); a pass opens its own record. The list says a price as members see it.
// Drawn from the mock-up .kim/mockups/gym/plan-prices/gym.html, "Plans and passes".
import { ageRange, ageWords, type ScreenLinks } from "@composable-os/client";
import {
  allowsWords,
  formatPrice,
  leadPrice,
  leadPriceWords,
  type MembershipsHooks,
  PASSTYPE,
  PLAN,
  type PlanForm,
  type StaffPlan,
} from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { PlusIcon } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { Pressable } from "../ui-pressable/pressable.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";
import { Skeleton } from "../ui-skeleton/skeleton.tsx";
import { PlanEditor } from "./plan-editor.tsx";

type Hooks = Pick<
  MembershipsHooks,
  | "useStaffPlans"
  | "useSavePlan"
  | "usePlanChoices"
  | "useProofKinds"
  | "useNeedsChoices"
  | "useStaffPassTypes"
>;

const NEW = "new";
const statusWords = (value: unknown) =>
  value === "on_sale"
    ? t("gym.memberships.plans.onSale")
    : value === "retired"
      ? t("gym.memberships.plans.noLongerSold")
      : t("gym.memberships.plans.draft");

const membersWords = (n: number) =>
  n === 0
    ? t("gym.memberships.plans.nobody")
    : n === 1
      ? t("gym.memberships.plans.member")
      : t("gym.memberships.plans.members", { count: n });

/** What a plan costs, in the list: as members see it, "Contact us" when they see no price. */
function priceWordsOf(plan: StaffPlan, currency: string | null): string {
  if (!plan.prices.length) return t("gym.memberships.plans.noAmount");
  const byId = new Map(plan.prices.map((p) => [p.id, p]));
  const shown = plan.prices
    .filter((p) => p.shown)
    .map((p) => ({ ...p, next: byId.get(p.nextId ?? "") ?? null }));
  return leadPriceWords(leadPrice(shown, currency, plan.showAs));
}

function Row({ onOpen, children }: { onOpen: () => void; children: ReactNode }) {
  return (
    <Pressable className="self-stretch text-left" press={{ onClick: onOpen }}>
      {children}
    </Pressable>
  );
}

/** What was just saved, said on the list: the admin closes the editor's screen and opens the list's. */
const justSaved: { words: string | null } = { words: null };

export function PlansAndPasses({
  memberships,
  recordId,
  links,
}: {
  memberships: Hooks;
  /** The plan open (`?record=` on the screen's address); `new` for a new one. */
  recordId?: string;
  links?: ScreenLinks;
}) {
  // Without the admin's links (the blocks page), the open plan is held here.
  const [held, setHeld] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(() => justSaved.words);
  useEffect(() => {
    justSaved.words = null;
  }, []);
  const plans = memberships.useStaffPlans();
  const passes = memberships.useStaffPassTypes();
  const open = recordId ?? held;
  const go = (id: string | null) => {
    if (links) links.go(links.screen("plans", id ?? undefined));
    else setHeld(id);
  };

  if (plans.isPending) return <Skeleton className="m-6 h-64" aria-busy="true" />;
  if (plans.error || !plans.data) {
    return (
      <div className="p-6">
        <FieldError>{t("gym.memberships.plans.notLoaded")}</FieldError>
      </div>
    );
  }
  const { currency } = plans.data;
  const plan = plans.data.plans.find((p) => p.id === open);
  if (open === NEW || plan) {
    return (
      <PlanEditor
        key={open}
        memberships={memberships}
        plan={plan}
        plans={plans.data.plans}
        currency={currency}
        leaving={plans.data.leaving}
        pauseReasons={plans.data.pauseReasons}
        locations={plans.data.locations}
        proofsHref={links ? "/settings/proof" : undefined}
        backHref={links?.screen("plans")}
        recordHref={plan && links ? links.record(PLAN, plan.id) : undefined}
        onBack={() => go(null)}
        onSaved={(form: PlanForm, status) => {
          const words = {
            on_sale: plan?.status === "on_sale" ? "saved" : "nowOnSale",
            draft: "savedDraft",
            retired: plan?.status === "retired" ? "saved" : "stopped",
          } as const;
          const saved = t(`gym.memberships.plans.${words[status]}`, { name: form.title.trim() });
          if (links) justSaved.words = saved;
          else setSaid(saved);
          void plans.refetch?.();
          go(null);
        }}
      />
    );
  }
  const passTypes = passes.data?.items ?? [];
  return (
    <div className="flex flex-col">
      <PageHeader
        title={t("gym.memberships.plans.title")}
        actions={
          <Button
            className="max-sm:h-11"
            onClick={() => {
              setSaid(null);
              go(NEW);
            }}
          >
            <PlusIcon />
            {t("gym.memberships.plans.newPlan")}
          </Button>
        }
      />
      <div className="flex flex-col gap-6 px-4 pt-4 pb-8 sm:px-6">
        {said ? (
          <p role="status" className="text-sm font-medium">
            {said}
          </p>
        ) : null}
        {open ? (
          <p role="status" className="text-sm">
            {t("gym.memberships.plans.notFound")}
          </p>
        ) : null}
        {plans.data.plans.length ? (
          <QueueGroup
            className="self-stretch"
            label={t("gym.memberships.plans.plans")}
            count={plans.data.plans.length}
            rows={plans.data.plans.map((p, at) => (
              <Row
                key={p.id}
                onOpen={() => {
                  setSaid(null);
                  go(p.id);
                }}
              >
                <WorkRow
                  className="self-stretch"
                  divider={at > 0}
                  title={p.title}
                  line={[
                    p.summary ??
                      allowsWords({ ...p, weekdays: [], fromMinute: null, untilMinute: null }),
                    ageWords(ageRange(p.agesFrom, p.agesTo, p.agesIn)),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  fact1={priceWordsOf(p, currency)}
                  fact2={statusWords(p.status)}
                  fact3={membersWords(p.members)}
                />
              </Row>
            ))}
          />
        ) : (
          <EmptyState
            title={t("gym.memberships.plans.noPlans")}
            description={t("gym.memberships.plans.noPlansSays")}
          />
        )}
        {passTypes.length ? (
          <QueueGroup
            className="self-stretch"
            label={t("gym.memberships.plans.passes")}
            count={passTypes.length}
            rows={passTypes.map((p, at) => {
              const v = p.values;
              const uses = Number(v.uses ?? 0);
              return (
                <Row key={p.id} onOpen={() => links?.go(links.record(PASSTYPE, p.id))}>
                  <WorkRow
                    className="self-stretch"
                    divider={at > 0}
                    title={String(v.title ?? "")}
                    line={
                      typeof v.summary === "string" && v.summary
                        ? v.summary
                        : allowsWords({ uses, weekdays: [], fromMinute: null, untilMinute: null })
                    }
                    fact1={formatPrice(Number(v.price ?? 0), currency)}
                    fact2={statusWords(v.status)}
                    fact3={
                      v.validDays
                        ? t("gym.memberships.plans.passExpires", { days: Number(v.validDays) })
                        : t("gym.memberships.plans.passKeeps")
                    }
                  />
                </Row>
              );
            })}
          />
        ) : null}
        {links ? (
          <Button asChild variant="outline" className="self-start max-sm:h-11">
            <a href={links.list(PASSTYPE)}>{t("gym.memberships.plans.changePasses")}</a>
          </Button>
        ) : null}
      </div>
    </div>
  );
}
