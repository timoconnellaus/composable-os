---
title: "Reviews: data model"
sidebar:
  label: "Data model"
  order: 1
editUrl: false
---

A general pack: a business of another kind installs it unchanged. It requires no domain pack.

It requires no other pack.

## Review ask (`reviews.ask`)

An invitation to one Person to review the business, with the moment it was made for. Made by the ask tool or an automation, never by hand.

|  |  |
| --- | --- |
| Plural | Review asks |
| Title field | `about` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`states`](/reference/behaviours/#states), [`unique`](/reference/behaviours/#unique) |
| Indexes | `person`; `state`; `askedAt` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `person` | `relation` | Person | yes | to `person` |   |
| `moment` | `select` | Moment |   | one of `by_hand`, `classes`; read-only |   |
| `about` | `text` | About |   | read-only | What the review is about: a class type or a service. |
| `askedBy` | `user` | Asked by |   | read-only |   |
| `askedAt` | `datetime` | Asked |   | read-only |   |
| `sentAt` | `datetime` | Sent |   | read-only |   |
| `answeredAt` | `datetime` | Answered |   | read-only |   |
| `state` | `select` | State |   | one of `pending`, `sent`, `answered`, `expired`, `cancelled` |   |

### Relations

- `person` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "pending",
    "moves": [
      {
        "from": "pending",
        "to": "sent",
        "by": [
          "host"
        ]
      },
      {
        "from": [
          "pending",
          "sent"
        ],
        "to": "answered",
        "by": [
          "host"
        ],
        "final": true
      },
      {
        "from": [
          "pending",
          "sent"
        ],
        "to": "expired",
        "by": [
          "host"
        ],
        "final": true
      },
      {
        "from": [
          "pending",
          "sent"
        ],
        "to": "cancelled",
        "by": [
          "staff"
        ],
        "final": true
      }
    ]
  },
  "unique": [
    {
      "fields": [
        "person"
      ],
      "states": [
        "pending",
        "sent"
      ]
    }
  ]
}
```

</details>

## Review (`reviews.review`)

A Person's rating and words about the business. Shown only when its author agreed and a person approved it, as written.

|  |  |
| --- | --- |
| Plural | Reviews |
| Title field | `shownName` |
| Listed in | the menu, in its suggested place |
| Suggested place | `website`, position 60 |
| Behaviours | [`states`](/reference/behaviours/#states), [`customer`](/reference/behaviours/#customer), [`publishable`](/reference/behaviours/#publishable), [`public`](/reference/behaviours/#public) |
| Indexes | `person`; `state`; `about` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `person` | `relation` | Person | yes | to `person` |   |
| `ask` | `relation` | Ask |   | to `reviews.ask`; read-only |   |
| `rating` | `number` | Rating | yes | min 1; max 5 |   |
| `words` | `longText` | Words |   |   |   |
| `shownName` | `text` | Name shown |   |   | The name the author chose to show with their review. |
| `about` | `text` | About |   | read-only | What the review is about, from the ask. |
| `date` | `datetime` | Shown since |   | read-only |   |
| `consentWording` | `longText` | What they agreed to |   | read-only | The words shown beside the tick when they answered. |
| `consentAt` | `datetime` | Agreed |   | read-only |   |
| `contactMe` | `boolean` | May be contacted |   |   |   |
| `privateFeedback` | `longText` | Private feedback |   |   |   |
| `withdrawnReason` | `text` | Why it was withdrawn |   | read-only | Set when staff record a withdrawal the author asked for. |
| `state` | `select` | State |   | one of `private`, `consented`, `withdrawn` |   |

### Relations

- `person` → `person`
- `ask` → `reviews.ask`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "private",
    "moves": [
      {
        "from": "private",
        "to": "consented",
        "by": [
          "customer"
        ]
      },
      {
        "from": "consented",
        "to": "private",
        "by": [
          "customer"
        ]
      },
      {
        "from": [
          "private",
          "consented"
        ],
        "to": "withdrawn",
        "by": [
          "customer"
        ],
        "final": true
      }
    ]
  },
  "customer": {
    "field": "person",
    "read": [
      "rating",
      "words",
      "shownName",
      "about",
      "date",
      "consentWording",
      "consentAt",
      "contactMe",
      "privateFeedback",
      "state"
    ],
    "write": [
      "rating",
      "words",
      "shownName",
      "contactMe",
      "privateFeedback",
      "state"
    ]
  },
  "publishable": {
    "content": [
      "rating",
      "words",
      "shownName",
      "about",
      "date"
    ],
    "date": "date",
    "publishIn": [
      "consented"
    ]
  },
  "public": {
    "read": [
      "rating",
      "words",
      "shownName",
      "about",
      "date",
      "publishedAt"
    ],
    "when": {
      "field": "state",
      "in": [
        "consented"
      ]
    }
  }
}
```

</details>

## Views

| View | Object | Label |
| --- | --- | --- |
| `reviewsWaiting` | `reviews.review` | Waiting for approval |
| `reviewsShown` | `reviews.review` | Shown |
| `reviewsPrivate` | `reviews.review` | Not to be shown |
| `reviewsWithdrawn` | `reviews.review` | Withdrawn |
| `asksOpen` | `reviews.ask` | Asks not answered |
