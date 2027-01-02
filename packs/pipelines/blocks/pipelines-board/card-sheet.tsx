// A card opened from its board (stage 103 step 4): how to reach the person, its step and who
// looks after it, a note, what is lined up for it, and its history. Text opens the shared
// conversation (blocks/web-conversation): the one place a text is written.
import { formatDayTime, type ScreenLinks, type TextsHooks } from "@composable-os/client";
import {
  briefWords,
  type CardDetail,
  capital,
  daysWords,
  type FollowUp,
  followUpWords,
  nextWords,
  type PipelinesHooks,
  type PipelinesWords,
  paidWords,
  type RecordBrief,
  type StaffUser,
} from "@composable-os/pack-pipelines/client";
import { ArrowLeftIcon } from "lucide-react";
import { useState } from "react";
import { OffersByText } from "../pipelines-offers/offers.tsx";
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { DetailItem, DetailList } from "../ui-record/record.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { TimelineEntry } from "../ui-timeline/timeline.tsx";
import { PersonTexts } from "../web-conversation/person-texts.tsx";

type Hooks = Pick<
  PipelinesHooks,
  | "useCard"
  | "useMoveCard"
  | "useUpdateCard"
  | "useLogContact"
  | "useFollowUps"
  | "useSkipFollowUp"
  | "useStopFollowUps"
  | "useSendFollowUp"
  | "useOffers"
  | "useRecordOffers"
  | "useRecordBriefs"
>;

type Contact = "call" | "email" | "message";

const firstOf = (name: string) => name.trim().split(/\s+/)[0] || name;

/** One way to reach the person, with what staff do with it. */
function Reach({
  label,
  value,
  children,
}: {
  label: string;
  value: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="w-20 shrink-0 text-muted-foreground">{label}</span>
      <span className="min-w-0 flex-1 break-words">{value}</span>
      {children}
    </div>
  );
}

/** The record that put the card here, or the job it is for, with the way to open it. */
function AboutRecord({ brief, links }: { brief: RecordBrief; links?: ScreenLinks | undefined }) {
  const on = brief.about ?? brief;
  const lines = [briefWords(brief), nextWords(on) || paidWords(brief)].filter(Boolean);
  return (
    <section
      className="grid gap-1.5 rounded-md border p-3 text-sm"
      data-cos="part:pipelines.card.record"
    >
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-muted-foreground">
          {[brief.about?.as ?? on.label, on.number].filter(Boolean).join(" ")}
        </span>
        {on.state && <Badge variant="outline">{on.state.label}</Badge>}
      </div>
      {on.title && <span className="font-medium break-words">{on.title}</span>}
      {lines.map((line) => (
        <span key={line} className="text-muted-foreground">
          {line}
        </span>
      ))}
      {links && (
        <div>
          <Button asChild size="sm" variant="outline">
            <a href={links.record(on.object, on.id)}>Open {on.label.toLowerCase()}</a>
          </Button>
        </div>
      )}
    </section>
  );
}

/** A follow-up still to come, with what a person may do about it. */
function ComingUp({
  item,
  busy,
  onSend,
  onSkip,
}: {
  item: FollowUp;
  busy: boolean;
  onSend: () => void;
  onSkip: () => void;
}) {
  const when = item.held
    ? "Waiting to be sent"
    : `Due ${formatDayTime(item.waitUntil ?? item.dueAt, { weekday: "short", year: false })}`;
  return (
    <li className="flex items-start gap-3 text-sm" data-cos="part:pipelines.card.comingUp">
      <div className="grid min-w-0 flex-1 gap-0.5">
        <span>{followUpWords(item)}</span>
        <span className="text-xs text-muted-foreground">
          {item.kind === "text" ? "Text" : "Task"} · {when}
        </span>
      </div>
      {item.held && item.kind === "text" && (
        <Button size="sm" disabled={busy} onClick={onSend}>
          Send
        </Button>
      )}
      <Button size="sm" variant="outline" disabled={busy} onClick={onSkip}>
        Skip
      </Button>
    </li>
  );
}

export function CardSheet({
  words,
  pipelines,
  texts,
  links,
  cardId,
  staff,
  onClose,
  onChanged,
  onMoved,
}: {
  words: PipelinesWords;
  pipelines: Hooks;
  texts: TextsHooks;
  links?: ScreenLinks | undefined;
  cardId: string;
  staff: StaffUser[];
  onClose: () => void;
  /** Something on the card changed: the board reads again. */
  onChanged: () => void;
  /** The card moved: the board says so, with the step it came from to undo it. */
  onMoved: (words: string, undo: { cardId: string; stepId: string } | null) => void;
}) {
  const detail = pipelines.useCard(cardId);
  const group = detail.data?.card.group;
  const coming = pipelines.useFollowUps({ tab: "coming", group: group ?? "", limit: 20 }, !!group);
  const move = pipelines.useMoveCard();
  const update = pipelines.useUpdateCard();
  const log = pipelines.useLogContact();
  const skip = pipelines.useSkipFollowUp();
  const stop = pipelines.useStopFollowUps();
  const send = pipelines.useSendFollowUp();
  const about = detail.data?.card.about;
  const briefs = pipelines.useRecordBriefs(about ? [about] : []);
  const [note, setNote] = useState("");
  const [texting, setTexting] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const busy =
    move.isPending ||
    update.isPending ||
    log.isPending ||
    skip.isPending ||
    stop.isPending ||
    send.isPending;

  const data: CardDetail | undefined = detail.data;
  const name = data?.card.person.name ?? "";
  const first = data?.card.person.firstName || firstOf(name);

  async function run(what: () => Promise<unknown>, failed: string) {
    setRefused(null);
    try {
      await what();
      await Promise.all([detail.refetch?.(), coming.refetch?.()]);
      onChanged();
    } catch {
      setRefused(failed);
    }
  }

  async function moveTo(stepId: string) {
    if (!data || data.card.stepId === stepId) return;
    setRefused(null);
    try {
      const done = await move.mutateAsync({ cardId, stepId });
      onChanged();
      onMoved(`${name} moved to ${done.step}`, done.from ? { cardId, stepId: done.from } : null);
    } catch {
      setRefused(`${first} could not be moved. Try again soon.`);
    }
  }

  const logged = (kind: Contact) =>
    run(() => log.mutateAsync({ cardId, kind }), "That could not be saved. Try again soon.");

  if (texting && data) {
    return (
      <ItemSheet
        open
        onOpenChange={(next) => !next && onClose()}
        title={`Texts with ${name}`}
        className="sm:max-w-120"
      >
        <PersonTexts
          className="min-h-0 flex-1"
          texts={texts}
          personId={data.card.person.id}
          detail={`${data.pipeline}: ${data.steps.find((s) => s.id === data.card.stepId)?.name ?? ""}`}
          leading={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Back to the card"
              onClick={() => {
                setTexting(false);
                void detail.refetch?.();
                void coming.refetch?.();
                onChanged();
              }}
            >
              <ArrowLeftIcon />
            </Button>
          }
        />
      </ItemSheet>
    );
  }

  const steps = data?.steps.filter((s) => s.type === "open") ?? [];
  const ends = data?.steps.filter((s) => s.type !== "open") ?? [];
  const at = steps.findIndex((s) => s.id === data?.card.stepId);
  const next = at >= 0 ? (steps[at + 1] ?? ends.find((s) => s.type === "won")) : undefined;
  const list = coming.data?.items ?? [];
  const person = data?.card.person;
  // A quote, an invoice, or a record that is about another: any other kind is said by the card's
  // own history.
  const brief = about
    ? briefs.data?.items.find(
        (b) => b.id === about.id && (b.total !== null || b.about !== null || b.number !== null),
      )
    : null;

  return (
    <ItemSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={name || "Card"}
      description={
        data
          ? capital(
              [
                data.card.source,
                `added ${formatDayTime(data.card.createdAt, { weekday: "short", year: false })}`,
              ]
                .filter(Boolean)
                .join(" · "),
            )
          : undefined
      }
      className="sm:max-w-120"
      footer={
        data && (
          <>
            {next && data.card.status === "open" && (
              <Button disabled={busy} onClick={() => void moveTo(next.id)}>
                Move to {next.name}
              </Button>
            )}
            {links && person && (
              <Button asChild variant="outline">
                <a href={links.record("person", person.id)}>Open {first}'s page</a>
              </Button>
            )}
          </>
        )
      }
    >
      {detail.isPending && <PageSkeleton inPage shape="form" label="the card" />}
      {!detail.isPending && !data && (
        <FieldError>This card could not be loaded. Try again soon.</FieldError>
      )}
      {data && person && (
        <>
          {data.card.quietDays !== null && (
            <p
              className="flex items-center gap-2 text-[0.8125rem]"
              data-cos="part:pipelines.card.quiet"
            >
              <Badge variant="outline">Quiet {daysWords(data.card.quietDays)}</Badge>
              <span>No contact by staff and no reply in that time.</span>
            </p>
          )}
          <div className="grid grid-cols-1 gap-2">
            {person.mobile && (
              <Reach label="Mobile" value={person.mobile}>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void logged("call")}
                >
                  Log a call
                </Button>
                <Button size="sm" variant="outline" onClick={() => setTexting(true)}>
                  Text
                </Button>
              </Reach>
            )}
            {person.email && (
              <Reach label="Email" value={person.email}>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void logged("email")}
                >
                  Log an email
                </Button>
              </Reach>
            )}
            {person.instagram && (
              <Reach label="Instagram" value={person.instagram}>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => void logged("message")}
                >
                  Log a message
                </Button>
              </Reach>
            )}
            <OffersByText
              words={words}
              pipelines={pipelines}
              personId={person.id}
              firstName={first}
              disabled={busy}
              onRecorded={async () => {
                await Promise.all([detail.refetch?.(), coming.refetch?.()]);
                onChanged();
              }}
            />
          </div>
          {brief && <AboutRecord brief={brief} links={links} />}
          <div className="grid gap-3 sm:grid-cols-2">
            <Field>
              <FieldLabel>Step</FieldLabel>
              <Select
                value={data.card.stepId ?? ""}
                onValueChange={(stepId) => void moveTo(stepId)}
                disabled={busy}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {steps.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                  <SelectSeparator />
                  {ends.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel>Looked after by</FieldLabel>
              <Select
                none="Nobody"
                value={data.card.ownerId ?? ""}
                disabled={busy}
                onValueChange={(ownerId) =>
                  void run(
                    () => update.mutateAsync({ cardId, ownerId: ownerId || null }),
                    "That could not be saved. Try again soon.",
                  )
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {staff.map((u) => (
                    <SelectItem key={u.id} value={u.id}>
                      {u.name || "No name"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          {data.card.note && (
            <DetailList>
              <DetailItem label="Last note" value={data.card.note} />
            </DetailList>
          )}
          <Field need="optional">
            <FieldLabel>Note</FieldLabel>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          {note.trim() && (
            <div>
              <Button
                size="sm"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await update.mutateAsync({ cardId, note: note.trim() });
                    setNote("");
                  }, "The note could not be saved. Try again soon.")
                }
              >
                Add note
              </Button>
            </div>
          )}
          {refused && <FieldError>{refused}</FieldError>}
          {coming.data && (
            <section className="grid gap-2">
              <div className="flex items-center gap-2">
                <h2 className="flex-1 text-sm font-medium">Coming up</h2>
                {list.length > 0 && group && (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={busy}
                    onClick={() =>
                      void run(
                        () => stop.mutateAsync({ group }),
                        "The follow-ups could not be stopped. Try again soon.",
                      )
                    }
                  >
                    Stop follow-ups
                  </Button>
                )}
              </div>
              {data.card.replied && (
                <p className="text-sm text-muted-foreground">
                  {first} replied, so the rest of this step's follow-ups stopped.
                </p>
              )}
              {!list.length && !data.card.replied && (
                <p className="text-sm text-muted-foreground">Nothing coming up</p>
              )}
              <ul className="grid gap-3">
                {list.map((item) => (
                  <ComingUp
                    key={item.id}
                    item={item}
                    busy={busy}
                    onSkip={() =>
                      void run(
                        () => skip.mutateAsync({ id: item.id }),
                        "That could not be skipped. Try again soon.",
                      )
                    }
                    onSend={() =>
                      void run(async () => {
                        const done = await send.mutateAsync({ id: item.id });
                        if (done.status === "not_sent") setRefused(done.why ?? "It was not sent.");
                      }, "The text could not be sent. Try again soon.")
                    }
                  />
                ))}
              </ul>
            </section>
          )}
          <section className="grid gap-2">
            <h2 className="text-sm font-medium">History</h2>
            <div>
              {data.history.map((line) => (
                <TimelineEntry
                  key={line.id}
                  what={line.words}
                  meta={[line.by, formatDayTime(line.at, { weekday: "short", year: false })]
                    .filter(Boolean)
                    .join(" · ")}
                  hasBody={false}
                />
              ))}
              {!data.history.length && (
                <p className="text-sm text-muted-foreground">Nothing yet.</p>
              )}
            </div>
          </section>
        </>
      )}
    </ItemSheet>
  );
}
