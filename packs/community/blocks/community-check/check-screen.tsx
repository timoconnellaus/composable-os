// To check (stage 149): what was reported in Community, for those who hold `community:check`. The
// host says what waits and who may answer; this reads it, opens one, and sends the answer. On
// Today it is a short list that shows nothing when nothing waits.
import { formatDay, type ScreenLinks } from "@composable-os/client";
import {
  type CheckItem,
  type CommunityHooks,
  firstName,
  type Kind,
  type PhotoToCheck,
  reasonLabel,
  refusalOf,
  whenSaid,
} from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { TodaySection } from "../ui-today/today.tsx";
import {
  CheckItemView,
  CheckListView,
  CheckPhotoView,
  type CheckRow,
  CheckRows,
  type Said,
} from "./check-view.tsx";

export type CheckHooks = Pick<
  CommunityHooks,
  | "useToCheck"
  | "useCheckItem"
  | "useRemoveIt"
  | "usePutBack"
  | "useRemoveAndPause"
  | "usePhotosToCheck"
  | "usePutPhotoBack"
  | "useRemovePhoto"
>;

/** The most Today lists; the rest are on the page. */
const ON_TODAY = 3;

/** An item in an address: its kind and its id. */
const keyOf = (of: { kind: Kind; id: string }) => `${of.kind}-${of.id}`;
function itemOf(key: string | null | undefined): { kind: Kind; id: string } | null {
  const [, kind, id] = /^(post|comment|message)-(.+)$/.exec(key ?? "") ?? [];
  return kind && id ? { kind: kind as Kind, id } : null;
}

/** Who added a photo, in words: null for one the team did. */
const addedName = (photo: PhotoToCheck) =>
  photo.addedBy ? (photo.addedBy.name ?? t("community.check.someone")) : null;

/** A photo in an address. */
const photoOf = (key: string | null | undefined) => /^photo-(.+)$/.exec(key ?? "")?.[1] ?? null;

export function photoRowOf(photo: PhotoToCheck): CheckRow {
  const name = addedName(photo) ?? t("community.check.yourPhoto");
  return {
    key: `photo-${photo.id}`,
    name,
    why: t("community.check.inPhoto"),
    line: [name, whenSaid(photo.askedAt)].join(" · "),
  };
}

/** Everything that waits, in one list: the newest first, as the host gives each. */
function rowsOf(items: readonly CheckItem[], photos: readonly PhotoToCheck[]): CheckRow[] {
  return [
    ...items.map((item) => ({ at: item.since ?? "", row: rowOf(item) })),
    ...photos.map((photo) => ({ at: photo.askedAt, row: photoRowOf(photo) })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .map(({ row }) => row);
}

/** Someone may look at posts and not at photos (`photos:check`): for them, none wait. */
const photosFailed = (error: unknown) =>
  error && refusalOf(error).kind !== "forbidden" ? refusalOf(error).message : null;

export function rowOf(item: CheckItem): CheckRow {
  const [first] = item.reports;
  const more = item.reports.length > 1 ? item.reports.length : 0;
  return {
    key: keyOf(item),
    name: item.author.name,
    why: first ? reasonLabel(first.reason) : t("community.check.askedAgain"),
    line: [
      item.author.name,
      item.group ?? t("community.check.everyone"),
      whenSaid(item.since),
      more ? t("community.check.reports", { count: more }) : "",
    ]
      .filter(Boolean)
      .join(" · "),
  };
}

/** What waits for a look, on Today: nothing at all when nothing does. */
export function ToCheckToday({
  community,
  links,
}: {
  community: Pick<CheckHooks, "useToCheck" | "usePhotosToCheck">;
  links?: ScreenLinks;
}) {
  const waiting = community.useToCheck();
  const photos = community.usePhotosToCheck();
  if (waiting.isPending || photos.isPending) return null;
  if (waiting.error || !waiting.data) {
    return <FieldError>{refusalOf(waiting.error).message}</FieldError>;
  }
  const failed = photosFailed(photos.error);
  const rows = rowsOf(waiting.data.items, photos.data?.items ?? []);
  if (!rows.length) return failed ? <FieldError>{failed}</FieldError> : null;
  return (
    <TodaySection
      title={t("community.check.title")}
      countLabel={`${rows.length}${waiting.data.more ? "+" : ""}`}
      hasAction={rows.length > ON_TODAY && links !== undefined}
      action={
        <Button variant="ghost" size="touch" onClick={() => links?.go(links.screen("check"))}>
          {t("community.check.all")}
        </Button>
      }
      content={
        <CheckRows
          rows={rows.slice(0, ON_TODAY)}
          onOpen={(key) => links?.go(links.screen("check", key))}
        />
      }
    />
  );
}

export function ToCheckScreen({
  community,
  links,
  recordId,
}: {
  community: CheckHooks;
  links?: ScreenLinks;
  /** The one the address opens: "post-…", "comment-…" or "photo-…". */
  recordId?: string;
}) {
  const waiting = community.useToCheck();
  const photos = community.usePhotosToCheck();
  const [open, setOpen] = useState(() => itemOf(recordId));
  const [photoId, setPhotoId] = useState(() => photoOf(recordId));
  const item = community.useCheckItem(open);
  const removeIt = community.useRemoveIt();
  const putBack = community.usePutBack();
  const pause = community.useRemoveAndPause();
  const [said, setSaid] = useState<Said | null>(null);
  const [refused, setRefused] = useState<string | null>(null);

  const openOne = (key: string) => {
    setSaid(null);
    setRefused(null);
    setOpen(itemOf(key));
    setPhotoId(photoOf(key));
  };
  async function answer(call: () => Promise<unknown>, then: Said): Promise<void> {
    setRefused(null);
    try {
      await call();
      setOpen(null);
      setSaid(then);
      void waiting.refetch?.();
    } catch (error) {
      setRefused(refusalOf(error).message);
    }
  }

  const photo = photos.data?.items.find((one) => one.id === photoId);
  if (photo) {
    return (
      <PhotoToCheckScreen
        key={photo.id}
        community={community}
        photo={photo}
        links={links}
        onBack={() => setPhotoId(null)}
        onReload={() => photos.refetch?.()}
        onDone={(message) => {
          setPhotoId(null);
          setSaid({ message });
          void photos.refetch?.();
        }}
      />
    );
  }

  if (!open || !item.data) {
    const problem = open ? item.error : waiting.error;
    const ready = waiting.data && !photos.isPending ? waiting.data : null;
    return (
      <CheckListView
        rows={!open && ready ? rowsOf(ready.items, photos.data?.items ?? []) : null}
        more={!open && waiting.data?.more === true}
        said={said}
        refused={
          refused ??
          (problem ? refusalOf(problem).message : open ? null : photosFailed(photos.error))
        }
        onOpen={openOne}
      />
    );
  }

  const { item: found, around, removedBefore, pausedUntil } = item.data;
  const of = { kind: found.kind, id: found.id };
  const { author } = found;
  const first = firstName(author.name);
  const personId = author.id;
  const back = () =>
    void answer(() => putBack.mutateAsync(of), { message: t("community.check.kept") });
  return (
    <CheckItemView
      onBack={() => setOpen(null)}
      where={found.group ?? t("community.check.everyone")}
      why={
        found.reports.length
          ? found.reports.map((report) =>
              t("community.check.reportedBy", {
                name: report.by,
                reason: reasonLabel(report.reason),
              }),
            )
          : found.askedAgainAt
            ? [
                t("community.check.askedLine", {
                  name: author.name,
                  when: whenSaid(found.askedAgainAt),
                }),
              ]
            : []
      }
      around={around.map((one) => ({
        id: one.id,
        name: one.name,
        when: whenSaid(one.at),
        words: one.words,
        reported: one.this,
      }))}
      author={
        personId
          ? {
              name: author.name,
              first,
              before: removedBefore
                ? t("community.check.removedBefore", { count: removedBefore })
                : t("community.check.neverRemoved"),
              paused: pausedUntil
                ? t("community.check.paused", {
                    day: formatDay(pausedUntil, { weekday: "short", year: false }),
                  })
                : null,
            }
          : null
      }
      onPerson={personId && links ? () => links.go(links.record("person", personId)) : undefined}
      removed={found.askedAgainAt !== null}
      busy={
        removeIt.isPending
          ? "remove"
          : putBack.isPending
            ? "back"
            : pause.isPending
              ? "pause"
              : null
      }
      refused={refused}
      onRemove={() =>
        void answer(() => removeIt.mutateAsync(of), {
          message: found.askedAgainAt
            ? t("community.check.stays")
            : personId
              ? t("community.check.removed", { name: first })
              : t("community.check.removedOwn"),
          onPutBack: back,
        })
      }
      onPutBack={back}
      onPause={() =>
        void answer(() => pause.mutateAsync(of), {
          message: t("community.check.pausedNow", { name: first }),
          onPutBack: back,
        })
      }
    />
  );
}

function PhotoToCheckScreen({
  community,
  photo,
  links,
  onBack,
  onReload,
  onDone,
}: {
  community: Pick<CheckHooks, "usePutPhotoBack" | "useRemovePhoto">;
  photo: PhotoToCheck;
  links?: ScreenLinks | undefined;
  onBack: () => void;
  /** Asks for the photos again: an address lapses in a few minutes. */
  onReload: () => void;
  onDone: (message: string) => void;
}) {
  const remove = community.useRemovePhoto();
  const putBack = community.usePutPhotoBack();
  const [asking, setAsking] = useState(false);
  /** The address that did not load: a new one is tried by itself. */
  const [broken, setBroken] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  async function answer(call: () => Promise<unknown>, message: string): Promise<void> {
    setRefused(null);
    try {
      await call();
      onDone(message);
    } catch (error) {
      setRefused(refusalOf(error).message);
    }
  }
  const { addedBy } = photo;
  const name = addedName(photo);
  const when = whenSaid(photo.askedAt);
  return (
    <CheckPhotoView
      onBack={onBack}
      picture={photo.url}
      broken={broken === photo.url}
      onBroken={() => setBroken(photo.url)}
      onReload={() => {
        setBroken(null);
        onReload();
      }}
      why={[
        photo.askedByName
          ? t("community.check.photoAsked", { name: photo.askedByName, when })
          : t("community.check.photoAskedGone", { when }),
        t(photo.hidden ? "community.check.photoHidden" : "community.check.photoShown"),
      ]}
      addedBy={name ? { name, first: firstName(name) } : null}
      onPerson={
        addedBy?.name && links ? () => links.go(links.record("person", addedBy.id)) : undefined
      }
      onWhere={links ? () => links.go(links.record(photo.object, photo.record)) : undefined}
      asking={asking}
      onAsk={(open) => {
        setRefused(null);
        setAsking(open);
      }}
      busy={remove.isPending ? "remove" : putBack.isPending ? "back" : null}
      refused={refused}
      onRemove={() =>
        void answer(() => remove.mutateAsync({ id: photo.id }), t("community.check.photoRemoved"))
      }
      onPutBack={() =>
        void answer(() => putBack.mutateAsync({ id: photo.id }), t("community.check.photoKept"))
      }
    />
  );
}
