// A client's updates, opened from Training: answering one a question at a time, reading one that
// was sent with the coach's reply, and the list of them. The views are written by hand from the
// agreed mock-up (update-question-view.tsx, update-sent-view.tsx; ADR 1770); this file holds what
// they show: the host's reads, what is typed until it is sent, and sending it once.
import type { PhotosHooks, PhotoUpload, ShownPhoto } from "@composable-os/client";
import {
  coachWord,
  type Given,
  type HelpLine,
  type ProgramsHooks,
  type UpdateSent,
  type UpdatesMine,
  type UpdateToSend,
  updateDay,
  updateWord,
} from "@composable-os/pack-programs/client";
import { t } from "@composable-os/pack-programs/messages";
import { useEffect, useRef, useState } from "react";
import { Text } from "../native-base/text.tsx";
import { AddPhoto, type PhotoDevice } from "../native-photos/add-photo.tsx";
import { type Typed, UpdateQuestionView } from "./update-question-view.tsx";
import { UpdateSentView, UpdatesListView, type UpdatesListViewProps } from "./update-sent-view.tsx";

/** What a client's updates use; an app built before them goes on without. */
export type UpdatesHooks = Pick<ProgramsHooks, "useUpdatesMine" | "useSendUpdate"> &
  Partial<Pick<ProgramsHooks, "useShareUpdates">>;

/** What only the app has for a photo: the phone's camera and photos, sending one, showing one. */
export interface UpdatePhotos {
  device: PhotoDevice;
  upload: PhotoUpload;
  hooks: Pick<PhotosHooks, "usePhotos">;
}

/** For a line that begins with a name, or with "your coach". */
export const capital = (words: string) => words.slice(0, 1).toUpperCase() + words.slice(1);

/** A typed number: "7,5" and "7.5" alike; null for one that is not. */
export function numberOf(text: string): number | null {
  const value = Number(text.trim().replace(",", "."));
  return text.trim() && Number.isFinite(value) && Math.abs(value) <= 100_000 ? value : null;
}

/** What is typed so far, kept by Training so that going back and forth loses nothing. */
export interface UpdateDraft {
  at: number;
  typed: Record<string, Typed>;
  photo: string | null;
}
export const EMPTY_DRAFT: UpdateDraft = { at: 0, typed: {}, photo: null };

export function AnswerUpdate({
  updates,
  due,
  help,
  photos,
  draft,
  onDraft,
  onLeave,
  onSent,
}: {
  updates: UpdatesHooks;
  due: UpdateToSend;
  help: HelpLine;
  photos?: UpdatePhotos | undefined;
  draft: UpdateDraft;
  onDraft: (change: (draft: UpdateDraft) => UpdateDraft) => void;
  onLeave: () => void;
  onSent: () => void;
}) {
  const send = updates.useSendUpdate();
  const [problem, setProblem] = useState<string | null>(null);
  const [wrong, setWrong] = useState(false);
  const going = useRef(false);
  const sendingPhoto = useRef(false);
  const lastAt = due.questions.length - 1;
  const at = Math.min(draft.at, lastAt);
  const question = due.questions[at];
  if (!question) return null;
  const typed = draft.typed[question.id] ?? {};
  const isNumber = question.kind === "number" || question.kind === "body";
  const bad = isNumber && Boolean(typed.text?.trim()) && numberOf(typed.text ?? "") === null;

  const type = (value: Typed) => {
    setWrong(false);
    setProblem(null);
    onDraft((d) => ({ ...d, typed: { ...d.typed, [question.id]: value } }));
  };
  const go = async () => {
    // Two presses of Send are one update; the host keeps the first whatever arrives.
    if (going.current) return;
    if (sendingPhoto.current) {
      setProblem(t("gym.updates.photoSending"));
      return;
    }
    going.current = true;
    setProblem(null);
    try {
      await send.mutateAsync({
        id: due.id,
        answers: due.questions.flatMap((q): Given[] => {
          const given = draft.typed[q.id];
          if (!given) return [];
          if (q.kind === "words") return given.text?.trim() ? [{ id: q.id, text: given.text }] : [];
          if (q.kind === "yesno")
            return given.yes === undefined ? [] : [{ id: q.id, yes: given.yes }];
          const number = q.kind === "rating" ? given.number : numberOf(given.text ?? "");
          return number === undefined || number === null ? [] : [{ id: q.id, number }];
        }),
        ...(draft.photo ? { photo: draft.photo } : {}),
      });
      onSent();
    } catch (error) {
      // One that closed while it was typed is said in the host's words.
      const said = (error as { code?: string; message?: string }) ?? {};
      setProblem(
        said.code === "extension_error" && said.message ? said.message : t("gym.updates.notSent"),
      );
    } finally {
      going.current = false;
    }
  };
  const next = () => {
    if (bad) setWrong(true);
    else if (at === lastAt) void go();
    else onDraft((d) => ({ ...d, at: at + 1 }));
  };
  return (
    <UpdateQuestionView
      question={question}
      n={at + 1}
      total={due.questions.length}
      coach={coachWord(due.coach)}
      typed={typed}
      error={wrong && bad ? t("gym.updates.notANumber") : undefined}
      help={help}
      busy={send.isPending}
      problem={problem}
      backTo={at === 0 ? t("gym.training.training") : t("gym.updates.before", { n: at })}
      onBack={() => (at === 0 ? onLeave() : onDraft((d) => ({ ...d, at: at - 1 })))}
      onType={type}
      onPick={(value) => {
        type(value);
        // The last one is sent by its own button, never by a press on an answer.
        if (at < lastAt) onDraft((d) => ({ ...d, at: at + 1 }));
      }}
      onNext={next}
      photo={
        photos ? (
          <AddPhoto
            use="private"
            device={photos.device}
            upload={photos.upload}
            onAdded={(photo) => onDraft((d) => ({ ...d, photo: photo.id }))}
            onRemoved={() => onDraft((d) => ({ ...d, photo: null }))}
            onSending={(sending) => {
              sendingPhoto.current = sending;
            }}
          />
        ) : (
          <Text tone="muted">{t("gym.updates.noPhoto")}</Text>
        )
      }
    />
  );
}

/** Where in their updates a member is, over Training. */
export type UpdatesAt =
  | { on: "answer"; id: string }
  | { on: "read"; id: string; from: "training" | "list" }
  | { on: "list" };

/** The screen of their updates that is open; null when what it was about is gone. */
export function UpdatesScreen({
  updates,
  mine,
  photos,
  drafts,
  onDraft,
  at,
  go,
}: {
  updates: UpdatesHooks;
  mine: UpdatesMine;
  photos?: UpdatePhotos | undefined;
  /** What is typed of each, by its id: kept by Training, so that leaving one loses nothing. */
  drafts: Readonly<Record<string, UpdateDraft>>;
  onDraft: (id: string, change: (draft: UpdateDraft) => UpdateDraft) => void;
  at: UpdatesAt;
  /** Null: back to Training. */
  go: (at: UpdatesAt | null) => void;
}) {
  if (at.on === "list")
    return updates.useShareUpdates ? (
      <SharingList useShare={updates.useShareUpdates} mine={mine} go={go} />
    ) : (
      <SentList mine={mine} go={go} share={null} said={null} />
    );
  if (at.on === "read") {
    const sent = mine.sent.find((one) => one.id === at.id);
    const leave = () => go(at.from === "list" ? { on: "list" } : null);
    if (!sent) return <Gone onLeave={leave} />;
    return photos && sent.photo ? (
      <SentWithPhoto
        photos={photos}
        photo={sent.photo}
        sent={sent}
        at={at}
        mine={mine}
        onBack={leave}
      />
    ) : (
      <Sent sent={sent} at={at} mine={mine} photo={undefined} onBack={leave} />
    );
  }
  const due = mine.toSend.find((one) => one.id === at.id);
  if (!due) return <Gone onLeave={() => go(null)} />;
  return (
    <AnswerUpdate
      updates={updates}
      due={due}
      help={mine.help}
      photos={photos}
      draft={drafts[due.id] ?? EMPTY_DRAFT}
      onDraft={(change) => onDraft(due.id, change)}
      onLeave={() => go(null)}
      onSent={() => go(null)}
    />
  );
}

/** One that closed, or was sent from another phone: back where they came from. */
function Gone({ onLeave }: { onLeave: () => void }) {
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, as it is found gone.
  useEffect(onLeave, []);
  return null;
}

interface SentProps {
  sent: UpdateSent;
  at: { from: "training" | "list" };
  mine: UpdatesMine;
  onBack: () => void;
}

function Sent({
  sent,
  at,
  mine,
  photo,
  onPhotoLapsed,
  onBack,
}: SentProps & { photo: ShownPhoto | undefined; onPhotoLapsed?: () => void }) {
  return (
    <UpdateSentView
      title={updateWord(sent.every)}
      line={sentLine(sent, mine.today)}
      update={sent}
      photo={photo}
      onPhotoLapsed={onPhotoLapsed}
      backTo={at.from === "list" ? t("gym.updates.yours") : t("gym.training.training")}
      onBack={onBack}
    />
  );
}

function SentWithPhoto({
  photos,
  photo,
  ...sent
}: SentProps & { photos: UpdatePhotos; photo: string }) {
  const shown = photos.hooks.usePhotos([photo]);
  return (
    <Sent {...sent} photo={shown.data?.get(photo)} onPhotoLapsed={() => void shown.refetch?.()} />
  );
}

/** "Today", "Sun 3 Jan · Sent late". */
function sentLine(sent: UpdateSent, today: string): string {
  const day = updateDay(sent.day, today);
  return [capital(day), sent.late ? t("gym.updates.sentLate") : null].filter(Boolean).join(" · ");
}

function SentList({
  mine,
  go,
  share,
  said,
}: {
  mine: UpdatesMine;
  go: (at: UpdatesAt | null) => void;
} & Pick<UpdatesListViewProps, "share" | "said">) {
  return (
    <UpdatesListView
      rows={mine.sent.map((sent) => ({
        id: sent.id,
        title: updateWord(sent.every),
        detail: sentLine(sent, mine.today),
        status: sent.reply
          ? capital(t("gym.updates.replied", { coach: coachWord(sent.coach) }))
          : "",
        onPress: () => go({ on: "read", id: sent.id, from: "list" }),
      }))}
      share={share}
      said={said}
      onBack={() => go(null)}
    />
  );
}

/** The list, with their yes to a new coach reading what they sent before. */
function SharingList({
  useShare,
  mine,
  go,
}: {
  useShare: NonNullable<UpdatesHooks["useShareUpdates"]>;
  mine: UpdatesMine;
  go: (at: UpdatesAt | null) => void;
}) {
  const share = useShare();
  const [shared, setShared] = useState<string | null>(null);
  const { earlier } = mine;
  const coach = coachWord(earlier?.coach ?? null);
  return (
    <SentList
      mine={mine}
      go={go}
      share={
        earlier && !shared
          ? {
              title: t("gym.updates.share", { coach }),
              line: capital(t("gym.updates.shareLine", { coach, count: earlier.count })),
              busy: share.isPending,
              onShare: () =>
                void share
                  .mutateAsync({ coachId: earlier.coachId })
                  .then(() => setShared(coach))
                  .catch(() => undefined),
            }
          : null
      }
      said={
        shared
          ? { message: capital(t("gym.updates.shared", { coach: shared })), failed: false }
          : share.error
            ? { message: t("gym.updates.notShared"), failed: true }
            : null
      }
    />
  );
}
