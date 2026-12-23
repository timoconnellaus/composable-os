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
  type OffersAnswer,
  offersRecord,
  type PipelinesHooks,
  type PipelinesWords,
  type RecordBrief,
  type StaffUser,
} from "@composable-os/pack-pipelines/client";
import { ArrowLeftIcon } from "lucide-react";
import { useState } from "react";
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "../ui-dialog/dialog.tsx";
import { Field, FieldError, FieldLabel } from "../ui-field/field.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { DetailItem } from "../ui-record/record.tsx";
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

/** The quote or invoice that put the card here, and the job it is for, with the way to open it. */
function AboutRecord({ brief, links }: { brief: RecordBrief; links?: ScreenLinks | undefined }) {
  const on = brief.about ?? brief;
  return (
    <section
      className="grid gap-1.5 rounded-md border p-3 text-sm"
      data-cos="part:pipelines.card.record"
    >
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 text-muted-foreground">{on.label}</span>
        {on.state && <Badge variant="outline">{on.state.label}</Badge>}
      </div>
      {on.title && <span className="font-medium break-words">{on.title}</span>}
      <span className="text-muted-foreground">{briefWords(brief)}</span>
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

/** A person's answer to offers by text, in a line: "Yes · Asked by Sam · Tue 1 Dec". */
function offersWords(offers: OffersAnswer | undefined, words: PipelinesWords): string {
  if (!offers?.answer) return "Not asked";
  return [
    offers.answer === "yes" ? "Yes" : words.no,
    offers.from,
    offers.at ? formatDayTime(offers.at, { weekday: "short", year: false }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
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
        <span>{item.words}</span>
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
  const offers = pipelines.useOffers(detail.data?.card.person.id ?? null);
  const record = pipelines.useRecordOffers();
  const about = detail.data?.card.about;
  const briefs = pipelines.useRecordBriefs(about ? [about] : []);
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const [texting, setTexting] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const busy =
    move.isPending ||
    update.isPending ||
    log.isPending ||
    skip.isPending ||
    stop.isPending ||
    send.isPending ||
    record.isPending;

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

  const answered = (value: "yes" | "no") => {
    const personId = data?.card.person.id;
    setAsking(false);
    if (!personId) return;
    void run(async () => {
      await record.mutateAsync(offersRecord(personId, value, words.offersQuestion));
      await offers.refetch?.();
    }, "The answer could not be saved. Try again soon.");
  };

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
  const answer = offers.data?.items[0];
  // A quote or an invoice: another kind of record is said by the card's own history.
  const brief = about
    ? briefs.data?.items.find((b) => b.id === about.id && b.total !== null)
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
      {detail.isPending && <p aria-busy="true">Loading…</p>}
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
            {!offers.isPending && (
              <div
                className="flex items-center gap-3 text-sm"
                data-cos="part:pipelines.offersByText"
              >
                <span className="w-20 shrink-0 text-muted-foreground">{capital(words.offers)}</span>
                <span className="grid min-w-0 flex-1 gap-0.5">
                  <span>
                    {answer?.stopped ? "Replied STOP: no texts" : offersWords(answer, words)}
                  </span>
                  {answer?.answer === "yes" && answer.wording && !answer.stopped && (
                    <span className="text-xs text-muted-foreground">Shown: “{answer.wording}”</span>
                  )}
                </span>
                {!answer?.answer && !answer?.stopped && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => setAsking(true)}
                  >
                    Record answer
                  </Button>
                )}
              </div>
            )}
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
            <dl>
              <DetailItem label="Last note" value={data.card.note} />
            </dl>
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
          {(list.length > 0 || data.card.replied) && (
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
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{capital(words.offers)}</DialogTitle>
            <DialogDescription>
              Ask {first}: “{words.offersQuestion}”
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => answered("no")}>
              {words.no}
            </Button>
            <Button onClick={() => answered("yes")}>{words.yes}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ItemSheet>
  );
}
