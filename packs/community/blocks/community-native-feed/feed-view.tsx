// The community in the app: everyone's posts and the business's news, newest first (stage 149).
// Chips narrow it, "Share something" opens a new post, and one sheet holds a post's comments, what
// can be done about one, and the reasons a report gives. Drawn to match
// .kim/mockups/gym/community/member-app.html (Home). It holds no data: feed-screen.tsx gives it.
import type { Comment, Post, Reason, Removed } from "@composable-os/pack-community/client";
import { OFFERED_REASONS } from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { ChevronRight, SquarePen, Users } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { Field, Form } from "../native-base/field.tsx";
import { Icon } from "../native-base/icon.tsx";
import { Banner, Notice, NoticeBar } from "../native-base/notice.tsx";
import { NoticeCard } from "../native-base/notice-card.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { CommentRow, PostCard } from "./post-card.tsx";

/** What the sheet is showing: a post's comments, what to do about one of them, or why. */
export type FeedSheet =
  | { step: "comments" }
  | { step: "menu"; of: "post" | "comment"; name: string; yours: boolean; business: boolean }
  | { step: "reasons"; of: "post" | "comment" };

export interface FeedViewProps {
  title: string;
  chips: { key: string; label: string }[];
  chip: string;
  onChip: (key: string) => void;
  onGroups: () => void;
  /** Left out for someone who may not post now. */
  onShare?: (() => void) | undefined;
  /** Why they may not, or that only news is on. */
  notice?: { title: string; line?: string | null } | null;
  removed: Removed[];
  onAskAgain: (removed: Removed) => void;
  loading: boolean;
  problem?: { message: string; onTryAgain: () => void } | null;
  posts: { post: Post; when: string }[];
  /** Under the posts: the next page of them. */
  older?: ReactNode;
  replies: boolean;
  onLike: (post: Post) => void;
  onComments: (post: Post) => void;
  onMore: (post: Post) => void;
  sheet: FeedSheet | null;
  onCloseSheet: () => void;
  comments: { comment: Comment; when: string }[] | null;
  mayComment: boolean;
  onMoreComment: (comment: Comment) => void;
  draft: string;
  onDraft: (words: string) => void;
  onSend: () => void;
  busy: boolean;
  /** What the sheet's last press was refused with. */
  refused?: string | null;
  onReport: () => void;
  onReason: (reason: Reason) => void;
  onBlock: () => void;
  onDelete: () => void;
  toast?: { message: string; onUndo?: (() => void) | undefined } | null;
}

/** The posts of one page: the first, or an older one under it. */
export function Posts({
  posts,
  replies,
  onLike,
  onComments,
  onMore,
}: Pick<FeedViewProps, "posts" | "replies" | "onLike" | "onComments" | "onMore">) {
  return (
    <>
      {posts.map(({ post, when }) => (
        <PostCard
          key={post.id}
          post={post}
          when={when}
          onLike={replies ? () => onLike(post) : undefined}
          onComments={replies ? () => onComments(post) : undefined}
          onMore={() => onMore(post)}
        />
      ))}
    </>
  );
}

function Option({
  label,
  line,
  danger,
  onPress,
}: {
  label: string;
  line?: string;
  danger?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.option}>
      <View style={styles.optionWords}>
        <Text weight="semibold" size="body" tone={danger ? "danger" : "default"}>
          {label}
        </Text>
        {line ? (
          <Text tone="muted" size="small">
            {line}
          </Text>
        ) : null}
      </View>
      <Icon icon={ChevronRight} tone="muted" />
    </Pressable>
  );
}

function SheetContent(props: FeedViewProps & { sheet: FeedSheet }) {
  const { sheet, refused, busy } = props;
  const said = refused ? <Banner tone="attention" message={refused} /> : null;
  if (sheet.step === "menu") {
    const post = sheet.of === "post";
    return (
      <View>
        {said}
        {sheet.yours ? (
          <Option
            danger
            label={t(post ? "community.app.deletePost" : "community.app.deleteComment")}
            line={t(post ? "community.app.deletePostLine" : "community.app.deleteCommentLine")}
            onPress={props.onDelete}
          />
        ) : (
          <>
            <Option
              label={t(post ? "community.app.reportPost" : "community.app.reportComment")}
              onPress={props.onReport}
            />
            {sheet.business ? null : (
              <Option
                label={t("community.app.block", { name: sheet.name })}
                line={t("community.app.blockLine")}
                onPress={props.onBlock}
              />
            )}
          </>
        )}
      </View>
    );
  }
  if (sheet.step === "reasons") {
    return (
      <View>
        <View style={styles.reasonLine}>
          <Text tone="muted">{t("community.app.reportLine")}</Text>
          {said}
        </View>
        {OFFERED_REASONS.map((reason) => (
          <Option
            key={reason.value}
            label={reason.label}
            onPress={() => props.onReason(reason.value)}
          />
        ))}
      </View>
    );
  }
  return (
    <View style={styles.comments}>
      {props.comments === null ? (
        <Text tone="muted">{t("community.app.loading")}</Text>
      ) : props.comments.length ? (
        props.comments.map(({ comment, when }) => (
          <CommentRow
            key={comment.id}
            comment={comment}
            when={when}
            onMore={() => props.onMoreComment(comment)}
          />
        ))
      ) : (
        <Text tone="muted">{t("community.app.noComments")}</Text>
      )}
      {props.mayComment ? (
        <Form onSubmit={props.onSend}>
          <Field
            label={t("community.app.addComment")}
            need="required"
            missing={t("community.app.commentMissing")}
            value={props.draft}
            maxLength={2000}
            multiline
            error={refused ?? null}
            onChangeText={props.onDraft}
          />
          <Button submit label={t("community.app.send")} busy={busy} />
        </Form>
      ) : (
        said
      )}
    </View>
  );
}

const titleOf = (sheet: FeedSheet): string =>
  sheet.step === "comments"
    ? t("community.app.commentsTitle")
    : sheet.step === "reasons"
      ? t("community.app.whatsWrong")
      : sheet.yours
        ? t("community.app.you")
        : sheet.name;

export function FeedView(props: FeedViewProps) {
  const { chips, chip, notice, problem, toast, sheet, posts } = props;
  return (
    <View style={styles.root}>
      <View style={styles.page}>
        <Screen>
          <View style={styles.top}>
            <Text accessibilityRole="header" style={styles.title}>
              {props.title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("community.app.groupsOpen")}
              onPress={props.onGroups}
              style={styles.groups}
            >
              <Icon icon={Users} />
            </Pressable>
          </View>
          {chips.length > 1 ? (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
              <View style={styles.chips} accessibilityRole="tablist">
                {chips.map(({ key, label }) => (
                  <Pressable
                    key={key}
                    accessibilityRole="tab"
                    aria-selected={key === chip}
                    onPress={() => props.onChip(key)}
                    style={[styles.chip, key === chip ? styles.chipOn : null]}
                  >
                    <Text
                      weight="semibold"
                      style={[styles.chipWords, key === chip ? styles.chipOnWords : null]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          ) : null}
          {notice ? <NoticeCard title={notice.title} line={notice.line} /> : null}
          {props.onShare ? (
            <Pressable accessibilityRole="button" onPress={props.onShare} style={styles.share}>
              <Icon icon={SquarePen} />
              <Text tone="muted" size="body">
                {t("community.app.share")}
              </Text>
            </Pressable>
          ) : null}
          {props.removed.map((one) => (
            <View key={one.id} style={styles.removed}>
              <Text weight="semibold">
                {t(
                  one.kind === "post"
                    ? "community.app.removedPost"
                    : "community.app.removedComment",
                )}
              </Text>
              <Text tone="muted" numberOfLines={2}>
                {one.words}
              </Text>
              {one.asked === "no" ? (
                <Button
                  quiet
                  label={t("community.app.askAgain")}
                  onPress={() => props.onAskAgain(one)}
                />
              ) : (
                <Text size="small">
                  {t(one.asked === "waiting" ? "community.app.asked" : "community.app.answered")}
                </Text>
              )}
            </View>
          ))}
          {problem ? (
            <>
              <Banner tone="attention" message={problem.message} />
              <Button quiet label={t("community.app.tryAgain")} onPress={problem.onTryAgain} />
            </>
          ) : props.loading ? (
            <Text tone="muted" accessibilityLiveRegion="polite">
              {t("community.app.loading")}
            </Text>
          ) : posts.length ? (
            <Posts {...props} />
          ) : (
            <EmptyState
              title={t(chip === "news" ? "community.app.emptyNews" : "community.app.empty")}
              line={t("community.app.emptyLine")}
              action={
                props.onShare && chip !== "news"
                  ? { label: t("community.app.share"), onPress: props.onShare }
                  : null
              }
            />
          )}
          {props.older}
        </Screen>
      </View>
      {toast ? (
        toast.onUndo ? (
          <NoticeBar
            message={toast.message}
            action={t("community.app.undo")}
            noticeOnAction={toast.onUndo}
          />
        ) : (
          <View style={styles.toast} accessibilityLiveRegion="polite">
            <Notice message={toast.message} hasAction={false} />
          </View>
        )
      ) : null}
      <Sheet
        open={sheet !== null}
        onClose={props.onCloseSheet}
        {...(sheet ? { title: titleOf(sheet) } : {})}
      >
        {sheet ? <SheetContent {...props} sheet={sheet} /> : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.color.background },
  page: { flex: 1, minHeight: 0 },
  top: { flexDirection: "row", alignItems: "center", minHeight: theme.target },
  title: {
    flex: 1,
    fontSize: theme.font.title,
    fontWeight: theme.font.headingWeight,
    textTransform: theme.font.headingCase,
    fontFamily: theme.font.headingFamily,
  },
  groups: {
    width: theme.target,
    height: theme.target,
    alignItems: "center",
    justifyContent: "center",
  },
  // As tall as its chips: a horizontal scroller takes the free height of a short feed.
  chipRow: { flexGrow: 0 },
  chips: { flexDirection: "row", gap: theme.space.sm },
  chip: {
    minHeight: theme.target,
    justifyContent: "center",
    paddingHorizontal: 15,
    borderRadius: 24,
    backgroundColor: theme.color.surface,
  },
  chipOn: { backgroundColor: theme.color.text },
  chipWords: { fontSize: 14 },
  chipOnWords: { color: theme.color.background },
  share: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 60,
    paddingHorizontal: 14,
    backgroundColor: theme.color.surface,
    borderRadius: 12,
  },
  removed: {
    gap: theme.space.sm,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: theme.color.border,
  },
  toast: { paddingHorizontal: theme.space.md, paddingTop: theme.space.sm, paddingBottom: 12 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 54,
    borderTopWidth: 1,
    borderTopColor: theme.color.border,
  },
  optionWords: { flex: 1, minWidth: 0, gap: 2, paddingVertical: theme.space.sm },
  reasonLine: { gap: theme.space.sm, paddingBottom: theme.space.md },
  comments: { gap: theme.space.md },
});
