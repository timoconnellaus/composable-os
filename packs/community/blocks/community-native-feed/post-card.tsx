// One post, and one comment, as everyone who may read it sees them (stage 149): who (first name
// and last initial, or the business), where and when, the words, and a like and the comments
// under it. Drawn to match .kim/mockups/gym/community/member-app.html (Home); photos are a later
// piece. Holds no state.
import type { Comment, Post } from "@composable-os/pack-community/client";
import { initials } from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { Ellipsis, Heart, MessageCircle } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { Icon } from "../native-base/icon.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

/** The circle beside a name: its initials, in the brand's colour for the business. */
export function Face({ name, business = false }: { name: string; business?: boolean }) {
  return (
    <View
      style={[styles.face, business ? styles.faceBusiness : null]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Text style={[styles.faceWords, business ? styles.faceBusinessWords : null]}>
        {initials(name)}
      </Text>
    </View>
  );
}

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

export function PostCard({
  post,
  when,
  onLike,
  onComments,
  onMore,
}: {
  post: Post;
  /** "Just now", "Sun 6 Dec, 8:10 am". */
  when: string;
  /** Left out where liking and commenting are off: neither is shown. */
  onLike?: (() => void) | undefined;
  onComments?: (() => void) | undefined;
  onMore: () => void;
}) {
  const where = post.group?.name ?? (post.business ? t("community.app.news") : null);
  const { likes, comments } = post;
  return (
    <View style={styles.card} testID={`post-${post.id}`}>
      <View style={styles.head}>
        <Face name={post.name} business={post.business} />
        <View style={styles.who}>
          <Text weight="semibold" size="body">
            {post.yours ? t("community.app.you") : post.name}
          </Text>
          <Text tone="muted" size="small">
            {[where, when].filter(Boolean).join(" · ")}
          </Text>
        </View>
        <More label={t("community.app.more")} onPress={onMore} />
      </View>
      <Text style={styles.words}>{post.words}</Text>
      {onLike && onComments ? (
        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t("community.app.like")}, ${
              likes.count === 1
                ? t("community.app.oneLike")
                : t("community.app.likes", { count: likes.count })
            }`}
            aria-pressed={likes.mine}
            onPress={onLike}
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
            onPress={onComments}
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
}

export function CommentRow({
  comment,
  when,
  onMore,
}: {
  comment: Comment;
  when: string;
  onMore: () => void;
}) {
  return (
    <View style={styles.comment} testID={`comment-${comment.id}`}>
      <Face name={comment.name} />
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
  face: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
    backgroundColor: theme.color.background,
    borderWidth: 1,
    borderColor: theme.color.border,
  },
  faceBusiness: { backgroundColor: theme.color.primary, borderColor: theme.color.primary },
  faceWords: { fontSize: 13, fontWeight: "600" },
  faceBusinessWords: { color: theme.color.onPrimary },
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
