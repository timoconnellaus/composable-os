// A card opened from its board (stage 103 step 4, issue 1497). Its face is what somebody needs to
// answer the person: how to reach them, the step they are on, their next class, what they asked
// and their texts. Details holds the rest: who looks after them, notes, what is lined up for them
// and their history.
//
// The class and the question come from Bookings and Forms (`usesIfInstalled`, ADR 1385). Without
// the pack, or for somebody who may not read them, the card says nothing of them.
import { formatDayTime, type ScreenLinks, type TextsHooks } from "@composable-os/client";
import {
  type AskedHooks,
  briefWords,
  type CardDetail,
  capital,
  daysWords,
  type FollowUp,
  followUpWords,
  initials,
  movesToWords,
  type NextClassHooks,
  nextWords,
  type PipelinesHooks,
  type PipelinesWords,
  paidWords,
  type RecordBrief,
  type StaffUser,
  stepPlace,
} from "@composable-os/pack-pipelines/client";
import { ArrowLeftIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { OffersByText } from "../pipelines-offers/offers.tsx";
import { Avatar, AvatarFallback } from "../ui-avatar/avatar.tsx";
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
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";
import { TimelineEntry } from "../ui-timeline/timeline.tsx";
import { Asked } from "./card-asked.tsx";
import { MovesTo, NextClass } from "./card-next.tsx";
import { CardActs, type Contact, LOG_WORDS, LOGGED_WORDS, Reach } from "./card-reach.tsx";
import { CardSteps } from "./card-steps.tsx";
import { CardTexts } from "./card-texts.tsx";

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
  | "useMoves"
>;

/** What a read answers where its pack is not installed. */
const NOTHING = { data: undefined, error: null };

const firstOf = (name: string) => name.trim().split(/\s+/)[0] || name;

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
  bookings,
  forms,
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
  /** Their next class, where Bookings is installed. */
  bookings?: NextClassHooks | undefined;
  /** What they asked, where Forms is installed. */
  forms?: AskedHooks | undefined;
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
  const personId = detail.data?.card.person.id;
  const people = personId ? [personId] : [];
  const classes = bookings?.useNextClasses(people) ?? NOTHING;
  const questions = forms?.useLastAsked(people) ?? NOTHING;
  const moves = pipelines.useMoves();
  const [view, setView] = useState<"card" | "details" | "note">("card");
  const [reached, setReached] = useState<"call" | "email" | null>(null);
  const [wrote, setWrote] = useState<Contact | null>(null);
  const back = useRef<HTMLButtonElement>(null);
  const noteBox = useRef<HTMLTextAreaElement>(null);
  const details = useRef<HTMLButtonElement>(null);
  const was = useRef(view);
  // Changing between the card and its details keeps the keyboard where the person is.
  useEffect(() => {
    if (was.current === view) return;
    was.current = view;
    (view === "card" ? details : view === "note" ? noteBox : back).current?.focus();
  }, [view]);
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

  async function readAgain() {
    await Promise.all([detail.refetch?.(), coming.refetch?.()]);
    onChanged();
  }

  async function run(what: () => Promise<unknown>, failed: string) {
    setRefused(null);
    setWrote(null);
    try {
      await what();
      await readAgain();
      return true;
    } catch {
      setRefused(failed);
      return false;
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

  async function logged(kind: Contact) {
    const done = await run(
      () => log.mutateAsync({ cardId, kind }),
      "That could not be saved. Try again soon.",
    );
    if (!done) return;
    setReached(null);
    setWrote(kind);
  }

  const list = coming.data?.items ?? [];
  const person = data?.card.person;
  // A quote, an invoice, or a record that is about another: any other kind is said by the card's
  // own history.
  const brief = about
    ? briefs.data?.items.find(
        (b) => b.id === about.id && (b.total !== null || b.about !== null || b.number !== null),
      )
    : null;

  const owner = staff.find((u) => u.id === data?.card.ownerId)?.name;
  const nextClass = classes.data?.items.find((c) => c.personId === personId);
  const asked = questions.data?.items.find((q) => q.personId === personId);
  const movesTo =
    data?.card.status === "open"
      ? movesToWords(stepPlace(data.steps, data.card.stepId).next, moves.data?.items ?? [])
      : null;

  return (
    <ItemSheet
      open
      onOpenChange={(open) => !open && onClose()}
      title={name || "Card"}
      leading={
        !data ? undefined : view === "card" ? (
          <Avatar aria-hidden size="lg">
            <AvatarFallback>{initials(name)}</AvatarFallback>
          </Avatar>
        ) : (
          <Button
            ref={back}
            variant="ghost"
            size="icon-sm"
            aria-label="Back to the card"
            onClick={() => {
              setRefused(null);
              setView("card");
            }}
          >
            <ArrowLeftIcon />
          </Button>
        )
      }
      description={
        !data
          ? undefined
          : view === "card"
            ? owner
              ? `Looked after by ${owner}`
              : data.card.ownerId
                ? undefined
                : "Looked after by nobody"
            : capital(
                [
                  data.card.source,
                  `added ${formatDayTime(data.card.createdAt, { weekday: "short", year: false })}`,
                ]
                  .filter(Boolean)
                  .join(" · "),
              )
      }
      // With texts on it the card is as tall as a phone allows, so the box to write one stays at
      // the foot whether there is one text or fifty.
      className="sm:max-w-125 max-md:has-[[data-cos='part:pipelines.card.texts']]:h-[calc(100dvh-3.5rem)]"
      footer={
        view !== "card" &&
        links &&
        person && (
          <Button asChild variant="outline">
            <a href={links.record("person", person.id)}>Open {first}'s page</a>
          </Button>
        )
      }
    >
      {detail.isPending && <PageSkeleton inPage shape="form" label="the card" />}
      {!detail.isPending && !data && (
        <FieldError>This card could not be loaded. Try again soon.</FieldError>
      )}
      {data && person && view === "card" && (
        <>
          <CardActs
            person={person}
            reached={reached}
            logged={wrote}
            busy={busy}
            detailsRef={details}
            onReach={(kind) => {
              setWrote(null);
              setReached(kind);
            }}
            onLog={(kind) => void logged(kind)}
            onNote={() => setView("note")}
            onDetails={() => setView("details")}
          />
          {refused && <FieldError>{refused}</FieldError>}
          <CardSteps
            steps={data.steps}
            stepId={data.card.stepId}
            busy={busy}
            onMove={(stepId) => void moveTo(stepId)}
          />
          {brief && <AboutRecord brief={brief} links={links} />}
          {nextClass && <NextClass next={nextClass} words={words} links={links} />}
          {movesTo && <MovesTo words={movesTo} />}
          {asked && <Asked key={asked.personId} asked={asked} first={first} />}
          <CardTexts texts={texts} personId={person.id} onNew={() => void readAgain()} />
        </>
      )}
      {data && person && view !== "card" && (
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
                  {LOG_WORDS.call}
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
                  {LOG_WORDS.email}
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
                  {LOG_WORDS.message}
                </Button>
              </Reach>
            )}
            {wrote && (
              <p role="status" className="text-sm text-muted-foreground">
                {LOGGED_WORDS[wrote]}
              </p>
            )}
            <OffersByText
              words={words}
              pipelines={pipelines}
              personId={person.id}
              firstName={first}
              disabled={busy}
              onRecorded={readAgain}
            />
          </div>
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
          {data.card.note && (
            <DetailList>
              <DetailItem label="Last note" value={data.card.note} />
            </DetailList>
          )}
          <Field need="optional">
            <FieldLabel>Note</FieldLabel>
            <Textarea
              ref={noteBox}
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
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
