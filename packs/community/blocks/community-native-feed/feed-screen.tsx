// The community in the app (stages 149 and 156): reads the feed and makes what a person asks for.
// Who may read and post, what is hidden and the name others see are the host's answers, shown as
// they come (packs/community, ADR 2090). Views: feed-view.tsx, new-post-view.tsx, groups-view.tsx.
//
//   home: [communityPart({ community, photos, openNews, coverUrl })]   on a tab of the app (Home)
//   <CommunityFeed community={community} />                            as a screen of its own
//
// Older posts come as the person nears the last one, and stay as they were read until the list is
// pulled down or something they did changes it: a post that comes in does not move what they read.
//
// A post shows at once with Undo for ten seconds, which deletes it. A like shows at the press and
// is put right by the next read. Reporting and blocking hide the post at once. The words someone
// is typing are kept here only, and stay when a press is refused or there is no signal.
import {
  type Comment,
  type CommunityHooks,
  type FeedInput,
  firstName,
  type Group,
  MOST_PHOTOS,
  type Post,
  pausedLine,
  type Reason,
  type Removed,
  refusalOf,
  whenSaid,
  type You,
} from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import {
  type ReactElement,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Button } from "../native-base/button.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import type { TabPart, TabPartContext } from "../native-base/tab-parts.tsx";
import { Text } from "../native-base/text.tsx";
import { useWholeScreen } from "../native-base/whole-screen.ts";
import { PhotoViewer } from "../native-photos/photo-viewer.tsx";
import { type FeedRow, type FeedSheet, FeedTitle, FeedView } from "./feed-view.tsx";
import { GroupsView } from "./groups-view.tsx";
import { type Audience, type NewPostPhotos, NewPostView, RulesView } from "./new-post-view.tsx";
import {
  type FeedPhotos,
  FeedPhotosContext,
  NO_PHOTOS,
  photoIds,
  useShownPhotos,
} from "./photos.tsx";
import type { PostActions } from "./post-card.tsx";

export type FeedHooks = Pick<
  CommunityHooks,
  | "useFeed"
  | "useComments"
  | "useGroups"
  | "useBlocked"
  | "useWrite"
  | "useComment"
  | "useLike"
  | "useTakeBack"
  | "useReport"
  | "useBlock"
  | "useUnblock"
  | "useJoin"
  | "useLeave"
  | "useRulesRead"
  | "useAskAgain"
>;

/** How long Undo stays after a post, and how long any other line does. */
export const UNDO_MS = 10_000;
const SAID_MS = 5_000;
const EVERYONE = "everyone";

type On = Extract<FeedSheet, { step: "menu" }> & { id: string };
/** What the person did since a post was read, drawn over it. */
type Changed = Record<string, Partial<Pick<Post, "likes" | "comments">>>;

const onlyOf = (chip: string): FeedInput["only"] =>
  chip === "all" ? undefined : chip === "news" ? { news: true } : { group: chip };

interface OlderPage {
  cursor: string;
  posts: Post[];
  next: string | null;
}

/**
 * The feed's pages as one list. The next is asked for by the last one's cursor; `again` reads it
 * all afresh from the top.
 */
function usePages(community: Pick<FeedHooks, "useFeed">, chip: string) {
  const only = onlyOf(chip);
  const first = community.useFeed(only ? { only } : {});
  // What the older pages follow on from: the first page as it was when they were asked for.
  const [under, setUnder] = useState<{ chip: string; top: Post[]; pages: OlderPage[] } | null>(
    null,
  );
  const [asked, setAsked] = useState<string | null>(null);
  const older = community.useFeed(asked ? { cursor: asked, ...(only ? { only } : {}) } : null);
  const here = under?.chip === chip ? under : null;
  const top = here?.top ?? first.data?.posts;
  const next = here?.pages.length
    ? (here.pages.at(-1)?.next ?? null)
    : (first.data?.nextCursor ?? null);
  const page = asked ? older.data : undefined;
  useEffect(() => {
    if (!asked || !page) return;
    setUnder((was) =>
      was && !was.pages.some((one) => one.cursor === asked)
        ? {
            ...was,
            pages: [...was.pages, { cursor: asked, posts: page.posts, next: page.nextCursor }],
          }
        : was,
    );
    setAsked(null);
  }, [asked, page]);
  const posts = useMemo(() => {
    const seen = new Set<string>();
    return [...(top ?? []), ...(here?.pages ?? []).flatMap((one) => one.posts)].filter(
      ({ id }) => !seen.has(id) && Boolean(seen.add(id)),
    );
  }, [top, here]);
  const startAgain = () => {
    setUnder(null);
    setAsked(null);
  };
  return {
    first,
    posts,
    loadingMore: asked !== null && !older.error,
    failed: asked !== null && Boolean(older.error),
    startAgain,
    again: async () => {
      startAgain();
      await first.refetch?.();
    },
    more: () => {
      if (asked) {
        if (older.error) void older.refetch?.();
        return;
      }
      if (!next || !first.data) return;
      if (!here) setUnder({ chip, top: first.data.posts, pages: [] });
      setAsked(next);
    },
  };
}

/** A card another pack puts among the posts: an event or a challenge that is on now. */
export interface FeedCard {
  key: string;
  draw: () => ReactElement;
}

export interface CommunityFeedProps {
  community: FeedHooks;
  /** The feed's name, where it is a screen of its own. */
  title?: string;
  /** What goes over it instead: the tab's title and everything else on the tab. */
  above?: ReactNode;
  /** The tab it is on, for the way back from its groups. */
  from?: string;
  /** What lets posts have photos. Without it the feed is words alone. */
  photos?: FeedPhotos | undefined;
  /** Opens a piece of news by its address on the site (content-native-news: `newsOpener`). */
  openNews?: ((slug: string) => void) | undefined;
  /** Where a picture of the host's media library is, at a width. */
  mediaUrl?: ((id: string, width: number) => string) | undefined;
  /** Where the business's mark is, for its own posts. Its initials without one. */
  mark?: string | undefined;
  /** An event and a challenge at the most, each while it is on: under the newest post. */
  cards?: readonly FeedCard[];
  /** The business's time zone; the phone's when none. */
  zone?: string | null;
  locale?: string;
}

/** The feed as the part of a tab that scrolls it: a gym's Home. */
export function communityPart({
  openNews,
  cards,
  ...feed
}: Omit<CommunityFeedProps, "above" | "from" | "title" | "openNews" | "cards"> & {
  openNews?: (slug: string, context: TabPartContext) => void;
  cards?: readonly { key: string; draw: (context: TabPartContext) => ReactElement }[];
}): TabPart {
  return {
    key: "community.feed",
    fills: true,
    render: (context, above) => (
      <CommunityFeed
        {...feed}
        above={above}
        from={context.from}
        openNews={openNews ? (slug) => openNews(slug, context) : undefined}
        cards={cards?.map(({ key, draw }) => ({ key, draw: () => draw(context) }))}
      />
    ),
  };
}

export function CommunityFeed(props: CommunityFeedProps) {
  return (
    <FeedPhotosContext value={props.photos?.hooks ?? NO_PHOTOS}>
      <TheFeed {...props} />
    </FeedPhotosContext>
  );
}

const NO_CARDS: readonly FeedCard[] = [];
/** How wide a news picture is asked for: a card across a phone. */
const COVER_WIDTH = 800;

/** What goes over the feed for someone who may not write: why, and until when. */
function noticeOf(you: You, onTab: boolean, zone: string | null | undefined) {
  // On a tab the news is there for them, and nobody is told of a part of the app they don't have.
  if (you.refusal && onTab) return null;
  if (you.refusal === "age") {
    return { title: t("community.app.age"), line: t("community.app.ageLine") };
  }
  if (you.refusal) return { title: t("community.app.noPlan") };
  return you.pausedUntil
    ? { title: t("community.app.paused"), line: pausedLine(you.pausedUntil, zone) }
    : null;
}

/** Their own picture, beside "Share something". */
function useOwnPhoto(photos: FeedPhotos | undefined) {
  const own = (photos?.hooks ?? NO_PHOTOS).useProfilePhotos();
  return [...(own.data?.values() ?? [])][0];
}

/** The photos of a post being written: a place for each, and an empty one after them. */
function useNewPhotos(photos: FeedPhotos | undefined) {
  const nextKey = useRef(1);
  const [places, setPlaces] = useState<{ key: number; id?: string; sending?: boolean }[]>([
    { key: 0 },
  ]);
  const remove = (photos?.hooks ?? NO_PHOTOS).useDeletePhoto();
  const change = (key: number, to: { id?: string; sending?: boolean }) =>
    setPlaces((all) => {
      const next = all.map((place) => (place.key === key ? { ...place, ...to } : place));
      const free = next.some((place) => !place.id && !place.sending);
      return free || next.length >= MOST_PHOTOS ? next : [...next, { key: nextKey.current++ }];
    });
  const view: NewPostPhotos | undefined = photos && {
    places: places.map((place) => place.key),
    device: photos.device,
    upload: photos.upload,
    onSending: (key, sending) => change(key, { sending }),
    onAdded: (key, id) => change(key, { id, sending: false }),
    // The host deletes one nobody used by itself, if this does not get through.
    onRemoved: (id) => void remove.mutateAsync({ id }).catch(() => undefined),
    onEmpty: (key) =>
      setPlaces((all) => {
        const left = all.filter((place) => place.key !== key);
        return left.some((place) => !place.id && !place.sending)
          ? left
          : [...left, { key: nextKey.current++ }];
      }),
  };
  return {
    view,
    ids: places.flatMap((place) => place.id ?? []),
    sending: places.some((place) => place.sending),
    clear: () => setPlaces([{ key: nextKey.current++ }]),
  };
}

function TheFeed({
  community,
  title = t("community.app.title"),
  above,
  from,
  photos,
  openNews,
  mediaUrl,
  mark,
  cards = NO_CARDS,
  zone,
  locale,
}: CommunityFeedProps) {
  const onTab = above !== undefined;
  const [chip, setChip] = useState("all");
  const [page, setPage] = useState<"feed" | "new" | "groups">("feed");
  const pages = usePages(community, chip);
  const { first: feed } = pages;
  const [refreshing, setRefreshing] = useState(false);
  const groups = community.useGroups();
  const blocked = community.useBlocked();
  const ownPhoto = useOwnPhoto(photos);
  const newPhotos = useNewPhotos(photos);
  const [viewing, setViewing] = useState<{ post: Post; photo: string } | null>(null);
  const [open, setOpen] = useState<Post | null>(null);
  const comments = community.useComments(open?.id ?? null);

  const write = community.useWrite();
  const comment = community.useComment();
  const like = community.useLike();
  const takeBack = community.useTakeBack();
  const report = community.useReport();
  const block = community.useBlock();
  const unblock = community.useUnblock();
  const join = community.useJoin();
  const leave = community.useLeave();
  const rulesRead = community.useRulesRead();
  const askAgain = community.useAskAgain();

  const [words, setWords] = useState("");
  const [to, setTo] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [on, setOn] = useState<On | null>(null);
  const [why, setWhy] = useState(false);
  const [refused, setRefused] = useState<string | null>(null);
  const [changed, setChanged] = useState<Changed>({});
  /** Gone before the next read says so: a post or comment deleted, reported or blocked, a photo. */
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const [toast, setToast] = useState<{ message: string; undo?: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  useWholeScreen(page === "new");

  const you = feed.data?.you;
  const say = (message: string, undo?: string) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ message, ...(undo ? { undo } : {}) });
    timer.current = setTimeout(() => setToast(null), undo ? UNDO_MS : SAID_MS);
  };
  const reread = () => void pages.again();
  const refresh = async () => {
    setRefreshing(true);
    setChanged({});
    await Promise.all([pages.again(), groups.refetch?.()]).catch(() => undefined);
    setRefreshing(false);
  };
  /** Makes a call; what it is refused with is said where it was pressed. */
  async function make<T>(call: () => Promise<T>, then: (made: T) => void): Promise<void> {
    setRefused(null);
    try {
      then(await call());
    } catch (error) {
      setRefused(refusalOf(error).message);
    }
  }
  const closeSheet = () => {
    setRefused(null);
    setWhy(false);
    // What was open under a comment's own menu is the comments again.
    if (on?.of === "comment") setOn(null);
    else {
      setOn(null);
      setOpen(null);
      setDraft("");
    }
  };

  const times = { ...(zone ? { zone } : {}), ...(locale ? { locale } : {}) };
  const press = (post: Post) => {
    const now = post.likes;
    const mine = !now.mine;
    const set = (likes: Post["likes"]) =>
      setChanged((all) => ({ ...all, [post.id]: { ...all[post.id], likes } }));
    set({ mine, count: Math.max(0, now.count + (mine ? 1 : -1)) });
    like.mutateAsync({ postId: post.id, on: mine }).catch((error: unknown) => {
      set(now);
      say(refusalOf(error).message);
    });
  };
  const hide = (id: string) => setGone((all) => new Set([...all, id]));

  const inGroups = (groups.data?.groups ?? []).filter((group) => group.youAreIn);
  const drawGroups = () => {
    const done = (message: string) => {
      say(message);
      void groups.refetch?.();
      reread();
    };
    const back = () => {
      setRefused(null);
      setPage("feed");
    };
    return (
      <GroupsView
        back={from ?? title}
        onBack={back}
        groups={groups.data?.groups ?? (groups.error ? [] : null)}
        blocked={blocked.data?.people ?? []}
        contact={you?.contact ?? null}
        problem={refused ?? (groups.error ? refusalOf(groups.error).message : null)}
        toast={toast?.message ?? null}
        onJoin={(group: Group) =>
          void make(
            () => join.mutateAsync({ groupId: group.id }),
            () => done(t("community.app.joined", { name: group.name })),
          )
        }
        onLeave={(group: Group) =>
          void make(
            () => leave.mutateAsync({ groupId: group.id }),
            () => {
              if (chip === group.id) setChip("all");
              done(t("community.app.left", { name: group.name }));
            },
          )
        }
        onUnblock={(blockId) =>
          void make(
            () => unblock.mutateAsync({ blockId }),
            () => {
              setGone(new Set());
              void blocked.refetch?.();
              reread();
            },
          )
        }
      />
    );
  };

  const drawNew = (you: You) => {
    const close = () => {
      setRefused(null);
      setPage("feed");
    };
    if (you.houseRules) {
      return (
        <RulesView
          rules={you.houseRules.split("\n").filter((rule) => rule.trim())}
          busy={rulesRead.isPending || feed.isPending}
          refused={refused}
          onAgree={() => void make(() => rulesRead.mutateAsync({}), reread)}
          onClose={close}
        />
      );
    }
    const audiences: Audience[] = [
      ...(you.toEveryone
        ? [
            {
              key: EVERYONE,
              label: t("community.app.everyone"),
              line: t("community.app.everyoneLine"),
            },
          ]
        : []),
      ...inGroups
        .filter((group) => group.youPost)
        .map((group) => ({
          key: group.id,
          label: group.name,
          line: t("community.app.groupLine", { name: group.name }),
        })),
    ];
    const chosen = audiences.some((a) => a.key === to) ? to : (audiences[0]?.key ?? null);
    return (
      <NewPostView
        words={words}
        onWords={setWords}
        audiences={audiences}
        to={chosen}
        onTo={setTo}
        refused={refused}
        photos={you.photos ? newPhotos.view : undefined}
        busy={write.isPending}
        onClose={close}
        onPost={() => {
          if (newPhotos.sending) return setRefused(t("community.app.photoSending"));
          if (!words.trim() && !newPhotos.ids.length) {
            return setRefused(
              t(photos && you.photos ? "community.app.nothingYet" : "community.app.wordsMissing"),
            );
          }
          void make(
            () =>
              write.mutateAsync({
                words: words.trim(),
                ...(newPhotos.ids.length ? { photos: newPhotos.ids } : {}),
                ...(chosen && chosen !== EVERYONE ? { group: chosen } : {}),
              }),
            (made) => {
              setWords("");
              newPhotos.clear();
              setPage("feed");
              setChip("all");
              say(t("community.app.posted"), made.id);
              reread();
            },
          );
        }}
      />
    );
  };

  const mayWrite = Boolean(you && !you.refusal && you.on && !you.pausedUntil);
  const canPostSomewhere = you?.toEveryone || inGroups.some((group) => group.youPost);
  const replies = Boolean(you?.on && you.replies);

  // What each card may do. The object is the same until what it offers changes, and each press runs
  // what this render would, so a card already drawn is not drawn again.
  const does = {
    like: press,
    comments: (post: Post) => {
      setRefused(null);
      setOpen(post);
    },
    more: (post: Post) => {
      setRefused(null);
      setOn({
        step: "menu",
        of: "post",
        id: post.id,
        name: firstName(post.name),
        yours: post.yours,
        business: post.business,
      });
    },
    news: (post: Post) => {
      if (post.news?.slug) openNews?.(post.news.slug);
    },
    photo: (post: Post, photo: string) => setViewing({ post, photo }),
  };
  const latest = useRef(does);
  latest.current = does;
  const opensNews = Boolean(openNews);
  const actions = useMemo<PostActions>(
    () => ({
      ...(replies
        ? {
            onLike: (post) => latest.current.like(post),
            onComments: (post) => latest.current.comments(post),
          }
        : {}),
      onMore: (post) => latest.current.more(post),
      ...(opensNews ? { onNews: (post) => latest.current.news(post) } : {}),
      onPhoto: (post, photo) => latest.current.photo(post, photo),
    }),
    [replies, opensNews],
  );
  const coverUrl = useCallback((media: string) => mediaUrl?.(media, COVER_WIDTH) ?? "", [mediaUrl]);

  // A post keeps the photos it is asked for with while others go from the screen.
  const together = useMemo(() => photoIds(pages.posts), [pages.posts]);
  const posts = useMemo(
    () =>
      pages.posts
        .filter((post) => !gone.has(post.id))
        .map((post) => ({
          ...post,
          ...changed[post.id],
          photos: post.photos.filter((photo) => !gone.has(photo)),
        })),
    [pages.posts, gone, changed],
  );
  const rows: FeedRow[] = posts.map((post) => ({
    post,
    when: whenSaid(post.at, times),
    together: together.get(post.id) ?? [],
  }));
  if (chip === "all" && cards.length) {
    rows.splice(
      Math.min(1, rows.length),
      0,
      ...cards.map(({ key, draw }) => ({ key, card: draw() })),
    );
  }
  const writers = useShownPhotos(
    (comments.data?.comments ?? []).flatMap((one) => one.picture ?? []).slice(0, 50),
  );
  const sheet: FeedSheet | null = on
    ? why
      ? { step: "reasons", of: on.of }
      : on
    : open
      ? { step: "comments" }
      : null;
  /** After something about `on` is done: it goes from the screen, and the line says so. */
  const settled = (message: string) => {
    if (on) hide(on.id);
    if (on?.of === "comment") void comments.refetch?.();
    closeSheet();
    say(message);
  };
  const over = page === "groups" ? drawGroups() : page === "new" && you ? drawNew(you) : null;
  const keptAt = feed.data?.keptAt;
  return (
    <>
      <FeedView
        above={above ?? <FeedTitle title={title} />}
        over={over}
        chips={
          you && !you.refusal && (you.on || inGroups.length)
            ? [
                { key: "all", label: t("community.app.all") },
                { key: "news", label: t("community.app.news") },
                ...inGroups.map((group) => ({ key: group.id, label: group.name })),
              ]
            : []
        }
        chip={chip}
        onChip={(key) => {
          pages.startAgain();
          setChip(key);
        }}
        onGroups={you && !you.refusal && you.on ? () => setPage("groups") : undefined}
        onShare={mayWrite && canPostSomewhere ? () => setPage("new") : undefined}
        you={{ name: you?.name ?? "", photo: ownPhoto }}
        mayAddPhotos={Boolean(photos && you?.photos)}
        notice={you ? noticeOf(you, onTab, zone) : null}
        kept={keptAt ? t("community.app.kept", { when: whenSaid(keptAt, times) }) : null}
        removed={feed.data?.removed ?? []}
        onAskAgain={(one: Removed) =>
          askAgain
            .mutateAsync({ kind: one.kind, id: one.id })
            .then(reread, (error: unknown) => say(refusalOf(error).message))
        }
        loading={feed.isPending}
        problem={
          feed.error && !feed.data
            ? { message: refusalOf(feed.error).message, onTryAgain: reread }
            : null
        }
        rows={rows}
        actions={actions}
        mark={mark}
        coverUrl={mediaUrl ? coverUrl : undefined}
        onEnd={over ? undefined : pages.more}
        refreshing={refreshing}
        onRefresh={() => void refresh()}
        below={
          pages.failed ? (
            <>
              <Text tone="muted">{t("community.app.olderFailed")}</Text>
              <Button quiet label={t("community.app.tryAgain")} onPress={pages.more} />
            </>
          ) : pages.loadingMore ? (
            <PageSkeleton inPage shape="feed" label={t("community.app.older")} />
          ) : null
        }
        sheet={sheet}
        onCloseSheet={closeSheet}
        comments={
          comments.data
            ? comments.data.comments
                .filter((one) => !gone.has(one.id))
                .map((one) => ({
                  comment: one,
                  when: whenSaid(one.at, times),
                  photo: one.picture ? writers.data?.get(one.picture) : undefined,
                }))
            : comments.error
              ? []
              : null
        }
        mayComment={mayWrite}
        onMoreComment={(one: Comment) => {
          setRefused(null);
          setOn({
            step: "menu",
            of: "comment",
            id: one.id,
            name: firstName(one.name),
            yours: one.yours,
            business: false,
          });
        }}
        draft={draft}
        onDraft={setDraft}
        onSend={() => {
          if (!open) return;
          if (you?.houseRules) {
            // A first comment is a first post: the rules come first, and the words are kept.
            setOpen(null);
            setPage("new");
            return;
          }
          void make(
            () => comment.mutateAsync({ postId: open.id, words: draft }),
            () => {
              setDraft("");
              void comments.refetch?.();
              // The count on the card, which is not read again for this.
              const now = posts.find((post) => post.id === open.id)?.comments ?? open.comments;
              setChanged((all) => ({
                ...all,
                [open.id]: { ...all[open.id], comments: { count: now.count + 1, mine: true } },
              }));
            },
          );
        }}
        busy={comment.isPending}
        refused={refused}
        onReport={() => setWhy(true)}
        onReason={(reason: Reason) => {
          if (!on) return;
          void make(
            () => report.mutateAsync({ kind: on.of, id: on.id, reason }),
            () => settled(t("community.app.reported")),
          );
        }}
        onBlock={() => {
          if (!on) return;
          void make(
            () => block.mutateAsync({ of: on.of, id: on.id }),
            () => {
              void blocked.refetch?.();
              settled(t("community.app.blocked", { name: on.name }));
              // Everything else of theirs goes too.
              reread();
            },
          );
        }}
        onDelete={() => {
          if (!on) return;
          void make(
            () => takeBack.mutateAsync({ kind: on.of, id: on.id }),
            () => settled(t("community.app.deleted")),
          );
        }}
        toast={
          toast
            ? {
                message: toast.message,
                onUndo: toast.undo
                  ? () => {
                      const id = toast.undo as string;
                      hide(id);
                      takeBack.mutateAsync({ kind: "post", id }).then(
                        () => {
                          say(t("community.app.undone"));
                          reread();
                        },
                        (error: unknown) => {
                          setGone(new Set());
                          say(refusalOf(error).message);
                        },
                      );
                    }
                  : undefined,
              }
            : null
        }
      />
      {photos ? (
        <PhotoViewer
          photos={(viewing?.post.photos ?? []).map((id) => ({
            id,
            by: viewing?.post.name ?? "",
            words: viewing?.post.words || undefined,
          }))}
          open={viewing?.photo ?? null}
          onOpen={(photo) => setViewing((was) => was && { ...was, photo })}
          onClose={() => setViewing(null)}
          // Their own photo is deleted with their post.
          hooks={viewing?.post.yours ? { usePhotos: photos.hooks.usePhotos } : photos.hooks}
          onSave={photos.onSave}
          onTakenDown={hide}
        />
      ) : null}
    </>
  );
}
