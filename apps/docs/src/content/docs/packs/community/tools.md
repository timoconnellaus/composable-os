---
title: "Community: operations and tools"
sidebar:
  label: "Operations and tools"
  order: 2
editUrl: false
---

Each tool is called as `x.community.<tool>`. Its description is the one a model reads. Input and output are the tool's schemas.

## Tools

### feed

For the signed-in customer: Home's one list, newest first: the business's news and posts, and what people posted to everyone or to a group they are in, with how many liked and commented. Pinned posts come first on the first page. `only` narrows it to the business's news or to one group. A post says its author's first name, last initial and picture and nothing else about them. Also says whether this person may post now, and which of their own posts were removed. Someone who does not take part gets the news alone. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `only` | object |   |   |   |
| `cursor` | string |   | max length 4000 | nextCursor from the page before |
| `limit` | integer |   | ≥ 1, ≤ 50, default `20` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `you` | object | yes |   |   |
| `you.on` | boolean | yes |   | People's posts are switched on |
| `you.refusal` | `"age"`, `"no_plan"` or null | yes |   | Why this person takes no part, or null |
| `you.pausedUntil` | string or null | yes |   |   |
| `you.toEveryone` | boolean | yes |   | A post may be for everyone |
| `you.replies` | boolean | yes |   | Liking and commenting are on |
| `you.photos` | boolean | yes |   | A post may have photos |
| `you.name` | string | yes |   | How others see them |
| `you.houseRules` | string or null | yes |   | Shown before a first post; null once read |
| `you.contact` | string or null | yes |   | How to reach the business |
| `posts` | array of object | yes |   |   |
| `posts[].id` | string | yes |   |   |
| `posts[].words` | string | yes |   |   |
| `posts[].name` | string | yes |   | Who posted it: "Tom F", or the business |
| `posts[].business` | boolean | yes |   | Posted by the business |
| `posts[].picture` | string or null | yes |   | The writer's picture (mfl_…): photo.open opens it |
| `posts[].group` | object or null | yes |   |   |
| `posts[].group.id` | string | yes |   |   |
| `posts[].group.name` | string | yes |   |   |
| `posts[].at` | string or null | yes |   |   |
| `posts[].yours` | boolean | yes |   |   |
| `posts[].pinned` | boolean | yes |   | Kept on top by the business |
| `posts[].photos` | array of string | yes |   | Its photos (mfl_…), in order: photo.open opens them |
| `posts[].news` | object or null | yes |   | Set on news from the business's site, which nobody likes or comments on |
| `posts[].news.title` | string | yes |   |   |
| `posts[].news.slug` | string or null | yes |   | Where it is read: content.get |
| `posts[].news.cover` | object or null | yes |   |   |
| `posts[].news.cover.media` | string | yes |   |   |
| `posts[].news.cover.alt` | string | yes |   |   |
| `posts[].likes` | object | yes |   |   |
| `posts[].likes.count` | number | yes |   |   |
| `posts[].likes.mine` | boolean | yes |   |   |
| `posts[].comments` | object | yes |   |   |
| `posts[].comments.count` | number | yes |   |   |
| `posts[].comments.mine` | boolean | yes |   |   |
| `removed` | array of object | yes |   |   |
| `removed[].kind` | `"post"`, `"comment"`, `"message"` | yes |   |   |
| `removed[].id` | string | yes |   |   |
| `removed[].words` | string | yes |   |   |
| `removed[].asked` | `"no"`, `"waiting"`, `"answered"` | yes |   | Whether they asked for another look, and whether it stayed removed |
| `nextCursor` | string or null | yes |   |   |

### comments

For the signed-in customer: the comments on one post they may read, oldest first, each with its author's first name, last initial and picture. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `postId` | string | yes | min length 1, max length 64 |   |
| `cursor` | string |   | max length 1000 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `comments` | array of object | yes |   |   |
| `comments[].id` | string | yes |   |   |
| `comments[].words` | string | yes |   |   |
| `comments[].name` | string | yes |   |   |
| `comments[].picture` | string or null | yes |   | The writer's picture (mfl_…), when they have one |
| `comments[].at` | string or null | yes |   |   |
| `comments[].yours` | boolean | yes |   |   |
| `nextCursor` | string or null | yes |   |   |

### groups

For the signed-in customer: the groups they are in and the ones they could join, with who runs each. Never who else is in one. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `groups` | array of object | yes |   |   |
| `groups[].id` | string | yes |   |   |
| `groups[].name` | string | yes |   |   |
| `groups[].lead` | string or null | yes |   | Who runs it |
| `groups[].people` | `"everyone"`, `"rule"`, `"join"` | yes |   |   |
| `groups[].youPost` | boolean | yes |   | You are in it, and people in it post there |
| `groups[].youAreIn` | boolean | yes |   |   |
| `groups[].memberId` | string or null | yes |   | Your own place in it, to leave by |

### write

Posts to the community as the signed-in customer: to everyone, or to one group they are in. It shows at once, under their first name, last initial and picture. Up to four photos, each added with photo.upload (`shared`) first; words may be left empty when there is one. Refused for someone who does not take part, is paused, has not read the house rules, or uses a blocked word, and with photos where the business has them off. Up to 2,000 letters. Only post what the person asked to say.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `words` | string |   | max length 2000, default `""` |   |
| `photos` | array of string (starts_with) |   | at most 4, default `[]` |   |
| `group` | string |   | min length 1, max length 64 | A group they are in. Left out: everyone. |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

### comment

Comments on a post as the signed-in customer. It shows at once, under their first name and last initial, to whoever reads the post. Refused as a post is. Only write what the person asked to say.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `postId` | string | yes | min length 1, max length 64 |   |
| `words` | string | yes | min length 1, max length 2000 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

### like

Likes a post as the signed-in customer, or takes their like back (`on: false`). A person likes a post once however often this is called.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `postId` | string | yes | min length 1, max length 64 |   |
| `on` | boolean |   | default `true` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | boolean | yes |   |   |

### takeBack

Deletes one of the signed-in customer's own posts or comments. Another person's is not found.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kind` | `"post"`, `"comment"` | yes |   |   |
| `id` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `deleted` | boolean | yes |   |   |

### report

Reports a post, a comment or a message in a chat to the business for the signed-in customer. It is hidden for them at once, and for everyone after the number of reports the business set. Whoever wrote it is never told who reported it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kind` | `"post"`, `"comment"`, `"message"` | yes |   |   |
| `id` | string | yes | min length 1, max length 64 |   |
| `reason` | `"unkind"`, `"no_consent"`, `"spam"`, `"unsafe"`, `"other"`, `"in_photo"` | yes |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `reportId` | string | yes |   |   |

### block

Blocks whoever wrote a post, a comment or a message, for the signed-in customer: neither sees the other's posts, comments and messages. Name one of them, or the caller's own report of it. The business's own posts can't be blocked. The other person is not told.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `of` | `"post"`, `"comment"`, `"message"`, `"report"` | yes |   |   |
| `id` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `blocked` | boolean | yes |   |   |

### blocked

For the signed-in customer: the people they blocked, each by first name and last initial. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of object | yes |   |   |
| `people[].blockId` | string | yes |   |   |
| `people[].name` | string | yes |   |   |

### unblock

Takes back a block the signed-in customer made: each sees the other's posts again.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `blockId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `unblocked` | boolean | yes |   |   |

### join

Puts the signed-in customer in a group anyone may join. Refused for a group people are added to.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `groupId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `joined` | boolean | yes |   |   |

### leave

Takes the signed-in customer out of a group: they stop seeing its posts. What they wrote there stays unless they delete it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `groupId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `left` | boolean | yes |   |   |

### rulesRead

Records that the signed-in customer was shown the house rules and agreed to keep to them, before their first post. A person's own act: never call it for them.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `read` | boolean | yes |   |   |

### askAgain

Asks the business to look again at one of the signed-in customer's own posts, comments or messages that was removed. Asking twice changes nothing.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kind` | `"post"`, `"comment"`, `"message"` | yes |   |   |
| `id` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `asked` | boolean | yes |   |   |

### whatOthersSee

For the signed-in customer: the name others see (first name and last initial) and where they chose to be shown, each off until they turn it on: on class lists, on challenge boards, in shout-outs. `offered` is false for someone under 18, who is never shown. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `onClassLists` | boolean | yes |   |   |
| `onChallengeBoards` | boolean | yes |   |   |
| `inShoutOuts` | boolean | yes |   |   |
| `offered` | boolean | yes |   |   |
| `name` | string | yes |   |   |

### showMe

Turns on or off where the signed-in customer is shown to others, by picture and short name: on class lists, on challenge boards, in shout-outs. Off takes effect everywhere at once. Refused for someone under 18. A person's own choice: never make it for them.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `onClassLists` | boolean |   |   |   |
| `onChallengeBoards` | boolean |   |   |   |
| `inShoutOuts` | boolean |   |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `onClassLists` | boolean | yes |   |   |
| `onChallengeBoards` | boolean | yes |   |   |
| `inShoutOuts` | boolean | yes |   |   |

### chats

For the signed-in customer: the group chats they are in, the newest first, each with its last message, how many are new, and who it is for. Empty for someone in none, or when chats are off. Never who else is in one. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `you` | object | yes |   |   |
| `you.on` | boolean | yes |   | Chats are on and you may be in one |
| `you.refusal` | `"age"`, `"no_plan"` or null | yes |   |   |
| `you.pausedUntil` | string or null | yes |   |   |
| `you.houseRules` | string or null | yes |   | Shown before a first message; null once read |
| `you.contact` | string or null | yes |   |   |
| `chats` | array of object | yes |   |   |
| `chats[].id` | string | yes |   |   |
| `chats[].name` | string | yes |   |   |
| `chats[].lead` | string or null | yes |   | Who runs it |
| `chats[].people` | number or null | yes |   | How many are in it; null: everyone |
| `chats[].forChild` | string or null | yes |   | The children you are here for, by first name |
| `chats[].parents` | boolean | yes |   | A children's class: parents and staff members, never the children |
| `chats[].youWrite` | boolean | yes |   | Its people write in it; off, only the business does |
| `chats[].photos` | boolean | yes |   | A photo may be sent in it |
| `chats[].youMayLeave` | boolean | yes |   |   |
| `chats[].alerts` | `"all"`, `"replies"`, `"none"` | yes |   | all, replies (only to you) or none |
| `chats[].unread` | number | yes |   |   |
| `chats[].last` | object or null | yes |   |   |
| `chats[].last.words` | string or null | yes |   |   |
| `chats[].last.photo` | string or null | yes |   | A picture's id, opened with photo.open |
| `chats[].last.name` | string | yes |   | Who said it: "Tom F" |
| `chats[].last.staff` | boolean | yes |   | One of the business's own people |
| `chats[].last.yours` | boolean | yes |   |   |
| `chats[].last.gone` | boolean | yes |   | Taken back by whoever wrote it |
| `chats[].last.at` | string or null | yes |   |   |

### chat

For the signed-in customer: one group chat they are in, with a page of its messages, newest first. Not found for a chat they are not in. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `chatId` | string | yes | min length 1, max length 64 |   |
| `cursor` | string |   | max length 1000 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `you` | object | yes |   |   |
| `you.on` | boolean | yes |   | Chats are on and you may be in one |
| `you.refusal` | `"age"`, `"no_plan"` or null | yes |   |   |
| `you.pausedUntil` | string or null | yes |   |   |
| `you.houseRules` | string or null | yes |   | Shown before a first message; null once read |
| `you.contact` | string or null | yes |   |   |
| `chat` | object | yes |   |   |
| `chat.id` | string | yes |   |   |
| `chat.name` | string | yes |   |   |
| `chat.lead` | string or null | yes |   | Who runs it |
| `chat.people` | number or null | yes |   | How many are in it; null: everyone |
| `chat.forChild` | string or null | yes |   | The children you are here for, by first name |
| `chat.parents` | boolean | yes |   | A children's class: parents and staff members, never the children |
| `chat.youWrite` | boolean | yes |   | Its people write in it; off, only the business does |
| `chat.photos` | boolean | yes |   | A photo may be sent in it |
| `chat.youMayLeave` | boolean | yes |   |   |
| `chat.alerts` | `"all"`, `"replies"`, `"none"` | yes |   | all, replies (only to you) or none |
| `chat.unread` | number | yes |   |   |
| `messages` | array of object | yes |   |   |
| `messages[].words` | string or null | yes |   |   |
| `messages[].photo` | string or null | yes |   | A picture's id, opened with photo.open |
| `messages[].name` | string | yes |   | Who said it: "Tom F" |
| `messages[].staff` | boolean | yes |   | One of the business's own people |
| `messages[].yours` | boolean | yes |   |   |
| `messages[].gone` | boolean | yes |   | Taken back by whoever wrote it |
| `messages[].at` | string or null | yes |   |   |
| `messages[].id` | string | yes |   |   |
| `messages[].key` | string or null | yes |   | The app's own name for one of yours |
| `messages[].removed` | boolean | yes |   | Yours, and the business removed it |
| `messages[].answers` | object or null | yes |   |   |
| `messages[].answers.id` | string | yes |   |   |
| `messages[].answers.name` | string | yes |   |   |
| `messages[].answers.words` | string or null | yes |   |   |
| `messages[].likes` | object | yes |   |   |
| `messages[].likes.count` | number | yes |   |   |
| `messages[].likes.mine` | boolean | yes |   |   |
| `nextCursor` | string or null | yes |   |   |

### say

Says something in a group chat as the signed-in customer: words, a photo they added, or both, and what it answers. It shows at once under their first name and last initial. Refused for someone who isn't in the chat, is paused, has not read the house rules, or uses a blocked word. Sent again with the same `key`, it is kept once. Only send what the person asked to say.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |
| Kept from the audit log | `words`, `photo` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `chatId` | string | yes | min length 1, max length 64 |   |
| `key` | string | yes | pattern `^[A-Za-z0-9_-]{8,64}$` | The app's own name for this message, new for each |
| `words` | string |   | max length 2000 |   |
| `photo` | string |   | min length 1, max length 64 | The id of a photo they uploaded to share |
| `answers` | string |   | min length 1, max length 64 | The message in this chat it answers |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `sent` | boolean | yes |   |   |

### unsend

Takes back one of the signed-in customer's own messages: its words and photo go for everyone, and its place says they deleted a message. What someone reported before that stays with the business.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `messageId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `gone` | boolean | yes |   |   |

### likeMessage

Likes a message in a chat as the signed-in customer, or takes their like back (`on: false`). Once however often it is called.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `messageId` | string | yes | min length 1, max length 64 |   |
| `on` | boolean |   | default `true` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | boolean | yes |   |   |

### readChat

Records that the signed-in customer has read a chat up to now, so its count of new messages starts again. Nobody else is told.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `chatId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `read` | boolean | yes |   |   |

### chatAlerts

Which of a chat's messages alert the signed-in customer on their phone: `all`, `replies` (only an answer to something they said) or `none`. New messages are still counted.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `chatId` | string | yes | min length 1, max length 64 |   |
| `alerts` | `"all"`, `"replies"`, `"none"` | yes |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `alerts` | `"all"`, `"replies"`, `"none"` | yes |   |   |

### staffChats

The group chats the business has open, each with how many people are in it and its last message. Anyone on the staff may read a group chat; the house rules say so. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `community:chats` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | boolean | yes |   |   |
| `chats` | array of object | yes |   |   |
| `chats[].id` | string | yes |   |   |
| `chats[].name` | string | yes |   |   |
| `chats[].lead` | string or null | yes |   |   |
| `chats[].people` | number or null | yes |   |   |
| `chats[].parents` | boolean | yes |   |   |
| `chats[].peopleWrite` | boolean | yes |   |   |
| `chats[].last` | object or null | yes |   |   |
| `chats[].last.words` | string or null | yes |   |   |
| `chats[].last.photo` | string or null | yes |   | A picture's id, opened with photo.open |
| `chats[].last.name` | string | yes |   | Who said it: "Tom F" |
| `chats[].last.staff` | boolean | yes |   | One of the business's own people |
| `chats[].last.yours` | boolean | yes |   |   |
| `chats[].last.gone` | boolean | yes |   | Taken back by whoever wrote it |
| `chats[].last.at` | string or null | yes |   |   |

### staffChatOpen

One group chat for the business's own people, with a page of its messages, newest first. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `community:chats` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `chatId` | string | yes | min length 1, max length 64 |   |
| `cursor` | string |   | max length 1000 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `chat` | object | yes |   |   |
| `chat.id` | string | yes |   |   |
| `chat.name` | string | yes |   |   |
| `chat.lead` | string or null | yes |   |   |
| `chat.people` | number or null | yes |   |   |
| `chat.parents` | boolean | yes |   |   |
| `chat.peopleWrite` | boolean | yes |   |   |
| `chat.last` | object or null | yes |   |   |
| `chat.last.words` | string or null | yes |   |   |
| `chat.last.photo` | string or null | yes |   | A picture's id, opened with photo.open |
| `chat.last.name` | string | yes |   | Who said it: "Tom F" |
| `chat.last.staff` | boolean | yes |   | One of the business's own people |
| `chat.last.yours` | boolean | yes |   |   |
| `chat.last.gone` | boolean | yes |   | Taken back by whoever wrote it |
| `chat.last.at` | string or null | yes |   |   |
| `messages` | array of object | yes |   |   |
| `messages[].words` | string or null | yes |   |   |
| `messages[].photo` | string or null | yes |   | A picture's id, opened with photo.open |
| `messages[].name` | string | yes |   | Who said it: "Tom F" |
| `messages[].staff` | boolean | yes |   | One of the business's own people |
| `messages[].yours` | boolean | yes |   |   |
| `messages[].gone` | boolean | yes |   | Taken back by whoever wrote it |
| `messages[].at` | string or null | yes |   |   |
| `messages[].id` | string | yes |   |   |
| `messages[].key` | string or null | yes |   | The app's own name for one of yours |
| `messages[].removed` | boolean | yes |   | Yours, and the business removed it |
| `messages[].answers` | object or null | yes |   |   |
| `messages[].answers.id` | string | yes |   |   |
| `messages[].answers.name` | string | yes |   |   |
| `messages[].answers.words` | string or null | yes |   |   |
| `messages[].likes` | object | yes |   |   |
| `messages[].likes.count` | number | yes |   |   |
| `messages[].likes.mine` | boolean | yes |   |   |
| `nextCursor` | string or null | yes |   |   |

### staffSay

Says something in a group chat as one of the business's people, under their first name and marked Staff. Everyone in the chat reads it at once and is alerted as they chose. A person's own act: an AI's call waits for a person.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `community:chats` |
| Approval | a person approves anyone else's call (`personApproves`) |
| Kept from the audit log | `words`, `photo` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `chatId` | string | yes | min length 1, max length 64 |   |
| `key` | string | yes | pattern `^[A-Za-z0-9_-]{8,64}$` | The screen's own name for this message, new for each |
| `words` | string |   | max length 2000 |   |
| `photo` | string |   | min length 1, max length 64 |   |
| `answers` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `sent` | boolean | yes |   |   |

### groupPeople

Who is in a group now, a page at a time: each person's name and, for a children's class, the children they are there for. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `groupId` | string | yes | min length 1, max length 64 |   |
| `cursor` | string |   | max length 1000 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `everyone` | boolean | yes |   | Everyone is in it, so nobody is listed |
| `people` | array of object | yes |   |   |
| `people[].memberId` | string | yes |   |   |
| `people[].personId` | string | yes |   |   |
| `people[].name` | string | yes |   |   |
| `people[].forChild` | string or null | yes |   |   |
| `people[].childIds` | array of string | yes |   |   |
| `nextCursor` | string or null | yes |   |   |

### findPeople

People to add to a group, by name or email. A child is never offered: their parents and guardians are, each with the child they would be there for. Whoever is in it is left out. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `groupId` | string | yes | min length 1, max length 64 |   |
| `find` | string | yes | min length 2, max length 100 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of object | yes |   |   |
| `people[].personId` | string | yes |   |   |
| `people[].name` | string | yes |   |   |
| `people[].child` | object or null | yes |   |   |
| `people[].child.id` | string | yes |   |   |
| `people[].child.name` | string | yes |   |   |
| `noParent` | array of string | yes |   | Children found with no parent on file, by name |

### addPerson

Puts someone in a group, back in it if they had left. With `childIds` they are there for those children, who must be theirs, beside any they are there for already. A child is refused: only a parent or guardian is in a group for one.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `groupId` | string | yes | min length 1, max length 64 |   |
| `personId` | string | yes | min length 1, max length 64 |   |
| `childIds` | array of string |   | at least 1, at most 20 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `added` | boolean | yes |   |   |

### takeOut

Takes someone out of a group. They stop reading it and its chat at once; what they said stays, and a later booking does not put them back.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `memberId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `out` | boolean | yes |   |   |

### gymPost

Posts to the community as the business: news for everyone, or for one group, with up to four photos (each added with photo.upload first). It shows under the business's name at once, or from `at`, whether or not people's posts are switched on, to everyone who takes part. `pinUntil` keeps it on top of Home to the end of that day. Up to 2,000 letters. An AI's call waits for a person.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `words` | string |   | max length 2000, default `""` |   |
| `photos` | array of string (starts_with) |   | at most 4, default `[]` |   |
| `group` | string |   | min length 1, max length 64 | One group. Left out: everyone. |
| `at` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` | When it shows (ISO 8601). Left out: now. |
| `pinUntil` | string (date) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))$` | On top until the end of this day (YYYY-MM-DD). |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

### gymPosts

The business's own posts on Home, the ones still to come first, then the newest: the words, who they are for, when each shows and until when it is pinned. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `limit` | integer |   | ≥ 1, ≤ 100, default `30` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `posts` | array of object | yes |   |   |
| `posts[].id` | string | yes |   |   |
| `posts[].words` | string | yes |   |   |
| `posts[].photos` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `posts[].group` | object or null | yes |   |   |
| `posts[].group.id` | string | yes |   |   |
| `posts[].group.name` | string | yes |   |   |
| `posts[].at` | string or null | yes |   |   |
| `posts[].waiting` | boolean | yes |   | Written for later: nobody reads it yet |
| `posts[].pinnedUntil` | string or null | yes |   | The last day it is on top (YYYY-MM-DD); null when it is not |
| `groups` | array of object | yes |   | The groups a post may be for |
| `groups[].id` | string | yes |   |   |
| `groups[].name` | string | yes |   |   |
| `timeZone` | string | yes |   | The business's, which its days and times are in |

### changeGymPost

Changes one of the business's own posts: its words, when it shows (only one nobody has read yet), or until which day it is pinned (null: not pinned). Who it is for stays. An AI's call waits for a person.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `postId` | string | yes | min length 1, max length 64 |   |
| `words` | string |   | max length 2000 |   |
| `at` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` |   |
| `pinUntil` | string (date) or null |   |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

### takeDownGymPost

Takes one of the business's own posts off Home, whether it shows now or was written for later. An AI's call waits for a person.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `postId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `takenDown` | boolean | yes |   |   |

### toCheck

Posts, comments and chat messages waiting for someone on the staff to look: each one reported, with why, who by and when, and each one removed whose author asked for another look. Newest first. Hidden from whoever reported it until it is answered. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `community:check` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].kind` | `"post"`, `"comment"`, `"message"` | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].words` | string | yes |   |   |
| `items[].author` | object | yes |   |   |
| `items[].author.id` | string or null | yes |   |   |
| `items[].author.name` | string | yes |   |   |
| `items[].group` | string or null | yes |   | The group's name; null for everyone |
| `items[].at` | string or null | yes |   | When it was posted |
| `items[].reports` | array of object | yes |   | Open reports, the newest first |
| `items[].reports[].reason` | `"unkind"`, `"no_consent"`, `"spam"`, `"unsafe"`, `"other"`, `"in_photo"` | yes |   |   |
| `items[].reports[].by` | string | yes |   | Who reported it |
| `items[].reports[].at` | string or null | yes |   |   |
| `items[].photo` | string or null | yes |   | A message's photo, opened with photo.open |
| `items[].deleted` | boolean | yes |   | Its writer deleted it after it was reported |
| `items[].askedAgainAt` | string or null | yes |   | Removed, and its author asked for another look |
| `items[].since` | string or null | yes |   | When it last needed a look |
| `more` | boolean | yes |   |   |

### checkItem

One post, comment or chat message that waits for a look, with what is around it (the post and the comments beside it, or five messages of the chat), who reported it and why, and how many of its author's posts and comments were removed before. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `community:check` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kind` | `"post"`, `"comment"`, `"message"` | yes |   |   |
| `id` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `item` | object | yes |   |   |
| `item.kind` | `"post"`, `"comment"`, `"message"` | yes |   |   |
| `item.id` | string | yes |   |   |
| `item.words` | string | yes |   |   |
| `item.author` | object | yes |   |   |
| `item.author.id` | string or null | yes |   |   |
| `item.author.name` | string | yes |   |   |
| `item.group` | string or null | yes |   | The group's name; null for everyone |
| `item.at` | string or null | yes |   | When it was posted |
| `item.reports` | array of object | yes |   | Open reports, the newest first |
| `item.reports[].reason` | `"unkind"`, `"no_consent"`, `"spam"`, `"unsafe"`, `"other"`, `"in_photo"` | yes |   |   |
| `item.reports[].by` | string | yes |   | Who reported it |
| `item.reports[].at` | string or null | yes |   |   |
| `item.photo` | string or null | yes |   | A message's photo, opened with photo.open |
| `item.deleted` | boolean | yes |   | Its writer deleted it after it was reported |
| `item.askedAgainAt` | string or null | yes |   | Removed, and its author asked for another look |
| `item.since` | string or null | yes |   | When it last needed a look |
| `around` | array of object | yes |   |   |
| `around[].id` | string | yes |   |   |
| `around[].name` | string | yes |   |   |
| `around[].words` | string | yes |   |   |
| `around[].at` | string or null | yes |   |   |
| `around[].this` | boolean | yes |   | The one that was reported |
| `removedBefore` | number | yes |   |   |
| `pausedUntil` | string or null | yes |   |   |

### removeIt

Removes a post, comment or chat message for everyone and answers its reports. Its author is told in one line and may ask for another look. It can be put back.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `community:check` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kind` | `"post"`, `"comment"`, `"message"` | yes |   |   |
| `id` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"shown"`, `"removed"` | yes |   |   |

### putBack

Shows a reported or removed post, comment or message to everyone again, with its likes and comments, and answers its reports. Whoever reported it still doesn't see it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `community:check` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kind` | `"post"`, `"comment"`, `"message"` | yes |   |   |
| `id` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"shown"`, `"removed"` | yes |   |   |

### removeAndPause

Removes a post, comment or message, and stops its author posting, commenting and chatting for 7 days. They can still read, report and block, and are told until when. The business's own posts have nobody to pause.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `community:check` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kind` | `"post"`, `"comment"`, `"message"` | yes |   |   |
| `id` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `pausedUntil` | string | yes |   |   |

### endPause

Lets a paused person post and comment again now, before their pause ends.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `community:check` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ended` | boolean | yes |   |   |

### starterWords

The starter list of words refused in posts, comments and chats, so whoever looks after the community can allow one. The words added and allowed here are in the settings. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `community:check` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `words` | array of string | yes |   |   |

### challenges

For the signed-in customer: the challenges on now that they are in or could join, and for two weeks the finished ones they were in, theirs first: what each counts, how many by when, how many of theirs counted so far, how many people are in it and what joining would cost them. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `challenges` | array of object | yes |   |   |
| `challenges[].id` | string | yes |   |   |
| `challenges[].name` | string | yes |   |   |
| `challenges[].about` | string or null | yes |   |   |
| `challenges[].picture` | string or null | yes |   | A picture of the host's media library |
| `challenges[].counts` | `"classes"`, `"visits"`, `"workouts"`, `"log"`, `"test"` | yes |   |   |
| `challenges[].unit` | `"km"`, `"miles"`, `"metres"`, `"minutes"`, `"hours"`, `"steps"`, `"reps"` or null | yes |   | What a logged number is of |
| `challenges[].target` | number or null | yes |   | How many make it; null: as many as they can |
| `challenges[].from` | string (date) or null | yes |   |   |
| `challenges[].until` | string (date) or null | yes |   | The last day that counts |
| `challenges[].joinUntil` | string (date) or null | yes |   | The last day to join |
| `challenges[].board` | boolean | yes |   |   |
| `challenges[].bands` | boolean | yes |   | The board shows bands, not places |
| `challenges[].prize` | `"none"`, `"credit"`, `"product"`, `"draw"` | yes |   |   |
| `challenges[].prizeCredit` | number or null | yes |   | In the major unit |
| `challenges[].prizeText` | string or null | yes |   |   |
| `challenges[].shoutOut` | boolean | yes |   |   |
| `challenges[].state` | `"in"`, `"paying"`, `"open"`, `"closed"`, `"out"` | yes |   | in: they are in it; paying: held while they pay; open: they can join; closed: the last day to join is over; out: the business took them out |
| `challenges[].people` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many are in it |
| `challenges[].value` | number | yes |   | Theirs so far: also before they join, as it counts then |
| `challenges[].counted` | boolean | yes |   | Something of theirs counted |
| `challenges[].started` | boolean | yes |   |   |
| `challenges[].over` | boolean | yes |   |   |
| `challenges[].daysLeft` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Days left with today; 0 once it is over |
| `challenges[].price` | number | yes |   | What they would pay, in the major unit; 0: free |
| `challenges[].currency` | string or null | yes |   |   |
| `challenges[].made` | boolean | yes |   | They made it |

### challenge

For the signed-in customer: one challenge that is on: what counts, their count with the last ones that counted, the numbers they logged, and its board once they are in it: only people who said yes to boards, never anyone under 18. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `challengeId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `challenge` | object | yes |   |   |
| `challenge.id` | string | yes |   |   |
| `challenge.name` | string | yes |   |   |
| `challenge.about` | string or null | yes |   |   |
| `challenge.picture` | string or null | yes |   | A picture of the host's media library |
| `challenge.counts` | `"classes"`, `"visits"`, `"workouts"`, `"log"`, `"test"` | yes |   |   |
| `challenge.unit` | `"km"`, `"miles"`, `"metres"`, `"minutes"`, `"hours"`, `"steps"`, `"reps"` or null | yes |   | What a logged number is of |
| `challenge.target` | number or null | yes |   | How many make it; null: as many as they can |
| `challenge.from` | string (date) or null | yes |   |   |
| `challenge.until` | string (date) or null | yes |   | The last day that counts |
| `challenge.joinUntil` | string (date) or null | yes |   | The last day to join |
| `challenge.board` | boolean | yes |   |   |
| `challenge.bands` | boolean | yes |   | The board shows bands, not places |
| `challenge.prize` | `"none"`, `"credit"`, `"product"`, `"draw"` | yes |   |   |
| `challenge.prizeCredit` | number or null | yes |   | In the major unit |
| `challenge.prizeText` | string or null | yes |   |   |
| `challenge.shoutOut` | boolean | yes |   |   |
| `challenge.state` | `"in"`, `"paying"`, `"open"`, `"closed"`, `"out"` | yes |   | in: they are in it; paying: held while they pay; open: they can join; closed: the last day to join is over; out: the business took them out |
| `challenge.people` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many are in it |
| `challenge.value` | number | yes |   | Theirs so far: also before they join, as it counts then |
| `challenge.counted` | boolean | yes |   | Something of theirs counted |
| `challenge.started` | boolean | yes |   |   |
| `challenge.over` | boolean | yes |   |   |
| `challenge.daysLeft` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Days left with today; 0 once it is over |
| `challenge.price` | number | yes |   | What they would pay, in the major unit; 0: free |
| `challenge.currency` | string or null | yes |   |   |
| `challenge.made` | boolean | yes |   | They made it |
| `classes` | array of string | yes |   | The only classes that count; none named: any |
| `test` | object or null | yes |   |   |
| `test.name` | string | yes |   |   |
| `test.measure` | `"weight"`, `"reps"`, `"time"`, `"distance"`, `"rounds"`, `"score"` or null | yes |   |   |
| `test.lower` | boolean | yes |   | A lower result is better |
| `program` | boolean | yes |   | Whoever joins is given a program |
| `group` | string or null | yes |   | The name of its group |
| `chat` | object or null | yes |   | Its group's chat, while chats are on and they are in it |
| `chat.id` | string | yes |   |   |
| `chat.unread` | number | yes |   |   |
| `last` | array of object | yes |   |   |
| `last[].title` | string or null | yes |   |   |
| `last[].at` | string | yes |   |   |
| `last[].amount` | number | yes |   |   |
| `logs` | array of object | yes |   | The newest first |
| `logs[].id` | string | yes |   |   |
| `logs[].amount` | number | yes |   |   |
| `logs[].date` | string | yes |   |   |
| `logs[].note` | string or null | yes |   |   |
| `logs[].yours` | boolean | yes |   | False: put right by the business |
| `boardOf` | object or null | yes |   | Null before they join, for someone under 18, and when it has no board |
| `boardOf.rows` | array of object | yes |   |   |
| `boardOf.rows[].name` | string | yes |   |   |
| `boardOf.rows[].picture` | string or null | yes |   | Their picture (mfl_…), when they have one |
| `boardOf.rows[].you` | boolean | yes |   |   |
| `boardOf.rows[].place` | integer or null | yes |   | Equal ones share a place; null in bands |
| `boardOf.rows[].value` | number or null | yes |   |   |
| `boardOf.rows[].band` | number or null | yes |   | In bands: at least this many |
| `boardOf.count` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `boardOf.you` | boolean | yes |   | They said they may be shown on it |
| `zone` | string | yes |   |   |
| `today` | string | yes |   |   |

### joinChallenge

Joins the signed-in customer to a challenge that is on. What they did in its days before they joined counts too. Free, or paid for by card in the phone app with payNow. Refused after its last day to join, outside its ages, when it is not for them, and when there is something to pay and payNow was not given. Joining twice changes nothing.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `challengeId` | string | yes | min length 1, max length 64 |   |
| `payNow` | boolean |   | default `false` | Pay by card in the phone app: the place is held for a few minutes (the business's number) and booked once the payment has gone through. Answers pending, with the order to pay. |
| `price` | number |   | ≥ 0 | What they were told it costs; refused when it has changed |

#### Output

No fields.

### leaveChallenge

Takes the signed-in customer out of a challenge and off its board at once. They can join again without paying again. What they paid is not given back here.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `challengeId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `left` | boolean | yes |   |   |

### logNumber

Adds a number to the signed-in customer's count in a challenge people log a number for (5 km, 30 minutes), for today or an earlier day of it. Only what the person said they did.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `challengeId` | string | yes | min length 1, max length 64 |   |
| `amount` | number | yes | &gt; 0, ≤ 200000 |   |
| `date` | string (date) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))$` | The day they did it (YYYY-MM-DD). Left out: today. |
| `note` | string |   | max length 120 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

### takeOffNumber

Deletes one number the signed-in customer logged by mistake. One the business added to put their count right stays.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `logId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `deleted` | boolean | yes |   |   |

### challengeList

Every challenge of the business's, the ones ending last first: what counts, how many by when, whether it is a draft, on or over, and how many people are in it. `ways` is what this business can count. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `challenges` | array of object | yes |   |   |
| `challenges[].id` | string | yes |   |   |
| `challenges[].name` | string | yes |   |   |
| `challenges[].about` | string or null | yes |   |   |
| `challenges[].picture` | string or null | yes |   | A picture of the host's media library |
| `challenges[].counts` | `"classes"`, `"visits"`, `"workouts"`, `"log"`, `"test"` | yes |   |   |
| `challenges[].unit` | `"km"`, `"miles"`, `"metres"`, `"minutes"`, `"hours"`, `"steps"`, `"reps"` or null | yes |   | What a logged number is of |
| `challenges[].target` | number or null | yes |   | How many make it; null: as many as they can |
| `challenges[].from` | string (date) or null | yes |   |   |
| `challenges[].until` | string (date) or null | yes |   | The last day that counts |
| `challenges[].joinUntil` | string (date) or null | yes |   | The last day to join |
| `challenges[].board` | boolean | yes |   |   |
| `challenges[].bands` | boolean | yes |   | The board shows bands, not places |
| `challenges[].prize` | `"none"`, `"credit"`, `"product"`, `"draw"` | yes |   |   |
| `challenges[].prizeCredit` | number or null | yes |   | In the major unit |
| `challenges[].prizeText` | string or null | yes |   |   |
| `challenges[].shoutOut` | boolean | yes |   |   |
| `challenges[].phase` | `"draft"`, `"coming"`, `"on"`, `"over"`, `"off"` | yes |   | draft; coming: on Home and not started; on; over: past its last day; off: called off |
| `challenges[].people` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many are in it |
| `ways` | array of `"classes"`, `"visits"`, `"workouts"`, `"log"`, `"test"` | yes |   |   |
| `currency` | string or null | yes |   |   |
| `today` | string | yes |   |   |

### challengePeople

One challenge with everybody in it: how many of theirs count so far, when the last one was, whether they made it, and whether they were given the prize; and how it is set up. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `challengeId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `challenge` | object | yes |   |   |
| `challenge.id` | string | yes |   |   |
| `challenge.name` | string | yes |   |   |
| `challenge.about` | string or null | yes |   |   |
| `challenge.picture` | string or null | yes |   | A picture of the host's media library |
| `challenge.counts` | `"classes"`, `"visits"`, `"workouts"`, `"log"`, `"test"` | yes |   |   |
| `challenge.unit` | `"km"`, `"miles"`, `"metres"`, `"minutes"`, `"hours"`, `"steps"`, `"reps"` or null | yes |   | What a logged number is of |
| `challenge.target` | number or null | yes |   | How many make it; null: as many as they can |
| `challenge.from` | string (date) or null | yes |   |   |
| `challenge.until` | string (date) or null | yes |   | The last day that counts |
| `challenge.joinUntil` | string (date) or null | yes |   | The last day to join |
| `challenge.board` | boolean | yes |   |   |
| `challenge.bands` | boolean | yes |   | The board shows bands, not places |
| `challenge.prize` | `"none"`, `"credit"`, `"product"`, `"draw"` | yes |   |   |
| `challenge.prizeCredit` | number or null | yes |   | In the major unit |
| `challenge.prizeText` | string or null | yes |   |   |
| `challenge.shoutOut` | boolean | yes |   |   |
| `challenge.phase` | `"draft"`, `"coming"`, `"on"`, `"over"`, `"off"` | yes |   | draft; coming: on Home and not started; on; over: past its last day; off: called off |
| `challenge.people` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many are in it |
| `setUp` | object | yes |   |   |
| `setUp.price` | number or null | yes |   |   |
| `setUp.otherPrice` | number or null | yes |   |   |
| `setUp.classTypes` | array of string | yes |   |   |
| `setUp.test` | string or null | yes |   |   |
| `setUp.program` | string or null | yes |   |   |
| `setUp.agesFrom` | number or null | yes |   |   |
| `setUp.agesTo` | number or null | yes |   |   |
| `setUp.agesIn` | `"years"`, `"months"` or null | yes |   |   |
| `setUp.whoCan` | array of `"new"`, `"returning"`, `"locals"`, `"proof"`, `"families"`, `"members"` | yes |   |   |
| `setUp.whoAway` | number or null | yes |   |   |
| `setUp.whoPostcodes` | string or null | yes |   |   |
| `setUp.whoProofs` | array of string | yes |   |   |
| `setUp.whoPlans` | array of string | yes |   |   |
| `group` | object or null | yes |   |   |
| `group.id` | string | yes |   |   |
| `group.name` | string | yes |   |   |
| `group.chat` | boolean | yes |   | Its people may chat in it, once chats are on |
| `shoutOut` | object | yes |   | Its shout-out: only those who made it and said yes to being named |
| `shoutOut.words` | string or null | yes |   | What it would say; null: nobody to name yet |
| `shoutOut.postedAt` | string or null | yes |   |   |
| `people` | array of object | yes |   | Who is furthest first |
| `people[].entryId` | string | yes |   |   |
| `people[].personId` | string | yes |   |   |
| `people[].name` | string | yes |   |   |
| `people[].paying` | boolean | yes |   | Held while they pay in the app |
| `people[].value` | number | yes |   |   |
| `people[].last` | string or null | yes |   | When the last one that counted was |
| `people[].made` | boolean | yes |   |   |
| `people[].prizeAt` | string or null | yes |   |   |
| `people[].paid` | number or null | yes |   | What they paid in the app, in the major unit |
| `people[].shoutOut` | boolean | yes |   | They said yes to shout-outs |
| `fixed` | boolean | yes |   | Someone joined: what counts can no longer change |

### saveChallenge

Makes a challenge or changes one, whole: a term left out is emptied. What counts: classes (all or some class types), visits, people's own workouts, a number they log, or the best result in one test; how many (none: as many as they can), from and to, the last day to join, who can join, the price, the board and the prize. `onHome` puts it on everyone's Home; left false it stays as it is, a new one a draft. Never about body weight or body fat. Once someone has joined, what counts stays. An AI's call waits for a person.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `challengeId` | string |   | min length 1, max length 64 | The one to change; left out, a new one |
| `name` | string | yes | min length 1, max length 80 |   |
| `about` | string or null |   | default `null` |   |
| `picture` | string or null |   | default `null` | From the media library |
| `counts` | `"classes"`, `"visits"`, `"workouts"`, `"log"`, `"test"` |   | default `"classes"` |   |
| `unit` | `"km"`, `"miles"`, `"metres"`, `"minutes"`, `"hours"`, `"steps"`, `"reps"` or null |   | default `null` |   |
| `target` | number or null |   | default `null` |   |
| `from` | string (date) or null |   | default `null` |   |
| `until` | string (date) or null |   | default `null` |   |
| `joinUntil` | string (date) or null |   | default `null` |   |
| `price` | number or null |   | default `null` | For people on a plan; null: free |
| `otherPrice` | number or null |   | default `null` | For everybody else; null: the same |
| `board` | boolean |   | default `true` |   |
| `bands` | boolean |   | default `false` | The board says "20 or more", never who is ahead |
| `prize` | `"none"`, `"credit"`, `"product"`, `"draw"` |   | default `"none"` |   |
| `prizeCredit` | number or null |   | default `null` |   |
| `prizeText` | string or null |   | default `null` |   |
| `shoutOut` | boolean |   | default `false` |   |
| `group` | boolean |   | default `false` | A group for whoever joins |
| `chat` | boolean |   |   | They chat in it. It also needs Chat in groups, in Community settings |
| `classTypes` | array of string |   | at most 50 |   |
| `test` | string or null |   |   |   |
| `program` | string or null |   |   |   |
| `agesFrom` | integer or null |   | default `null` |   |
| `agesTo` | integer or null |   | default `null` |   |
| `agesIn` | `"years"`, `"months"` or null |   | default `null` |   |
| `whoCan` | array of `"new"`, `"returning"`, `"locals"`, `"proof"`, `"families"`, `"members"` |   | default `[]` |   |
| `whoAway` | integer or null |   | default `null` |   |
| `whoPostcodes` | string or null |   | default `null` |   |
| `whoProofs` | array of string |   | at most 50, default `[]` |   |
| `whoPlans` | array of string |   | at most 100 |   |
| `onHome` | boolean |   | default `false` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `onHome` | boolean | yes |   |   |

### callOffChallenge

Calls a challenge off for good: it leaves everyone's Home, everybody is out of it, and whoever paid in the app is owed their money back, which a person approves. Refused once it is over. An AI's call waits for a person.

|  |  |
| --- | --- |
| Risk | `destructive` |
| Audiences | `staff` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `challengeId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `calledOff` | boolean | yes |   |   |

### addToChallenge

Puts a person in a challenge that is on, for whoever asks at the desk. What they did in its days counts. Anything to pay is taken at the desk: nothing is charged here. The host refuses someone outside its ages or it is not for, whom a person on the staff may let past. An AI's call waits for a person.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `challengeId` | string | yes | min length 1, max length 64 |   |
| `personId` | string | yes | min length 1, max length 64 |   |
| `anyway` | object |   |   | Go ahead although a rule says no (their age, no date of birth, no adult with a child, without what it needs first, on hold, outside what they can book, not who it is for, before booking opens or after it closes, or past a limit on how much one person books or how many one booking has: on hold and outside what they can book need a reason). Only a person on the staff, after being shown the rule; kept with the reason. |
| `anyway.rules` | array of `"ages"`, `"birth_date_needed"`, `"adult_needed"`, `"adult_full"`, `"adult_place"`, `"tick_needed"`, `"needs"`, `"person_on_hold"`, `"person_limited"`, `"who_can"`, `"not_open"`, `"closed"`, `"overlap"`, `"in_row"`, `"most_in_day"`, `"most_at_once"`, `"people_limit"` | yes | at least 1, at most 17 | The rules you were shown: each refusal's code. Any other rule still refuses |
| `anyway.reason` | string |   | max length 300 | Why, in your words |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `entryId` | string | yes |   |   |

### takeOutOfChallenge

Takes a person out of a challenge: they are off its board at once and can't join it again themselves. What they paid in the app is owed back, which a person approves. An AI's call waits for a person.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `entryId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `out` | boolean | yes |   |   |

### putCountRight

Adds to a person's count in a challenge, or takes from it (a number below 0), with why. A class ticked or unticked counts by itself: this is for what the app doesn't know of. Not for a result in a test, which is put right on the result. An AI's call waits for a person.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `entryId` | string | yes | min length 1, max length 64 |   |
| `amount` | number | yes | ≥ -200000, ≤ 200000 |   |
| `note` | string | yes | min length 1, max length 120 | Why. The person reads it. |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

### messageChallenge

Posts to everybody in a challenge as the business, in the challenge's group: only they read it. Refused when it has no group. An AI's call waits for a person.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `challengeId` | string | yes | min length 1, max length 64 |   |
| `words` | string | yes | min length 1, max length 2000 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `postId` | string | yes |   |   |

### givePrizes

Gives the challenge's prize to people who made it, after someone looked: credit goes on their account; a product or an entry in a draw is written down as given, and handed over or drawn by hand. Each is given once, however often this is called. Credit over what the person giving it may give waits for an admin.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `challengeId` | string | yes | min length 1, max length 64 |   |
| `entryIds` | array of string | yes | at least 1, at most 20 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `given` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `waiting` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Credit that waits for an admin's approval |
| `not` | array of object | yes |   |   |
| `not[].entryId` | string | yes |   |   |
| `not[].why` | string | yes |   |   |

### undoPrize

Writes a prize down as not given after all: Give was pressed for the wrong person, or an admin said no to the credit. Credit already on their account stays there until someone takes it back (credit.takeBack).

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `entryId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `entryId` | string | yes |   |   |

### shoutOutChallenge

Posts on Home, once, as the business, the first names of whoever made the challenge and said yes to shout-outs (challengePeople's shoutOut says it first). Someone who didn't say yes is never named, nor anyone under 18.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `challengeId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `postId` | string | yes |   |   |

## Automations

### tellOfReport

**Tell of something reported.** When someone reports a post, a comment or a message, tells the admins there is something to check. Only the first report of each says so, and it never says what was written or who reported it.

|  |  |
| --- | --- |
| Trigger | record on community.report (created) |
| Steps | `tell` Tell the admins, the first time |

### postAskedAgain

**Tell of a removed post asked about again.** When someone asks for another look at their removed post, tells the admins there is something to check.

|  |  |
| --- | --- |
| Trigger | fieldChanged on community.post, field askedAgainAt |
| Steps | `tell` Tell the admins |

### commentAskedAgain

**Tell of a removed comment asked about again.** When someone asks for another look at their removed comment, tells the admins there is something to check.

|  |  |
| --- | --- |
| Trigger | fieldChanged on community.comment, field askedAgainAt |
| Steps | `tell` Tell the admins |

### messageAskedAgain

**Tell of a removed message asked about again.** When someone asks for another look at their removed message, tells the admins there is something to check.

|  |  |
| --- | --- |
| Trigger | fieldChanged on community.message, field askedAgainAt |
| Steps | `tell` Tell the admins |

### postDeleted

**Close the reports of a deleted post.** When a post is deleted, closes its open reports: there is nothing left to check.

|  |  |
| --- | --- |
| Trigger | record on community.post (deleted) |
| Steps | `close` Close its reports |

### commentDeleted

**Close the reports of a deleted comment.** When a comment is deleted, closes its open reports: there is nothing left to check.

|  |  |
| --- | --- |
| Trigger | record on community.comment (deleted) |
| Steps | `close` Close its reports |

### messageDeleted

**Close the reports of a deleted message.** When a message is deleted, closes its open reports: there is nothing left to check.

|  |  |
| --- | --- |
| Trigger | record on community.message (deleted) |
| Steps | `close` Close its reports |

### tellChat

**Alert people to a new chat message.** When something is said in a group's chat, alerts the people in it who have the app, as each chose for that chat. It says the group and who wrote, never what.

|  |  |
| --- | --- |
| Trigger | record on community.message (created) |
| Steps | `tell` Alert whoever is in the chat |

### clearOld

**Delete old chat messages.** Each night, where Delete old chat messages is on, deletes what was said in group chats longer ago than the months kept, and the copies kept with answered reports. One with an open report stays until it is answered.

|  |  |
| --- | --- |
| Trigger | schedule, 30 3 * * * |
| Steps | `clear` Delete what is past its time |

### shoutOut

**Post a shout-out for a milestone.** Each hour in the day, where Rewards has milestones with a shout-out, posts one on Home for each person who reached one, said yes to shout-outs and is 18 or over.

|  |  |
| --- | --- |
| Trigger | schedule, 5 6-22 * * * |
| Steps | `post` Post them |

### challengeEntered

**Keep a challenge's group to who is in it.** When someone joins a challenge that has a group, puts them in the group; when they leave the challenge or are taken out, takes them out of the group. For a child it is their parents, never the child. Someone who left only the group is not put back.

|  |  |
| --- | --- |
| Trigger | record on community.entry (created, updated) |
| Steps | `place` Put them in the group, or take them out |

### fillChallengeGroup

**Fill a challenge's new group.** When a challenge is given a group after people joined, puts in up to 500 of them, and for a child their parents.

|  |  |
| --- | --- |
| Trigger | fieldChanged on community.challenge, field group |
| Steps | `fill` Put in the people in the challenge |

## Groups for a class type

A group whose people are whoever books a class type, added as they book. On only while [bookings](/packs/bookings/) is installed and on.

### addBooked

**Add people to a class type's group.** When someone books a class, puts them in the groups for its class type; for a child, their parents and never the child. Someone who left a group is not put back.

|  |  |
| --- | --- |
| Trigger | record on bookings.booking (created) |
| Steps | `add` Put them in the class type's groups |

### fillGroup

**Fill a class type's new group.** When a group is made for a class type, puts in the last 500 people who booked one, and for a child their parents.

|  |  |
| --- | --- |
| Trigger | record on community.group (created) |
| Steps | `fill` Put in the people who booked it |

## Challenges for some classes

A challenge can count only the class types you pick. On only while [bookings](/packs/bookings/) is installed and on.

## Challenges with a test or a program

A challenge can count the best result in a test, and give whoever joins a program. On only while [programs](/packs/programs/) is installed and on.

### giveProgram

**Give the program that goes with a challenge.** When someone joins a challenge that comes with a program, gives it to them from that day, or from the challenge's first day. Someone given it for this challenge already is left as they are.

|  |  |
| --- | --- |
| Trigger | record on community.entry (created, updated) |
| Steps | `find` Find the challenge's program and whether they have it; `give` Give it to them; `keep` Keep that they have it |

It may also call [`x.programs.assign`](/packs/programs/tools/#assign).

## Challenges for people on some plans

A challenge can be only for people on the plans you pick. On only while [memberships](/packs/memberships/) is installed and on.

## Groups for an event

A group whose people are whoever has a ticket to an event, until the event is over. On only while [ticketing](/packs/ticketing/) is installed and on.

### eventGoing

**Keep an event's group to who is going.** When someone gets a ticket, puts them in the event's groups; for a child, their parents and never the child. When the ticket is given up, takes them out. Someone who left a group is not put back.

|  |  |
| --- | --- |
| Trigger | record on ticketing.ticket (created, updated) |
| Steps | `keep` Put them in the event's groups, or take them out |

### fillEventGroup

**Fill an event's new group.** When a group is made for an event, puts in the people who have a ticket, up to 500, and for a child their parents.

|  |  |
| --- | --- |
| Trigger | record on community.group (created) |
| Steps | `fill` Put in the people who are going |

### closeEventGroups

**Close an event's group once it is over.** Each night, closes the groups of events that are over. What was said stays for the business.

|  |  |
| --- | --- |
| Trigger | schedule, 45 3 * * * |
| Steps | `close` Close the groups of events that are over |

## Core operations it may call

The operations its code may call through `ctx.ops`, as its manifest asks for them.

- [`circle.chats`](/reference/operations/circle/#circlechats)
- [`circle.pictures`](/reference/operations/circle/#circlepictures)
- [`circle.replies`](/reference/operations/circle/#circlereplies)
- [`circle.standing`](/reference/operations/circle/#circlestanding)
- [`circle.tell`](/reference/operations/circle/#circletell)
- [`circle.whoJoins`](/reference/operations/circle/#circlewhojoins)
- [`content.list`](/reference/operations/content/#contentlist)
- [`credit.giveForTool`](/reference/operations/credit/#creditgivefortool)
- [`extensionSettings.list`](/reference/operations/extensionsettings/#extensionsettingslist)
- [`me.family`](/reference/operations/me/#mefamily)
- [`notification.send`](/reference/operations/notification/#notificationsend)
- [`order.letGo`](/reference/operations/order/#orderletgo)
- [`order.startHeld`](/reference/operations/order/#orderstartheld)
- [`person.find`](/reference/operations/person/#personfind)
- [`public.list`](/reference/operations/public/#publiclist)
- [`reward.shoutOut`](/reference/operations/reward/#rewardshoutout)
- [`settings.get`](/reference/operations/settings/#settingsget)
- [`settings.timezone`](/reference/operations/settings/#settingstimezone)
- [`tally.board`](/reference/operations/tally/#tallyboard)
- [`tally.list`](/reference/operations/tally/#tallylist)
- [`tally.mine`](/reference/operations/tally/#tallymine)

Host modules it asks for: `ops`.
