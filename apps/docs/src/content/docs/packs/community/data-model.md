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

## Challenge (`community.challenge`)

Something people do so many of by a day: 30 classes in 8 weeks. What counts, who can join, what it costs and what they get.

|  |  |
| --- | --- |
| Plural | Challenges |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`states`](/reference/behaviours/#states), [`ages`](/reference/behaviours/#ages), [`whoCan`](/reference/behaviours/#whocan), [`signedIn`](/reference/behaviours/#signedin) |
| Indexes | `state`; `until` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name |   | read-only |   |
| `about` | `longText` | About |   | read-only | Shown on its page, under the name. |
| `picture` | `image` | Picture |   | read-only |   |
| `counts` | `select` | What counts |   | one of `classes`, `visits`, `workouts`, `log`, `test`; default `"classes"`; read-only |   |
| `unit` | `select` | What they log |   | one of `km`, `miles`, `metres`, `minutes`, `hours`, `steps`, `reps`; read-only | For a number they log. |
| `target` | `number` | How many |   | min 1; max 10000000; read-only | Empty: as many as they can. |
| `from` | `date` | From |   | read-only |   |
| `until` | `date` | Last day |   | read-only |   |
| `joinUntil` | `date` | Join until |   | read-only | Empty: until its last day. What they did before they joined counts too. |
| `price` | `currency` | Price for people on a plan |   | min 0; read-only | Empty: free. |
| `otherPrice` | `currency` | Price for everybody else |   | min 0; read-only | Empty: the same as for people on a plan. |
| `board` | `boolean` | Board |   | default `true`; read-only | Shows only people who said yes to boards. Nobody under 18 is on it. |
| `boardShows` | `select` | The board shows |   | one of `places`, `bands`; default `"places"`; read-only |   |
| `prize` | `select` | Finish it and get |   | one of `none`, `credit`, `product`, `draw`; default `"none"`; read-only |   |
| `prizeCredit` | `currency` | Credit |   | min 0; read-only |   |
| `prizeText` | `text` | What it is |   | read-only | What you hand over, or what the draw is for. |
| `shoutOut` | `boolean` | Shout-out at the end |   | read-only | A post on Home naming whoever made it and said yes to shout-outs. |
| `shoutedAt` | `datetime` | Shout-out posted |   | read-only |   |
| `group` | `relation` | Its group |   | to `community.group`; read-only | Whoever joins is added to it. |
| `agesFrom` | `number` | Ages from |   | min 0; max 120; read-only | The youngest it is for. Empty: no youngest. |
| `agesTo` | `number` | Ages to |   | min 0; max 120; read-only | The oldest it is for, included. Empty: no oldest. |
| `agesIn` | `select` | Ages in |   | one of `years`, `months`; read-only | Years, or months for little ones. Empty: years. |
| `whoCan` | `multiSelect` | Who can have it |   | one of `new`, `returning`, `locals`, `proof`, `families`, `members`; read-only | Empty: anyone. The host asks when someone buys, wherever they buy. |
| `whoAway` | `number` | Months away |   | min 1; max 120; read-only | For Coming back: no plan or pass in this many months. Empty: 1. |
| `whoPostcodes` | `text` | Postcodes |   | read-only | For Locals: 2261, 2260, 2250. |
| `whoProofs` | `relation` | Proof of |   | to `proof`, many; read-only | For People with proof: any one of these. Empty: any kind. |
| `state` | `select` | State |   | one of `draft`, `on`, `off` |   |

### Relations

- `group` → `community.group`
- `whoProofs` → `proof` (many)

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "draft",
    "moves": [
      {
        "from": "draft",
        "to": "on",
        "by": [
          "staff"
        ]
      },
      {
        "from": [
          "draft",
          "on"
        ],
        "to": "off",
        "by": [
          "staff"
        ],
        "final": true
      }
    ]
  },
  "ages": {
    "from": "agesFrom",
    "to": "agesTo",
    "in": "agesIn"
  },
  "whoCan": {
    "who": "whoCan",
    "away": "whoAway",
    "postcodes": "whoPostcodes",
    "proofs": "whoProofs",
    "plans": "whoPlans"
  },
  "signedIn": {
    "read": [
      "name",
      "about",
      "picture",
      "counts",
      "unit",
      "target",
      "from",
      "until",
      "joinUntil",
      "price",
      "otherPrice",
      "board",
      "boardShows",
      "prize",
      "prizeCredit",
      "prizeText",
      "shoutOut",
      "group"
    ],
    "when": {
      "field": "state",
      "in": [
        "on"
      ]
    }
  }
}
```

</details>

## Challenge place (`community.entry`)

One person's place in one challenge. How they are doing is counted when it is asked for.

|  |  |
| --- | --- |
| Plural | Challenge places |
| Title field | `state` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`states`](/reference/behaviours/#states), [`unique`](/reference/behaviours/#unique), [`sellable`](/reference/behaviours/#sellable), [`agesOf`](/reference/behaviours/#agesof), [`tally`](/reference/behaviours/#tally), [`customer`](/reference/behaviours/#customer) |
| Indexes | `challenge, state`; `person` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `challenge` | `relation` | Challenge |   | to `community.challenge`; read-only |   |
| `person` | `relation` | Person |   | to `person`; read-only |   |
| `state` | `select` | State |   | one of `pending`, `in`, `left`, `removed`, `expired` |   |
| `price` | `currency` | Price |   | read-only | What it cost when they joined. Empty: free, or paid for at the desk. |
| `paidOrder` | `text` | Order |   | read-only |   |
| `paidAt` | `datetime` | Paid on |   | read-only |   |
| `prizeAt` | `datetime` | Prize given |   | read-only |   |
| `prizeBy` | `user` | Prize given by |   | read-only |   |
| `anywayRules` | `multiSelect` | Let past |   | one of `ages`, `birth_date_needed`, `adult_needed`, `adult_full`, `adult_place`, `tick_needed`, `needs`, `person_on_hold`, `person_limited`, `who_can`, `not_open`, `closed`, `overlap`, `in_row`, …; read-only | What staff let them past when they were booked. |
| `anywayReason` | `text` | Why they were let past |   | read-only | The reason given, if any. |

### Relations

- `challenge` → `community.challenge`
- `person` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "in",
    "create": {
      "in": {
        "pending": [
          "host"
        ]
      },
      "requires": [
        "person",
        "challenge"
      ]
    },
    "moves": [
      {
        "from": "pending",
        "to": "in",
        "by": [
          "host"
        ]
      },
      {
        "from": "pending",
        "to": "expired",
        "by": [
          "host"
        ],
        "final": true
      },
      {
        "from": "in",
        "to": "left",
        "by": [
          "staff",
          "customer"
        ]
      },
      {
        "from": "left",
        "to": "in",
        "by": [
          "staff",
          "customer"
        ]
      },
      {
        "from": "pending",
        "to": "removed",
        "by": [
          "host"
        ],
        "final": true
      },
      {
        "from": [
          "in",
          "left"
        ],
        "to": "removed",
        "by": [
          "staff",
          "host"
        ],
        "final": true
      }
    ],
    "follows": {
      "relation": "challenge",
      "when": {
        "off": "removed"
      },
      "from": [
        "pending",
        "in",
        "left"
      ]
    }
  },
  "unique": [
    {
      "fields": [
        "challenge",
        "person"
      ],
      "states": [
        "pending",
        "in",
        "left"
      ]
    }
  ],
  "sellable": {
    "price": "price",
    "usedIn": "in_person",
    "moves": {
      "held": "pending",
      "paid": "in",
      "expired": "expired",
      "refund": [
        "removed"
      ],
      "tool": {
        "price": true,
        "sets": [
          "challenge"
        ]
      },
      "title": "challenge.name",
      "order": "paidOrder",
      "paidAt": "paidAt"
    },
    "finance": {
      "category": {
        "key": "challenges",
        "label": "Challenges"
      },
      "earned": "at_date",
      "at": "challenge.until"
    }
  },
  "agesOf": {
    "person": "person",
    "of": "challenge",
    "enter": [
      "pending",
      "in"
    ],
    "who": true,
    "anyway": "anywayRules"
  },
  "tally": {
    "of": "challenge",
    "in": {
      "field": "state",
      "in": [
        "in"
      ]
    },
    "from": "from",
    "until": "until",
    "by": "counts",
    "ways": {
      "classes": {
        "counted": "class",
        "among": "classTypes"
      },
      "visits": {
        "visits": true
      },
      "workouts": {
        "counted": "workout"
      },
      "log": {
        "added": true
      },
      "test": {
        "counted": "result",
        "among": "test",
        "must": true
      }
    },
    "target": "target",
    "added": {
      "object": "log",
      "of": "challenge",
      "amount": "amount",
      "date": "date"
    },
    "board": {
      "on": "board",
      "bands": {
        "field": "boardShows",
        "in": [
          "bands"
        ]
      }
    }
  },
  "customer": {
    "field": "person",
    "read": [
      "challenge",
      "state",
      "price",
      "paidOrder",
      "prizeAt",
      "createdAt"
    ],
    "write": []
  }
}
```

</details>

## Challenge number (`community.log`)

A number someone put in towards a challenge, or one staff added or took off to put a count right.

|  |  |
| --- | --- |
| Plural | Challenge numbers |
| Title field | `note` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`customer`](/reference/behaviours/#customer) |
| Indexes | `challenge, person`; `person` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `challenge` | `relation` | Challenge |   | to `community.challenge`; read-only |   |
| `person` | `relation` | Person |   | to `person`; read-only |   |
| `amount` | `number` | How many |   | min -200000; max 200000; read-only |   |
| `date` | `date` | Day |   | read-only |   |
| `note` | `text` | Note |   | read-only |   |
| `byStaff` | `boolean` | Put right by staff |   | read-only | Added or taken off by someone on your team. The person can't delete it. |

### Relations

- `challenge` → `community.challenge`
- `person` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "customer": {
    "field": "person",
    "read": [
      "challenge",
      "amount",
      "date",
      "note",
      "byStaff",
      "createdAt"
    ],
    "write": [],
    "delete": true
  }
}
```

</details>

## Views

| View | Object | Label |
| --- | --- | --- |
| `postsShown` | `community.post` | Posts |
| `postsRemoved` | `community.post` | Removed |
