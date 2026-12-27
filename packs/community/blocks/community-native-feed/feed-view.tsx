// The community in the app: everyone's posts and the business's news, newest first (stage 149), as
// a list that draws only what is near the glass (stage 156). Chips narrow it, "Share something"
// opens a new post, and one sheet holds a post's comments, what can be done about one, and the
// reasons a report gives. What the rest of a tab holds goes `above` it. Drawn to match
// .kim/mockups/gym/home-feed/member-app.html (Home). It holds no data: feed-screen.tsx gives it.
import type { ShownPhoto } from "@composable-os/client";
import type { Comment, Reason, Removed } from "@composable-os/pack-community/client";
import { OFFERED_REASONS } from "@composable-os/pack-community/client";
import { t } from "@composable-os/pack-community/messages";
import { ChevronRight, Image } from "lucide-react-native";
import { type ReactElement, type ReactNode, useCallback } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { Face } from "../native-base/face.tsx";
import { Field, Form } from "../native-base/field.tsx";
import { Icon } from "../native-base/icon.tsx";
import { Banner, Notice, NoticeBar } from "../native-base/notice.tsx";
import { NoticeCard } from "../native-base/notice-card.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { ScreenTop } from "../native-base/screen.tsx";
import { ScreenList } from "../native-base/screen-list.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";
import { CommentRow, type PostActions, PostCard, type PostCardProps } from "./post-card.tsx";

/** What the sheet is showing: a post's comments, what to do about one of them, or why. */
export type FeedSheet =
  | { step: "comments" }
  | { step: "menu"; of: "post" | "comment"; name: string; yours: boolean; business: boolean }
  | { step: "reasons"; of: "post" | "comment" };

/** A row of the list: a post, or a card another pack puts among them (an event, a challenge). */
export type FeedRow =
  | Pick<PostCardProps, "post" | "when" | "together">
  | { card: ReactElement; key: string };

const keyOf = (row: FeedRow) => ("card" in row ? row.key : row.post.id);

export interface FeedViewProps {
  /** What goes over the feed: a tab's title and all else on it, or the feed's own title. */
  above: ReactNode;
  chips: { key: string; label: string }[];
  chip: string;
  onChip: (key: string) => void;
  /** Opens the groups, the people blocked and how to reach the business. */
  onGroups?: (() => void) | undefined;
  /** Left out for someone who may not post now. */
  onShare?: (() => void) | undefined;
  /** Who is posting, beside "Share something". */
  you: { name: string; photo?: ShownPhoto | undefined };
  /** A post may have photos. */
  mayAddPhotos: boolean;
  /** Why they may not post. */
  notice?: { title: string; line?: string | null } | null;
  /** Since when, for posts kept on the phone from before the signal went. */
  kept?: string | null;
  removed: Removed[];
  onAskAgain: (removed: Removed) => void;
  loading: boolean;
  problem?: { message: string; onTryAgain: () => void } | null;
  /** The same rows between renders until one changes, and so are `actions`: a card is drawn once. */
  rows: readonly FeedRow[];
  actions: PostActions;
  mark?: string | undefined;
  coverUrl?: ((media: string) => string) | undefined;
  /** The person is near the last post. */
  onEnd?: (() => void) | undefined;
  refreshing?: boolean;
  onRefresh?: (() => void) | undefined;
  /** Under the posts: more are coming, or could not. */
  below?: ReactNode;
  sheet: FeedSheet | null;
  onCloseSheet: () => void;
  comments: { comment: Comment; when: string; photo?: ShownPhoto | undefined }[] | null;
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
  /** A screen opened from the feed, which is kept under it where they left it. */
  over?: ReactNode;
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
        <PageSkeleton inPage shape="list" label={t("community.app.commentsTitle")} />
      ) : props.comments.length ? (
        props.comments.map(({ comment, when, photo }) => (
          <CommentRow
            key={comment.id}
            comment={comment}
            when={when}
            photo={photo}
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

function Chips({ chips, chip, onChip, onGroups }: FeedViewProps) {
  if (!chips.length && !onGroups) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chipRow}>
      <View style={styles.chips}>
        {chips.length ? (
          <View style={styles.chips} accessibilityRole="tablist">
            {chips.map(({ key, label }) => (
              <Pressable
                key={key}
                accessibilityRole="tab"
                aria-selected={key === chip}
                onPress={() => onChip(key)}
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
        ) : null}
        {onGroups ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t("community.app.groupsOpen")}
            onPress={onGroups}
            style={[styles.chip, styles.groups]}
          >
            <Text weight="semibold" style={styles.chipWords}>
              {t("community.app.groups")}
            </Text>
          </Pressable>
        ) : null}
      </View>
    </ScrollView>
  );
}

/** Everything over the first post. */
function Head(props: FeedViewProps) {
  const { chip, notice, problem, you } = props;
  return (
    <View style={styles.head}>
      {props.above}
      <Chips {...props} />
      {notice ? <NoticeCard title={notice.title} line={notice.line} /> : null}
      {props.onShare ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("community.app.share")}
          onPress={props.onShare}
          style={styles.share}
        >
          <Face name={you.name} source={you.photo?.small} />
          <Text tone="muted" size="body" style={styles.shareWords}>
            {t("community.app.share")}
          </Text>
          {props.mayAddPhotos ? <Icon icon={Image} /> : null}
        </Pressable>
      ) : null}
      {props.kept ? (
        <Text tone="muted" accessibilityLiveRegion="polite">
          {props.kept}
        </Text>
      ) : null}
      {props.removed.map((one) => (
        <View key={one.id} style={styles.removed}>
          <Text weight="semibold">
            {t(one.kind === "post" ? "community.app.removedPost" : "community.app.removedComment")}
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
        <PageSkeleton shape="feed" label={t("community.app.posts")} />
      ) : props.rows.some((row) => "post" in row) ? null : (
        <EmptyState
          title={t(chip === "news" ? "community.app.emptyNews" : "community.app.empty")}
          line={t("community.app.emptyLine")}
        />
      )}
    </View>
  );
}

/** The title of a feed that is a screen of its own. */
export const FeedTitle = ({ title }: { title: string }) => (
  <ScreenTop title={title}>{null}</ScreenTop>
);

export function FeedView(props: FeedViewProps) {
  const { actions, mark, coverUrl, toast, sheet, over } = props;
  const draw = useCallback(
    (row: FeedRow) =>
      "card" in row ? (
        row.card
      ) : (
        <PostCard {...row} actions={actions} mark={mark} coverUrl={coverUrl} />
      ),
    [actions, mark, coverUrl],
  );
  return (
    <View style={styles.root}>
      <View style={over ? styles.behind : styles.page} aria-hidden={Boolean(over)}>
        <ScreenList
          above={<Head {...props} />}
          rows={props.rows}
          keyOf={keyOf}
          draw={draw}
          below={props.below}
          onEnd={props.onEnd}
          refreshing={props.refreshing}
          onRefresh={props.onRefresh}
        />
      </View>
      {over ? <View style={styles.page}>{over}</View> : null}
      {toast && !over ? (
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
  behind: { display: "none" },
  head: { gap: theme.space.md },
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
  groups: { borderWidth: 1, borderColor: theme.color.border, backgroundColor: "transparent" },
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
  shareWords: { flex: 1, minWidth: 0 },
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
