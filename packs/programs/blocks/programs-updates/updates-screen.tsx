// Weekly updates for a coach (stage 176): their clients' answers, new ones first and oldest first,
// each with the time before beside it, the week's sessions and a reply box; who has missed several,
// with a message ready to send; who is still to send; and what each client is asked. On Today it is
// a short list, there only when something waits. The host gives a coach only what was sent to them,
// and tells an assistant none of it; this draws what it is given.
import { formatDay, type ScreenLinks } from "@composable-os/client";
import {
  type Answer,
  type AnsweredUpdate,
  dueWords,
  type FreshUpdate,
  type MissedUpdates,
  type ProgramsHooks,
  saidWords,
  updateDay,
  updateWord,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { TodaySection } from "../ui-today/today.tsx";
import { SetUpScreen } from "./update-set-up.tsx";
import {
  type AnswerRow,
  EarlierUpdates,
  MissedView,
  type Said,
  UpdateReadView,
  type UpdateRow,
  UpdateRows,
  UpdatesListView,
} from "./updates-view.tsx";

export type CoachUpdatesHooks = Pick<
  ProgramsHooks,
  | "useCoachUpdates"
  | "useMissedUpdates"
  | "useClientUpdates"
  | "useUpdatePhoto"
  | "useReplyToUpdate"
  | "useExcuseUpdates"
  | "useMessageAboutUpdates"
  | "useUpdateSetUps"
  | "useSaveUpdateSetUp"
  | "useUpdatePlans"
  | "useSaveUpdatePlan"
>;

const nameOf = (name: string | null) => name ?? t("gym.updates.someone");
export const wordsOf = (error: unknown): string =>
  (error as { message?: string } | null)?.message || t("gym.updates.failed");
const capital = (words: string) => words.slice(0, 1).toUpperCase() + words.slice(1);

/** "Missed 2 in a row". */
const missedWords = (count: number) =>
  count === 1 ? t("gym.updates.missedOne") : t("gym.updates.missed", { count });

/** The most Today lists of those who missed; the rest are on the page. */
const ON_TODAY = 3;

/** Who missed several in a row and has not been written to, and how many wait for a reply. */
export function UpdatesToday({
  programs,
  links,
}: {
  programs: Pick<CoachUpdatesHooks, "useMissedUpdates">;
  links?: ScreenLinks;
}) {
  const read = programs.useMissedUpdates();
  if (read.isPending) return null;
  if (read.error || !read.data) return <FieldError>{wordsOf(read.error)}</FieldError>;
  const missed = read.data.missed.filter((one) => one.messagedOn === null);
  const { unanswered } = read.data;
  const go = (record?: string) => () => links?.go(links.screen("updates", record));
  const rows: UpdateRow[] = [
    ...missed.slice(0, ON_TODAY).map((one) => ({
      id: one.id,
      title: nameOf(one.person),
      line: missedWords(one.count),
      onPress: go(one.id),
    })),
    ...(unanswered
      ? [
          {
            id: "new",
            title:
              unanswered === 1
                ? t("gym.updates.newOnTodayOne")
                : t("gym.updates.newOnToday", { count: unanswered }),
            line: t("gym.updates.newOnTodayLine"),
            onPress: go(),
          },
        ]
      : []),
  ];
  if (!rows.length) return null;
  return (
    <TodaySection
      title={t("gym.updates.title")}
      countLabel={String(missed.length + unanswered)}
      hasAction={missed.length > ON_TODAY && links !== undefined}
      action={
        <Button variant="ghost" size="touch" onClick={go()}>
          {t("gym.updates.seeAll")}
        </Button>
      }
      content={<UpdateRows rows={rows} />}
    />
  );
}

export function UpdatesScreen({
  programs,
  recordId,
}: {
  programs: CoachUpdatesHooks;
  /** The one the address opens: an update a client sent, or the newest of those they missed. */
  recordId?: string;
}) {
  const read = programs.useCoachUpdates();
  const excuse = programs.useExcuseUpdates();
  const [open, setOpen] = useState<string | null>(recordId ?? null);
  const [settingUp, setSettingUp] = useState(false);
  const [said, setSaid] = useState<Said | null>(null);
  const [refused, setRefused] = useState<string | null>(null);

  const reread = () => void read.refetch?.();
  const show = (id: string | null, then: Said | null = null) => {
    setRefused(null);
    setSaid(then);
    setOpen(id);
  };
  const excuseThese = async (ids: string[], undo: boolean, words: string) => {
    setRefused(null);
    setSaid(null);
    try {
      await excuse.mutateAsync({ ids, undo });
      if (!undo) setSaid({ message: words, onUndo: () => void excuseThese(ids, true, words) });
    } catch (error) {
      setRefused(wordsOf(error));
    }
    reread();
  };

  if (settingUp)
    return (
      <SetUpScreen
        programs={programs}
        clients={read.data?.clients ?? []}
        onBack={() => {
          setSettingUp(false);
          reread();
        }}
        onSaved={reread}
      />
    );

  const data = read.data;
  const today = data?.today ?? "";
  if (data && open) {
    const sent = [...data.fresh, ...data.answered].find((one) => one.id === open);
    if (sent)
      return (
        <ReadUpdate
          key={sent.id}
          programs={programs}
          update={sent}
          today={today}
          onBack={() => show(null)}
          onSent={() => {
            show(null, { message: t("gym.updates.replySent", { name: nameOf(sent.person) }) });
            reread();
          }}
        />
      );
    const missed = data.missed.find((one) => one.id === open);
    if (missed)
      return (
        <Missed
          key={missed.id}
          programs={programs}
          missed={missed}
          today={today}
          busy={excuse.isPending}
          said={said}
          refused={refused}
          onExcuse={(ids) =>
            void excuseThese(
              ids,
              false,
              ids.length > 1 ? t("gym.updates.allExcused") : t("gym.updates.excused"),
            )
          }
          onBack={() => show(null)}
          onSent={() => {
            show(null, { message: t("gym.updates.messageSent", { name: nameOf(missed.person) }) });
            reread();
          }}
        />
      );
  }

  return (
    <UpdatesListView
      groups={
        data
          ? [
              {
                key: "missed",
                title: t("gym.updates.missedTitle"),
                rows: data.missed.map((one) => ({
                  id: one.id,
                  title: nameOf(one.person),
                  line: [
                    missedWords(one.count),
                    one.messagedOn
                      ? t("gym.updates.wroteTo", {
                          day: updateDay(one.messagedOn, today),
                        })
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · "),
                  onPress: () => show(one.id),
                })),
              },
              {
                key: "new",
                title: t("gym.updates.newTitle"),
                rows: data.fresh.map((one) => sentRow(one, today, () => show(one.id))),
              },
              {
                key: "waiting",
                title: t("gym.updates.waitingTitle"),
                rows: data.waiting.map((one) => ({
                  id: one.id,
                  title: nameOf(one.person),
                  line: `${updateWord(one.every)} · ${dueWords(one, today)}`,
                  action: {
                    label:
                      one.every === "week" ? t("gym.updates.excuse") : t("gym.updates.excuseOne"),
                    name: t("gym.updates.excuseNamed", {
                      name: nameOf(one.person),
                      day: updateDay(one.day, today),
                    }),
                    busy: excuse.isPending,
                    onPress: () => void excuseThese([one.id], false, t("gym.updates.excused")),
                  },
                })),
              },
              {
                key: "answered",
                title: t("gym.updates.answeredTitle"),
                rows: data.answered.map((one) => sentRow(one, today, () => show(one.id))),
              },
            ]
          : null
      }
      off={data ? !data.on && !data.fresh.length && !data.answered.length : false}
      said={said}
      refused={refused ?? (read.error ? wordsOf(read.error) : null)}
      onSetUp={() => {
        show(null);
        setSettingUp(true);
      }}
    />
  );
}

/** "Weekly update, Sunday · Sent late". */
const sentLine = (one: AnsweredUpdate, today: string) =>
  [
    `${updateWord(one.every)}, ${updateDay(one.day, today)}`,
    one.late ? t("gym.updates.sentLate") : "",
  ]
    .filter(Boolean)
    .join(" · ");
const sentRow = (one: AnsweredUpdate, today: string, onPress: () => void): UpdateRow => ({
  id: one.id,
  title: nameOf(one.person),
  line: sentLine(one, today),
  onPress,
});

/** The answers with those of the time before beside them; the photo is drawn by itself. */
const answerRows = (answers: readonly Answer[], before: readonly Answer[] = []): AnswerRow[] =>
  answers
    .filter((answer) => answer.kind !== "photo")
    .map((answer) => {
      const last = before.find((one) => one.id === answer.id);
      return {
        id: answer.id,
        words: answer.words,
        said: saidWords(answer),
        // Asked in another way before: its words say which.
        before: last ? saidWords(last) : null,
      };
    });

const STATE = {
  done: "gym.updates.session.done",
  skipped: "gym.updates.session.skipped",
  planned: "gym.updates.session.planned",
} as const;

/** A new one has the time before and the week's sessions; one answered already does not. */
const isFresh = (one: AnsweredUpdate | FreshUpdate): one is FreshUpdate => "sessions" in one;

function ReadUpdate({
  programs,
  update,
  today,
  onBack,
  onSent,
}: {
  programs: Pick<CoachUpdatesHooks, "useReplyToUpdate" | "useClientUpdates" | "useUpdatePhoto">;
  update: AnsweredUpdate | FreshUpdate;
  today: string;
  onBack: () => void;
  onSent: () => void;
}) {
  const reply = programs.useReplyToUpdate();
  const photo = programs.useUpdatePhoto(update.photo);
  const [failed, setFailed] = useState<string | null>(null);
  const [text, setText] = useState(update.reply ?? "");
  const [writing, setWriting] = useState(false);
  const [earlier, setEarlier] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const url = photo.data?.items[0]?.url ?? null;
  const fresh = isFresh(update) ? update : null;
  return (
    <UpdateReadView
      name={nameOf(update.person)}
      line={sentLine(update, today)}
      answers={answerRows(update.answers, fresh?.before)}
      beforeDay={fresh?.beforeDay ? updateDay(fresh.beforeDay, today) : null}
      photo={
        update.photo
          ? {
              url,
              failed: Boolean(photo.error) || (url !== null && url === failed),
              onFailed: () => setFailed(url),
              onReload: () => {
                setFailed(null);
                void photo.refetch?.();
              },
            }
          : null
      }
      sessions={
        fresh
          ? fresh.sessions.map((session, i) => ({
              key: `${session.date}:${i}`,
              name: session.name ?? "",
              line: [
                formatDay(session.date, { weekday: "short", year: false }),
                t(STATE[session.state as keyof typeof STATE] ?? STATE.planned),
              ]
                .filter(Boolean)
                .join(" · "),
            }))
          : null
      }
      reply={update.reply}
      writing={writing}
      onWrite={() => setWriting(true)}
      text={text}
      onText={setText}
      busy={reply.isPending}
      refused={refused}
      onSend={() => {
        setRefused(null);
        void reply
          .mutateAsync({ id: update.id, reply: text })
          .then(onSent)
          .catch((error: unknown) => setRefused(wordsOf(error)));
      }}
      earlier={
        earlier ? (
          <Earlier programs={programs} update={update} today={today} />
        ) : (
          <EarlierUpdates updates={null} loading={false} onShow={() => setEarlier(true)} />
        )
      }
      onBack={onBack}
    />
  );
}

function Earlier({
  programs,
  update,
  today,
}: {
  programs: Pick<CoachUpdatesHooks, "useClientUpdates">;
  update: AnsweredUpdate;
  today: string;
}) {
  const read = programs.useClientUpdates({ personId: update.personId });
  if (read.error) return <FieldError>{wordsOf(read.error)}</FieldError>;
  return (
    <EarlierUpdates
      loading={read.isPending}
      updates={
        read.data?.sent
          .filter((one) => one.dueAt < update.dueAt)
          .map((one) => ({
            id: one.id,
            title: capital(updateDay(one.day, today)),
            answers: answerRows(one.answers),
            reply: one.reply,
          })) ?? null
      }
      onShow={() => undefined}
    />
  );
}

function Missed({
  programs,
  missed,
  today,
  busy,
  said,
  refused,
  onExcuse,
  onBack,
  onSent,
}: {
  programs: Pick<CoachUpdatesHooks, "useMessageAboutUpdates">;
  missed: MissedUpdates;
  today: string;
  busy: boolean;
  said: Said | null;
  refused: string | null;
  onExcuse: (ids: string[]) => void;
  onBack: () => void;
  onSent: () => void;
}) {
  const send = programs.useMessageAboutUpdates();
  const [text, setText] = useState(missed.words);
  const [failed, setFailed] = useState<string | null>(null);
  const name = nameOf(missed.person);
  return (
    <MissedView
      name={name}
      line={missedWords(missed.count)}
      days={missed.days.map((one) => ({
        id: one.id,
        title: updateWord(missed.every),
        line: capital(updateDay(one.day, today)),
        action: {
          label: t("gym.updates.excuseOne"),
          name: t("gym.updates.excuseNamed", { name, day: updateDay(one.day, today) }),
          busy: busy || send.isPending,
          onPress: () => onExcuse([one.id]),
        },
      }))}
      text={text}
      onText={setText}
      busy={busy || send.isPending}
      said={said}
      refused={failed ?? refused}
      onSend={() => {
        setFailed(null);
        void send
          .mutateAsync({ id: missed.id, words: text })
          .then(onSent)
          .catch((error: unknown) => setFailed(wordsOf(error)));
      }}
      onExcuseAll={() => onExcuse(missed.days.map((one) => one.id))}
      onBack={onBack}
    />
  );
}
