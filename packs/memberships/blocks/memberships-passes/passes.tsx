// Buying a pass on a gym's site (stage 32b): the pass types on sale (class packs, drop-ins, an
// intro offer) with the host's price, what each gives and how long it is valid, and a button that
// starts the order and opens the payment provider's page. The price, whether it is on sale, and
// the intro offer's one per person are the host's (`x.memberships.buy`, the host's order): a guest is
// refused an intro offer and told to sign in, and a second one is refused, whatever this shows.
// The pass is granted by the host once the provider confirms the payment. Web only.
//
// What must be agreed to first (stage 44: the terms, a waiver) is the host's answer too: when
// "Buy" is refused with it, the documents are shown inline (the web-agree block's step) and "Buy"
// is tried again. A visitor's agreements travel in the buying call, held in memory until then; a
// member's are recorded as they agree. A minor is told a parent or guardian buys it.
//
// A pass may be for some ages (stage 144): it says so, a member with no date of birth is asked for
// it here, once, and one it is not for is told why, by the host.
//
// Its buyer may pick its first day, and is told of a day pass that it can't be paused or cancelled
// before they pay (stage 182).
//
// A pass may be for some people only and may have an offer (stage 170): one for others is left out,
// one they could open says how, and its price stands beside the usual one. A promo code is priced by
// the host before anything is started.
import {
  type AgeRefusal,
  type AgreeInput,
  type AgreementsHooks,
  addDays,
  ageRefusal,
  agreementRefusal,
  askFor,
  asksBirthDate,
  asksWho,
  forgetAfter,
  formatDay,
  formatMinor,
  forWords,
  openWords,
  orderCode,
  type PayingOrder,
  purchaseErrorWords,
  type RefusedDocument,
  type SigningHooks,
  type SigningRefusal,
  showsWho,
  signingHooksOf,
  signingRefusal,
  todayIn,
  type WhoAsk,
  whoRefusal,
  withAgreements,
} from "@composable-os/client";
import type { MembershipsHooks } from "@composable-os/pack-memberships/client";
import {
  allowsWords,
  datesWords,
  firstDays,
  formatPrice,
  isDayPass,
  isFreePass,
  lastsWords,
  needsLineOf,
  needsRefusalWords,
  oneEachWords,
  refusalWords,
  startsWords,
  takenWords,
  worksWhere,
} from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "../ui-card/card.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel, Form } from "../ui-field/field.tsx";
import { useForgetOnLeave } from "../ui-hooks/use-forget-on-leave.ts";
import { Input } from "../ui-input/input.tsx";
import { OfferPrice } from "../ui-offer-price/offer-price.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { GuestAgreementStep, MemberAgreementStep } from "../web-agree/agreement-step.tsx";
import { BirthDateStep } from "../web-birth-date/birth-date-step.tsx";
import { SignStep } from "../web-family/sign-step.tsx";
import { WhoFor } from "../web-family/who-for.tsx";
import { type PayHooks, PayOrder } from "../web-pay/pay.tsx";
import { PromoCode } from "../web-who-can/promo-code.tsx";
import { WhoCanStep } from "../web-who-can/who-can-step.tsx";

/** The agreements hooks the inline step uses: a member's (due, accept) and a visitor's (words). */
export type PassesAgreements = Pick<AgreementsHooks, "useDue" | "useAccept" | "useGuestVersions">;

export function Passes({
  memberships,
  agreements,
  credit,
  returnUrl,
  signedIn,
  signInUrl,
}: {
  /** The optional ones are a signed-in customer's: a visitor's client does not have them. */
  memberships: Pick<MembershipsHooks, "usePassTypes" | "useBuyPass" | "usePassQuote"> &
    Partial<
      Pick<
        MembershipsHooks,
        "useFamily" | "useGiveBirthDate" | "useSendProof" | "useGivePostcode" | "useTakePass"
      > &
        SigningHooks
    >;
  /** For what must be agreed to first, shown inline. Without it, the refusal is only named. */
  agreements?: PassesAgreements;
  /**
   * For credit and gift cards, used before the card (`createCreditHooks`). Left out, the payment
   * page opens straight away.
   */
  credit?: PayHooks | undefined;
  /** Where the provider's page sends the buyer back to (one of the host's listed origins). */
  returnUrl: string;
  /** A signed-in customer buys as themselves; a guest gives their email. */
  signedIn: boolean;
  /** Where a guest signs in for an intro offer. */
  signInUrl?: string;
}) {
  // Who will hold it: the member, or a child linked to them, whose parent pays (ADR 2231).
  const [childId, setChildId] = useState<string | null>(null);
  const { data, isPending, error, refetch } = memberships.usePassTypes(
    childId ? { personId: childId } : {},
  );
  const { start, checkout } = memberships.useBuyPass();
  // One that costs nothing is taken, not ordered: no card and no payment page (ADR 2471).
  const take = memberships.useTakePass?.();
  const [email, setEmail] = useState("");
  const [problem, setProblem] = useState<{ id: string; words: string } | null>(null);
  // What the host said must be agreed to first, for which pass.
  const [due, setDue] = useState<{ id: string; documents: RefusedDocument[] } | null>(null);
  // Whose date of birth the host needs first, for which pass.
  const [needs, setNeeds] = useState<{
    id: string;
    asked: AgeRefusal & { personId: string };
  } | null>(null);
  // The card or the postcode asked for first.
  const [opening, setOpening] = useState<WhoAsk | null>(null);
  // A promo code, for one pass.
  const [promo, setPromo] = useState<{ id: string; code: string } | null>(null);
  const priced = memberships.usePassQuote(promo?.id ?? "", promo?.code ?? null, childId);
  const answer = promo ? orderCode(priced.data) : null;
  // A parent or guardian signs first (ADR 2232), for which pass.
  const [signs, setSigns] = useState<{ id: string; asked: SigningRefusal } | null>(null);
  const signing = signingHooksOf(memberships);
  // A visitor's agreements for one pass: this component's state only, kept if the purchase does
  // not start (nothing typed twice), forgotten once it starts and when they leave the page.
  const [agreed, setAgreed] = useState<{ id: string; given: AgreeInput[] } | null>(null);
  // A member's "a copy is on its way", for the pass they agreed for.
  const [said, setSaid] = useState<{ id: string; words: string } | null>(null);
  const [busy, setBusy] = useState(false);
  // The order started, when credit or a gift card may pay some of it first.
  const [paying, setPaying] = useState<PayingOrder | null>(null);
  // The first day picked for each pass; today until they do.
  const [firstDay, setFirstDay] = useState<Record<string, string>>({});
  useForgetOnLeave(() => setAgreed(null));
  if (paying && credit) {
    return (
      <PayOrder
        credit={credit}
        order={paying}
        returnUrl={returnUrl}
        onBack={() => setPaying(null)}
      />
    );
  }
  if (isPending) return <PageSkeleton inPage shape="stack" label="the passes" />;
  if (error || !data) return <FieldError>We could not load the passes.</FieldError>;
  const passTypes = data.passTypes.filter((type) => showsWho(type.who));
  if (!passTypes.length) return <EmptyState title="No passes are on sale yet." />;

  async function onBuy(
    passTypeId: string,
    given: AgreeInput[] | null = agreed?.id === passTypeId ? agreed.given : null,
  ) {
    setProblem(null);
    setBusy(true);
    try {
      const free = passTypes.find((type) => type.id === passTypeId && isFreePass(type));
      if (free && take) {
        const got = await withAgreements(() =>
          forgetAfter(take, {
            passTypeId,
            ...(firstDay[passTypeId] ? { firstDay: firstDay[passTypeId] } : {}),
            ...(childId ? { forPersonId: childId } : {}),
          }),
        );
        if (got.kind === "due" && agreements) {
          setDue({ id: passTypeId, documents: got.documents });
        } else if (got.kind === "due") {
          setProblem({
            id: passTypeId,
            words: t("gym.memberships.app.agreeFirst", {
              titles: got.documents.map((d) => d.title).join(", "),
            }),
          });
        } else if (got.kind === "minor_payer") {
          setProblem({ id: passTypeId, words: got.message });
        } else {
          setSaid({
            id: passTypeId,
            words: t("gym.memberships.passes.taken", { name: got.value.title }),
          });
        }
        return;
      }
      const outcome = await withAgreements((previous) =>
        forgetAfter(start, {
          passTypeId,
          ...(firstDay[passTypeId] ? { firstDay: firstDay[passTypeId] } : {}),
          // A code that was refused, or is not needed, is not sent: the price shown is the one paid.
          ...(promo?.id === passTypeId && answer === "applied" ? { code: promo.code } : {}),
          ...(childId ? { forPersonId: childId } : {}),
          ...(signedIn ? {} : { email }),
          ...(!signedIn && given && previous?.kind !== "read_again" ? { agreements: given } : {}),
        }),
      );
      if (outcome.kind !== "done") setAgreed(null);
      if (outcome.kind === "due") {
        if (agreements) setDue({ id: passTypeId, documents: outcome.documents });
        else {
          setProblem({
            id: passTypeId,
            words: `Something must be agreed to first: ${outcome.documents.map((d) => d.title).join(", ")}.`,
          });
        }
        return;
      }
      if (outcome.kind === "minor_payer") {
        setProblem({ id: passTypeId, words: outcome.message });
        return;
      }
      const order = outcome.value;
      // Recorded with the order: nothing of it is kept here any more.
      setAgreed(null);
      if (credit) {
        setPaying({ id: order.id, token: order.token });
        return;
      }
      const page = await forgetAfter(checkout, {
        id: order.id,
        ...(order.token ? { token: order.token } : {}),
        returnUrl,
      });
      window.location.assign(page.url);
    } catch (e) {
      const age = ageRefusal(e);
      if (asksBirthDate(age) && memberships.useGiveBirthDate) {
        setNeeds({ id: passTypeId, asked: age });
        return;
      }
      if (age) {
        setProblem({ id: passTypeId, words: age.message });
        return;
      }
      const other = whoRefusal(e);
      if (other) {
        if (asksWho(other) && memberships.useSendProof) setOpening(other);
        else setProblem({ id: passTypeId, words: other.message });
        return;
      }
      const without = needsRefusalWords(e);
      if (without) {
        setProblem({ id: passTypeId, words: without });
        return;
      }
      const sign = signingRefusal(e);
      if (sign && signing) {
        setSigns({ id: passTypeId, asked: sign });
        return;
      }
      const refusal = agreementRefusal(e);
      if (refusal) setAgreed(null);
      const details = (e as { details?: { rule?: unknown; reason?: unknown } }).details;
      setProblem({
        id: passTypeId,
        words:
          takenWords(e) ??
          purchaseErrorWords(e) ??
          (refusal ? refusal.message : refusalWords(details)),
      });
    } finally {
      setBusy(false);
    }
  }

  if (needs && memberships.useGiveBirthDate) {
    const { id, asked } = needs;
    return (
      <BirthDateStep
        asked={asked}
        hooks={{ useGiveBirthDate: memberships.useGiveBirthDate }}
        continueLabel="Continue to payment"
        onCancel={() => setNeeds(null)}
        onGiven={() => {
          setNeeds(null);
          void onBuy(id);
        }}
      />
    );
  }

  if (opening && memberships.useSendProof && memberships.useGivePostcode) {
    return (
      <WhoCanStep
        asked={opening}
        hooks={{
          useSendProof: memberships.useSendProof,
          useGivePostcode: memberships.useGivePostcode,
        }}
        onCancel={() => setOpening(null)}
        onSent={() => void refetch?.()}
        onGiven={() => {
          setOpening(null);
          void refetch?.();
        }}
      />
    );
  }

  if (signs && signing) {
    const { id, asked } = signs;
    return (
      <SignStep
        asked={asked}
        hooks={signing}
        onCancel={() => setSigns(null)}
        onSigned={() => {
          setSigns(null);
          void onBuy(id);
        }}
      />
    );
  }

  if (due && agreements) {
    const back = () => setDue(null);
    const passTypeId = due.id;
    return signedIn ? (
      <MemberAgreementStep
        agreements={agreements}
        documents={due.documents}
        continueLabel="Agree and buy"
        onCancel={back}
        onAgreed={(copy) => {
          setDue(null);
          if (copy) setSaid({ id: passTypeId, words: copy });
          void onBuy(passTypeId, null);
        }}
      />
    ) : (
      <GuestAgreementStep
        agreements={agreements}
        documents={due.documents}
        continueLabel="Agree and buy"
        onCancel={back}
        onAgreed={(given) => {
          setDue(null);
          setAgreed({ id: passTypeId, given });
          void onBuy(passTypeId, given);
        }}
      />
    );
  }

  return (
    <section className="grid gap-4" aria-label="Passes">
      {memberships.useFamily ? (
        <WhoForFamily
          useFamily={memberships.useFamily}
          value={childId}
          onChange={(id) => {
            setChildId(id);
            setProblem(null);
          }}
        />
      ) : null}
      {passTypes.map((type) => {
        const coded = promo?.id === type.id && answer === "applied" ? priced.data : null;
        const { offer, who } = type;
        // With the code when it is on; else the offer that applies by itself.
        const now = coded ? coded.total : offer && offer.amount < offer.usual ? offer.amount : null;
        const ask = askFor(who, type.title ?? "", data.for);
        const first = firstDay[type.id] ?? todayIn();
        const free = isFreePass(type);
        const picks = type.validDays && type.firstDayAhead ? type.firstDayAhead : 0;
        return (
          <Card key={type.id} data-intro={type.onePerPerson ? "true" : undefined}>
            <CardHeader>
              <CardTitle>{type.title}</CardTitle>
              <CardDescription>
                {[
                  free
                    ? t("gym.memberships.passes.free")
                    : now === null
                      ? formatPrice(type.price, data.currency)
                      : null,
                  type.summary ?? allowsWords({ ...type, per: "total" }),
                  lastsWords(type),
                  startsWords(type),
                  forWords(who),
                  type.ages,
                  needsLineOf(type),
                  worksWhere(type),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {now !== null ? (
                <OfferPrice
                  className="mb-2"
                  usual={formatPrice(type.price, data.currency)}
                  now={formatMinor(now, data.currency)}
                  after={coded?.deal?.title ?? offer?.title}
                />
              ) : null}
              {offer?.gift ? <p className="text-sm">Free with it: {offer.gift}</p> : null}
              {type.description ? <p>{type.description}</p> : null}
              {type.onePerPerson && !who.needs ? (
                <p className="text-sm">
                  {signedIn
                    ? oneEachWords(type)
                    : free
                      ? "One per person: sign in to get it."
                      : "One per person: sign in to buy it."}
                  {!signedIn && signInUrl ? (
                    <>
                      {" "}
                      <a href={signInUrl} className="underline">
                        Sign in
                      </a>
                    </>
                  ) : null}
                </p>
              ) : null}
              <Form
                className="grid max-w-sm gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void onBuy(type.id);
                }}
              >
                {signedIn || who.needs || free ? null : (
                  <Field need="required" missing="Add your email" className="gap-2">
                    <FieldLabel htmlFor={`pass-email-${type.id}`}>Your email</FieldLabel>
                    <Input
                      id={`pass-email-${type.id}`}
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </Field>
                )}
                {who.needs || !picks ? null : (
                  <Field className="gap-2">
                    <FieldLabel htmlFor={`pass-first-${type.id}`}>
                      {t("gym.memberships.passes.firstDayPick")}
                    </FieldLabel>
                    <Select
                      value={first}
                      onValueChange={(day) => setFirstDay((was) => ({ ...was, [type.id]: day }))}
                    >
                      <SelectTrigger id={`pass-first-${type.id}`} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {firstDays(picks, todayIn()).map((day) => (
                          <SelectItem key={day.value} value={day.value}>
                            {day.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
                {isDayPass(type) && type.validDays ? (
                  <p className="text-sm">
                    {type.starts && type.starts !== "bought"
                      ? t("gym.memberships.passes.noChangeLater")
                      : [
                          datesWords(first, type.validDays),
                          t("gym.memberships.passes.noChange", {
                            day: formatDay(addDays(first, type.validDays - 1), {
                              weekday: "short",
                              year: false,
                            }),
                          }),
                        ].join(". ")}
                  </p>
                ) : null}
                {who.needs || free ? null : (
                  <PromoCode
                    value={promo?.id === type.id ? promo.code : null}
                    answer={promo?.id === type.id ? answer : null}
                    busy={promo?.id === type.id && priced.isPending}
                    onChange={(code) => setPromo(code ? { id: type.id, code } : null)}
                  />
                )}
                {!who.needs && free ? (
                  signedIn && take && said?.id !== type.id ? (
                    <>
                      <Button type="submit" disabled={busy}>
                        {t("gym.memberships.passes.getFree")}
                      </Button>
                      <p className="text-sm">{t("gym.memberships.passes.noCard")}</p>
                    </>
                  ) : null
                ) : !who.needs ? (
                  <Button
                    type="submit"
                    disabled={busy || (promo?.id === type.id && priced.isPending)}
                  >
                    Buy
                  </Button>
                ) : ask ? (
                  <Button type="button" onClick={() => setOpening(ask)}>
                    {openWords(who.needs)}
                  </Button>
                ) : signInUrl ? (
                  <Button asChild>
                    <a href={signInUrl}>{openWords(who.needs)}</a>
                  </Button>
                ) : (
                  <p className="text-sm">{openWords(who.needs)}</p>
                )}
                {said?.id === type.id ? <p role="status">{said.words}</p> : null}
                {agreed?.id === type.id ? (
                  <p className="text-sm">
                    What you agreed to is kept for this purchase: press Buy to try again.
                  </p>
                ) : null}
                {problem?.id === type.id ? <FieldError>{problem.words}</FieldError> : null}
              </Form>
            </CardContent>
          </Card>
        );
      })}
    </section>
  );
}

/** The member, or a child linked to them. */
function WhoForFamily({
  useFamily,
  value,
  onChange,
}: Pick<MembershipsHooks, "useFamily"> & {
  value: string | null;
  onChange: (childId: string | null) => void;
}) {
  const family = useFamily();
  return <WhoFor people={family.data?.dependants ?? []} value={value} onChange={onChange} />;
}
