# Stage 149: Community, posts, likes and comments

Read first: [`AGENTS.md`](../../AGENTS.md), ADRs
[2090](../adr/2090-records-people-make-for-each-other.md) (records people make for each other),
[0244](../adr/0244-visibility-enforced-at-one-seam.md),
[0439](../adr/0439-what-a-customer-reads-through-their-own-records.md),
[0447](../adr/0447-the-signed-in-scope.md),
[0980](../adr/0980-general-and-domain-packs.md); stage [42](42-courses.md), which left community
out; code: `packages/core/src/visibility/`, `packs/reviews`.

Status: **spec agreed (owner, 2026-12-25)**, as piece 09 of the gym app plan.

## Goal

Members and the gym post, like and comment, to everyone or to a group. Anything reported is hidden
until staff look. The gym can switch it off. It is a general pack: any business with members can
turn it on.

## What is built

1. **Groups** (`community.group`): a name, who runs it, who is in it (everyone, people who book a
   class type, or people who join) and whether members post in it.
2. **Posts, comments and likes.** Up to 2,000 letters. One like per person per post. The gym posts
   as the gym.
3. **What others see of a person:** first name and last initial, copied when the post is made.
   Never a link to their record, an email or a number.
4. **The scope** for people in a group, in the visibility seam (ADR 2090).
5. **Who takes part:** people with a live plan or pass who are not marked as a child.
6. **Report** on every post and comment, with five reasons. It is hidden for the reporter at once,
   and for everyone after the gym's number of reports. The person reported is not told who.
7. **Block** a person: neither sees the other's posts and comments.
8. **Blocked words:** a starter list in a data file, which the gym adds to and takes from.
9. **To check**, on Today and under Community: Remove it, Put it back, or Remove and pause for 7
   days. The author is told in one plain line and can ask again.
10. **House rules**, shown once before a first post.
11. No approval before a post shows. The author can delete their own, with Undo for 10 seconds.
12. **Access ends** the day the plan or pass ends. Erasing a person removes what they made.

## Settings

| Setting | Choices | Starts as |
| --- | --- | --- |
| Members' posts | on, off (the gym's news stays) | off |
| Like and comment | on, off | on |
| Post to Home | on, off | on |
| Only people with a plan or pass | on, off | on |
| Hide a post for everyone after | 1, 2 or 3 reports | 2 |
| Who looks at reports | chosen staff | the admins |
| Blocked words, house rules | the gym's own | a starter list and three rules |

## Must wait for a lawyer

The age rule, and who is responsible for what members post. Until a lawyer has looked, members'
posts start switched off for every gym, new ones included, and the settings page says so beside the
switch.

## Not here

Photos (pieces 10 and 16), group chats (piece 19: stage [159](159-group-chats.md)), shout-outs (49), one member messaging another (left
out on purpose), and the Home feed that puts posts beside what's on (16).

## Acceptance criteria

1. Member A sees member B's post as "Tom F", likes it once however often they press, and cannot find
   anything else about B by any tool.
2. A post to Run Club is not readable by someone outside it, by address, search or AI.
3. Two reports hide it for all. Put it back shows it again with its likes.
4. Someone under the age gets no feed, and an AI cannot post for them.
5. Apple's four needs for members' content are there: a filter, a report with an answer, a block,
   and the gym's contact details.
6. The pack works in a gym and in a trades business (ADR 1910).

## Suggested build order

1. The scope (ADR 2090).
2. The pack, its screens and the gym.

**Since stage 156 (2026-12-25)** the feed is on Home with news and photos, others see the writer's
picture beside a post, and staff post from Your posts in Community.

## Status

- **Step 1** — built — PR #1321 — The scope: the `circle`
  declaration, the seam's rules, `circle.standing` and `circle.replies`, with isolation tests
  (ADR 2090, no migration)

- **Step 2** — built — PR #1321 — The pack, its screens and the
  gym: posts, comments, likes, groups, reports, blocks, blocked words, house rules, To check and
  the settings, off for every business. Left: the feed's place in the member app's tabs and
  photos in posts (16), and the lawyer's look at the age rule and at who answers for members' posts

- **Step 3** — built — PR #1345 — Photos to check: a photo someone in it wants down is listed under
  To check and on Today, to put back or delete, and the switch for children sharing photos is in the
  settings, off. Left for 16: pausing whoever added a photo
