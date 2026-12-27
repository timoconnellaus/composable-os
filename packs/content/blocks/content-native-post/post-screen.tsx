// One post, for the mobile app (stage 28): its title, date, cover and body as the public reads
// it (`usePost`: the published version only). An old address goes to the post's address now.
import type { ContentHooks } from "@composable-os/pack-content/client";
import { postDate } from "@composable-os/pack-content/client";
import { type ReactNode, useEffect, useRef } from "react";
import { Image, ScrollView, StyleSheet, View } from "react-native";
import { RichTextView } from "../content-native-rich-text/rich-text-view.tsx";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

/** Whether the host answered that there is no such post, and not that it could not be asked. */
const gone = (error: unknown) => (error as { code?: string } | null)?.code === "not_found";

export function PostScreen({
  content,
  slug,
  openUrl,
  mediaUrl,
  onRedirect,
  width,
  zone,
  back,
}: {
  content: Pick<ContentHooks, "usePost">;
  slug: string;
  openUrl: (url: string) => void;
  /** Absolute: `hostMediaUrl(hostUrl)`, the host's `/api/v1/media/<id>?w=<width>`. */
  mediaUrl: (id: string, width: number) => string;
  onRedirect: (slug: string) => void;
  /** The screen's width in device pixels, for the pictures. */
  width?: number;
  /**
   * The business's time zone (IANA, `Australia/Sydney`): the day the post's date is shown as,
   * wherever the phone is. Left out, the day on the phone.
   */
  zone?: string;
  /**
   * The way back, for a post opened over another screen: where it goes, and the title until the
   * post's own is read. Left out, the app draws its own.
   */
  back?: { label: string; title: string; onBack: () => void };
}) {
  const { data, isPending, error, refetch } = content.usePost(slug);
  const moved = data?.kind === "redirect" ? data.slug : null;
  // Said once the screen is drawn: the app then draws it again at the new address.
  const redirect = useRef(onRedirect);
  redirect.current = onRedirect;
  useEffect(() => {
    if (moved) redirect.current(moved);
  }, [moved]);
  const top = back ? (
    <BackHeader back={back.label} onBack={back.onBack} title={back.title} />
  ) : null;
  const said = (words: ReactNode) =>
    top ? (
      <ScrollView contentContainerStyle={styles.page}>
        {top}
        {words}
      </ScrollView>
    ) : (
      words
    );
  if (isPending) return said(<PageSkeleton shape="record" label="the post" />);
  if (error && !data && !gone(error)) {
    return said(
      <>
        <Text accessibilityRole="alert">
          We could not load this post. Check the connection and try again.
        </Text>
        {refetch ? <Button quiet label="Try again" onPress={() => void refetch()} /> : null}
      </>,
    );
  }
  if (!data) {
    return said(
      <Text accessibilityRole="alert">This post is not here. It may have moved or ended.</Text>,
    );
  }
  if (data.kind === "redirect") {
    return said(<Text style={styles.muted}>This post has moved.</Text>);
  }
  const v = data.values;
  const date = postDate(data, undefined, zone);
  return (
    <ScrollView contentContainerStyle={styles.page}>
      {back ? (
        <BackHeader
          back={back.label}
          onBack={back.onBack}
          title={v.title ?? back.title}
          line={[date, v.byline].filter(Boolean).join(" · ") || null}
        />
      ) : (
        <View style={styles.header}>
          <Text style={styles.title} accessibilityRole="header">
            {v.title}
          </Text>
          {date ? <Text style={styles.muted}>{date}</Text> : null}
          {v.byline ? <Text style={styles.muted}>{v.byline}</Text> : null}
        </View>
      )}
      {v.cover ? (
        <Image
          source={{ uri: mediaUrl(v.cover.media, width ?? 960) }}
          accessibilityLabel={v.cover.alt}
          style={styles.cover}
          resizeMode="cover"
        />
      ) : null}
      <RichTextView
        value={v.body}
        openUrl={openUrl}
        mediaUrl={mediaUrl}
        {...(width ? { width } : {})}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: theme.space.md, gap: theme.space.md },
  header: { gap: theme.space.xs },
  title: {
    fontSize: theme.font.title,
    fontWeight: "700",
    color: theme.color.text,
    fontFamily: theme.font.family,
  },
  muted: { color: theme.color.muted, fontFamily: theme.font.family, fontSize: theme.font.small },
  cover: { width: "100%", aspectRatio: 16 / 9, borderRadius: theme.radius },
});
