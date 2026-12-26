# Stage 159: Group chats, and messages to the gym and a coach

Read first: [`AGENTS.md`](../../AGENTS.md), ADRs
[1070](../adr/1070-a-chat-is-between-people.md) (a chat is between people),
[2090](../adr/2090-records-people-make-for-each-other.md) (records people make for each other),
[2190](../adr/2190-a-groups-people-chat.md), [2191](../adr/2191-a-childs-place-in-a-chat-is-their-parents.md),
[2192](../adr/2192-alerts-for-a-chat.md),
[2193](../adr/2193-a-persons-chat-with-the-business-is-in-the-inbox.md) and
[2194](../adr/2194-a-private-chat-lasts-while-they-look-after-you.md); stages
[85](85-chat-between-people.md), which this builds and changes, [149](149-community.md) and
[148](148-alerts-on-the-phone.md); code: `packages/core/src/chat/`,
`packages/core/src/visibility/circle.ts`, `packs/community/chat.ts`, `packages/client/src/chats.ts`,
`blocks/native-chat/`.

Status: **spec agreed (owner, 2026-12-25)**, as piece 19 of the gym app plan (issue #1174).

## Goal

People in a class type, a challenge, an event or a club can chat together. A member can message the
gym, or their coach. The gym's own people answer from the admin. It is general: a trades business
turns the same thing on for a strata committee.

## What is built

1. **A group's chat.** The gym turns it on for each group of stage 149. The people in the group
   read and write; they can leave, unless everyone is in it. The gym's own people are marked
   "Staff".
2. **In a chat:** words, a photo, a like, a reply to one message, and taking back your own ("Priya
   deleted a message"). A web address opens outside the app.
3. **Message the gym:** one chat for each person, answered in Inbox beside their emails.
4. **A private chat** with whoever looks after you: a gym's coach. Open while they look after you.
   An admin opens one only for a reason both people read.
5. **Report, block, blocked words, a pause and the age rule** are stage 149's, the same code. A
   reported message goes to To check with five messages around it.
6. **A children's class's chat** holds parents and coaches, and says so at the top. A child is never
   in a group, in the search staff add people with, or in any chat. Any chat a parent is in for a
   child is one, so an adults' class one child books has no photos until the business allows them.
7. **Alerts** for each chat: every message, only replies to you, or none. Quiet hours hold them. A
   muted chat still counts what is new. An alert never carries the words.
8. **No signal:** a message shows at once with "Waiting to send", is kept on the phone, and is sent
   once.
9. **Leaving:** when a plan ends or somebody leaves, they stop reading at once. What they said
   stays.
10. **For staff:** Community, Chats (every group's chat, and your own private ones), who is in a
    group on the group's page, and the switches.

## Settings

| Setting | Where | Choices | Starts as |
| --- | --- | --- | --- |
| Chat in groups | Community, Settings | on, off (closes them all and keeps what was said) | off |
| Chat | each group | on, off | off |
| Who can write | each group | everyone in it, only staff | everyone |
| Photos in children's chats | Community, Settings | on, off | off |
| Delete old messages | Community, Settings | off, or after a number of months (24) | off |
| Message the gym | Settings, Inbox | on, off | on |
| Private chats with their coach | Settings, Inbox | on, off | on |

## Must wait for a lawyer

The age people can chat from, how long messages are kept, and photos of children. So chats, deleting
old messages (a reported one waits for its answer), and photos in a children's chat start switched
off for every business, each with the warning beside its switch.

## Not here

One member messaging another (left out on purpose), reply times, videos, voice; a photo to the gym
or a coach; staff sending a photo to a group from the admin; coaches answering the business's chat
(stage 85 step 4).

## Acceptance criteria

1. A message reaches everyone in the group once, on every phone they have, and nobody outside it by
   any tool.
2. A person under the age never appears in a member picker or a chat.
3. A message sent with no signal waits, sends once, and shows its place.
4. Reporting a message hides it and puts it in To check with five messages around it.
5. A coach who stops coaching someone can't open their chat.
6. It works in a gym and in a trades business (ADR 1910).

## Suggested build order

1. The host: a chat in the circle, chats with the business and with who looks after you, alerts.
2. The app and the admin.

## Status

- **Step 1** — built — PR #1355 — The host: a group's chat in the circle, children's places held by
  their parents, a person's chat with the business and private ones, opening and reports, alerts for
  each chat (ADRs 2190 to 2194, migration 2390, breaking: a rollback must not cross it)

- **Step 2** — built — PR #1355 — The app's Chats, opened from Home or an alert; Community's Chats,
  who is in a group, the switches and what was reported. Left: a real phone (alerts, the keyboard over
  a chat), and the lawyer's look at the age, the months kept and children's photos
