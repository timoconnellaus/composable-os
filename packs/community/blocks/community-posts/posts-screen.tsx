// The business posting to Home (stage 156): to everyone or one group, now or at a time, on top until
// a day. The host holds a post written for later back until its time, and says what may still be
// changed; this shows its answers. A photo is sent as it is picked, by the staff member's own
// session, and waits for the post.
import {
  clockIn,
  dateIn,
  formatClock,
  formatDay,
  momentAt,
  photoErrorWords,
  todayIn,
} from "@composable-os/client";
import {
  type CommunityHooks,
  type GymPost,
  MOST_PHOTOS,
  refusalOf,
} from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { useEffect, useRef, useState } from "react";
import { PostBox, type PostDraft, type PostRow, PostsView } from "./posts-view.tsx";

export type PostsHooks = Pick<
  CommunityHooks,
  "useGymPosts" | "useGymPost" | "useChangeGymPost" | "useTakeDownGymPost" | "useSendPhoto"
>;

const EMPTY: PostDraft = {
  words: "",
  photos: [],
  group: null,
  later: false,
  date: "",
  time: "",
  pinUntil: "",
};

const dayOf = (iso: string, zone: string) =>
  formatDay(iso, { weekday: "short", year: false, zone });

/** "18:30", as a time field holds it. */
function timeOf(iso: string, zone: string): string {
  const { hour, minute } = clockIn(iso, zone) ?? { hour: 0, minute: 0 };
  return [hour, minute].map((part) => String(part).padStart(2, "0")).join(":");
}

function rowOf(post: GymPost, zone: string): PostRow {
  return {
    id: post.id,
    words: post.words || t("community.posts.photosOnly"),
    line: [
      post.group?.name ?? t("community.app.everyone"),
      post.at ? `${dayOf(post.at, zone)}, ${formatClock(post.at, zone)}` : null,
      post.photos === 1
        ? t("community.posts.onePhoto")
        : post.photos
          ? t("community.posts.photoCount", { count: post.photos })
          : null,
      post.pinnedUntil
        ? // Noon of the day, which is that day in any zone near the business's.
          t("community.posts.pinnedUntil", {
            day: dayOf(momentAt(post.pinnedUntil, 12, 0, zone), zone),
          })
        : null,
    ]
      .filter(Boolean)
      .join(" · "),
  };
}

export function PostsScreen({ community }: { community: PostsHooks }) {
  const read = community.useGymPosts();
  const post = community.useGymPost();
  const change = community.useChangeGymPost();
  const takeDown = community.useTakeDownGymPost();
  const send = community.useSendPhoto();
  /** The one being changed, or "new". */
  const [open, setOpen] = useState<GymPost | "new" | null>(null);
  const [draft, setDraft] = useState<PostDraft>(EMPTY);
  const [adding, setAdding] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  // The pictures drawn from this computer's own files, let go of when the page is left.
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach((url) => void URL.revokeObjectURL(url)), []);

  const zone = read.data?.timeZone ?? "UTC";
  const posts = read.data?.posts;
  const start = (which: GymPost | "new", from: PostDraft) => {
    setSaid(null);
    setRefused(null);
    setDraft(from);
    setOpen(which);
  };
  const edit = (id: string) => {
    const one = posts?.find((each) => each.id === id);
    if (!one) return;
    start(one, {
      ...EMPTY,
      words: one.words,
      later: one.waiting,
      date: one.waiting && one.at ? dateIn(one.at, zone) : "",
      time: one.waiting && one.at ? timeOf(one.at, zone) : "",
      pinUntil: one.pinnedUntil ?? "",
    });
  };
  const add = async (file: File) => {
    setRefused(null);
    setAdding(true);
    try {
      const { id } = await send(
        { body: file, name: file.name, type: file.type, bytes: file.size },
        { use: "shared" },
      );
      const url = URL.createObjectURL(file);
      urls.current.push(url);
      setDraft((was) => ({ ...was, photos: [...was.photos, { id, url }] }));
    } catch (error) {
      setRefused(photoErrorWords(error));
    }
    setAdding(false);
  };
  const done = (message: string) => {
    setOpen(null);
    setSaid(message);
    void read.refetch?.();
  };
  const attempt = async (call: () => Promise<unknown>, message: string) => {
    setRefused(null);
    try {
      await call();
      done(message);
    } catch (error) {
      setRefused(refusalOf(error).message);
    }
  };

  const save = () => {
    const words = draft.words.trim();
    if (open === null) return;
    if (adding) return setRefused(t("community.app.photoSending"));
    const has = open === "new" ? draft.photos.length : open.photos;
    if (!words && !has) return setRefused(t("community.app.nothingYet"));
    const [hour = 0, minute = 0] = draft.time.split(":").map(Number);
    const at = draft.later ? momentAt(draft.date, hour, minute, zone) : null;
    if (at && Date.parse(at) <= Date.now()) return setRefused(t("community.posts.past"));
    if (open === "new") {
      return void attempt(
        () =>
          post.mutateAsync({
            words,
            photos: draft.photos.map((photo) => photo.id),
            ...(draft.group ? { group: draft.group } : {}),
            ...(at ? { at } : {}),
            ...(draft.pinUntil ? { pinUntil: draft.pinUntil } : {}),
          }),
        t(at ? "community.posts.scheduled" : "community.posts.posted"),
      );
    }
    void attempt(
      () =>
        change.mutateAsync({
          postId: open.id,
          words,
          ...(at ? { at } : {}),
          pinUntil: draft.pinUntil || null,
        }),
      t("community.posts.saved"),
    );
  };

  return (
    <PostsView
      coming={
        posts
          ? posts
              .filter((one) => one.waiting)
              // The next to show first.
              .toReversed()
              .map((one) => rowOf(one, zone))
          : null
      }
      shown={(posts ?? []).filter((one) => !one.waiting).map((one) => rowOf(one, zone))}
      said={said}
      refused={!posts && read.error ? refusalOf(read.error).message : null}
      onNew={() => start("new", EMPTY)}
      onChange={edit}
    >
      {open ? (
        <PostBox
          changing={open !== "new"}
          draft={draft}
          onDraft={(part) => setDraft((was) => ({ ...was, ...part }))}
          groups={read.data?.groups ?? []}
          mayMove={open === "new" || open.waiting}
          today={todayIn(zone)}
          mayAdd={draft.photos.length < MOST_PHOTOS}
          adding={adding}
          onAdd={(file) => void add(file)}
          busy={post.isPending || change.isPending || takeDown.isPending}
          refused={refused}
          onSave={save}
          onTakeDown={() => {
            if (open !== "new") {
              void attempt(
                () => takeDown.mutateAsync({ postId: open.id }),
                t("community.posts.takenDown"),
              );
            }
          }}
          onClose={() => setOpen(null)}
        />
      ) : null}
    </PostsView>
  );
}
