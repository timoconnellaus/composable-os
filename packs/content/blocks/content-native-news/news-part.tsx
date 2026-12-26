// The newest posts of one category, as a section of a phone app's tab (a gym's Home): its heading
// and up to three rows, each opening the post to read over the tab. Which posts are published is
// the host's (`usePosts`: published versions only). A business with no such category, or nothing
// posted in it yet, has no section at all. Follows the owner's drawing
// (.kim/mockups/gym/five-tabs/, screen "home").
//
//   home: [newsPart({ content, openUrl, mediaUrl, zone })]     (memberTabs, of the Bookings pack)
import type { ContentHooks, PublicPost } from "@composable-os/pack-content/client";
import { postDate } from "@composable-os/pack-content/client";
import { type ComponentProps, useState } from "react";
import { PostScreen } from "../content-native-post/post-screen.tsx";
import { Button } from "../native-base/button.tsx";
import { GroupHeading } from "../native-base/group-heading.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { List } from "../native-base/list.tsx";
import type { TabPart, TabPartContext } from "../native-base/tab-parts.tsx";
import { Text } from "../native-base/text.tsx";

/** How many posts the section shows. */
const NEWEST = 3;

export interface NewsProps
  extends Pick<ComponentProps<typeof PostScreen>, "openUrl" | "mediaUrl" | "width" | "zone"> {
  content: Pick<ContentHooks, "useCategories" | "usePost" | "usePosts">;
  /** The category's address: the one a gym starts with is `news`. */
  category?: string;
  /** The section's heading. */
  heading?: string;
}

/**
 * Opens one post over a tab, for a list of another pack's that has the news in it (a gym's feed):
 *
 *   communityPart({ …, openNews: newsOpener({ content, openUrl, mediaUrl }) })
 */
export function newsOpener({
  content,
  heading = "News",
  ...post
}: Omit<NewsProps, "category">): (slug: string, context: TabPartContext) => void {
  return (slug, { from, show }) =>
    show((onBack) => (
      <PostOver
        content={content}
        slug={slug}
        back={{ label: from, title: heading, onBack }}
        {...post}
      />
    ));
}

/** The news as a part of a tab. */
export function newsPart(props: NewsProps): TabPart {
  return { key: "content.news", render: (context) => <News {...props} context={context} /> };
}

function News({
  content,
  category = "news",
  heading = "News",
  context,
  ...post
}: NewsProps & { context: TabPartContext }) {
  const categories = content.useCategories();
  const id = categories.data?.categories.find((c) => c.slug === category)?.id;
  if (categories.error) {
    return <NotLoaded heading={heading} onAgain={() => void categories.refetch?.()} />;
  }
  if (!id) return null;
  const show = newsOpener({ content, heading, ...post });
  const open = (slug: string) => show(slug, context);
  return <Posts content={content} category={id} heading={heading} zone={post.zone} open={open} />;
}

/** A post's second line: its summary, else its date. */
function lineOf(post: PublicPost, zone: string | undefined): string {
  return post.values.excerpt || postDate(post, undefined, zone);
}

function Posts({
  content,
  category,
  heading,
  zone,
  open,
}: {
  content: Pick<ContentHooks, "usePosts">;
  category: string;
  heading: string;
  zone: string | undefined;
  open: (slug: string) => void;
}) {
  const posts = content.usePosts({
    limit: NEWEST,
    filter: { field: "category", op: "eq", value: category },
  });
  if (posts.error) return <NotLoaded heading={heading} onAgain={() => void posts.refetch?.()} />;
  const items = posts.data?.items ?? [];
  if (!items.length) return null;
  return (
    <>
      <GroupHeading label={heading} hasCount={false} />
      <List>
        {items.map((post, i) => {
          const { slug, title } = post.values;
          const line = lineOf(post, zone);
          return (
            <ItemRow
              key={post.id}
              title={title ?? heading}
              hasDetail={Boolean(line)}
              detail={line}
              hasStatus={false}
              divider={i > 0}
              {...(slug ? { onPress: () => open(slug) } : {})}
            />
          );
        })}
      </List>
    </>
  );
}

function NotLoaded({ heading, onAgain }: { heading: string; onAgain: () => void }) {
  return (
    <>
      <GroupHeading label={heading} hasCount={false} />
      <Text tone="muted">We could not load the news.</Text>
      <Button quiet label="Try again" onPress={onAgain} />
    </>
  );
}

/** A post over the tab, with the way back to it. */
function PostOver({ slug: first, ...post }: Omit<ComponentProps<typeof PostScreen>, "onRedirect">) {
  // A post whose address changed answers with the one it has now.
  const [slug, setSlug] = useState(first);
  return <PostScreen {...post} slug={slug} onRedirect={setSlug} />;
}
