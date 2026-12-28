// One challenge on the phone (stage 184): it reads the page, joins with one press, by card where it
// costs something (native-pay), and asks a date of birth where the challenge has ages. Joining,
// what counts, what it costs and who is on the board are the host's; this shows its answers. After
// a press the page is read again, so nobody is told they are off a board that still shows them.
import { ageRefusal, asksBirthDate, minutesHeld, type PayInApp } from "@composable-os/client";
import { type CommunityHooks, priceWords, refusalOf } from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { type ReactNode, useState } from "react";
import { type FeedPhotos, NO_PHOTOS } from "../community-native-feed/photos.tsx";
import { Button } from "../native-base/button.tsx";
import { BirthDateStep } from "../native-birth-date/birth-date-step.tsx";
import { type HeldOrder, PayStep, usePayOffer } from "../native-pay/pay-step.tsx";
import { ChallengeView } from "./challenge-view.tsx";

export interface ChallengeProps {
  community: Pick<
    CommunityHooks,
    | "useChallenges"
    | "useChallenge"
    | "useJoinChallenge"
    | "useLeaveChallenge"
    | "useLogNumber"
    | "useTakeOffNumber"
    | "useShowMe"
    | "useGiveBirthDate"
  >;
  /** Paying by card in the app. Without it one that costs something is joined at the desk. */
  pay?: PayInApp | undefined;
  /** The pictures of those on the board. */
  photos?: Pick<FeedPhotos, "hooks"> | undefined;
  /** Where a picture of the host's media library is, at a width. */
  mediaUrl?: ((id: string, width: number) => string) | undefined;
  /** Its group's chat (`chatsPart(…).group`). Without it the chat opens from Chats alone. */
  chat?: ((at: { id: string; back: string; onBack: () => void }) => ReactNode) | undefined;
}

export function ChallengePageScreen({
  community,
  pay,
  photos,
  mediaUrl,
  chat,
  id,
  back,
  onBack,
}: ChallengeProps & { id: string; back: string; onBack: () => void }) {
  const read = community.useChallenge(id);
  const join = community.useJoinChallenge();
  const leave = community.useLeaveChallenge();
  const log = community.useLogNumber();
  const takeOff = community.useTakeOffNumber();
  const show = community.useShowMe();
  const offer = usePayOffer(pay);
  const page = read.data;
  const faces = (photos?.hooks ?? NO_PHOTOS).usePhotos(
    (page?.boardOf?.rows ?? []).flatMap((row) => row.picture ?? []).slice(0, 50),
  );
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [held, setHeld] = useState<HeldOrder | null>(null);
  const [chatting, setChatting] = useState<string | null>(null);
  const [asked, setAsked] = useState<ReturnType<typeof ageRefusal>>(null);

  /** Calls the host and reads the page again; false when it said no, in words. */
  async function run(call: () => Promise<unknown>, words: string | null): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    setProblem(null);
    setSaid(null);
    let done = true;
    try {
      await call();
      setSaid(words);
    } catch (error) {
      done = false;
      setProblem(refusalOf(error).message);
    }
    await read.refetch?.();
    setBusy(false);
    return done;
  }

  const name = page?.challenge.name ?? t("community.challenges.one");
  const costs = page?.challenge.price ?? 0;
  const byCard = Boolean(pay && offer);
  const joinIt = () =>
    run(async () => {
      const answer = await join.mutateAsync({
        challengeId: id,
        price: costs,
        ...(costs > 0 ? { payNow: true } : {}),
      });
      setAsked(null);
      if (answer.result === "pending") {
        setHeld({ id: answer.orderId, minutes: minutesHeld(answer.expiresAt) });
      } else if (answer.result === "refused") {
        const ages = ageRefusal(answer);
        if (asksBirthDate(ages)) setAsked(ages);
        else throw new Error(answer.message);
      }
    }, null);

  if (chatting && chat) {
    return chat({
      id: chatting,
      back: name,
      onBack: () => {
        setChatting(null);
        void read.refetch?.();
      },
    });
  }
  if (held && pay) {
    const after = (words: string) => {
      setHeld(null);
      setSaid(words);
      void read.refetch?.();
    };
    return (
      <PayStep
        pay={pay}
        order={held}
        what={[{ title: name }]}
        back={name}
        onBack={() => {
          setHeld(null);
          void read.refetch?.();
        }}
        onPaid={() => after(t("community.challenges.paidFor"))}
        onGone={after}
        onPaying={after}
      />
    );
  }
  if (asksBirthDate(asked)) {
    return (
      <BirthDateStep
        asked={asked}
        hooks={community}
        back={name}
        onBack={() => setAsked(null)}
        submitLabel={t("community.challenges.join")}
        onGiven={async () => {
          await joinIt();
        }}
      />
    );
  }
  const open = page && page.challenge.state !== "in" && page.challenge.state !== "out";
  return (
    <ChallengeView
      back={back}
      onBack={onBack}
      page={page ?? null}
      faces={faces.data}
      {...(mediaUrl ? { mediaUrl } : {})}
      said={said}
      problem={problem ?? (read.error && !page ? refusalOf(read.error).message : null)}
      busy={busy}
      onTryAgain={read.error && !page ? () => void read.refetch?.() : undefined}
      join={
        open && page.challenge.state !== "closed" ? (
          costs > 0 && !byCard ? null : (
            <Button
              size="large"
              busy={busy}
              label={
                costs > 0
                  ? t("community.challenges.payAndJoin", {
                      price: priceWords(costs, page.challenge.currency),
                    })
                  : t("community.challenges.join")
              }
              onPress={() => void joinIt()}
            />
          )
        ) : null
      }
      atDesk={Boolean(open && page.challenge.state === "open" && costs > 0 && !byCard)}
      onShowMe={(on) => void run(() => show.mutateAsync({ onChallengeBoards: on }), null)}
      onLog={(amount, date) => run(() => log.mutateAsync({ challengeId: id, amount, date }), null)}
      onDelete={(logId) => void run(() => takeOff.mutateAsync({ logId }), null)}
      onChat={chat ? setChatting : undefined}
      onLeave={() =>
        void run(
          () => leave.mutateAsync({ challengeId: id }),
          t("community.challenges.left", { name }),
        )
      }
    />
  );
}
