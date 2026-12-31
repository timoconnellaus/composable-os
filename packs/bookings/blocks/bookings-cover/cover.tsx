// Covering a coach who is away (stage 174, ADR 2346): who is away with people booked, then each
// booking with a coach who is free then and gives it. Follows the owner's drawing
// (.kim/mockups/gym/coaching/, "cover-a-coach"). A day's-work screen. The drawing covers classes
// too: a class's cover is Rostering's own. Who is free, and who may be told, are the host's.
import { formatDay } from "@composable-os/client";
import {
  type BookingsHooks,
  type CoverBooking,
  type CoverNeeded,
  coverLine,
  dayAndTime,
  todayIn,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";

export type CoverHooks = Pick<
  BookingsHooks,
  "useCoverNeeded" | "useCoverBookings" | "useCoverSave" | "useOneToOneSetup"
>;

/** What is done with one: a coach's id, asked to pick another time, or left. */
type Pick1 = string;
const ASK = "ask";
const LEAVE = "leave";

const inDays = (date: string, days: number) => {
  const at = new Date(`${date}T12:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at.toISOString().slice(0, 10);
};

/** Who is away with something to cover, a row each: on this screen, and on Today. */
export function NeededRows({
  staffMembers,
  onOpen,
}: {
  staffMembers: readonly CoverNeeded[];
  onOpen: (who: CoverNeeded) => void;
}) {
  return (
    <QueueGroup
      tone="plain"
      hasNote={false}
      label={t("gym.cover.away")}
      count={staffMembers.length}
      rows={staffMembers.map((who, i) => (
        <WorkRow
          key={who.id}
          className="self-stretch"
          divider={i > 0}
          title={who.name ?? t("gym.bookings.coach")}
          line={coverLine(who)}
          hasFact1={false}
          hasFact2={false}
          hasFact3={false}
          hasAction
          action={
            <Button
              type="button"
              variant="outline"
              className="phone:self-start max-md:h-11"
              aria-label={t("gym.cover.openNamed", { name: who.name ?? "" })}
              onClick={() => onOpen(who)}
            >
              {t("gym.cover.open")}
            </Button>
          }
        />
      ))}
    />
  );
}

export function CoverACoach({ bookings, recordId }: { bookings: CoverHooks; recordId?: string }) {
  const setup = bookings.useOneToOneSetup();
  const needed = bookings.useCoverNeeded();
  const today = todayIn(null);
  const [who, setWho] = useState<string | null>(recordId ?? null);
  const opened = needed.data?.staffMembers.find((s) => s.id === who);
  /** Typed here; until then, the days they are away with something booked. */
  const [days, setDays] = useState<{ from: string; to: string } | null>(null);
  const from = days?.from ?? opened?.from ?? today;
  const to = days?.to ?? opened?.to ?? inDays(today, 7);
  const wrong = !from || !to || to < from;
  const read = bookings.useCoverBookings(who && !wrong ? { staffMemberId: who, from, to } : null);
  const save = bookings.useCoverSave();
  const [picks, setPicks] = useState<Record<string, Pick1>>({});
  const [said, setSaid] = useState<string | null>(null);
  const [left, setLeft] = useState<Record<string, string>>({});
  const [failed, setFailed] = useState(false);

  /** Away with bookings too, beside whoever is open. */
  const others = needed.data?.staffMembers.filter((s) => s.id !== who) ?? [];

  const open = (next: string, over: { from: string; to: string } | null) => {
    setWho(next);
    setDays(over);
    setPicks({});
    setLeft({});
    setSaid(null);
    setFailed(false);
  };
  /** Until something else is picked: the first who is free, else left as it is. */
  const pickOf = (b: CoverBooking): Pick1 =>
    picks[b.id] ?? (b.asked ? LEAVE : (b.free[0]?.id ?? LEAVE));
  const items = read.data?.bookings ?? [];
  const chosen = items.filter((b) => pickOf(b) !== LEAVE);

  async function cover() {
    setFailed(false);
    setSaid(null);
    setLeft({});
    try {
      const answer = await save.mutateAsync({
        bookings: chosen.map((b) => {
          const pick = pickOf(b);
          return { appointmentId: b.id, staffMemberId: pick === ASK ? null : pick };
        }),
      });
      setSaid(answer.message);
      setLeft(Object.fromEntries(answer.left.map((l) => [l.appointmentId, l.message])));
      setPicks({});
    } catch {
      setFailed(true);
    }
    void read.refetch?.();
    void needed.refetch?.();
  }

  return (
    <div>
      <PageHeader title={t("gym.cover.title")} />
      <div className="grid max-w-3xl gap-6 px-4 py-4 sm:px-6">
        {others.length ? (
          <NeededRows
            staffMembers={others}
            onOpen={(s) => open(s.id, { from: s.from, to: s.to })}
          />
        ) : null}
        {setup.error ? (
          <FieldError>{t("gym.cover.notRead")}</FieldError>
        ) : !setup.data ? (
          <PageSkeleton inPage shape="form" />
        ) : (
          <div className="flex flex-wrap items-end gap-4">
            <Field className="w-full gap-1 sm:w-56">
              <FieldLabel>{t("gym.cover.who")}</FieldLabel>
              <Select value={who ?? ""} onValueChange={(id) => open(id, null)}>
                <SelectTrigger className="w-full max-md:h-11">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {setup.data.staffMembers.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field className="w-40 gap-1 max-sm:flex-1">
              <FieldLabel>{t("gym.cover.from")}</FieldLabel>
              <Input
                type="date"
                className="max-md:h-11"
                min={today}
                value={from}
                onChange={(e) => setDays({ from: e.target.value, to })}
              />
            </Field>
            <Field className="w-40 gap-1 max-sm:flex-1">
              <FieldLabel>{t("gym.cover.to")}</FieldLabel>
              <Input
                type="date"
                className="max-md:h-11"
                min={from}
                value={to}
                onChange={(e) => setDays({ from, to: e.target.value })}
              />
            </Field>
          </div>
        )}
        {wrong ? <FieldError>{t("gym.cover.badDays")}</FieldError> : null}
        {said ? (
          <p role="status" className="rounded-md border bg-muted px-4 py-3 text-sm">
            {said}
          </p>
        ) : null}
        {failed ? <FieldError>{t("gym.cover.notSaved")}</FieldError> : null}
        {!who ? (
          <p className="text-muted-foreground text-sm">{t("gym.cover.pickSomeone")}</p>
        ) : wrong ? null : read.error ? (
          <FieldError>{t("gym.cover.notRead")}</FieldError>
        ) : !read.data ? (
          <PageSkeleton inPage shape="list" />
        ) : items.length ? (
          <>
            <QueueGroup
              tone="plain"
              hasNote={false}
              label={t("gym.cover.needed")}
              count={items.length}
              rows={items.map((b, i) => {
                const name = b.person?.name ?? t("gym.coachDay.noName");
                const time = dayAndTime(b.startsAt, b.timeZone);
                const problem = left[b.id] ?? (b.free.length ? null : t("gym.cover.nobody"));
                return (
                  <div key={b.id} className="self-stretch">
                    <WorkRow
                      divider={i > 0}
                      title={`${time} · ${name}`}
                      line={[b.service, b.asked ? t("gym.cover.isAsked") : ""]
                        .filter(Boolean)
                        .join(" · ")}
                      hasFact1={false}
                      hasFact2={false}
                      hasFact3={false}
                      hasAction
                      action={
                        <Select
                          value={pickOf(b)}
                          disabled={save.isPending}
                          onValueChange={(pick) => setPicks((all) => ({ ...all, [b.id]: pick }))}
                        >
                          <SelectTrigger
                            className="w-56 max-md:h-11 max-md:w-full"
                            aria-label={t("gym.cover.pick", { name, time })}
                          >
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {b.free.map((f) => (
                              <SelectItem key={f.id} value={f.id}>
                                {f.name ?? t("gym.bookings.coach")}
                              </SelectItem>
                            ))}
                            <SelectItem value={ASK}>{t("gym.cover.ask")}</SelectItem>
                            <SelectItem value={LEAVE}>{t("gym.cover.leave")}</SelectItem>
                          </SelectContent>
                        </Select>
                      }
                    />
                    {problem ? (
                      <p className="px-4 pb-3 text-sm text-warning-foreground">{problem}</p>
                    ) : null}
                  </div>
                );
              })}
            />
            {read.data.more ? (
              <p className="text-muted-foreground text-sm">{t("gym.cover.more")}</p>
            ) : null}
            <div className="grid justify-items-start gap-2">
              <p className="text-muted-foreground text-sm">{t("gym.cover.saveSays")}</p>
              <Button
                type="button"
                className="max-md:h-11"
                disabled={!chosen.length || save.isPending}
                onClick={() => void cover()}
              >
                {t("gym.cover.save", { count: chosen.length })}
              </Button>
            </div>
          </>
        ) : (
          <EmptyState
            title={t("gym.cover.nothing", { name: read.data.staffMember.name ?? "" })}
            description={t("gym.cover.days", {
              from: formatDay(from, { weekday: "short", year: false }),
              to: formatDay(to, { weekday: "short", year: false }),
            })}
          />
        )}
      </div>
    </div>
  );
}
