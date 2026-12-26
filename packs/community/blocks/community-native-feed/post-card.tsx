// One post, and one comment, as everyone who may read it sees them (stage 149): who (first name
// and last initial, or the business), where and when, the words, and a like and the comments
// under it. News is a card whose title and picture open the post it is about (stage 156). Drawn to
// match .kim/mockups/gym/home-feed/member-app.html (Home). It holds one thing: whether a long
// post's words are all shown.
import type { ShownPhoto } from "@composable-os/client";
import type { Comment, Post } from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { Ellipsis, Heart, MessageCircle } from "lucide-react-native";
import { memo, useState } from "react";
import { Image, Pressable, StyleSheet, View } from "react-native";
import { Face } from "../native-base/face.tsx";
import { Icon } from "../native-base/icon.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { PostPhotos, useShownPhotos } from "./photos.tsx";

function More({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={styles.more}
    >
      <Icon icon={Ellipsis} />
    </Pressable>
  );
}

/** Longer than this, or on more lines, and a post shows its first four with "More". */
const LONG = 170;
const LINES = 4;
const isLong = (words: string) => words.length > LONG || words.split("\n").length > LINES;

function Words({ words }: { words: string }) {
  const [all, setAll] = useState(false);
  if (!isLong(words)) return <Text style={styles.words}>{words}</Text>;
  return (
    <View>
      <Text style={styles.words} {...(all ? {} : { numberOfLines: LINES })}>
        {words}
      </Text>
      {all ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("community.app.readAll")}
          onPress={() => setAll(true)}
          style={styles.readAll}
        >
          <Text weight="semibold">{t("community.app.readMore")}</Text>
        </Pressable>
      )}
    </View>
  );
}

/** News from the business's site: its title, summary and picture, all one press. */
function News({
  post,
  news,
  coverUrl,
  onOpen,
}: {
  post: Post;
  news: NonNullable<Post["news"]>;
  coverUrl?: ((media: string) => string) | undefined;
  onOpen?: (() => void) | undefined;
}) {
  const content = (
    <>
      <Text weight="semibold" style={styles.words}>
        {news.title}
      </Text>
      {post.words ? (
        <Text style={[styles.words, styles.summary]} numberOfLines={LINES}>
          {post.words}
        </Text>
      ) : null}
      {news.cover && coverUrl ? (
        <Image
          source={{ uri: coverUrl(news.cover.media) }}
          resizeMode="cover"
          accessibilityLabel={news.cover.alt}
          style={styles.cover}
        />
      ) : null}
    </>
  );
  return onOpen ? (
    <Pressable accessibilityRole="button" onPress={onOpen}>
      {content}
    </Pressable>
  ) : (
    <View>{content}</View>
  );
}

/** What can be done about a post. Kept the same between renders, so a card is drawn once. */
export interface PostActions {
  /** Left out where liking and commenting are off: neither is shown. */
  onLike?: ((post: Post) => void) | undefined;
  onComments?: ((post: Post) => void) | undefined;
  onMore: (post: Post) => void;
  /** Opens a piece of news. */
  onNews?: ((post: Post) => void) | undefined;
  /** Opens one of a post's photos full screen. */
  onPhoto: (post: Post, photo: string) => void;
}

export interface PostCardProps {
  post: Post;
  /** "Just now", "Sun 6 Dec, 8:10 am". */
  when: string;
  /** The photos to ask for with this post's: its neighbours' too (`photoIds`). */
  together: readonly string[];
  actions: PostActions;
  /** Where the business's mark is, for its own posts. */
  mark?: string | undefined;
  /** Where a picture of the host's media library is. */
  coverUrl?: ((media: string) => string) | undefined;
}

export const PostCard = memo(function PostCard({
  post,
  when,
  together,
  actions,
  mark,
  coverUrl,
}: PostCardProps) {
  const { onLike, onComments, onNews } = actions;
  const shown = useShownPhotos(together);
  const where = post.group?.name ?? (post.news ? t("community.app.news") : null);
  const { likes, comments } = post;
  return (
    <View style={styles.card} testID={`post-${post.id}`}>
      <View style={styles.head}>
        <Face
          name={post.name}
          business={post.business}
          source={
            post.picture
              ? shown.data?.get(post.picture)?.small
              : post.business && mark
                ? { uri: mark }
                : undefined
          }
          onLapsed={() => shown.refetch?.()}
        />
        <View style={styles.who}>
          <Text weight="semibold" size="body">
            {post.yours && !post.business ? t("community.app.you") : post.name}
          </Text>
          <Text tone="muted" size="small">
            {[post.pinned ? t("community.app.pinned") : null, where, when]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </View>
        {post.news ? null : (
          <More label={t("community.app.more")} onPress={() => actions.onMore(post)} />
        )}
      </View>
      {post.news ? (
        <News
          post={post}
          news={post.news}
          coverUrl={coverUrl}
          onOpen={onNews && post.news.slug ? () => onNews(post) : undefined}
        />
      ) : (
        <>
          {post.words ? <Words words={post.words} /> : null}
          <PostPhotos
            ids={post.photos}
            by={post.name}
            shown={shown}
            onOpen={(photo) => actions.onPhoto(post, photo)}
          />
        </>
      )}
      {!post.news && onLike && onComments ? (
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t("community.app.like")}, ${
              likes.count === 1
                ? t("community.app.oneLike")
                : t("community.app.likes", { count: likes.count })
            }`}
            aria-pressed={likes.mine}
            onPress={() => onLike(post)}
            style={styles.action}
          >
            <Heart
              size={22}
              strokeWidth={2}
              color={likes.mine ? theme.color.primaryText : theme.color.text}
              fill={likes.mine ? theme.color.primaryText : "none"}
            />
            <Text weight="semibold" style={likes.mine ? styles.liked : null}>
              {String(likes.count)}
            </Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              comments.count === 1
                ? t("community.app.oneComment")
                : t("community.app.comments", { count: comments.count })
            }
            onPress={() => onComments(post)}
            style={styles.action}
          >
            <Icon icon={MessageCircle} size={22} />
            <Text weight="semibold">{String(comments.count)}</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.foot} />
      )}
    </View>
  );
});

export function CommentRow({
  comment,
  when,
  photo,
  onMore,
}: {
  comment: Comment;
  when: string;
  /** Its writer's picture, when there is one to see. */
  photo?: ShownPhoto | undefined;
  onMore: () => void;
}) {
  return (
    <View style={styles.comment} testID={`comment-${comment.id}`}>
      <Face name={comment.name} source={photo?.small} />
      <View style={styles.who}>
        <Text size="small">
          <Text weight="semibold" size="small">
            {comment.yours ? t("community.app.you") : comment.name}
          </Text>
          <Text tone="muted" size="small">{` · ${when}`}</Text>
        </Text>
        <Text>{comment.words}</Text>
      </View>
      <More label={t("community.app.moreComment")} onPress={onMore} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: theme.color.surface, borderRadius: 12, overflow: "hidden" },
  head: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingLeft: 14,
    paddingRight: theme.space.xs,
    paddingTop: theme.space.sm,
  },
  who: { flex: 1, minWidth: 0, gap: 1 },
  more: {
    width: theme.target,
    height: theme.target,
    alignItems: "center",
    justifyContent: "center",
  },
  words: {
    paddingHorizontal: 14,
    paddingTop: theme.space.sm,
    fontSize: theme.font.body,
    lineHeight: 22,
  },
  summary: { paddingTop: theme.space.xs },
  readAll: {
    minHeight: theme.target,
    justifyContent: "center",
    alignSelf: "flex-start",
    paddingHorizontal: 14,
  },
  cover: { width: "100%", aspectRatio: 4 / 3, marginTop: 12 },
  actions: { flexDirection: "row", paddingHorizontal: 6, paddingTop: theme.space.xs },
  action: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    minHeight: theme.target,
    minWidth: theme.target,
    paddingHorizontal: theme.space.sm,
  },
  liked: { color: theme.color.primaryText },
  foot: { height: 14 },
  comment: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
});
