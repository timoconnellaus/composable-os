---
title: "Pipelines: data model"
sidebar:
  label: "Data model"
  order: 1
editUrl: false
---

A general pack: a business of another kind installs it unchanged. It requires no domain pack.

It requires no other pack.

## Pipeline (`pipelines.pipeline`)

A board: steps in order that a person's card moves through, and where a card ends.

|  |  |
| --- | --- |
| Plural | Pipelines |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `people` |
| Indexes | `position` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `position` | `number` | Order |   | min 0 |   |
| `newCardsGoTo` | `user` | New cards go to |   |   | Who looks after a new card. Empty: whoever adds it, or no one. |
| `oneCardFor` | `select` | One card for |   | one of `person`, `record`; default `"person"` | Each person: one card however often something happens to them. Each record: a card for every quote (or whatever its first step waits for), so one person may have several. Such cards are added by themselves, never by hand. |

## Step (`pipelines.step`)

One column of a pipeline: a step a card sits on, or an ending that closes it. It says what moves a card here and after how many days without contact a card is quiet.

|  |  |
| --- | --- |
| Plural | Steps |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `people` |
| Indexes | `pipeline, position` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `pipeline` | `relation` | Pipeline | yes | to `pipelines.pipeline` |   |
| `position` | `number` | Order | yes | min 0 |   |
| `type` | `select` | Kind | yes | one of `open`, `won`, `lost`; default `"open"` | A step, or an ending: Done when it ended well, Dropped when it did not. |
| `movesOn` | `relation` | A card moves here |   | to `pipelines.move` | What moves a card to this step by itself. Empty: when someone moves it. |
| `quietDays` | `number` | Quiet after (days) |   | min 0; max 14 | A card here with no contact by staff and no reply for this many days is marked quiet. 0 or empty: never. |

### Relations

- `pipeline` → `pipelines.pipeline`
- `movesOn` → `pipelines.move`

## Card (`pipelines.card`)

One person on one pipeline: the step they are on, who looks after them and the last note. A person has one card on a pipeline, or one for each record where the pipeline says so; a card that ended and is moved back to a step is open again.

|  |  |
| --- | --- |
| Plural | Cards |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`stages`](/reference/behaviours/#stages), [`unique`](/reference/behaviours/#unique) |
| Indexes | `step`; `pipeline, status`; `person`; `owner, status` |
| Owner field | `owner` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   | Left blank, the person's name. |
| `person` | `relation` | Person | yes | to `person` |   |
| `pipeline` | `relation` | Pipeline | yes | to `pipelines.pipeline` |   |
| `step` | `relation` | Step |   | to `pipelines.step` | Defaults to the pipeline's first step. |
| `status` | `select` | Status |   | one of `open`, `won`, `lost`; read-only | Open, done or dropped: the type of the card's step. |
| `owner` | `user` | Looked after by |   |   |   |
| `source` | `relation` | Source |   | to `pipelines.source` |   |
| `note` | `longText` | Last note |   |   |   |
| `aboutObject` | `text` | About (kind) |   |   | The kind of record that last moved the card by itself. |
| `aboutId` | `text` | About |   |   | The record that last moved the card by itself. |
| `recordKey` | `text` | Card for |   |   | The one record this card is for, on a pipeline with a card for each. |
| `closedAt` | `datetime` | Ended |   | read-only | Set when the card enters a done or dropped step; cleared when it reopens. |
| `stepSince` | `datetime` | On this step since |   |   | When the card reached its step. |
| `movedBy` | `select` | Moved by |   | one of `hand`, `itself` | What moved the card to its step: a person, or something that happened. |
| `movedWhy` | `text` | How it moved |   |   | What happened, in words: “Quote accepted”. |
| `lastContactAt` | `datetime` | Last contact by staff |   |   | The last call, email or message a staff member logged. |
| `lastContactKind` | `select` | Last contact |   | one of `call`, `text`, `email`, `message` |   |
| `round` | `number` | Round |   | min 1 | Goes up each time a card that ended is opened again, or its record is replaced. |
| `followedStep` | `text` | Follow-ups started for |   |   | The step and round whose follow-ups were last lined up. |

### Relations

- `person` → `person`
- `pipeline` → `pipelines.pipeline`
- `step` → `pipelines.step`
- `source` → `pipelines.source`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "stages": {
    "field": "step",
    "stage": {
      "type": "type",
      "order": "position",
      "group": "pipeline"
    },
    "group": "pipeline",
    "closedDate": "closedAt",
    "status": "status"
  },
  "unique": [
    {
      "fields": [
        "person",
        "pipeline"
      ],
      "whenEmpty": "recordKey"
    },
    {
      "fields": [
        "pipeline",
        "recordKey"
      ]
    }
  ]
}
```

</details>

## Source (`pipelines.source`)

How a person arrived (a website form, a walk-in, a phone call) and the step a new person from it starts on.

|  |  |
| --- | --- |
| Plural | Sources |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `people` |
| Behaviours | [`unique`](/reference/behaviours/#unique) |
| Indexes | `position` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `how` | `select` | How people arrive | yes | one of `staff`, `itself`; default `"staff"` |   |
| `start` | `relation` | New people start on |   | to `pipelines.step` | Empty: not on a pipeline. |
| `position` | `number` | Order |   | min 0 |   |

### Relations

- `start` → `pipelines.step`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "name"
      ]
    }
  ]
}
```

</details>

## What moves a card (`pipelines.move`)

Something that moves a card to a step by itself, in the business's words (“when they accept a quote”), and the things installed packs say happen to a person that count as it.

|  |  |
| --- | --- |
| Plural | What moves a card |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `people` |
| Indexes | `position` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `key` | `text` | Key |   |   | What a template names it by. |
| `signals` | `document` | When | yes |   | The signals (&lt;pack&gt;.&lt;name&gt;) that count, any one of them. |
| `position` | `number` | Order |   | min 0 |   |

## Pipeline template (`pipelines.template`)

A pipeline to start from: its steps and endings, what moves a card to each, and the follow-ups offered with a step. Starting from one copies it; the copy is the business's.

|  |  |
| --- | --- |
| Plural | Pipeline templates |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `people` |
| Indexes | `position` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `outline` | `document` | Steps | yes |   |   |
| `position` | `number` | Order |   | min 0 |   |

## Fields on other objects

### On `person`

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `sources` | `relation` | Source |   | to `pipelines.source`, many | How this person arrived. |

## On other records' pages

| Kind | Key | On | In the tab | Label |
| --- | --- | --- | --- | --- |
| tab | `personCards` | `person` | `overview` | Pipelines |
