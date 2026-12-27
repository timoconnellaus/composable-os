// A job's photos, on the job's own page (stage 104): what the crew took on each visit, newest
// first, under the visit's day and who took them. A photo opens beside the list with when it was
// taken, by whom and on which visit, a Download button, and the next and previous photo of the
// job: the buttons, the arrow keys on a computer, a swipe on a phone.
//
// Agreed mock-ups: .kim/mockups/trade/job-photos/ (the owner, 2026-12-24, with Download and next
// and previous added). Written by hand from the shared parts (ADR 1770).
//
// The photos are the host's answer (`x.jobs.jobPhotos`), and each picture is served by the host's
// file route to whoever may read the photo (ADR 0834): the screen holds no rule of its own.
import {
  dateIn,
  FILE_UPLOAD_PATH,
  formatClock,
  formatClockRange,
  formatDay,
} from "@composable-os/client";
import type { JobPhotos as Answer, JobsHooks } from "@composable-os/pack-jobs/client";
import { type PointerEvent, useEffect, useRef, useState } from "react";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { DetailItem, DetailList } from "../ui-record/record.tsx";

type JobPhoto = Answer["photos"][number];

/** Where the host serves a record file to the staff app (ADR 0834). */
const served = (fileId: string) => `${FILE_UPLOAD_PATH}/${encodeURIComponent(fileId)}`;
/** How far a finger travels before it is a swipe and not a tap. */
const SWIPE = 40;

/** The photos of one visit (or, for a photo on none, of one day), under one heading. */
export interface PhotoGroup {
  key: string;
  heading: string;
  photos: JobPhoto[];
}

const zoneOf = (photo: JobPhoto, zone: string) => photo.visit?.zone ?? zone;
const day = (at: string | null, zone: string) =>
  at ? formatDay(at, { zone, weekday: "short", year: false }) : "";

/** "Sam Okafor", "Sam Okafor and Dale Nguyen". */
function listed(names: readonly string[]): string {
  if (names.length < 2) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/**
 * The photos in the order the host gave them (newest first), gathered by visit: a visit's group
 * sits where its newest photo is. The heading is the visit's day and who took the photos.
 */
export function photoGroups(photos: readonly JobPhoto[], zone: string): PhotoGroup[] {
  const groups = new Map<string, JobPhoto[]>();
  for (const photo of photos) {
    const key =
      photo.visit?.id ?? `day:${photo.takenAt ? dateIn(photo.takenAt, zoneOf(photo, zone)) : ""}`;
    groups.set(key, [...(groups.get(key) ?? []), photo]);
  }
  return [...groups].map(([key, list]) => {
    const first = list[0] as JobPhoto;
    const names = [...new Set(list.map((p) => p.takenByName).filter((n): n is string => !!n))];
    const on = day(first.visit?.starts ?? first.takenAt, zoneOf(first, zone));
    return { key, heading: [on, listed(names)].filter(Boolean).join(" · "), photos: list };
  });
}

/** The Photos section of a job's page. */
export function JobPhotos({
  jobs,
  jobId,
  fileHref: pictureOf = served,
}: {
  jobs: Pick<JobsHooks, "useJobPhotos">;
  jobId: string;
  /** A picture's address, from its file id: the host's file route unless the app says another. */
  fileHref?: (fileId: string) => string;
}) {
  const answer = jobs.useJobPhotos(jobId);
  const [openId, setOpenId] = useState<string | null>(null);
  // Where the finger that may be swiping went down: its pointer, and how far across.
  const from = useRef<{ pointer: number; x: number } | null>(null);

  const zone = answer.data?.zone ?? "UTC";
  const groups = photoGroups(answer.data?.photos ?? [], zone);
  // Next and Previous follow the photos as they are laid out, group after group.
  const photos = groups.flatMap((group) => group.photos);
  const at = photos.findIndex((p) => p.id === openId);
  const open = at >= 0 ? (photos[at] as JobPhoto) : null;
  const before = at > 0 ? (photos[at - 1] as JobPhoto) : null;
  const after = at >= 0 && at < photos.length - 1 ? (photos[at + 1] as JobPhoto) : null;
  const beforeId = before?.id ?? null;
  const afterId = after?.id ?? null;

  // The arrow keys go between the job's photos while one is open; at either end they do nothing.
  useEffect(() => {
    if (openId === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
      if (event.key === "ArrowLeft" && beforeId) setOpenId(beforeId);
      if (event.key === "ArrowRight" && afterId) setOpenId(afterId);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openId, beforeId, afterId]);

  // A refresh that failed keeps the photos already shown.
  if (!answer.data) {
    if (answer.error) return <FieldError>We could not load the photos.</FieldError>;
    return <PageSkeleton inPage shape="cards" label="the photos" />;
  }
  if (photos.length === 0) return <EmptyState title="No photos yet" className="w-full max-w-lg" />;

  const picture = (photo: JobPhoto) => (photo.picture ? pictureOf(photo.picture) : undefined);
  const time = (photo: JobPhoto) =>
    photo.takenAt ? formatClock(photo.takenAt, zoneOf(photo, zone)) : "";
  const when = (photo: JobPhoto) =>
    [day(photo.takenAt, zoneOf(photo, zone)), time(photo)].filter(Boolean).join(", ");
  const visitWords = (photo: JobPhoto) =>
    photo.visit?.starts && photo.visit.ends
      ? `${day(photo.visit.starts, zoneOf(photo, zone))}, ${formatClockRange(photo.visit.starts, photo.visit.ends, zoneOf(photo, zone))}`
      : "";
  // A swipe left is the next photo, a swipe right the one before.
  // A second finger (a pinch to look closer) is not one.
  const swipeEnd = (event: PointerEvent) => {
    const began = from.current;
    if (!began || began.pointer !== event.pointerId) return;
    const moved = event.clientX - began.x;
    from.current = null;
    if (moved <= -SWIPE && afterId) setOpenId(afterId);
    if (moved >= SWIPE && beforeId) setOpenId(beforeId);
  };
  const openPicture = open ? picture(open) : undefined;

  return (
    <div className="flex flex-col gap-6 self-stretch">
      {groups.map((group) => (
        <section key={group.key} className="flex flex-col gap-2 items-start">
          <h2 className="text-sm font-medium text-foreground">{group.heading}</h2>
          <div className="flex flex-wrap gap-3 items-start">
            {group.photos.map((photo) => (
              <Button
                key={photo.id}
                variant="ghost"
                className="h-auto w-42 shrink-0 flex-col items-stretch p-0 text-left font-normal"
                aria-label={`Photo, ${photo.sent ? "sent" : "taken"} ${when(photo)}`}
                onClick={() => setOpenId(photo.id)}
              >
                {/* The shared Photo's box, as a picture the browser loads only when it is near. */}
                {picture(photo) ? (
                  <img
                    src={picture(photo)}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-31.5 w-full shrink-0 rounded-sm bg-muted object-cover"
                  />
                ) : (
                  <span className="h-31.5 w-full shrink-0 rounded-sm bg-muted" />
                )}
                <span className="self-stretch text-xs text-muted-foreground">
                  {photo.sent ? `Sent ${time(photo)}` : time(photo)}
                </span>
              </Button>
            ))}
          </div>
        </section>
      ))}
      {answer.data.more && (
        <p className="text-sm text-muted-foreground">{`The newest ${photos.length} photos are shown.`}</p>
      )}

      <ItemSheet
        open={open !== null}
        onOpenChange={(to) => !to && setOpenId(null)}
        title="Photo"
        footer={
          openPicture ? (
            <Button variant="outline" asChild>
              <a href={openPicture} download>
                Download
              </a>
            </Button>
          ) : undefined
        }
      >
        {open && (
          <>
            {openPicture ? (
              <img
                // A new element for each photo: the last picture never sits under these details.
                key={open.id}
                src={openPicture}
                alt={`${open.sent ? "Sent" : "Taken"} ${when(open)}`}
                className="h-66 shrink-0 touch-pan-y touch-pinch-zoom self-stretch rounded-sm bg-muted object-contain"
                draggable={false}
                onPointerDown={(event) => {
                  from.current = event.isPrimary
                    ? { pointer: event.pointerId, x: event.clientX }
                    : null;
                }}
                onPointerUp={swipeEnd}
                onPointerCancel={() => {
                  from.current = null;
                }}
              />
            ) : (
              <p className="text-sm text-muted-foreground">This picture is no longer kept.</p>
            )}
            <div className="flex items-center justify-between gap-3 self-stretch">
              <Button
                variant="outline"
                disabled={!before}
                onClick={() => before && setOpenId(before.id)}
              >
                Previous
              </Button>
              <span className="text-sm text-muted-foreground" aria-live="polite">
                {`${at + 1} of ${photos.length}`}
              </span>
              <Button
                variant="outline"
                disabled={!after}
                onClick={() => after && setOpenId(after.id)}
              >
                Next
              </Button>
            </div>
            <DetailList className="flex flex-col gap-3.5 self-stretch">
              <DetailItem label={open.sent ? "Sent" : "Taken"} value={when(open)} />
              {open.takenByName && <DetailItem label="Taken by" value={open.takenByName} />}
              {visitWords(open) && <DetailItem label="Visit" value={visitWords(open)} />}
            </DetailList>
          </>
        )}
      </ItemSheet>
    </div>
  );
}
