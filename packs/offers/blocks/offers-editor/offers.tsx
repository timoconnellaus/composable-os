// Offers (stage 170, ADR 2302): every offer with how many used it and what they paid after, in
// three groups: on sale, drafts and paused ones, and ended ones. An offer opens in the offer editor
// at the screen's own address (`?record=`, `new` for a new one).
// Drawn from the mock-up .kim/mockups/gym/offers/gym.html, "Offers".
import { formatMinor, type ScreenLinks } from "@composable-os/client";
import {
  blankOffer,
  DISCOUNT,
  type Example,
  givesOf,
  type Offer,
  type OfferForm,
  type OfferNames,
  type OffersHooks,
  offerFormOf,
  onOf,
  PASSTYPE,
  PLAN,
  planExamples,
  whenOf,
  whoOf,
} from "@composable-os/pack-offers/client";
import { PlusIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { Pressable } from "../ui-pressable/pressable.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";
import { Skeleton } from "../ui-skeleton/skeleton.tsx";
import { type Choice, OfferEditor } from "./offer-editor.tsx";

const NEW = "new";
const GROUPS = [
  { label: "On sale", states: ["active"] },
  { label: "Drafts and paused", states: ["draft", "paused"] },
  { label: "Ended", states: ["ended"] },
] as const;

/** Who an offer was for before stage 170, where that is still more than anyone. */
const OLDER: Record<string, string> = {
  signed_in: "people signed in",
  members: "people with a live membership",
  new_customers: "new customers",
  organisation: "people of an organisation",
  tag: "people with a tag",
};

const usedWords = (offer: Offer) =>
  offer.used === 0 ? "Nobody yet" : `Used ${offer.used} ${offer.used === 1 ? "time" : "times"}`;

/** What was just saved, said on the list: the admin closes the editor's screen and opens the list's. */
const justSaved: { words: string | null } = { words: null };

export function Offers({
  offers,
  recordId,
  links,
}: {
  offers: OffersHooks;
  /** The offer open (`?record=` on the screen's address); `new` for a new one. */
  recordId?: string;
  links?: ScreenLinks;
}) {
  // Without the admin's links (the blocks page), the open offer is held here.
  const [held, setHeld] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(() => justSaved.words);
  useEffect(() => {
    justSaved.words = null;
  }, []);
  const list = offers.useOffers();
  const sold = list.data?.sold ?? [];
  const plans = offers.usePlans(sold.includes(PLAN));
  const prices = offers.usePlanPrices(sold.includes(PLAN));
  const passes = offers.usePasses(sold.includes(PASSTYPE));
  const proofs = offers.useProofKinds();
  const open = recordId ?? held;
  const go = (id: string | null) => {
    if (links) links.go(links.screen("offers", id ?? undefined));
    else setHeld(id);
  };

  if (list.isPending) return <Skeleton className="m-6 h-64" aria-busy="true" />;
  if (list.error || !list.data) {
    return (
      <div className="p-6">
        <FieldError>The offers could not be loaded. Refresh the page.</FieldError>
      </div>
    );
  }
  const { currency, discounts } = list.data;
  const choices = (
    items: { id: string; values: Record<string, unknown> }[] | undefined,
  ): Choice[] => (items ?? []).map((r) => ({ value: r.id, label: String(r.values.title ?? "") }));
  const planChoices = choices(plans.data?.items);
  const passChoices = choices(passes.data?.items);
  const proofChoices = (proofs.data?.items ?? []).map((k) => ({ value: k.id, label: k.name }));
  const named = (from: Choice[]) => new Map(from.map((c) => [c.value, c.label]));
  const names: OfferNames = {
    plans: named(planChoices),
    passes: named(passChoices),
    proofs: named(proofChoices),
  };
  const offer = discounts.find((one) => one.id === open);
  if (open === NEW || (offer && offer.state !== "ended")) {
    const examples = (form: OfferForm): Example[] => [
      ...(form.on.includes(PLAN)
        ? planExamples(plans.data?.items ?? [], prices.data?.items ?? []).filter(
            (one) => !form.somePlans || form.plans.includes(one.id),
          )
        : []),
      ...(form.on.includes(PASSTYPE)
        ? (passes.data?.items ?? []).map((p) => ({
            id: p.id,
            title: String(p.values.title ?? ""),
            price: Number(p.values.price ?? 0),
            every: null,
          }))
        : []),
    ];
    return (
      <OfferEditor
        key={open}
        offers={offers}
        start={offer ? offerFormOf(offer) : blankOffer(sold)}
        title={offer?.name ?? "New offer"}
        sold={sold}
        plans={planChoices}
        passes={passChoices}
        proofs={proofChoices}
        names={names}
        examplesOf={examples}
        currency={currency}
        older={OLDER[offer?.who ?? ""] ?? null}
        proofsHref={links ? "/settings/proof" : undefined}
        backHref={links?.screen("offers")}
        recordHref={offer && links ? links.record(DISCOUNT, offer.id) : undefined}
        onBack={() => go(null)}
        onSaved={(words) => {
          if (links) justSaved.words = words;
          else setSaid(words);
          void list.refetch?.();
          go(null);
        }}
      />
    );
  }
  const groups = GROUPS.map((group) => ({
    label: group.label,
    rows: discounts.filter((one) =>
      (group.states as readonly (string | null)[]).includes(one.state),
    ),
  })).filter((group) => group.rows.length);
  return (
    <div className="flex flex-col">
      <PageHeader
        title="Offers"
        actions={
          <Button
            className="max-sm:h-11"
            onClick={() => {
              setSaid(null);
              go(NEW);
            }}
          >
            <PlusIcon />
            New offer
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
            {offer ? `${offer.name} has ended.` : "That offer isn't here any more."}
          </p>
        ) : null}
        {groups.length ? (
          groups.map((group) => (
            <QueueGroup
              key={group.label}
              className="self-stretch"
              label={group.label}
              count={group.rows.length}
              rows={group.rows.map((one, at) => {
                const form = offerFormOf(one);
                const line = [
                  givesOf(form, names, currency),
                  onOf(form, names),
                  whoOf(form, names),
                  whenOf(form),
                  one.code ? `Code ${one.code}` : one.automatic ? null : "With a code",
                ];
                return (
                  <Pressable
                    key={one.id}
                    className="self-stretch text-left"
                    press={{
                      onClick: () => {
                        setSaid(null);
                        if (one.state === "ended") links?.go(links.record(DISCOUNT, one.id));
                        else go(one.id);
                      },
                    }}
                  >
                    <WorkRow
                      className="self-stretch"
                      divider={at > 0}
                      title={one.name ?? ""}
                      line={line.filter(Boolean).join(" · ")}
                      fact1={one.state === "paused" ? "Paused" : usedWords(one)}
                      hasFact2={one.used > 0}
                      fact2={`${formatMinor(one.paidAfter, currency)} paid after`}
                      hasFact3={one.given > 0}
                      fact3={`${formatMinor(one.given, currency)} taken off`}
                    />
                  </Pressable>
                );
              })}
            />
          ))
        ) : (
          <EmptyState
            title="No offers yet"
            description="Make one for new people, locals or families. Nobody gets it until you put it on sale."
          />
        )}
        {list.data.truncated ? (
          <p className="text-sm text-muted-foreground">The first 100 are shown.</p>
        ) : null}
      </div>
    </div>
  );
}
