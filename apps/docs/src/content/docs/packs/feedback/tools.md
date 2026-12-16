---
title: "Feedback: operations and tools"
sidebar:
  label: "Operations and tools"
  order: 2
editUrl: false
---

Each tool is called as `x.feedback.<tool>`. Its description is the one a model reads. Input and output are the tool's schemas.

## Tools

### commentAdd

Add a review comment on an element of a screen of the running app, as review mode does: what is wrong (words), the element's chain of names from the screen down (ADR 1320: screen:…, dialog:…, field:…), where on the element the pin is, the screen's address, width, theme and platform, the role the reviewer is signed in with, the console errors and failed requests just before (the last 20 of each), and the picture of the screen (the id of a record file the caller uploaded, which the comment then keeps). It starts open. Only on a test environment. Returns the comment.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `feedback:review` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `words` | string | yes | min length 1, max length 5000 | What is wrong, in the reviewer's words |
| `chain` | array of string | yes | at least 1, at most 20 | The element's names from the screen down; the last is the pinned element |
| `pin` | object |   |   | Where on the element the pin is, from its top left, 0 to 1 |
| `pin.x` | number | yes | ≥ 0, ≤ 1 |   |
| `pin.y` | number | yes | ≥ 0, ≤ 1 |   |
| `address` | string | yes | min length 1, max length 2000 | The screen's URL |
| `width` | integer | yes | ≥ 0, ≤ 10000 | The screen's width in CSS pixels |
| `theme` | `"light"`, `"dark"` | yes |   |   |
| `platform` | `"web"`, `"phone"` |   | default `"web"` |   |
| `role` | string |   | max length 80 | The role the reviewer is signed in with (admin, member, a pack role) |
| `consoleErrors` | array of object |   | at most 20, default `[]` | The last console errors before the comment, oldest first |
| `consoleErrors[].message` | string | yes | max length 2000 |   |
| `consoleErrors[].at` | string |   | max length 40 |   |
| `failedRequests` | array of object |   | at most 20, default `[]` | The last failed requests before the comment, oldest first |
| `failedRequests[].method` | string | yes | max length 10 |   |
| `failedRequests[].url` | string | yes | max length 2000 |   |
| `failedRequests[].status` | integer | yes | ≥ 0, ≤ 999 | 0: no answer at all |
| `failedRequests[].at` | string |   | max length 40 |   |
| `picture` | string (starts_with) |   | max length 64, pattern `^fil_.*` | The picture of the screen with the pin: the id of the record file you uploaded (POST /api/files), not yet attached to anything. The host attaches it to the comment |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `number` | number or null | yes |   | The comment's number, its pin's: 1 up as they are made |
| `title` | string or null | yes |   |   |
| `words` | string or null | yes |   |   |
| `state` | `"open"`, `"seen"`, `"working"`, `"fixed"`, `"done"` | yes |   |   |
| `screen` | string or null | yes |   | The screen's name, screen:&lt;slice&gt;/&lt;place&gt; |
| `element` | string or null | yes |   | The pinned element's own name |
| `chain` | array of string | yes |   | The element's names from the screen down (ADR 1320) |
| `pin` | object or null | yes |   | Where on the element the pin is, from its top left, 0 to 1 |
| `pin.x` | number | yes |   |   |
| `pin.y` | number | yes |   |   |
| `address` | string or null | yes |   | The screen's URL |
| `width` | number or null | yes |   | The screen's width in CSS pixels |
| `theme` | `"light"`, `"dark"` or null | yes |   |   |
| `platform` | `"web"`, `"phone"` or null | yes |   |   |
| `role` | string or null | yes |   | The role the reviewer was signed in with |
| `madeBy` | string or null | yes |   | The staff account that made it |
| `madeByName` | string or null | yes |   |   |
| `picture` | string or null | yes |   | The picture of the screen: a record file's id, served at /api/files/&lt;id&gt; to whoever may read the comment; an agent reads it with file.read, on a test environment only |
| `whatChanged` | string or null | yes |   | What the fix changed, said when it was fixed |
| `waiting` | boolean | yes |   | Its latest reply asks the reviewer a question nobody has answered yet |
| `lastReplyAt` | string or null | yes |   |   |
| `changedAt` | string or null | yes |   |   |
| `lastChange` | `"added"`, `"moved"`, `"replied"`, `"answered"` or null | yes |   | What its last change was |
| `changedByAgent` | boolean | yes |   | Its last change was an agent's |

### commentList

Review comments, newest change first: by default every comment not done; narrow by state, by screen (its name, screen:&lt;slice&gt;/&lt;place&gt;) or to those waiting for the reviewer (the latest reply asks a question nobody has answered). The count waiting is the Review button's. Only on a test environment. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `feedback:review` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `state` | `"open"`, `"seen"`, `"working"`, `"fixed"`, `"done"` |   |   | Only this state; default every but done |
| `screen` | string |   | min length 1, max length 200 |   |
| `waiting` | boolean |   |   | Only those waiting for the reviewer |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `comments` | array of object | yes |   |   |
| `comments[].id` | string | yes |   |   |
| `comments[].number` | number or null | yes |   | The comment's number, its pin's: 1 up as they are made |
| `comments[].title` | string or null | yes |   |   |
| `comments[].words` | string or null | yes |   |   |
| `comments[].state` | `"open"`, `"seen"`, `"working"`, `"fixed"`, `"done"` | yes |   |   |
| `comments[].screen` | string or null | yes |   | The screen's name, screen:&lt;slice&gt;/&lt;place&gt; |
| `comments[].element` | string or null | yes |   | The pinned element's own name |
| `comments[].chain` | array of string | yes |   | The element's names from the screen down (ADR 1320) |
| `comments[].pin` | object or null | yes |   | Where on the element the pin is, from its top left, 0 to 1 |
| `comments[].pin.x` | number | yes |   |   |
| `comments[].pin.y` | number | yes |   |   |
| `comments[].address` | string or null | yes |   | The screen's URL |
| `comments[].width` | number or null | yes |   | The screen's width in CSS pixels |
| `comments[].theme` | `"light"`, `"dark"` or null | yes |   |   |
| `comments[].platform` | `"web"`, `"phone"` or null | yes |   |   |
| `comments[].role` | string or null | yes |   | The role the reviewer was signed in with |
| `comments[].madeBy` | string or null | yes |   | The staff account that made it |
| `comments[].madeByName` | string or null | yes |   |   |
| `comments[].picture` | string or null | yes |   | The picture of the screen: a record file's id, served at /api/files/&lt;id&gt; to whoever may read the comment; an agent reads it with file.read, on a test environment only |
| `comments[].whatChanged` | string or null | yes |   | What the fix changed, said when it was fixed |
| `comments[].waiting` | boolean | yes |   | Its latest reply asks the reviewer a question nobody has answered yet |
| `comments[].lastReplyAt` | string or null | yes |   |   |
| `comments[].changedAt` | string or null | yes |   |   |
| `comments[].lastChange` | `"added"`, `"moved"`, `"replied"`, `"answered"` or null | yes |   | What its last change was |
| `comments[].changedByAgent` | boolean | yes |   | Its last change was an agent's |
| `waiting` | number | yes |   | How many of them wait for the reviewer |
| `truncated` | boolean | yes |   |   |

### commentGet

One review comment with everything it keeps (the words, the element's chain of names, the pin, the screen's address, width, theme and platform, the reviewer's role, the console errors and failed requests, the picture's record file) and its thread of replies, oldest first: who said each, whether it asks or answers a question, and the move it made. Only on a test environment. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `feedback:review` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `commentId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `number` | number or null | yes |   | The comment's number, its pin's: 1 up as they are made |
| `title` | string or null | yes |   |   |
| `words` | string or null | yes |   |   |
| `state` | `"open"`, `"seen"`, `"working"`, `"fixed"`, `"done"` | yes |   |   |
| `screen` | string or null | yes |   | The screen's name, screen:&lt;slice&gt;/&lt;place&gt; |
| `element` | string or null | yes |   | The pinned element's own name |
| `chain` | array of string | yes |   | The element's names from the screen down (ADR 1320) |
| `pin` | object or null | yes |   | Where on the element the pin is, from its top left, 0 to 1 |
| `pin.x` | number | yes |   |   |
| `pin.y` | number | yes |   |   |
| `address` | string or null | yes |   | The screen's URL |
| `width` | number or null | yes |   | The screen's width in CSS pixels |
| `theme` | `"light"`, `"dark"` or null | yes |   |   |
| `platform` | `"web"`, `"phone"` or null | yes |   |   |
| `role` | string or null | yes |   | The role the reviewer was signed in with |
| `madeBy` | string or null | yes |   | The staff account that made it |
| `madeByName` | string or null | yes |   |   |
| `picture` | string or null | yes |   | The picture of the screen: a record file's id, served at /api/files/&lt;id&gt; to whoever may read the comment; an agent reads it with file.read, on a test environment only |
| `whatChanged` | string or null | yes |   | What the fix changed, said when it was fixed |
| `waiting` | boolean | yes |   | Its latest reply asks the reviewer a question nobody has answered yet |
| `lastReplyAt` | string or null | yes |   |   |
| `changedAt` | string or null | yes |   |   |
| `lastChange` | `"added"`, `"moved"`, `"replied"`, `"answered"` or null | yes |   | What its last change was |
| `changedByAgent` | boolean | yes |   | Its last change was an agent's |
| `consoleErrors` | array of object | yes |   |   |
| `consoleErrors[].message` | string | yes |   |   |
| `consoleErrors[].at` | string or null | yes |   |   |
| `failedRequests` | array of object | yes |   |   |
| `failedRequests[].method` | string | yes |   |   |
| `failedRequests[].url` | string | yes |   |   |
| `failedRequests[].status` | number | yes |   |   |
| `failedRequests[].at` | string or null | yes |   |   |
| `replies` | array of object | yes |   |   |
| `replies[].id` | string | yes |   |   |
| `replies[].words` | string or null | yes |   |   |
| `replies[].asks` | boolean | yes |   | A question the reviewer is asked to answer |
| `replies[].answers` | boolean | yes |   | A person's answer to a comment that was waiting for them |
| `replies[].byAgent` | boolean | yes |   | Said by an agent (the assistant or an MCP client) |
| `replies[].author` | string or null | yes |   |   |
| `replies[].authorName` | string or null | yes |   |   |
| `replies[].moved` | `"open"`, `"seen"`, `"working"`, `"fixed"`, `"done"` or null | yes |   | The state it moved the comment to |
| `replies[].at` | string or null | yes |   |   |

### commentMove

Move a review comment: to seen (you have read it), working (on it now), fixed (with words saying what changed, which also reply in its thread) or back to open (reopened). Done is the reviewer's alone: commentDone, which no agent may call. Give `from`, the state you read, to move only from there: a comment moved meanwhile is refused as a conflict. Only on a test environment. Returns the comment and the reply, if words were given.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `feedback:review` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `commentId` | string | yes | min length 1, max length 64 |   |
| `to` | `"seen"`, `"working"`, `"fixed"`, `"open"` | yes |   |   |
| `from` | `"open"`, `"seen"`, `"working"`, `"fixed"`, `"done"` |   |   | Move only from this state |
| `words` | string |   | min length 1, max length 5000 | What changed (needed for fixed), or anything else to say; a reply in its thread |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `comment` | object | yes |   |   |
| `comment.id` | string | yes |   |   |
| `comment.number` | number or null | yes |   | The comment's number, its pin's: 1 up as they are made |
| `comment.title` | string or null | yes |   |   |
| `comment.words` | string or null | yes |   |   |
| `comment.state` | `"open"`, `"seen"`, `"working"`, `"fixed"`, `"done"` | yes |   |   |
| `comment.screen` | string or null | yes |   | The screen's name, screen:&lt;slice&gt;/&lt;place&gt; |
| `comment.element` | string or null | yes |   | The pinned element's own name |
| `comment.chain` | array of string | yes |   | The element's names from the screen down (ADR 1320) |
| `comment.pin` | object or null | yes |   | Where on the element the pin is, from its top left, 0 to 1 |
| `comment.pin.x` | number | yes |   |   |
| `comment.pin.y` | number | yes |   |   |
| `comment.address` | string or null | yes |   | The screen's URL |
| `comment.width` | number or null | yes |   | The screen's width in CSS pixels |
| `comment.theme` | `"light"`, `"dark"` or null | yes |   |   |
| `comment.platform` | `"web"`, `"phone"` or null | yes |   |   |
| `comment.role` | string or null | yes |   | The role the reviewer was signed in with |
| `comment.madeBy` | string or null | yes |   | The staff account that made it |
| `comment.madeByName` | string or null | yes |   |   |
| `comment.picture` | string or null | yes |   | The picture of the screen: a record file's id, served at /api/files/&lt;id&gt; to whoever may read the comment; an agent reads it with file.read, on a test environment only |
| `comment.whatChanged` | string or null | yes |   | What the fix changed, said when it was fixed |
| `comment.waiting` | boolean | yes |   | Its latest reply asks the reviewer a question nobody has answered yet |
| `comment.lastReplyAt` | string or null | yes |   |   |
| `comment.changedAt` | string or null | yes |   |   |
| `comment.lastChange` | `"added"`, `"moved"`, `"replied"`, `"answered"` or null | yes |   | What its last change was |
| `comment.changedByAgent` | boolean | yes |   | Its last change was an agent's |
| `reply` | object or null | yes |   |   |
| `reply.id` | string | yes |   |   |
| `reply.words` | string or null | yes |   |   |
| `reply.asks` | boolean | yes |   | A question the reviewer is asked to answer |
| `reply.answers` | boolean | yes |   | A person's answer to a comment that was waiting for them |
| `reply.byAgent` | boolean | yes |   | Said by an agent (the assistant or an MCP client) |
| `reply.author` | string or null | yes |   |   |
| `reply.authorName` | string or null | yes |   |   |
| `reply.moved` | `"open"`, `"seen"`, `"working"`, `"fixed"`, `"done"` or null | yes |   | The state it moved the comment to |
| `reply.at` | string or null | yes |   |   |

### commentDone

Mark a review comment done: the reviewer agrees it is right now. A person's own act: the assistant and MCP clients are refused. With words, they reply in its thread. Only on a test environment. Returns the comment and the reply, if any.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `feedback:review` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `commentId` | string | yes | min length 1, max length 64 |   |
| `from` | `"open"`, `"seen"`, `"working"`, `"fixed"`, `"done"` |   |   | Move only from this state |
| `words` | string |   | min length 1, max length 5000 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `comment` | object | yes |   |   |
| `comment.id` | string | yes |   |   |
| `comment.number` | number or null | yes |   | The comment's number, its pin's: 1 up as they are made |
| `comment.title` | string or null | yes |   |   |
| `comment.words` | string or null | yes |   |   |
| `comment.state` | `"open"`, `"seen"`, `"working"`, `"fixed"`, `"done"` | yes |   |   |
| `comment.screen` | string or null | yes |   | The screen's name, screen:&lt;slice&gt;/&lt;place&gt; |
| `comment.element` | string or null | yes |   | The pinned element's own name |
| `comment.chain` | array of string | yes |   | The element's names from the screen down (ADR 1320) |
| `comment.pin` | object or null | yes |   | Where on the element the pin is, from its top left, 0 to 1 |
| `comment.pin.x` | number | yes |   |   |
| `comment.pin.y` | number | yes |   |   |
| `comment.address` | string or null | yes |   | The screen's URL |
| `comment.width` | number or null | yes |   | The screen's width in CSS pixels |
| `comment.theme` | `"light"`, `"dark"` or null | yes |   |   |
| `comment.platform` | `"web"`, `"phone"` or null | yes |   |   |
| `comment.role` | string or null | yes |   | The role the reviewer was signed in with |
| `comment.madeBy` | string or null | yes |   | The staff account that made it |
| `comment.madeByName` | string or null | yes |   |   |
| `comment.picture` | string or null | yes |   | The picture of the screen: a record file's id, served at /api/files/&lt;id&gt; to whoever may read the comment; an agent reads it with file.read, on a test environment only |
| `comment.whatChanged` | string or null | yes |   | What the fix changed, said when it was fixed |
| `comment.waiting` | boolean | yes |   | Its latest reply asks the reviewer a question nobody has answered yet |
| `comment.lastReplyAt` | string or null | yes |   |   |
| `comment.changedAt` | string or null | yes |   |   |
| `comment.lastChange` | `"added"`, `"moved"`, `"replied"`, `"answered"` or null | yes |   | What its last change was |
| `comment.changedByAgent` | boolean | yes |   | Its last change was an agent's |
| `reply` | object or null | yes |   |   |
| `reply.id` | string | yes |   |   |
| `reply.words` | string or null | yes |   |   |
| `reply.asks` | boolean | yes |   | A question the reviewer is asked to answer |
| `reply.answers` | boolean | yes |   | A person's answer to a comment that was waiting for them |
| `reply.byAgent` | boolean | yes |   | Said by an agent (the assistant or an MCP client) |
| `reply.author` | string or null | yes |   |   |
| `reply.authorName` | string or null | yes |   |   |
| `reply.moved` | `"open"`, `"seen"`, `"working"`, `"fixed"`, `"done"` or null | yes |   | The state it moved the comment to |
| `reply.at` | string or null | yes |   |   |

### replyAdd

Reply in a review comment's thread. `asks: true` makes it a question for the reviewer: the comment then waits for them (a dot on its pin, first in the side panel, counted on the Review button) until a person replies. A person's reply to a waiting comment answers it. `moveTo` moves the comment in the same write (fixed: the words say what changed). Only on a test environment. Returns the comment and the reply.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `feedback:review` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `commentId` | string | yes | min length 1, max length 64 |   |
| `words` | string | yes | min length 1, max length 5000 |   |
| `asks` | boolean |   |   | A question the reviewer is asked to answer |
| `moveTo` | `"seen"`, `"working"`, `"fixed"`, `"open"` |   |   | Also move the comment to this state |
| `from` | `"open"`, `"seen"`, `"working"`, `"fixed"`, `"done"` |   |   | With moveTo: move only from this state |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `comment` | object | yes |   |   |
| `comment.id` | string | yes |   |   |
| `comment.number` | number or null | yes |   | The comment's number, its pin's: 1 up as they are made |
| `comment.title` | string or null | yes |   |   |
| `comment.words` | string or null | yes |   |   |
| `comment.state` | `"open"`, `"seen"`, `"working"`, `"fixed"`, `"done"` | yes |   |   |
| `comment.screen` | string or null | yes |   | The screen's name, screen:&lt;slice&gt;/&lt;place&gt; |
| `comment.element` | string or null | yes |   | The pinned element's own name |
| `comment.chain` | array of string | yes |   | The element's names from the screen down (ADR 1320) |
| `comment.pin` | object or null | yes |   | Where on the element the pin is, from its top left, 0 to 1 |
| `comment.pin.x` | number | yes |   |   |
| `comment.pin.y` | number | yes |   |   |
| `comment.address` | string or null | yes |   | The screen's URL |
| `comment.width` | number or null | yes |   | The screen's width in CSS pixels |
| `comment.theme` | `"light"`, `"dark"` or null | yes |   |   |
| `comment.platform` | `"web"`, `"phone"` or null | yes |   |   |
| `comment.role` | string or null | yes |   | The role the reviewer was signed in with |
| `comment.madeBy` | string or null | yes |   | The staff account that made it |
| `comment.madeByName` | string or null | yes |   |   |
| `comment.picture` | string or null | yes |   | The picture of the screen: a record file's id, served at /api/files/&lt;id&gt; to whoever may read the comment; an agent reads it with file.read, on a test environment only |
| `comment.whatChanged` | string or null | yes |   | What the fix changed, said when it was fixed |
| `comment.waiting` | boolean | yes |   | Its latest reply asks the reviewer a question nobody has answered yet |
| `comment.lastReplyAt` | string or null | yes |   |   |
| `comment.changedAt` | string or null | yes |   |   |
| `comment.lastChange` | `"added"`, `"moved"`, `"replied"`, `"answered"` or null | yes |   | What its last change was |
| `comment.changedByAgent` | boolean | yes |   | Its last change was an agent's |
| `reply` | object | yes |   |   |
| `reply.id` | string | yes |   |   |
| `reply.words` | string or null | yes |   |   |
| `reply.asks` | boolean | yes |   | A question the reviewer is asked to answer |
| `reply.answers` | boolean | yes |   | A person's answer to a comment that was waiting for them |
| `reply.byAgent` | boolean | yes |   | Said by an agent (the assistant or an MCP client) |
| `reply.author` | string or null | yes |   |   |
| `reply.authorName` | string or null | yes |   |   |
| `reply.moved` | `"open"`, `"seen"`, `"working"`, `"fixed"`, `"done"` or null | yes |   | The state it moved the comment to |
| `reply.at` | string or null | yes |   |   |

### commentWait

What changed in the review since `cursor`: comments added, moved, replied to or answered, each with what its last change was. By default only a person's changes (a new comment, an answer to your question, a reopened or done comment), not an agent's own. Without a cursor, every comment not done. When nothing has changed the host waits up to 60 seconds (`waitSeconds` to wait less) and answers as soon as something does. Call it again with the cursor it returns. Only on a test environment. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `feedback:review` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `cursor` | string |   | max length 2000 | The cursor the last call returned |
| `waitSeconds` | number |   | ≥ 0, ≤ 60 | Wait at most this long for something new; default 60, 0 answers at once |
| `by` | `"person"`, `"agent"`, `"anyone"` |   | default `"person"` | Whose changes: a person's (default), an agent's, or anyone's |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `changes` | array of object | yes |   | Oldest change first; lastChange says what it was |
| `changes[].id` | string | yes |   |   |
| `changes[].number` | number or null | yes |   | The comment's number, its pin's: 1 up as they are made |
| `changes[].title` | string or null | yes |   |   |
| `changes[].words` | string or null | yes |   |   |
| `changes[].state` | `"open"`, `"seen"`, `"working"`, `"fixed"`, `"done"` | yes |   |   |
| `changes[].screen` | string or null | yes |   | The screen's name, screen:&lt;slice&gt;/&lt;place&gt; |
| `changes[].element` | string or null | yes |   | The pinned element's own name |
| `changes[].chain` | array of string | yes |   | The element's names from the screen down (ADR 1320) |
| `changes[].pin` | object or null | yes |   | Where on the element the pin is, from its top left, 0 to 1 |
| `changes[].pin.x` | number | yes |   |   |
| `changes[].pin.y` | number | yes |   |   |
| `changes[].address` | string or null | yes |   | The screen's URL |
| `changes[].width` | number or null | yes |   | The screen's width in CSS pixels |
| `changes[].theme` | `"light"`, `"dark"` or null | yes |   |   |
| `changes[].platform` | `"web"`, `"phone"` or null | yes |   |   |
| `changes[].role` | string or null | yes |   | The role the reviewer was signed in with |
| `changes[].madeBy` | string or null | yes |   | The staff account that made it |
| `changes[].madeByName` | string or null | yes |   |   |
| `changes[].picture` | string or null | yes |   | The picture of the screen: a record file's id, served at /api/files/&lt;id&gt; to whoever may read the comment; an agent reads it with file.read, on a test environment only |
| `changes[].whatChanged` | string or null | yes |   | What the fix changed, said when it was fixed |
| `changes[].waiting` | boolean | yes |   | Its latest reply asks the reviewer a question nobody has answered yet |
| `changes[].lastReplyAt` | string or null | yes |   |   |
| `changes[].changedAt` | string or null | yes |   |   |
| `changes[].lastChange` | `"added"`, `"moved"`, `"replied"`, `"answered"` or null | yes |   | What its last change was |
| `changes[].changedByAgent` | boolean | yes |   | Its last change was an agent's |
| `cursor` | string | yes |   | Pass it to the next call |
| `more` | boolean | yes |   | More changed than one answer holds: call again at once |

## Automations

None.

## Core operations it may call

The operations its code may call through `ctx.ops`, as its manifest asks for them.

None.

Host modules it asks for: `ops`.
