# Stage 156: The Home feed

Read first: [`AGENTS.md`](../../AGENTS.md); stages [141](141-five-tabs-and-one-look.md),
[149](149-community.md) and [150](150-members-photos.md); ADRs
[2160](../adr/2160-people-choose-to-be-shown-to-each-other.md),
[2161](../adr/2161-one-feed-read-where-it-is-kept.md),
[2162](../adr/2162-a-part-that-scrolls-the-whole-tab.md); mock-up
`.kim/mockups/gym/home-feed/member-app.html`.

Status: **spec agreed (owner, 2026-12-25)**, as piece 16 of the gym app plan (issues #1171 and #233).

## Goal

Home in the member app is where the gym's news and what people post are read, with photos, in one
list. A person chooses where others see them, and a class shows who is going.

## What is built

1. **One list, newest first:** news from the Content pack, the gym's own posts, members' posts for
   everyone, and posts of the groups the person is in. Twenty at a time, more on scrolling, and a
   pull reads it again. News is read where it is, never copied.
2. **Pinned gym posts** on top until the end of the day staff choose, three at the most.
3. **Chips:** All, News, then each group the person is in. A last chip, Groups, opens the groups to
   join, the people blocked and how to reach the gym (there since stage 149).
4. **The post card:** the writer's picture or the gym's mark, name, group and time; the words, four
   lines then "More"; photos at their own shape up to 4:5; like, comments, and the menu.
5. **Share something:** the words, up to four photos, and who sees it. "Anyone in the photo needs to
   be OK with it."
6. **Slots for an event and a challenge** open now (pieces 43 and 44 give the cards), under the
   newest post. Nothing is drawn while there are none.
7. **What others see**, in Account: three switches, all off to start: On class lists, On challenge
   boards, In shout-outs. Under 18, there is no such page and nobody is shown.
8. **Who's going** on a class: up to five faces and "8 going".
9. **Staff post to Home** from Community in the staff app: to everyone or a group, now or at a time,
   pinned until a date; and change or take down what they posted.
10. **With members' posts off** Home keeps the next booking, news, the gym's posts, events and
    challenges, and drops the box and members' posts.

## Settings

| Setting | Choices | Starts as |
| --- | --- | --- |
| Share photos (Community) | on, off | on |
| Who's going on a class (Class settings) | shown, hidden | shown |

## Deviations and choices

- **Staff post from the staff app alone.** The plan also has them post from the member app. That app
  signs in members and has no staff session, so a coach there posts as themselves. The staff app
  works on a phone.
- **"8 going" counts the people who said yes** to class lists, never how many are booked: a count
  beside five names would otherwise tell on the rest. How full a class is stays with "Places left".
- **Someone who takes no part** (no plan, under age) reads the news on Home and is told nothing about
  the rest. On a screen of its own the feed says why, as before.
- **Older pages stay as they were read** until the list is pulled down or the person does something
  that changes it.
- A class's list is asked for when its page is opened, not for every class on the timetable.

## Must wait for a lawyer

As stage 149: members' posts start off for every gym, and the settings page says why. People under 18
are never shown, with or without photos.

## Not here

Reported photos in To check and the switch for children's photos (stages 149 and 150), group chats
(19), events and challenges (43, 44), challenge boards and shout-outs themselves (44, 49: their
switches are kept here), and which news a phone alert opens.

## Acceptance criteria

1. A person in no group sees everyone's posts and the news in time order, and nothing from a group.
2. A hidden post leaves on the next refresh, and its photo stops opening.
3. Turning off "On class lists" takes the person off every class at once.
4. The feed opens on the last posts it read with no signal, and says since when.
5. Two hundred posts with photos scroll smoothly on a three year old phone, and VoiceOver reads each
   card in order.

## Suggested build order

1. The host: pictures beside posts, who is going, posts for later and photos that can be off.
2. The feed, its phone screens and the member app.
3. Staff posting, and the settings.

## Status

- **Step 1** — built — branch `claude/project-thread-wmfoqn` — The circle's `from`, `photos` and
  `shows`, `circle.pictures` and `circle.going`, and `capacity.goingSetting` (ADRs 2160 and 2161, no
  migration)

- **Step 2** — built — branch `claude/project-thread-wmfoqn` — The feed on Home with news, photos,
  pinned posts and older pages, What others see, who's going, and the last posts kept for no signal
  (ADR 2162). Left: a try on a real phone (scrolling two hundred posts with photos, VoiceOver, the
  camera)

- **Step 3** — built — branch `claude/project-thread-wmfoqn` — Your posts in the staff app, the
  Share photos switch and the who's going setting. Its screen had no drawing, so the owner looks at
  it

## Questions for the owner

None open.
