---
title: "Feedback: data model"
sidebar:
  label: "Data model"
  order: 1
editUrl: false
---

A general pack: a business of another kind installs it unchanged. It requires no domain pack.

It requires no other pack.

## Review comment (`feedback.comment`)

What a reviewer said is wrong with one element of a screen, with the element's names, the screen's address, width, theme and platform, who made it, recent errors and a picture. Open, seen, working on it, fixed or done; replies thread under it.

|  |  |
| --- | --- |
| Plural | Review comments |
| Title field | `title` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`states`](/reference/behaviours/#states) |
| Indexes | `number`; `state, changedAt`; `screen, state`; `changedAt`; `lastReplyAsks` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `number` | `number` | Number |   | read-only | The comment's number, 1 up in the order comments are made: its pin's, and how the reviewer and the agent name it. |
| `title` | `text` | Comment |   | read-only | The first line of what was said, set when the comment is made. |
| `words` | `longText` | What is wrong |   | read-only | What the reviewer said, as they wrote it. |
| `state` | `select` | State |   | one of `open`, `seen`, `working`, `fixed`, `done`; default `"open"` |   |
| `screen` | `text` | Screen |   | read-only | The screen's name (screen:&lt;slice&gt;/&lt;place&gt;), the first of the chain. |
| `element` | `text` | Element |   | read-only | The pinned element's own name (field:bookings.series.staffMember). |
| `context` | `document` | What was on the screen |   | read-only | The element's chain of names from the screen down, where on it the pin is, and the console errors and failed requests just before the comment. |
| `address` | `text` | Address |   | read-only | The screen's URL when the comment was made. |
| `width` | `number` | Width |   | min 0; max 10000; read-only | How wide the screen was, in CSS pixels. |
| `theme` | `select` | Theme |   | one of `light`, `dark`; read-only |   |
| `platform` | `select` | Platform |   | one of `web`, `phone`; default `"web"`; read-only |   |
| `role` | `text` | Signed in as |   | read-only | The role the reviewer was signed in with (admin, member, a pack role). |
| `madeBy` | `user` | Made by |   | read-only | The staff account that made the comment, set by the host's caller. |
| `madeByName` | `text` | Made by |   | read-only |   |
| `screenshot` | `file` | Picture |   | read-only | The picture of the screen with the pin, kept with the comment: served to whoever may read the comment, and read by an agent on a test environment only. |
| `whatChanged` | `longText` | What changed |   |   | What the fix changed, said when the comment is moved to fixed. |
| `lastReplyAt` | `datetime` | Last reply |   | read-only |   |
| `lastReplyAsks` | `boolean` | Last reply asks |   | default `false`; read-only | The latest reply is a question for the reviewer. |
| `waiting` | `formula` | Waiting for you |   |   | The latest reply asks a question, and nobody has answered it yet: the comment waits for the reviewer. |
| `changedAt` | `datetime` | Last change |   | read-only | When it was added, moved or replied to last. |
| `lastChange` | `select` | What changed last |   | one of `added`, `moved`, `replied`, `answered`; read-only |   |
| `changedByAgent` | `boolean` | Changed last by an agent |   | default `false`; read-only | The last change was an agent's (the assistant or an MCP client). |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "open",
    "create": {
      "requires": [
        "words"
      ]
    },
    "moves": [
      {
        "from": "open",
        "to": "seen",
        "by": [
          "staff"
        ]
      },
      {
        "from": [
          "open",
          "seen"
        ],
        "to": "working",
        "by": [
          "staff"
        ]
      },
      {
        "from": [
          "open",
          "seen",
          "working"
        ],
        "to": "fixed",
        "by": [
          "staff"
        ],
        "requires": [
          "whatChanged"
        ]
      },
      {
        "from": [
          "open",
          "seen",
          "working",
          "fixed"
        ],
        "to": "done",
        "by": [
          "host"
        ],
        "tools": [
          "commentDone"
        ]
      },
      {
        "from": [
          "seen",
          "working",
          "fixed",
          "done"
        ],
        "to": "open",
        "by": [
          "staff"
        ]
      }
    ]
  }
}
```

</details>

## Reply (`feedback.reply`)

One reply in a review comment's thread: what was said, by whom, whether it asks the reviewer a question or answers one, and the move it made.

|  |  |
| --- | --- |
| Plural | Replies |
| Title field | `title` |
| Listed in | no menu: reached by links and search |
| Indexes | `comment, at` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Reply |   | read-only |   |
| `comment` | `relation` | Comment |   | to `feedback.comment`; read-only | The review comment it belongs to, set when it is made. |
| `words` | `longText` | What was said |   | read-only |   |
| `asks` | `boolean` | Asks |   | default `false`; read-only | It is a question the reviewer is asked to answer. |
| `answers` | `boolean` | Answers |   | default `false`; read-only | A person's reply to a comment that was waiting for them. |
| `byAgent` | `boolean` | From an agent |   | default `false`; read-only | Said by an agent (the assistant or an MCP client), not a person. |
| `author` | `user` | By |   | read-only |   |
| `authorName` | `text` | By |   | read-only |   |
| `moved` | `select` | Moved it to |   | one of `open`, `seen`, `working`, `fixed`, `done`; read-only |   |
| `at` | `datetime` | When |   | read-only |   |

### Relations

- `comment` → `feedback.comment`
