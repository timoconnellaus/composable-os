// The community in the app (stage 149): reads the feed and makes what a person asks for. Who may
// read and post, what is hidden and the name others see are the host's answers, shown as they
// come (packs/community, ADR 2090). Views: feed-view.tsx, new-post-view.tsx, groups-view.tsx.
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
  type Post,
  pausedLine,
  type Reason,
  type Removed,
  refusalOf,
  whenSaid,
} from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { useEffect, useRef, useState } from "react";
import { Button } from "../native-base/button.tsx";
import { useWholeScreen } from "../native-base/whole-screen.ts";
import { type FeedSheet, FeedView, type FeedViewProps, Posts } from "./feed-view.tsx";
import { GroupsView } from "./groups-view.tsx";
import { type Audience, NewPostView, RulesView } from "./new-post-view.tsx";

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

type Likes = Record<string, { count: number; mine: boolean }>;
type On = Extract<FeedSheet, { step: "menu" }> & { id: string };

const onlyOf = (chip: string): FeedInput["only"] =>
  chip === "all" ? undefined : chip === "news" ? { news: true } : { group: chip };

/** A page of older posts, with the button for the next one under it. */
function OlderPosts({
  community,
  chip,
  cursor,
  draw,
  likes,
  ...rest
}: {
  community: Pick<FeedHooks, "useFeed">;
  chip: string;
  cursor: string;
  draw: (post: Post) => FeedViewProps["posts"][number];
  /** Likes pressed since the page was read. */
  likes: Likes;
} & Pick<FeedViewProps, "replies" | "onLike" | "onComments" | "onMore">) {
  const only = onlyOf(chip);
  const page = community.useFeed({ cursor, ...(only ? { only } : {}) });
  const [more, setMore] = useState(false);
  const next = page.data?.nextCursor;
  return (
    <>
      <Posts posts={(page.data?.posts ?? []).map(draw)} {...rest} />
      {next && more ? (
        <OlderPosts
          community={community}
          chip={chip}
          cursor={next}
          draw={draw}
          likes={likes}
          {...rest}
        />
      ) : next || page.isPending || page.error ? (
        <Button
          quiet
          label={t(page.error ? "community.app.tryAgain" : "community.app.older")}
          busy={page.isPending}
          onPress={() => (page.error ? void page.refetch?.() : setMore(true))}
        />
      ) : null}
    </>
  );
}

export function CommunityFeed({
  community,
  title = t("community.app.title"),
  zone,
  locale,
}: {
  community: FeedHooks;
  title?: string;
  /** The business's time zone; the phone's when none. */
  zone?: string | null;
  locale?: string;
}) {
  const [chip, setChip] = useState("all");
  const [page, setPage] = useState<"feed" | "new" | "groups">("feed");
  const [older, setOlder] = useState(false);
  const only = onlyOf(chip);
  const feed = community.useFeed(only ? { only } : {});
  const groups = community.useGroups();
  const blocked = community.useBlocked();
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
  const [likes, setLikes] = useState<Likes>({});
  /** Gone from the screen before the next read says so: deleted, reported or blocked. */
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
  const reread = () => void feed.refetch?.();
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

  const draw = (post: Post) => ({
    post: { ...post, likes: likes[post.id] ?? post.likes },
    when: whenSaid(post.at, { ...(zone ? { zone } : {}), ...(locale ? { locale } : {}) }),
  });
  const press = (post: Post) => {
    const now = likes[post.id] ?? post.likes;
    const mine = !now.mine;
    const before = now;
    setLikes((all) => ({
      ...all,
      [post.id]: { mine, count: Math.max(0, now.count + (mine ? 1 : -1)) },
    }));
    like.mutateAsync({ postId: post.id, on: mine }).catch((error: unknown) => {
      setLikes((all) => ({ ...all, [post.id]: before }));
      say(refusalOf(error).message);
    });
  };
  const hide = (id: string) => setGone((all) => new Set([...all, id]));

  if (page === "groups") {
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
        back={title}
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
  }

  const inGroups = (groups.data?.groups ?? []).filter((group) => group.youAreIn);
  if (page === "new" && you) {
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
        busy={write.isPending}
        onClose={close}
        onPost={() =>
          void make(
            () =>
              write.mutateAsync({
                words,
                ...(chosen && chosen !== EVERYONE ? { group: chosen } : {}),
              }),
            (made) => {
              setWords("");
              setPage("feed");
              setChip("all");
              say(t("community.app.posted"), made.id);
              reread();
            },
          )
        }
      />
    );
  }

  const paused = you?.pausedUntil ?? null;
  const mayWrite = Boolean(you && !you.refusal && you.on && !paused);
  const canPostSomewhere = you?.toEveryone || inGroups.some((group) => group.youPost);
  const notice = !you
    ? null
    : you.refusal === "age"
      ? { title: t("community.app.age"), line: t("community.app.ageLine") }
      : you.refusal
        ? { title: t("community.app.noPlan") }
        : paused
          ? { title: t("community.app.paused"), line: pausedLine(paused, zone) }
          : null;
  const posts = (feed.data?.posts ?? []).filter((post) => !gone.has(post.id));
  const next = feed.data?.nextCursor;
  const replies = Boolean(you?.on && you.replies);
  const actions = {
    replies,
    onLike: press,
    onComments: (post: Post) => {
      setRefused(null);
      setOpen(post);
    },
    onMore: (post: Post) => {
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
  };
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
    reread();
  };
  return (
    <FeedView
      title={title}
      chips={
        you?.refusal
          ? []
          : [
              { key: "all", label: t("community.app.all") },
              { key: "news", label: t("community.app.news") },
              ...inGroups.map((group) => ({ key: group.id, label: group.name })),
            ]
      }
      chip={chip}
      onChip={(key) => {
        setChip(key);
        setOlder(false);
      }}
      onGroups={() => setPage("groups")}
      onShare={mayWrite && canPostSomewhere ? () => setPage("new") : undefined}
      notice={notice}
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
      posts={posts.map(draw)}
      older={
        next ? (
          older ? (
            <OlderPosts
              community={community}
              chip={chip}
              cursor={next}
              draw={draw}
              likes={likes}
              {...actions}
            />
          ) : (
            <Button quiet label={t("community.app.older")} onPress={() => setOlder(true)} />
          )
        ) : null
      }
      {...actions}
      sheet={sheet}
      onCloseSheet={closeSheet}
      comments={
        comments.data
          ? comments.data.comments
              .filter((one) => !gone.has(one.id))
              .map((one) => ({
                comment: one,
                when: whenSaid(one.at, {
                  ...(zone ? { zone } : {}),
                  ...(locale ? { locale } : {}),
                }),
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
            reread();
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
  );
}
