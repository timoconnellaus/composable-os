// Cancelling a membership on the website (stage 161, ADR 2212): their last day, every payment still
// to come and any leaving fee, before one button. The figures are the host's (`subscription.leaving`)
// and it is sent what they were shown, so what they press on is what is charged; when it has changed
// since, the screen reads it again and says so. A reason that makes it free takes a photo as proof
// and goes to staff, as does a contract only staff can end.
//
// Drawn from the mock-up .kim/mockups/gym/plan-prices/member.html, "Cancel membership". The photo,
// the box for why and the line on cooling off are not in it.
import { askErrorWords, formatDay, photoErrorWords } from "@composable-os/client";
import {
  type CancelChoice,
  type CoolingOffStatus,
  cancelInput,
  cancelPicture,
  coolingOffWords,
  figuresChanged,
  type LeavingLine,
  lastDayWords,
  type MembershipSubscription,
  type MembershipsHooks,
} from "@composable-os/pack-memberships/client";
import { t } from "@composable-os/pack-memberships/messages";
import { useId, useRef, useState } from "react";
import { Alert, AlertTitle } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { PageBack, PageBackMark } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";

export type CancelHooks = Pick<MembershipsHooks, "useLeaving" | "useCancelSubscription"> &
  Partial<Pick<MembershipsHooks, "useProofUpload">>;

const OTHER = "";

/** What is still to pay, a line each. */
export function LeavingLines({ lines }: { lines: readonly LeavingLine[] }) {
  if (!lines.length) return null;
  return (
    <dl className="divide-y divide-border rounded-xl border border-border bg-card">
      {lines.map((line) => (
        <div
          key={line.key}
          className="flex items-baseline justify-between gap-4 px-4 py-3 text-sm"
          data-line={line.key}
        >
          <dt className={line.strong ? "font-semibold" : undefined}>
            {line.label}
            {line.note ? <span className="block text-muted-foreground">{line.note}</span> : null}
          </dt>
          <dd className="text-right font-medium tabular-nums">
            {line.was ? <s className="mr-2 font-normal text-muted-foreground">{line.was}</s> : null}
            {line.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function CancelMembership({
  memberships,
  sub,
  cooling,
  onBack,
  onDone,
}: {
  memberships: CancelHooks;
  sub: MembershipSubscription;
  /** The host's answer on cooling off: said here too while it is open. */
  cooling?: CoolingOffStatus | undefined;
  onBack: () => void;
  onDone: () => void;
}) {
  const leaving = memberships.useLeaving([sub.id]);
  const cancel = memberships.useCancelSubscription();
  const [choice, setChoice] = useState<CancelChoice>({ how: "notice", freeReason: null });
  const [proof, setProof] = useState<string | null>(null);
  const [why, setWhy] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [proofMissing, setProofMissing] = useState(false);
  const [sending, setSending] = useState(false);
  const id = useId();
  const item = leaving.data?.items.find((i) => i.id === sub.id);
  const picture = item ? cancelPicture(item, sub.currency, choice) : null;
  const money = coolingOffWords(cooling);

  async function onCancel() {
    if (!picture) return;
    const input = cancelInput(sub.id, picture, { freeReason: choice.freeReason, proof, why });
    if (input.freeReason && !input.proof) {
      setProofMissing(true);
      return;
    }
    setProblem(null);
    try {
      await cancel.mutateAsync(input);
      onDone();
    } catch (e) {
      setProblem(
        figuresChanged(e)
          ? t("gym.memberships.leaving.figuresChanged")
          : askErrorWords("cancel", e),
      );
      if (figuresChanged(e)) void leaving.refetch?.();
    }
  }

  return (
    <section
      className="grid w-full max-w-lg gap-4"
      aria-labelledby={`${id}-title`}
      data-cos="part:memberships.cancel"
    >
      <PageBack
        href="#"
        onClick={(e) => {
          e.preventDefault();
          onBack();
        }}
      >
        <PageBackMark />
        {sub.planTitle}
      </PageBack>
      <div className="grid gap-1">
        <h2 id={`${id}-title`} className="font-heading text-2xl tracking-tight">
          {t("gym.memberships.cancelMembership")}
        </h2>
        {picture?.sub ? <p className="text-muted-foreground">{picture.sub}</p> : null}
      </div>
      {leaving.isPending ? (
        <PageSkeleton inPage shape="form" label={t("gym.memberships.cancelMembership")} />
      ) : !item || !picture ? (
        <FieldError>{t("gym.memberships.leaving.notLoaded")}</FieldError>
      ) : (
        <>
          {picture.reasons.length ? (
            <fieldset className="grid gap-2">
              <legend className="mb-2 text-base font-semibold">
                {t("gym.memberships.leaving.whyLeaving")}
              </legend>
              <RadioGroup
                className="gap-2"
                value={choice.freeReason ?? OTHER}
                onValueChange={(reason) => {
                  setChoice((c) => ({ ...c, freeReason: reason || null }));
                  setProofMissing(false);
                  setProblem(null);
                }}
                aria-label={t("gym.memberships.leaving.whyLeaving")}
              >
                {[...picture.reasons, OTHER].map((reason) => (
                  <FieldLabel
                    key={reason}
                    className="flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 has-data-[state=checked]:border-primary has-data-[state=checked]:bg-card dark:has-data-[state=checked]:bg-card"
                  >
                    <RadioGroupItem value={reason} />
                    <span className="min-w-0 flex-1 font-medium">
                      {reason || t("gym.memberships.leaving.somethingElse")}
                    </span>
                    <span className="text-sm">
                      {reason ? t("gym.memberships.leaving.noFee") : picture.otherwise}
                    </span>
                  </FieldLabel>
                ))}
              </RadioGroup>
            </fieldset>
          ) : null}
          {choice.freeReason && picture.reasons.includes(choice.freeReason) ? (
            memberships.useProofUpload ? (
              <Proof
                useProofUpload={memberships.useProofUpload}
                added={proof !== null}
                missing={proofMissing}
                onAdded={(file) => {
                  setProof(file);
                  setProofMissing(false);
                }}
                onSending={setSending}
              />
            ) : (
              <p className="text-sm">{t("gym.memberships.leaving.proofUs")}</p>
            )
          ) : null}
          <LeavingLines lines={picture.lines} />
          {picture.instead ? (
            <Button
              type="button"
              variant="link"
              className="h-auto min-h-11 justify-self-start p-0 whitespace-normal"
              onClick={() => {
                const { instead } = picture;
                if (instead) setChoice((c) => ({ ...c, how: instead.how }));
                setProblem(null);
              }}
            >
              {picture.instead.words}
            </Button>
          ) : null}
          {item.endsPause ? (
            <p className="text-sm">{t("gym.memberships.leaving.endsPause")}</p>
          ) : null}
          {picture.option.bookings?.length ? (
            <div className="grid gap-1 text-sm">
              <p className="font-medium">{t("gym.memberships.leaving.bookingsGo")}</p>
              <ul className="grid gap-0.5 text-muted-foreground">
                {picture.option.bookings.map((b) => (
                  <li key={`${b.startsAt}-${b.title}`}>
                    {[b.title, formatDay(b.startsAt, { weekday: "short" })]
                      .filter(Boolean)
                      .join(", ")}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {money ? <p className="text-sm">{money}</p> : null}
          <Field need="optional" className="gap-2">
            <FieldLabel htmlFor={`${id}-why`}>{t("gym.memberships.leaving.tellUs")}</FieldLabel>
            <Textarea
              id={`${id}-why`}
              rows={2}
              maxLength={500}
              value={why}
              onChange={(e) => setWhy(e.target.value)}
            />
          </Field>
          {problem ? (
            <Alert variant="warning">
              <AlertTitle className="line-clamp-none">{problem}</AlertTitle>
            </Alert>
          ) : null}
          <div className="grid gap-2">
            <p className="text-sm">
              {picture.asks
                ? t("gym.memberships.leaving.checkFirst")
                : t("gym.memberships.leaving.changeMind", {
                    day: lastDayWords(picture.option.lastDay),
                  })}
            </p>
            <Button
              variant={picture.asks ? "default" : "destructive"}
              size="touch"
              disabled={cancel.isPending || sending}
              onClick={() => void onCancel()}
            >
              {t(
                picture.asks
                  ? "gym.memberships.leaving.askToCancel"
                  : "gym.memberships.cancelMembership",
              )}
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

/** One photo or PDF that proves the reason, sent as soon as it is chosen. */
function Proof({
  useProofUpload,
  added,
  missing,
  onAdded,
  onSending,
}: Required<Pick<MembershipsHooks, "useProofUpload">> & {
  added: boolean;
  missing: boolean;
  onAdded: (id: string | null) => void;
  onSending: (sending: boolean) => void;
}) {
  const upload = useProofUpload();
  const id = useId();
  const [state, setState] = useState<"idle" | "sending">("idle");
  const [problem, setProblem] = useState<string | null>(null);
  // Only the last file chosen counts, whichever finishes first.
  const latest = useRef(0);

  async function send(file: File) {
    latest.current += 1;
    const mine = latest.current;
    setProblem(null);
    onAdded(null);
    setState("sending");
    onSending(true);
    try {
      const sent = await upload(
        { body: file, name: file.name, type: file.type, bytes: file.size },
        { use: "private" },
      );
      if (mine === latest.current) onAdded(sent.id);
    } catch (e) {
      if (mine === latest.current) setProblem(photoErrorWords(e));
    }
    if (mine !== latest.current) return;
    setState("idle");
    onSending(false);
  }

  const said = problem ?? (missing && !added ? t("gym.memberships.leaving.proofMissing") : null);
  return (
    <Field className="gap-2">
      <FieldLabel htmlFor={id}>{t("gym.memberships.leaving.proof")}</FieldLabel>
      <input
        id={id}
        type="file"
        accept="image/*,application/pdf"
        className="min-h-11 w-full text-sm file:mr-3 file:min-h-11 file:rounded-md file:border file:border-border file:bg-background file:px-4 file:font-medium"
        aria-invalid={said ? true : undefined}
        aria-describedby={`${id}-says`}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void send(file);
        }}
      />
      <span id={`${id}-says`} className="text-sm" role="status">
        {state === "sending"
          ? t("gym.memberships.leaving.proofSending")
          : added
            ? t("gym.memberships.leaving.proofAdded")
            : null}
      </span>
      {said ? <FieldError>{said}</FieldError> : null}
    </Field>
  );
}
