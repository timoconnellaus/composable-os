# ADR 2161: One feed, read where each thing is kept

Status: accepted, 2026-12-25 (stage 156). Adds to [ADR 2090](2090-records-people-make-for-each-other.md).

## Context

Home shows the gym's news, which is the Content pack's, among what the gym and its members post,
which is Community's. The two are separate packs, and a business may have either alone.

## Decision

1. **`x.community.feed` merges two lists by time** and copies neither. News is asked for through the
   host's public reads (`public.list`, `content.list`), so a story published, changed or taken down on
   the site is so on Home at the next read. A business without Content has a feed without news.
2. **News is a card, not a post.** Nobody likes, comments on or reports it, and it opens the story.
3. **The cursor is a moment.** A page stops at the time of its last card and names the cards already
   shown at that time. Each list is asked for what is at or before it, so nothing is missed or shown
   twice, whichever list it came from.
4. **A post has a time it shows from** (the circle's `from`). Until then it is nobody's but the
   staff's, by every door: the seam compares it at each read, and nothing runs at that time. A post
   with no time doesn't show.
5. **Pinned posts are the business's alone,** at most three, on top of the first page only, until the
   end of the day named in the business's own time zone.
6. **Whether posts may have photos is the business's** (the circle's `photos.on`), refused by the host
   where a member's record is made or changed. The business's own posts may always have them.

## Consequences

- Each page asks for a few more records than it shows, to know whether there is another.
- A post written before this has its time already: the pack has always set `at`.
- A piece of news and a post at the same moment are ordered by their ids.

## Considered

- **Copying each story into a post.** Likes and comments would come free, and every edit, unpublish
  and address change would have to follow it.
- **The phone merging two reads.** Each client would do it again, and an assistant would have neither
  the order nor the whole list.
- **Page numbers.** A post that arrives between two pages would move everything by one.
