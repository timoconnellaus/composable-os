---
title: "Community: data model"
sidebar:
  label: "Data model"
  order: 1
editUrl: false
---

A general pack: a business of another kind installs it unchanged. It requires no domain pack.

It requires no other pack.

## Community group (`community.group`)

People who read and post to each other: everyone, the people who book a class type or an event, or whoever joins.

|  |  |
| --- | --- |
| Plural | Community groups |
| Title field | `name` |
| Listed in | the menu, in its suggested place |
| Suggested place | `community`, position 30 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`circle`](/reference/behaviours/#circle) |
| Indexes | `state`; `people` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `lead` | `text` | Who runs it |   |   | A first name people know, such as the staff member who runs it. |
| `people` | `select` | Who is in it |   | one of `everyone`, `rule`, `join`; default `"join"` |   |
| `posts` | `boolean` | Customers post in it |   | default `true` | Off, only the business posts and people comment. |
| `chat` | `boolean` | Chat |   | default `false` | The people in it chat together. It also needs Chat in groups, in Community settings. |
| `chatOpen` | `boolean` | Everyone in it writes in the chat |   | default `true` | Off, only the business writes in it. |
| `children` | `boolean` | For a children's class |   | default `false` | Its chat is for parents and staff members. Children are never in it, whatever this says. |
| `state` | `select` | State |   | one of `active`, `archived`; default `"active"` |   |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New group",
    "fields": [
      "name",
      "lead",
      "people",
      "posts",
      "chat"
    ]
  },
  "circle": {
    "role": "group",
    "read": [
      "name",
      "lead",
      "people",
      "posts",
      "chat",
      "chatOpen",
      "children"
    ],
    "when": {
      "field": "state",
      "in": [
        "active"
      ]
    },
    "everyone": {
      "field": "people",
      "in": [
        "everyone"
      ]
    },
    "open": {
      "field": "people",
      "in": [
        "join"
      ]
    },
    "posting": "posts",
    "chat": {
      "on": "chat",
      "writing": "chatOpen"
    }
  }
}
```

</details>

## Person in a group (`community.member`)

One person's place in one group, kept when they leave so nothing adds them back.

|  |  |
| --- | --- |
| Plural | People in groups |
| Title field | `state` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer), [`circle`](/reference/behaviours/#circle) |
| Indexes | `person`; `group` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `group` | `relation` | Group | yes | to `community.group` |   |
| `person` | `relation` | Person | yes | to `person` |   |
| `forChild` | `relation` | Here for |   | to `person`, many; read-only | The children they are in the group for. Empty: themselves. A child is never in it. |
| `state` | `select` | State |   | one of `in`, `left`, `gone`; default `"in"` |   |

### Relations

- `group` → `community.group`
- `person` → `person`
- `forChild` → `person` (many)

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "group",
        "person"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "group",
      "forChild",
      "state"
    ],
    "write": []
  },
  "circle": {
    "role": "member",
    "of": "group",
    "in": {
      "field": "state",
      "in": [
        "in"
      ]
    },
    "for": "forChild"
  }
}
```

</details>

## Community post (`community.post`)

What someone, or the business, posted to everyone or a group.

|  |  |
| --- | --- |
| Plural | Community posts |
| Title field | `shownName` |
| Listed in | the menu, in its suggested place |
| Suggested place | `community`, position 20 |
| Behaviours | [`customer`](/reference/behaviours/#customer), [`circle`](/reference/behaviours/#circle) |
| Indexes | `author`; `group`; `state`; `at` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `words` | `longText` | Words |   | read-only |   |
| `author` | `relation` | Written by |   | to `person`; read-only | Never shown to other customers. Empty on the business's own. |
| `shownName` | `text` | Name shown |   | read-only | First name and last initial, as others see them, set when it was posted. |
| `state` | `select` | State |   | one of `shown`, `removed`; default `"shown"`; read-only |   |
| `askedAgainAt` | `datetime` | Asked for another look |   |   | When its author asked the business to look again after it was removed. |
| `lookedAgainAt` | `datetime` | Looked at again |   | read-only |   |
| `group` | `relation` | Group |   | to `community.group`; read-only | Empty: everyone. |
| `kind` | `select` | Posted by |   | one of `member`, `business`; default `"member"`; read-only |   |
| `at` | `datetime` | Shows from |   | read-only | When it was posted, or when it will be: nobody else reads it before then. |
| `pinnedUntil` | `datetime` | Pinned until |   | read-only | On top of Home until then. Only the business's own posts. |
| `photo1` | `file` | Photo 1 |   | read-only |   |
| `photo2` | `file` | Photo 2 |   | read-only |   |
| `photo3` | `file` | Photo 3 |   | read-only |   |
| `photo4` | `file` | Photo 4 |   | read-only |   |

### Relations

- `author` → `person`
- `group` → `community.group`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "customer": {
    "field": "author",
    "read": [
      "words",
      "author",
      "shownName",
      "group",
      "kind",
      "state",
      "askedAgainAt",
      "lookedAgainAt",
      "at",
      "pinnedUntil",
      "photo1",
      "photo2",
      "photo3",
      "photo4",
      "createdAt"
    ],
    "write": [],
    "delete": true
  },
  "circle": {
    "role": "post",
    "read": [
      "words",
      "shownName",
      "group",
      "kind",
      "state",
      "at",
      "pinnedUntil",
      "photo1",
      "photo2",
      "photo3",
      "photo4",
      "createdAt"
    ],
    "name": "shownName",
    "when": {
      "field": "state",
      "in": [
        "shown"
      ]
    },
    "from": "at",
    "photos": {
      "fields": [
        "photo1",
        "photo2",
        "photo3",
        "photo4"
      ],
      "on": "sharePhotos"
    },
    "rules": {
      "on": "on",
      "always": {
        "field": "kind",
        "in": [
          "business"
        ]
      },
      "holders": "holders",
      "hideAfter": "hideAfter",
      "tell": [
        "houseRules",
        "blockedWords",
        "allowedWords",
        "contact",
        "childrenPhotos"
      ]
    },
    "group": {
      "field": "group",
      "everyone": "postToHome"
    }
  }
}
```

</details>

## Community comment (`community.comment`)

What someone wrote under a post.

|  |  |
| --- | --- |
| Plural | Community comments |
| Title field | `shownName` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`customer`](/reference/behaviours/#customer), [`circle`](/reference/behaviours/#circle) |
| Indexes | `post`; `author`; `state` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `words` | `longText` | Words |   | read-only |   |
| `author` | `relation` | Written by |   | to `person`; read-only | Never shown to other customers. Empty on the business's own. |
| `shownName` | `text` | Name shown |   | read-only | First name and last initial, as others see them, set when it was posted. |
| `state` | `select` | State |   | one of `shown`, `removed`; default `"shown"`; read-only |   |
| `askedAgainAt` | `datetime` | Asked for another look |   |   | When its author asked the business to look again after it was removed. |
| `lookedAgainAt` | `datetime` | Looked at again |   | read-only |   |
| `post` | `relation` | Post |   | to `community.post`; read-only |   |

### Relations

- `author` → `person`
- `post` → `community.post`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "customer": {
    "field": "author",
    "read": [
      "words",
      "author",
      "shownName",
      "post",
      "state",
      "askedAgainAt",
      "lookedAgainAt",
      "createdAt"
    ],
    "write": [],
    "delete": true
  },
  "circle": {
    "role": "reply",
    "to": "post",
    "read": [
      "words",
      "shownName",
      "post",
      "state",
      "createdAt"
    ],
    "name": "shownName",
    "when": {
      "field": "state",
      "in": [
        "shown"
      ]
    },
    "on": "likeAndComment"
  }
}
```

</details>

## Community like (`community.like`)

One person's like of one post.

|  |  |
| --- | --- |
| Plural | Community likes |
| Title field | `kind` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer), [`circle`](/reference/behaviours/#circle) |
| Indexes | `post`; `person` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `kind` | `select` | Kind |   | one of `like`; default `"like"`; read-only |   |
| `post` | `relation` | Post |   | to `community.post`; read-only |   |
| `person` | `relation` | Liked by |   | to `person`; read-only |   |

### Relations

- `post` → `community.post`
- `person` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "post",
        "person"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "post"
    ],
    "write": [],
    "delete": true
  },
  "circle": {
    "role": "reply",
    "to": "post",
    "on": "likeAndComment"
  }
}
```

</details>

## Chat message (`community.message`)

What someone said in a group's chat.

|  |  |
| --- | --- |
| Plural | Chat messages |
| Title field | `shownName` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer), [`circle`](/reference/behaviours/#circle) |
| Indexes | `group`; `author`; `state` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `words` | `longText` | Words |   | read-only |   |
| `author` | `relation` | Written by |   | to `person`; read-only | Never shown to other customers. Empty on the business's own. |
| `shownName` | `text` | Name shown |   | read-only | First name and last initial, as others see them, set when it was posted. |
| `state` | `select` | State |   | one of `shown`, `gone`, `removed`, `cleared`; default `"shown"`; read-only |   |
| `askedAgainAt` | `datetime` | Asked for another look |   |   | When its author asked the business to look again after it was removed. |
| `lookedAgainAt` | `datetime` | Looked at again |   | read-only |   |
| `photo` | `file` | Photo |   | read-only |   |
| `group` | `relation` | Group |   | to `community.group`; read-only |   |
| `answers` | `relation` | Answers |   | to `community.message`; read-only |   |
| `kind` | `select` | Written by |   | one of `member`, `staff`; default `"member"`; read-only |   |
| `key` | `text` | Sent as |   | read-only | The phone's own name for it, so one sent twice is kept once. |

### Relations

- `author` → `person`
- `group` → `community.group`
- `answers` → `community.message`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "group",
        "key"
      ]
    }
  ],
  "customer": {
    "field": "author",
    "read": [
      "words",
      "photo",
      "author",
      "shownName",
      "group",
      "answers",
      "kind",
      "key",
      "state",
      "askedAgainAt",
      "lookedAgainAt",
      "createdAt"
    ],
    "write": []
  },
  "circle": {
    "role": "message",
    "to": "group",
    "read": [
      "words",
      "photo",
      "shownName",
      "group",
      "answers",
      "kind",
      "state",
      "createdAt"
    ],
    "name": "shownName",
    "when": {
      "field": "state",
      "in": [
        "shown",
        "gone"
      ]
    },
    "gone": {
      "field": "state",
      "in": [
        "gone"
      ]
    },
    "always": {
      "field": "kind",
      "in": [
        "staff"
      ]
    },
    "on": "chats",
    "answers": "answers",
    "said": [
      "words",
      "photo"
    ]
  }
}
```

</details>

## Chat like (`community.messagelike`)

One person's like of one message.

|  |  |
| --- | --- |
| Plural | Chat likes |
| Title field | `kind` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer), [`circle`](/reference/behaviours/#circle) |
| Indexes | `message`; `person` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `kind` | `select` | Kind |   | one of `like`; default `"like"`; read-only |   |
| `message` | `relation` | Message |   | to `community.message`; read-only |   |
| `person` | `relation` | Liked by |   | to `person`; read-only |   |

### Relations

- `message` → `community.message`
- `person` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "message",
        "person"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "message"
    ],
    "write": [],
    "delete": true
  },
  "circle": {
    "role": "reply",
    "to": "message"
  }
}
```

</details>

## Chat read mark (`community.chatmark`)

When one person last read one chat, and which of its messages alert them.

|  |  |
| --- | --- |
| Plural | Chat read marks |
| Title field | `alerts` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `group`; `person` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `group` | `relation` | Group |   | to `community.group`; read-only |   |
| `person` | `relation` | Person |   | to `person`; read-only |   |
| `readAt` | `datetime` | Read up to |   |   |   |
| `alerts` | `select` | Alerts |   | one of `all`, `replies`, `none`; default `"all"` |   |

### Relations

- `group` → `community.group`
- `person` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "group",
        "person"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "group",
      "readAt",
      "alerts"
    ],
    "write": []
  }
}
```

</details>

## Community report (`community.report`)

One person's report of a post, a comment or a message, open until someone answers it.

|  |  |
| --- | --- |
| Plural | Community reports |
| Title field | `reason` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer), [`circle`](/reference/behaviours/#circle) |
| Indexes | `state`; `post`; `comment`; `message`; `person` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `reason` | `select` | Why |   | one of `unkind`, `no_consent`, `spam`, `unsafe`, `other`, `in_photo`; read-only |   |
| `post` | `relation` | Post |   | to `community.post`; read-only |   |
| `comment` | `relation` | Comment |   | to `community.comment`; read-only |   |
| `message` | `relation` | Message |   | to `community.message`; read-only |   |
| `said` | `longText` | What it said |   | read-only | A message's words when it was reported: its writer can delete it after. |
| `person` | `relation` | Reported by |   | to `person`; read-only |   |
| `who` | `relation` | Written by |   | to `person`; read-only |   |
| `state` | `select` | State |   | one of `open`, `kept`, `removed`; default `"open"`; read-only |   |

### Relations

- `post` → `community.post`
- `comment` → `community.comment`
- `message` → `community.message`
- `person` → `person`
- `who` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "person",
        "post"
      ]
    },
    {
      "fields": [
        "person",
        "comment"
      ]
    },
    {
      "fields": [
        "person",
        "message"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "reason",
      "post",
      "comment",
      "message",
      "createdAt"
    ],
    "write": []
  },
  "circle": {
    "role": "report",
    "of": [
      "post",
      "comment",
      "message"
    ],
    "who": "who",
    "open": {
      "field": "state",
      "in": [
        "open"
      ]
    },
    "said": [
      "said"
    ]
  }
}
```

</details>

## Community block (`community.block`)

One person who chose not to see another, or be seen by them, in Community.

|  |  |
| --- | --- |
| Plural | Community blocks |
| Title field | `shownName` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer), [`circle`](/reference/behaviours/#circle) |
| Indexes | `person`; `who` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `person` | `relation` | Blocked by |   | to `person`; read-only |   |
| `who` | `relation` | Blocked |   | to `person`; read-only |   |
| `shownName` | `text` | Name shown |   | read-only |   |
| `post` | `relation` | From a post |   | to `community.post`; read-only |   |
| `comment` | `relation` | From a comment |   | to `community.comment`; read-only |   |
| `message` | `relation` | From a message |   | to `community.message`; read-only |   |
| `report` | `relation` | From a report |   | to `community.report`; read-only |   |

### Relations

- `person` → `person`
- `who` → `person`
- `post` → `community.post`
- `comment` → `community.comment`
- `message` → `community.message`
- `report` → `community.report`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "person",
        "who"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "shownName",
      "post",
      "comment",
      "message",
      "report"
    ],
    "write": [],
    "delete": true
  },
  "circle": {
    "role": "block",
    "of": [
      "post",
      "comment",
      "message",
      "report"
    ],
    "who": "who",
    "name": "shownName"
  }
}
```

</details>

## Community standing (`community.profile`)

That a person read the house rules, until when they are paused, and where they chose to be shown to others.

|  |  |
| --- | --- |
| Plural | Community standings |
| Title field | `state` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer), [`circle`](/reference/behaviours/#circle) |
| Indexes | `person` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `state` | `select` | State |   | one of `in`; default `"in"`; read-only |   |
| `person` | `relation` | Person |   | to `person`; read-only |   |
| `rulesSeenAt` | `datetime` | Read the house rules |   |   |   |
| `pausedUntil` | `datetime` | Paused until |   | read-only | Until then they read, and can't post, comment or chat. |
| `onClassLists` | `boolean` | Shown on class lists |   |   | They chose to be shown among who is going to a class. |
| `onChallengeBoards` | `boolean` | Shown on challenge boards |   |   |   |
| `inShoutOuts` | `boolean` | Shown in shout-outs |   |   |   |

### Relations

- `person` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "person"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "rulesSeenAt",
      "pausedUntil",
      "onClassLists",
      "onChallengeBoards",
      "inShoutOuts"
    ],
    "write": []
  },
  "circle": {
    "role": "pause",
    "until": "pausedUntil",
    "shows": {
      "classLists": "onClassLists",
      "boards": "onChallengeBoards",
      "shoutOuts": "inShoutOuts"
    }
  }
}
```

</details>

## Views

| View | Object | Label |
| --- | --- | --- |
| `postsShown` | `community.post` | Posts |
| `postsRemoved` | `community.post` | Removed |
