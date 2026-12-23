// Photos on a visit (the crew app's click-through, "Use a part and take photos"): the photos taken
// on this visit, Take a photo and Choose from your photos. The camera and the phone's photos are
// the app's (`take`, `choose`), and so is sending a picture to the host (`upload`, the typed
// client's createFileUpload): this screen sends each picture, then puts it on the visit
// (x.jobs.addPhoto) under a key made once, so one sent again is still one photo. With no camera
// the list is read-only.
//
// The crew's role reads when a photo was taken and by whom, never the picture (ADR 0834, amended 2026-12-23): a tile
// shows the picture only for one taken on this phone while the day is open. A picture that did
// not send waits on the day's own memory (`kept`), so it is still owed after the visit is left.
import { formatClock, isRefusal } from "@composable-os/client";
import type { JobsHooks } from "@composable-os/pack-jobs/client";
import { Image as Picture } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { Icon } from "../native-base/icon.tsx";
import { Notice } from "../native-base/notice.tsx";
import { Photo } from "../native-base/photo.tsx";
import { PickRow } from "../native-base/pick-row.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

export type PhotosHooks = Pick<JobsHooks, "useMyJob" | "useAddPhoto">;

/** A picture the phone's camera or photos gave. */
export interface PickedPhoto {
  /** Where the picture is on the phone. */
  uri: string;
  /** Its file name, e.g. `photo.jpg`. */
  name: string;
  type?: string | undefined;
  /**
   * When it was taken, where the picture says (one chosen from the phone's photos). Left out
   * when it does not: the visit then shows the time it was sent, as that.
   */
  takenAt?: string | undefined;
}

/** What a visit needs to show and add photos: the hooks, and the phone's camera when the app has one. */
export interface PhotosOnAVisit {
  jobs: PhotosHooks;
  /** Opens the camera; nothing when the person backs out. */
  take?: (() => Promise<PickedPhoto | null>) | undefined;
  /** Opens the phone's photos; none when the person backs out. */
  choose?: (() => Promise<readonly PickedPhoto[]>) | undefined;
  /** Sends one picture to the host and answers the waiting file's id. */
  upload?: ((photo: PickedPhoto) => Promise<string>) | undefined;
}

/** One picture on its way to the visit. */
interface Sending {
  /** Made once: the same again on every retry, so the visit gets one photo. */
  key: string;
  photo: PickedPhoto;
  /** The host's id for the picture once it has it. */
  fileId?: string;
  /** When it was taken: now for the camera's, the picture's own for a chosen one that says. */
  takenAt?: string | undefined;
  /** Not on the visit yet, and nothing in flight. */
  waiting: boolean;
  /** A call for it is in flight: a second press sends nothing. */
  running?: boolean;
  /** The host had lost a picture sent earlier, and it was sent once more. */
  resent?: boolean;
}

/** What outlives this screen while the day is open: pictures on their way, and the ones sent. */
interface Kept {
  sending: Sending[];
  /** Photo id to the picture on this phone. */
  shown: Record<string, string>;
  /** What the host last turned down, said until the next press. */
  failed: string | null;
  /** How many it turned down since the last press. */
  refused: number;
  /** The screens drawing this now. */
  watching: Set<() => void>;
}

const keptIn = (holder: { current: unknown }): Kept => {
  if (!holder.current) {
    holder.current = {
      sending: [],
      shown: {},
      failed: null,
      refused: 0,
      watching: new Set(),
    } satisfies Kept;
  }
  return holder.current as Kept;
};
const told = (kept: Kept) => {
  for (const draw of kept.watching) draw();
};
/** Draws again whenever what is kept changes, whichever screen changed it. */
function useKept(holder: { current: unknown }): Kept {
  const kept = keptIn(holder);
  const [, redraw] = useState(0);
  useEffect(() => {
    const draw = () => redraw((n) => n + 1);
    kept.watching.add(draw);
    return () => {
      kept.watching.delete(draw);
    };
  }, [kept]);
  return kept;
}

const newKey = () => {
  // Read off globalThis: a phone's types have no `crypto` of their own.
  const made = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto?.randomUUID?.();
  return `photo-${made ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`}`;
};

/** Whether the host judged the call and turned it down, as against the call not getting through:
 * a tool's own refusal comes inside the host's `extension_error` with the tool's code. */
const turnedDown = (error: unknown) => {
  if (isRefusal(error)) return true;
  const e = error as { code?: unknown; details?: { code?: unknown } } | null;
  return (
    e?.code === "extension_error" &&
    ["conflict", "forbidden", "not_found", "invalid_input"].includes(String(e.details?.code))
  );
};
const said = (error: unknown) => (error instanceof Error && error.message ? error.message : "");
/** The host no longer has a picture sent earlier (it keeps one a day): the tool's invalid input. */
const pictureGone = (error: unknown) =>
  (error as { details?: { code?: unknown } } | null)?.details?.code === "invalid_input";
/** The visit holds as many photos as it may (the tool's rule). */
const visitFull = (error: unknown) =>
  (error as { details?: { details?: { rule?: unknown } } } | null)?.details?.details?.rule ===
  "photos_full";
const count = (n: number) => (n === 1 ? "1 photo" : `${n} photos`);

/** The visit's "Photos" row, with how many are on this visit. */
export function PhotosRow({
  photos,
  jobId,
  visitId,
  kept: holder,
  onPress,
}: {
  photos: PhotosOnAVisit;
  jobId: string;
  visitId: string;
  kept: { current: unknown };
  onPress: () => void;
}) {
  const job = photos.jobs.useMyJob(jobId);
  const kept = useKept(holder);
  const here = (job.data?.photos ?? []).filter((p) => p.visitId === visitId);
  const owed = kept.sending.length;
  const on = job.data ? `${here.length}${job.data.morePhotos ? "+" : ""}` : "";
  const more = owed > 0 ? `${owed} not sent` : kept.refused > 0 ? `${kept.refused} not added` : "";
  return (
    <PickRow
      label="Photos"
      hasDetail={false}
      value={[on, more].filter(Boolean).join(" · ")}
      onPress={onPress}
    />
  );
}

export function PhotosScreen({
  photos,
  jobId,
  visitId,
  about,
  zone,
  kept: holder,
  onBack,
}: {
  photos: PhotosOnAVisit;
  jobId: string;
  visitId: string;
  /** The job, in words, under the title. */
  about?: string | undefined;
  zone: string;
  /** The day's, for this visit: a picture on its way is still owed when this screen is left. */
  kept: { current: unknown };
  onBack: () => void;
}) {
  const job = photos.jobs.useMyJob(jobId);
  const add = photos.jobs.useAddPhoto();
  // The list lives on the day's memory: every screen showing it draws again when it changes.
  const kept = useKept(holder);
  const changed = () => told(kept);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const [opening, setOpening] = useState(false);
  // One camera at a time: a second tap before the screen draws again opens nothing.
  const picking = useRef(false);
  const { take, choose, upload } = photos;
  const fail = (words: string | null) => {
    kept.failed = words;
    if (!words) kept.refused = 0;
    changed();
  };

  const send = async (item: Sending) => {
    if (!upload || item.running) return;
    item.running = true;
    item.waiting = false;
    changed();
    try {
      for (;;) {
        // A picture the host already has is not sent again: only the visit is asked again.
        item.fileId ??= await upload(item.photo);
        try {
          const made = await add.mutateAsync({
            visitId,
            fileId: item.fileId,
            ...(item.takenAt ? { takenAt: item.takenAt } : {}),
            requestId: item.key,
          });
          kept.shown[made.photoId] = item.photo.uri;
          break;
        } catch (error) {
          // Sent long ago and the host has cleared it: the phone still has it, so once more.
          if (!pictureGone(error) || item.resent) throw error;
          item.resent = true;
          delete item.fileId;
        }
      }
      // The list is read again before the picture stops being "sending", so it is never neither.
      await Promise.resolve(job.refetch?.()).catch(() => undefined);
      kept.sending = kept.sending.filter((s) => s.key !== item.key);
    } catch (error) {
      if (turnedDown(error)) {
        // Judged and refused: sending the same again would be refused again.
        kept.sending = kept.sending.filter((s) => s.key !== item.key);
        kept.refused += 1;
        kept.failed = visitFull(error)
          ? "This visit has 100 photos, the most it holds."
          : "A photo could not be added to this visit.";
      } else {
        item.waiting = true;
      }
    }
    item.running = false;
    changed();
  };
  /** One after another: a phone on a weak signal sends one picture at a time. */
  const sendAll = async (items: readonly Sending[]) => {
    // All of them are on their way from this press, so a second press finds none waiting.
    for (const item of items) item.waiting = false;
    changed();
    for (const item of items) await send(item);
  };

  const pick = async (
    from: () => Promise<readonly PickedPhoto[]>,
    refusal: string,
    /** Straight from the camera: taken now, whatever the picture says. */
    justTaken = false,
  ) => {
    if (picking.current) return;
    picking.current = true;
    fail(null);
    setOpening(true);
    let picked: readonly PickedPhoto[] = [];
    try {
      picked = await from();
    } catch {
      fail(refusal);
    }
    picking.current = false;
    if (live.current) setOpening(false);
    const now = new Date().toISOString();
    const items = picked.map((photo) => ({
      key: newKey(),
      photo,
      takenAt: justTaken ? now : photo.takenAt,
      waiting: false,
    }));
    kept.sending = [...kept.sending, ...items];
    await sendAll(items);
  };

  const here = (job.data?.photos ?? []).filter((p) => p.visitId === visitId);
  const inFlight = kept.sending.filter((s) => !s.waiting);
  const waiting = kept.sending.filter((s) => s.waiting);
  return (
    <>
      <BackHeader back="Visit" onBack={onBack} title="Photos" line={about} />
      {job.isPending ? (
        <Text tone="muted" accessibilityRole="progressbar">
          Loading the photos…
        </Text>
      ) : null}
      {job.error && !job.data ? (
        <Text tone="danger">{said(job.error) || "We could not load the photos."}</Text>
      ) : null}
      {job.data &&
      !job.data.morePhotos &&
      here.length === 0 &&
      kept.sending.length === 0 &&
      Object.keys(kept.shown).length === 0 ? (
        <EmptyState title="No photos on this visit yet" />
      ) : null}
      {job.data?.morePhotos ? <Text tone="muted">Showing the newest 50 on this job</Text> : null}
      {here.length > 0 ? (
        <View style={styles.grid}>
          {here.map((photo) => {
            const uri = kept.shown[photo.id];
            const clock = formatClock(photo.takenAt, zone);
            // A picture that did not say when it was taken: the time is when it was sent.
            const at = photo.sent ? `Sent ${clock}` : clock;
            return (
              <View key={photo.id} style={styles.tile}>
                <View style={styles.shot}>
                  {uri ? (
                    <Photo uri={uri} label={`Photo, ${at}`} />
                  ) : (
                    <View style={styles.blank}>
                      <Icon icon={Picture} tone="muted" label={`Photo, ${at}`} />
                    </View>
                  )}
                </View>
                <Text size="small" tone="muted">
                  {at}
                </Text>
                {!photo.mine && photo.takenByName ? (
                  <Text size="small" tone="muted">
                    {photo.takenByName}
                  </Text>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : null}
      {inFlight.length > 0 ? (
        <Text tone="muted" accessibilityRole="progressbar">
          {`Sending ${count(inFlight.length)}…`}
        </Text>
      ) : null}
      {waiting.length > 0 ? (
        <Notice
          tone="failed"
          message={`${count(waiting.length)} not sent yet`}
          action="Try again"
          onAction={() => {
            fail(null);
            void sendAll(waiting);
          }}
        />
      ) : null}
      {kept.failed ? <Text accessibilityRole="alert">{kept.failed}</Text> : null}
      {take && upload ? (
        <Button
          label="Take a photo"
          busy={opening}
          onPress={() =>
            void pick(
              async () => {
                const one = await take();
                return one ? [one] : [];
              },
              "Could not open the camera.",
              true,
            )
          }
        />
      ) : null}
      {choose && upload ? (
        <Button
          label="Choose from your photos"
          quiet
          onPress={() => void pick(choose, "Could not open your photos.")}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: theme.space.sm },
  // Three across, as the drawing has them.
  tile: { width: "31%", gap: theme.space.xs },
  shot: { aspectRatio: 1 },
  blank: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.color.border,
    backgroundColor: theme.color.surface,
  },
});
