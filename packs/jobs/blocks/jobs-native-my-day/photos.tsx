// Photos on a visit (the crew app's click-through, "Use a part and take photos"): the photos taken
// on this visit, Take a photo and Choose from your photos. The camera and the phone's photos are
// the app's (`take`, `choose`), and so is sending a picture to the host (`upload`, the typed
// client's createFileUpload): this screen sends each picture, then puts it on the visit
// (x.jobs.addPhoto) under a key made once, so one sent again is still one photo. With no camera
// the list is read-only.
//
// The crew's role reads when a photo was taken and by whom, never the picture (ADR 0834, amended 2026-12-23): a tile
// shows the picture only for one taken on this phone while the visit is open.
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
  /** Not on the visit yet, and nothing in flight. */
  waiting: boolean;
}

/** What outlives this screen while the visit is open: pictures on their way, and the ones sent. */
interface Kept {
  sending: Sending[];
  /** Photo id to the picture on this phone. */
  shown: Record<string, string>;
}

const keptIn = (holder: { current: unknown }): Kept => {
  if (!holder.current) holder.current = { sending: [], shown: {} } satisfies Kept;
  return holder.current as Kept;
};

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
const count = (n: number) => (n === 1 ? "1 photo" : `${n} photos`);

/** The visit's "Photos" row, with how many are on this visit. */
export function PhotosRow({
  photos,
  jobId,
  visitId,
  onPress,
}: {
  photos: PhotosOnAVisit;
  jobId: string;
  visitId: string;
  onPress: () => void;
}) {
  const job = photos.jobs.useMyJob(jobId);
  const here = (job.data?.photos ?? []).filter((p) => p.visitId === visitId);
  return (
    <PickRow
      label="Photos"
      value={job.data ? `${here.length}${job.data.morePhotos ? "+" : ""}` : ""}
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
  /** The visit screen's, so a picture on its way is still here when this screen is opened again. */
  kept: { current: unknown };
  onBack: () => void;
}) {
  const job = photos.jobs.useMyJob(jobId);
  const add = photos.jobs.useAddPhoto();
  const kept = keptIn(holder);
  // The list lives on the visit's ref; this draws it again when it changes.
  const [, redraw] = useState(0);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const changed = () => {
    if (live.current) redraw((n) => n + 1);
  };
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const { take, choose, upload } = photos;

  const send = async (item: Sending) => {
    if (!upload) return;
    item.waiting = false;
    changed();
    try {
      // A picture the host already has is not sent again: only the visit is asked again.
      item.fileId ??= await upload(item.photo);
      const made = await add.mutateAsync({ visitId, fileId: item.fileId, requestId: item.key });
      kept.shown[made.photoId] = item.photo.uri;
      kept.sending = kept.sending.filter((s) => s.key !== item.key);
      void job.refetch?.();
    } catch (error) {
      if (turnedDown(error)) {
        // Judged and refused: sending the same again would be refused again.
        kept.sending = kept.sending.filter((s) => s.key !== item.key);
        if (live.current) setFailed(`A photo was not added. ${said(error)}`.trim());
      } else {
        item.waiting = true;
      }
    }
    changed();
  };

  const pick = async (from: () => Promise<readonly PickedPhoto[]>, refusal: string) => {
    if (opening) return;
    setFailed(null);
    setOpening(true);
    let picked: readonly PickedPhoto[] = [];
    try {
      picked = await from();
    } catch (error) {
      setFailed(said(error) || refusal);
    }
    if (live.current) setOpening(false);
    const items = picked.map((photo) => ({ key: newKey(), photo, waiting: false }));
    kept.sending = [...kept.sending, ...items];
    changed();
    // One after another: a phone on a weak signal sends one picture at a time.
    for (const item of items) await send(item);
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
      {job.data && here.length === 0 && kept.sending.length === 0 ? (
        <EmptyState title="No photos on this visit yet" />
      ) : null}
      {job.data?.morePhotos ? <Text tone="muted">Showing the newest 50 on this job</Text> : null}
      {here.length > 0 ? (
        <View style={styles.grid}>
          {here.map((photo) => {
            const uri = kept.shown[photo.id];
            const at = formatClock(photo.takenAt, zone);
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
            setFailed(null);
            void (async () => {
              for (const item of waiting) await send(item);
            })();
          }}
        />
      ) : null}
      {failed ? <Text accessibilityRole="alert">{failed}</Text> : null}
      {take && upload ? (
        <Button
          label="Take a photo"
          busy={opening}
          onPress={() =>
            void pick(async () => {
              const one = await take();
              return one ? [one] : [];
            }, "Could not open the camera.")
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
