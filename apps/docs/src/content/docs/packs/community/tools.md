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
| `removed[].kind` | `"post"`, `"comment"` | yes |   |   |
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

Reports a post or a comment to the business for the signed-in customer. It is hidden for them at once, and for everyone after the number of reports the business set. Whoever wrote it is never told who reported it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kind` | `"post"`, `"comment"` | yes |   |   |
| `id` | string | yes | min length 1, max length 64 |   |
| `reason` | `"unkind"`, `"no_consent"`, `"spam"`, `"unsafe"`, `"other"`, `"in_photo"` | yes |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `reportId` | string | yes |   |   |

### block

Blocks whoever wrote a post or a comment, for the signed-in customer: neither sees the other's posts and comments. Name the post or comment, or the caller's own report of it. The business's own posts can't be blocked. The other person is not told.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `of` | `"post"`, `"comment"`, `"report"` | yes |   |   |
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

Asks the business to look again at one of the signed-in customer's own posts or comments that was removed. Asking twice changes nothing.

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

Posts and comments waiting for someone on the staff to look: each one reported, with why, who by and when, and each one removed whose author asked for another look. Newest first. Hidden from whoever reported it until it is answered. Read-only.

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
| `items[].kind` | `"post"`, `"comment"` | yes |   |   |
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
| `items[].askedAgainAt` | string or null | yes |   | Removed, and its author asked for another look |
| `items[].since` | string or null | yes |   | When it last needed a look |
| `more` | boolean | yes |   |   |

### checkItem

One post or comment that waits for a look, with what is around it (the post it answers and the comments beside it), who reported it and why, and how many of its author's posts and comments were removed before. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `community:check` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kind` | `"post"`, `"comment"` | yes |   |   |
| `id` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `item` | object | yes |   |   |
| `item.kind` | `"post"`, `"comment"` | yes |   |   |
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

Removes a post or comment for everyone and answers its reports. Its author is told in one line and may ask for another look. It can be put back.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `community:check` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kind` | `"post"`, `"comment"` | yes |   |   |
| `id` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"shown"`, `"removed"` | yes |   |   |

### putBack

Shows a reported or removed post or comment to everyone again, with its likes and comments, and answers its reports. Whoever reported it still doesn't see it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `community:check` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kind` | `"post"`, `"comment"` | yes |   |   |
| `id` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"shown"`, `"removed"` | yes |   |   |

### removeAndPause

Removes a post or comment, and stops its author posting and commenting for 7 days. They can still read, report and block, and are told until when. The business's own posts have nobody to pause.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `community:check` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kind` | `"post"`, `"comment"` | yes |   |   |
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

The starter list of words refused in posts and comments, so whoever looks after the community can allow one. The words added and allowed here are in the settings. Read-only.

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

## Automations

### tellOfReport

**Tell of something reported.** When someone reports a post or a comment, tells the admins there is something to check. Only the first report of each says so, and it never says what was written or who reported it.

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

## Groups for a class type

A group whose people are whoever books a class type, added as they book. On only while [bookings](/packs/bookings/) is installed and on.

### addBooked

**Add people to a class type's group.** When someone books a class, puts them in the groups for its class type. Someone who left a group is not put back.

|  |  |
| --- | --- |
| Trigger | record on bookings.booking (created) |
| Steps | `add` Put them in the class type's groups |

### fillGroup

**Fill a class type's new group.** When a group is made for a class type, puts in the last 500 people who booked one.

|  |  |
| --- | --- |
| Trigger | record on community.group (created) |
| Steps | `fill` Put in the people who booked it |

## Core operations it may call

The operations its code may call through `ctx.ops`, as its manifest asks for them.

- [`circle.pictures`](/reference/operations/circle/#circlepictures)
- [`circle.replies`](/reference/operations/circle/#circlereplies)
- [`circle.standing`](/reference/operations/circle/#circlestanding)
- [`content.list`](/reference/operations/content/#contentlist)
- [`notification.send`](/reference/operations/notification/#notificationsend)
- [`public.list`](/reference/operations/public/#publiclist)
- [`settings.get`](/reference/operations/settings/#settingsget)

Host modules it asks for: `ops`.
