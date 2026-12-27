// Cancelling a membership in the phone app (stage 161, ADR 2212): the same lines as the website, from
// the pack's client: their last day, every payment still to come and any leaving fee, then one
// button. Leaving buys nothing, so it is done here and not on the website. The figures are the host's
// (`subscription.leaving`); it is sent what they were shown, and when it has changed since the screen
// reads it again and says so.
//
// A reason that makes it free takes a photo as proof. The app gives `addProof`, which draws the
// native-photos block's `AddPhoto` with the phone's camera; without it the screen sends them to the
// website, which takes one.
//
// Drawn from the mock-up .kim/mockups/gym/plan-prices/member.html, "Cancel membership". The photo,
// the box for why and the line on cooling off are not in it.
import { askErrorWords, formatDay } from "@composable-os/client";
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
import { type ReactNode, useState } from "react";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { Fact } from "../native-base/fact.tsx";
import { Field } from "../native-base/field.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { List } from "../native-base/list.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";

/** Draws the button that adds the photo; the app has the camera (`AddPhoto`, use "private"). */
export type AddProof = (props: {
  onAdded: (photo: { id: string }) => void;
  onRemoved: () => void;
  onSending: (sending: boolean) => void;
}) => ReactNode;

export type CancelHooks = Pick<MembershipsHooks, "useLeaving" | "useCancelSubscription">;

/** What is still to pay, a line each. */
export function LeavingLines({ lines }: { lines: readonly LeavingLine[] }) {
  if (!lines.length) return null;
  return (
    <List>
      {lines.map((line) => (
        <Fact
          key={line.key}
          label={line.note ? `${line.label}. ${line.note}` : line.label}
          value={line.value}
        />
      ))}
    </List>
  );
}

export function CancelMembershipScreen({
  memberships,
  sub,
  cooling,
  addProof,
  onManage,
  onBack,
  onDone,
}: {
  memberships: CancelHooks;
  sub: MembershipSubscription;
  cooling?: CoolingOffStatus | undefined;
  addProof?: AddProof | undefined;
  /** Opens the business's website account page. */
  onManage?: (() => void) | undefined;
  onBack: () => void;
  onDone: () => void;
}) {
  const leaving = memberships.useLeaving([sub.id]);
  const cancel = memberships.useCancelSubscription();
  const [choice, setChoice] = useState<CancelChoice>({ how: "notice", freeReason: null });
  const [proof, setProof] = useState<string | null>(null);
  const [why, setWhy] = useState("");
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const item = leaving.data?.items.find((i) => i.id === sub.id);
  const picture = item ? cancelPicture(item, sub.currency, choice) : null;
  const free = choice.freeReason !== null && picture?.reasons.includes(choice.freeReason);
  const words = coolingOffWords(cooling);

  async function onCancel() {
    if (!picture) return;
    const input = cancelInput(sub.id, picture, { freeReason: choice.freeReason, proof, why });
    if (input.freeReason && !input.proof) {
      setProblem(t("gym.memberships.leaving.proofMissing"));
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
    <Screen>
      <BackHeader
        back={sub.planTitle}
        onBack={onBack}
        title={t("gym.memberships.cancelMembership")}
        line={picture?.sub ?? null}
      />
      {leaving.isPending ? (
        <PageSkeleton inPage shape="record" label="your last day" />
      ) : !item || !picture ? (
        <Text tone="danger" accessibilityRole="alert">
          {t("gym.memberships.leaving.notLoaded")}
        </Text>
      ) : (
        <>
          {picture.reasons.length ? (
            <>
              <GroupHeading label={t("gym.memberships.leaving.whyLeaving")} hasCount={false} />
              <List>
                {[...picture.reasons, null].map((reason, at) => (
                  <OptionRow
                    key={reason ?? "other"}
                    divider={at > 0}
                    title={reason ?? t("gym.memberships.leaving.somethingElse")}
                    detail={reason ? t("gym.memberships.leaving.noFee") : picture.otherwise}
                    selected={choice.freeReason === reason}
                    onPress={() => {
                      setChoice((c) => ({ ...c, freeReason: reason }));
                      setProblem(null);
                    }}
                  />
                ))}
              </List>
            </>
          ) : null}
          {free ? (
            addProof ? (
              addProof({
                onAdded: (photo) => {
                  setProof(photo.id);
                  setProblem(null);
                },
                onRemoved: () => setProof(null),
                onSending: setSending,
              })
            ) : (
              <>
                <Text>
                  {t(
                    onManage
                      ? "gym.memberships.leaving.proofOnWebsite"
                      : "gym.memberships.leaving.proofUs",
                  )}
                </Text>
                {onManage ? (
                  <Button quiet label={t("gym.memberships.leaving.website")} onPress={onManage} />
                ) : null}
              </>
            )
          ) : null}
          <LeavingLines lines={picture.lines} />
          {picture.instead ? (
            <Button
              quiet
              label={picture.instead.words}
              onPress={() => {
                const { instead } = picture;
                if (instead) setChoice((c) => ({ ...c, how: instead.how }));
                setProblem(null);
              }}
            />
          ) : null}
          {item.endsPause ? <Text>{t("gym.memberships.leaving.endsPause")}</Text> : null}
          {picture.option.bookings?.length ? (
            <Text>
              {`${t("gym.memberships.leaving.bookingsGo")}: ${picture.option.bookings
                .map((b) =>
                  [b.title, formatDay(b.startsAt, { weekday: "short" })].filter(Boolean).join(", "),
                )
                .join("; ")}.`}
            </Text>
          ) : null}
          {words ? <Text>{words}</Text> : null}
          <Field
            label={t("gym.memberships.leaving.tellUs")}
            need="optional"
            maxLength={500}
            multiline
            value={why}
            onChangeText={setWhy}
          />
          {problem ? (
            <Text tone="danger" accessibilityRole="alert">
              {problem}
            </Text>
          ) : null}
          <Text tone="muted">
            {picture.asks
              ? t("gym.memberships.leaving.checkFirst")
              : t("gym.memberships.leaving.changeMind", {
                  day: lastDayWords(picture.option.lastDay),
                })}
          </Text>
          <Button
            size="large"
            destructive={!picture.asks}
            label={t(
              picture.asks
                ? "gym.memberships.leaving.askToCancel"
                : "gym.memberships.cancelMembership",
            )}
            busy={cancel.isPending}
            disabled={sending || (free === true && !addProof)}
            onPress={() => void onCancel()}
          />
        </>
      )}
    </Screen>
  );
}
