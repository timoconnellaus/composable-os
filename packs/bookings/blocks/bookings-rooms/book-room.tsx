// Booking a room on the website: who for, how many, how long and when on one page, then what pays
// and until when it can be changed. The same run as the phone's (useRoomBooking), so both say and
// ask the same; what is free, covered and charged is the host's. Nothing is paid here: someone who
// must pay does so at the business, where it allows that.
import { type SigningHooks, signingHooksOf } from "@composable-os/client";
import type {
  BookableRoom,
  BookingsHooks,
  RoomBooked,
  RoomBooking,
} from "@composable-os/pack-bookings/client";
import {
  extrasLine,
  oneToOneNeeds,
  peopleLabel,
  pricesDiffer,
  roomCostLine,
  roomLine,
  roomSpan,
  roomsLeft,
  roomTerms,
  shortPrice,
  useRoomBooking,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { MinusIcon, PlusIcon } from "lucide-react";
import { useId, useState } from "react";
import {
  CouldNotLoad,
  Facts,
  Loading,
  Page,
  Rows,
  Tiles,
} from "../bookings-one-to-one-parts/parts.tsx";
import { WhatToBring } from "../bookings-one-to-one-parts/what-to-bring.tsx";
import type { OneToOneAgreements } from "../bookings-one-to-ones/book-one-to-one.tsx";
import { AdultStep } from "../bookings-parts/adult-step.tsx";
import { Button } from "../ui-button/button.tsx";
import { FieldError, FieldTitle } from "../ui-field/field.tsx";
import { MemberAgreementStep } from "../web-agree/agreement-step.tsx";
import { BirthDateStep } from "../web-birth-date/birth-date-step.tsx";
import { SignStep } from "../web-family/sign-step.tsx";
import { RoomTimes } from "./room-times.tsx";

export type BookRoomHooks = Pick<
  BookingsHooks,
  | "useFamily"
  | "useRoomTimes"
  | "useRoomCheck"
  | "useBookRoom"
  | "useGiveBirthDate"
  | "useWhatToBring"
  | "useChangeGear"
> &
  Partial<SigningHooks>;

export function BookRoom({
  bookings,
  agreements,
  room,
  mediaUrl,
  onBack,
  onBooked,
}: {
  bookings: BookRoomHooks;
  /** For what must be agreed to first. Without it, the refusal is only named. */
  agreements?: OneToOneAgreements | undefined;
  room: BookableRoom;
  mediaUrl?: ((id: string, width: number) => string) | undefined;
  onBack: () => void;
  onBooked: (made: RoomBooked, forName: string | null) => void;
}) {
  const run = useRoomBooking({ useState }, bookings, room, onBooked);
  if (run.due) {
    return agreements ? (
      <MemberAgreementStep
        agreements={agreements}
        documents={run.due}
        continueLabel={t("gym.oneToOne.andBook")}
        onCancel={run.notNow}
        onAgreed={() => void run.confirm()}
      />
    ) : (
      <Page
        back={t("gym.room.checkAndBook")}
        onBack={run.notNow}
        title={room.name}
        problem={t("gym.oneToOne.agreeFirst", { titles: run.due.map((d) => d.title).join(", ") })}
      />
    );
  }
  if (run.birth) {
    return (
      <Page key="birth" back={t("gym.room.checkAndBook")} onBack={run.notNow} title={room.name}>
        <BirthDateStep
          asked={run.birth}
          hooks={bookings}
          continueLabel={t("gym.oneToOne.book")}
          onGiven={() => void run.confirm()}
          onCancel={run.notNow}
        />
      </Page>
    );
  }
  if (run.adult) {
    return (
      <Page key="adult" back={t("gym.room.checkAndBook")} onBack={run.notNow} title={room.name}>
        <AdultStep
          key={run.adult.reason}
          asked={run.adult}
          busy={run.booking}
          continueLabel={t("gym.oneToOne.book")}
          onAnswer={(answer) => void run.confirm(answer)}
          onCancel={run.notNow}
        />
      </Page>
    );
  }
  if (run.sign) {
    const signing = signingHooksOf(bookings);
    return (
      <Page
        key="sign"
        back={t("gym.room.checkAndBook")}
        onBack={run.notNow}
        title={room.name}
        problem={signing ? null : run.sign.message}
      >
        {signing ? (
          <SignStep
            asked={run.sign}
            hooks={signing}
            onSigned={() => run.confirm()}
            onCancel={run.notNow}
          />
        ) : null}
      </Page>
    );
  }
  if (run.step === "check" && run.chosen) return <CheckAndBook key="check" run={run} room={room} />;
  return <Pick key="pick" run={run} room={room} mediaUrl={mediaUrl} onBack={onBack} />;
}

function Pick({
  run,
  room,
  mediaUrl,
  onBack,
}: {
  run: RoomBooking;
  room: BookableRoom;
  mediaUrl: ((id: string, width: number) => string) | undefined;
  onBack: () => void;
}) {
  const { chosen, told } = run;
  /** What somebody needs first, and what to do without it (stage 157). */
  const needs = oneToOneNeeds(room, Boolean(run.child));
  const cost = told ? roomCostLine(told, run.people) : "";
  return (
    <Page
      back={t("gym.room.title")}
      onBack={onBack}
      title={room.name}
      line={roomLine(room)}
      problem={run.problem}
    >
      {room.photo && mediaUrl ? (
        <img
          src={mediaUrl(room.photo.media, 960)}
          alt=""
          className="aspect-3/1 w-full rounded-lg object-cover"
        />
      ) : null}
      {room.about ? <p>{room.about}</p> : null}
      {needs ? <p>{needs}</p> : null}
      {run.everyone.length > 1 ? (
        <Tiles
          label={t("gym.oneToOne.whoFor")}
          choices={run.everyone.map((p) => ({
            key: p.self ? "me" : p.personId,
            label: p.self ? t("gym.oneToOne.me") : p.name,
          }))}
          chosen={run.child?.personId ?? "me"}
          onChoose={(key) => run.who(key === "me" ? null : key)}
        />
      ) : null}
      {run.most > 1 ? <People run={run} /> : null}
      {room.lengths.length > 1 ? (
        <Tiles
          label={t("gym.oneToOne.howLong")}
          choices={room.lengths.map((l) => ({ key: l.id, label: `${l.minutes} min` }))}
          chosen={run.length?.id ?? ""}
          onChoose={run.howLong}
        />
      ) : null}
      <RoomTimes run={run} prices={pricesDiffer(run.days) && !room.included} />
      {chosen ? (
        <div className="sticky bottom-0 grid gap-2 border-t bg-background py-3" role="status">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <p className="font-medium">{roomSpan(chosen, run.times.data?.timeZone ?? null)}</p>
            <p className="text-muted-foreground text-sm">{run.refused?.message ?? cost}</p>
          </div>
          <Button
            type="button"
            size="touch"
            className="justify-self-start"
            disabled={Boolean(run.refused)}
            onClick={run.toCheck}
          >
            {t("gym.room.checkAndBook")}
          </Button>
        </div>
      ) : null}
    </Page>
  );
}

/** How many come, up to what it fits. */
function People({ run }: { run: RoomBooking }) {
  const id = useId();
  return (
    <div className="grid gap-2">
      <FieldTitle id={id}>{t("gym.room.howMany")}</FieldTitle>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset has a legend, and this one's words are its title above */}
      <div className="flex flex-wrap items-center gap-3" role="group" aria-labelledby={id}>
        <Button
          type="button"
          variant="outline"
          size="icon-touch"
          aria-label={t("gym.room.fewer")}
          disabled={run.people <= 1}
          onClick={() => run.howMany(run.people - 1)}
        >
          <MinusIcon aria-hidden />
        </Button>
        <span className="min-w-20 text-center font-medium" aria-live="polite">
          {run.child ? run.people : peopleLabel(run.people)}
        </span>
        <Button
          type="button"
          variant="outline"
          size="icon-touch"
          aria-label={t("gym.room.more")}
          disabled={run.people >= run.most}
          onClick={() => run.howMany(run.people + 1)}
        >
          <PlusIcon aria-hidden />
        </Button>
        {run.people >= run.most ? (
          <span className="text-muted-foreground text-sm">
            {t("gym.room.fits", { count: run.most })}
          </span>
        ) : null}
      </div>
    </div>
  );
}

/** What is about to be booked, what pays for it, and until when it can be changed. */
function CheckAndBook({ run, room }: { run: RoomBooking; room: BookableRoom }) {
  const { told, pay } = run;
  const page = { back: room.name, onBack: run.back, title: t("gym.room.checkAndBook") };
  if (run.check.error) {
    return (
      <Page {...page}>
        <CouldNotLoad onAgain={() => void run.check.refetch?.()} />
      </Page>
    );
  }
  if (run.refused) return <Page {...page} problem={run.refused.message} />;
  if (!told) {
    return (
      <Page {...page}>
        <Loading />
      </Page>
    );
  }
  const extras = extrasLine(told.extras, run.people, told.currency);
  return (
    <Page {...page}>
      <Facts
        facts={[
          { label: room.name, value: `${run.length?.minutes ?? 0} min` },
          { label: t("gym.oneToOne.for"), value: run.child?.name ?? "" },
          {
            label: t("gym.room.howManyCome"),
            value: run.people > 1 ? peopleLabel(run.people) : "",
          },
          { label: t("gym.oneToOne.when"), value: roomSpan(told, told.timeZone) },
        ]}
      />
      {told.usedUp ? <p>{t("gym.room.usedUp", { plan: told.usedUp })}</p> : null}
      {pay ? (
        <>
          <Rows
            label={t("gym.oneToOne.paidWith")}
            choices={[
              ...told.holders
                .filter((h) => run.ways.includes(h.id))
                .map((h) => ({
                  key: h.id,
                  label: t("gym.room.freeWith", { plan: h.title ?? t("gym.room.yourPlan") }),
                  line: [roomsLeft(h), extras].filter(Boolean).join(" · "),
                })),
              ...(run.ways.includes("there")
                ? [
                    told.alone === 0
                      ? { key: "there", label: t("gym.room.noCost") }
                      : {
                          key: "there",
                          label: t("gym.oneToOne.payThere"),
                          line: shortPrice(told.alone, told.currency),
                        },
                  ]
                : []),
            ]}
            chosen={pay}
            onChoose={run.payWith}
          />
          <p className="text-muted-foreground text-sm">{roomTerms(told)}</p>
          <WhatToBring bring={run.bring} />
          {(run.bring.missing ?? run.bring.line) ? (
            <p className="text-muted-foreground text-sm">{run.bring.missing ?? run.bring.line}</p>
          ) : null}
          {run.problem ? <FieldError>{run.problem}</FieldError> : null}
          <Button
            type="button"
            size="touch"
            className="justify-self-start"
            disabled={run.booking}
            onClick={() => void run.confirm()}
          >
            {run.bring.withPrice(t("gym.oneToOne.book"))}
          </Button>
        </>
      ) : (
        <div className="grid gap-1 rounded-md border p-4">
          <p className="font-medium">{t("gym.room.notCovered")}</p>
          <p className="text-muted-foreground text-sm">{t("gym.room.notCoveredLine")}</p>
        </div>
      )}
    </Page>
  );
}
