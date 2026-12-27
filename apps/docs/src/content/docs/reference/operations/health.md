---
title: "health.* operations"
description: "The core operations named health.*"
sidebar:
  label: "health"
editUrl: false
---

## health.check.get

One health check in full, for a person on the staff with agreements:health: every answer on the form they said yes on, what they sent since (a letter opens with photo.open), what staff have said before, and what it holds. Health information: every read is audited (whose, never what), and no AI ever reads one. Read-only.

|  |  |
| --- | --- |
| Permission | `agreements:health` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The health check (hck_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `rev` | number | yes |   | Send it back with health.decide |
| `personId` | string | yes |   |   |
| `name` | string | yes |   |   |
| `child` | boolean | yes |   | A parent or guardian answers for them |
| `source` | `"form"`, `"hurt"` | yes |   |   |
| `state` | `"open"`, `"ok"` | yes |   |   |
| `held` | boolean | yes |   |   |
| `everything` | boolean | yes |   |   |
| `only` | array of object | yes |   |   |
| `only[].object` | string | yes | min length 1, max length 80 |   |
| `only[].id` | string | yes | min length 1, max length 64 |   |
| `only[].title` | string | yes |   |   |
| `need` | `"read"`, `"letter"`, `"form"`, `"days"` | yes |   |   |
| `waitingSince` | string or null | yes |   |   |
| `openedAt` | string | yes |   |   |
| `openedBy` | string or null | yes |   |   |
| `until` | string or null | yes |   |   |
| `note` | string or null | yes |   | What staff wrote when they started it |
| `form` | object or null | yes |   |   |
| `form.acceptanceId` | string | yes |   |   |
| `form.acceptedAt` | string | yes |   |   |
| `form.answers` | array of object | yes |   |   |
| `form.answers[].key` | string | yes |   |   |
| `form.answers[].text` | string | yes |   |   |
| `form.answers[].yes` | boolean | yes |   |   |
| `form.answers[].note` | string or null | yes |   |   |
| `sent` | array of object | yes |   | The newest first |
| `sent[].id` | string | yes |   |   |
| `sent[].fileId` | string or null | yes |   | The letter (mfl_…), for photo.open |
| `sent[].type` | `"image/jpeg"`, `"application/pdf"` or null | yes |   |   |
| `sent[].words` | string or null | yes |   |   |
| `sent[].sentAt` | string | yes |   |   |
| `decisions` | array of object | yes |   | The newest first |
| `decisions[].what` | `"ok"`, `"limits"`, `"more"` | yes |   |   |
| `decisions[].by` | string or null | yes |   |   |
| `decisions[].at` | string | yes |   |   |
| `decisions[].goodUntil` | string or null | yes |   |   |
| `decisions[].coachLine` | string or null | yes |   |   |
| `decisions[].asked` | string or null | yes |   |   |
| `suggestedUntil` | string | yes |   | The day we suggest it is good until, YYYY-MM-DD |
| `paymentWaits` | boolean | yes |   | Their first payment starts when they can train |

## health.check.list

One person's health checks, those waiting first, then the newest: what each waits for or that it is settled, and until when. Nothing of the answers. A person on the staff with agreements:health only; every read is audited. Read-only.

|  |  |
| --- | --- |
| Permission | `agreements:health` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 | The person (per_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].personId` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].what` | `"letter"`, `"words"`, `"answers"` | yes |   | What there is to read: a letter, their own words, or the form |
| `items[].source` | `"form"`, `"hurt"` | yes |   |   |
| `items[].since` | string or null | yes |   | Since when it has waited; null: nothing to read yet |
| `items[].held` | boolean | yes |   | They can't book (what it holds) until it is read |
| `items[].everything` | boolean | yes |   | It holds everything, the door too |
| `items[].state` | `"open"`, `"ok"` | yes |   |   |
| `items[].wants` | `"letter"`, `"words"`, `"staff"`, `"days"` or null | yes |   |   |
| `items[].goodUntil` | string or null | yes |   |   |
| `items[].until` | string or null | yes |   | Days off: when they are over |
| `items[].coachLine` | string or null | yes |   |   |
| `on` | boolean | yes |   |   |

## health.decide

Say what comes of a health form or a letter: `ok` (they can train), `limits` (they can train, with a line other staff and the person read, such as "No jumping until 1 May") or `more` (not yet: what you still need, in words the person reads). OK lifts the hold at once, starts a first payment that waited, and tells them by email that their form was read, never what was said. `goodUntil`: held again from that day unless it is read again; a letter's is 12 months unless you say. A person on the staff with agreements:health only. Kept, and audited without the words.

|  |  |
| --- | --- |
| Permission | `agreements:health` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The health check (hck_…) |
| `rev` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | health.check.get's `rev`: refused if it changed since |
| `what` | `"ok"`, `"limits"`, `"more"` | yes |   |   |
| `goodUntil` | string or null |   |   | The day it is good until; null: no end; left out: the setting's for a letter |
| `coachLine` | string |   | min length 1, max length 140 | With `limits`: what other staff read beside their name. The person reads it too |
| `ask` | string |   | min length 1, max length 500 | With `more`: what you need |
| `wants` | `"letter"`, `"words"` |   |   | With `more`: a doctor's letter, or an answer in their own words |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `state` | `"open"`, `"ok"` | yes |   |   |
| `goodUntil` | string or null | yes |   |   |
| `canBook` | boolean | yes |   | Nothing on their health form holds them from everything now |
| `paymentStarted` | boolean | yes |   | A first payment that waited was started |
| `told` | array of string | yes |   | Who is emailed that it was read |

## health.hurt.choices

What a hold for somebody hurt can be on, when it is not on everything, and whether health holds are on here at all. No customer is named. Read-only.

|  |  |
| --- | --- |
| Permission | `people:hold` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | boolean | yes |   |   |
| `choices` | array of object | yes |   |   |
| `choices[].object` | string | yes |   |   |
| `choices[].label` | string | yes |   |   |
| `choices[].items` | array of object | yes |   |   |
| `choices[].items[].id` | string | yes |   |   |
| `choices[].items[].title` | string | yes |   |   |

## health.hurt.start

Somebody was hurt or fell ill here: hold their bookings and the door, or only some things, until staff read a doctor's `letter` or their own `words` that they are better, or for a number of `days`. They read why under Your health, never your note. Their bookings stay; put them on hold instead to cancel them. A person on the staff with people:hold only. Audited, without the note.

|  |  |
| --- | --- |
| Permission | `people:hold` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 | The person (per_…) |
| `wants` | `"letter"`, `"words"`, `"days"` | yes |   |   |
| `days` | integer |   | ≥ 1, ≤ 365 |   |
| `only` | array of object |   | at most 100, default `[]` | What it holds; empty: everything |
| `only[].object` | string | yes | min length 1, max length 80 |   |
| `only[].id` | string | yes | min length 1, max length 64 |   |
| `note` | string |   | max length 2000 | What happened: for staff who read health answers only |
| `tell` | boolean |   | default `true` | Email them that there is something to do |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `until` | string or null | yes |   |   |
| `told` | array of string | yes |   |   |

## health.opened

Who opened health answers and doctors' letters lately, the newest first (at most 50), and who tried a letter they may not read. Names whose, never what was in it. Admins only. Audited. Read-only.

|  |  |
| --- | --- |
| Permission | `audit:read` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].at` | string | yes |   |   |
| `items[].by` | string or null | yes |   |   |
| `items[].what` | `"answers"`, `"letter"`, `"tried"` | yes |   |   |
| `items[].personId` | string or null | yes |   |   |
| `items[].name` | string or null | yes |   |   |

## health.paymentSweep

The host's step for memberships whose first payment waited until their holder could train: asks the payment provider to start those that can now, and closes those that ended. Bounded; nothing when nothing waits. The host's own cron only.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `started` | number | yes |   |   |

## health.purgeKept

Platform use only: delete the health answers, letters and decisions kept after an erase whose date has come, at most a bounded number per call. The database refuses any before its date. No input names one.

|  |  |
| --- | --- |
| Permission | `records:erase` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `purged` | number | yes |   |   |
| `more` | boolean | yes |   |   |

## health.questions.get

Each health form's questions with what a yes does: `tell` (staff who read answers are told, nothing is held), `read` (held until they have read it), `letter` (held until they have read a doctor's letter) or `days` (held for that many days); and what it holds: everything, the door too, or only the things named. With what there is to choose from, and questions to start from. No customer is here. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `forms` | array of object | yes |   |   |
| `forms[].documentId` | string | yes |   |   |
| `forms[].title` | string | yes |   |   |
| `forms[].live` | boolean | yes |   |   |
| `forms[].askAgainMonths` | number or null | yes |   | Asked again every this many months |
| `forms[].questions` | array of object | yes |   |   |
| `forms[].questions[].key` | string | yes |   |   |
| `forms[].questions[].text` | string | yes |   |   |
| `forms[].questions[].does` | `"tell"`, `"read"`, `"letter"`, `"days"` | yes |   |   |
| `forms[].questions[].days` | number or null | yes |   |   |
| `forms[].questions[].only` | array of object | yes |   | What it holds; empty: everything |
| `forms[].questions[].only[].object` | string | yes | min length 1, max length 80 |   |
| `forms[].questions[].only[].id` | string | yes | min length 1, max length 64 |   |
| `forms[].questions[].only[].title` | string | yes |   |   |
| `choices` | array of object | yes |   | What a question can hold, when not everything |
| `choices[].object` | string | yes |   |   |
| `choices[].label` | string | yes |   |   |
| `choices[].items` | array of object | yes |   |   |
| `choices[].items[].id` | string | yes |   |   |
| `choices[].items[].title` | string | yes |   |   |
| `ready` | array of object | yes |   |   |
| `ready[].key` | string | yes |   |   |
| `ready[].text` | string | yes |   |   |
| `ready[].childText` | string | yes |   |   |
| `ready[].noteOnYes` | boolean | yes |   |   |
| `ready[].does` | `"tell"`, `"read"`, `"letter"`, `"days"` | yes |   | What we suggest a yes does |
| `ready[].days` | number or null | yes |   |   |

## health.questions.set

Set what a yes on one health question does, and what it holds: everything (bookings and the door), or only the kinds of class, one to one or room named in `only`. It counts for answers given from now on: an old answer never starts holding someone, and a hold already on stays until staff read it. Admins only, and only a human can call it.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `documentId` | string | yes | min length 1, max length 64 | The health form (agd_…) |
| `key` | string | yes | min length 1, max length 80 | The question's key |
| `does` | `"tell"`, `"read"`, `"letter"`, `"days"` | yes |   |   |
| `days` | integer |   | ≥ 1, ≤ 365 | With `days`: how many days off |
| `only` | array of object |   | at most 100, default `[]` | What it holds; empty: everything |
| `only[].object` | string | yes | min length 1, max length 80 |   |
| `only[].id` | string | yes | min length 1, max length 64 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `documentId` | string | yes |   |   |
| `key` | string | yes |   |   |
| `does` | `"tell"`, `"read"`, `"letter"`, `"days"` | yes |   |   |

## health.settings.get

Whether a yes on a health form can hold bookings and the door, how long a doctor's letter is good for, what the letter should say, how long answers and letters are kept after someone is erased, and who on the staff reads them. No answer is here. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | boolean | yes | default `false` | Whether a yes can hold anybody, and any hold counts |
| `letterMonths` | integer | yes | ≥ 1, ≤ 60, default `12` | How long a doctor's letter is good for, unless staff say another date |
| `keepYears` | integer | yes | ≥ 1, ≤ 50, default `7` | How long answers and letters are kept after someone is erased |
| `childrenUntil` | integer | yes | ≥ 18, ≤ 40, default `25` | A child's are kept until they are this old, when that is later |
| `letterWords` | string | yes | min length 1, max length 300, default `"It should say you're OK to train, and anything to avoid."` | What a doctor's letter should say, as the person reads it |
| `readers` | array of object | yes |   | Who reads answers and letters: every admin, and those given agreements:health |
| `readers[].id` | string | yes |   |   |
| `readers[].name` | string | yes |   |   |
| `readers[].admin` | boolean | yes |   |   |

## health.settings.set

Change the health settings; what is left out stays. Ask a lawyer before turning it on: what a business may turn someone away for, what it must offer instead and how long answers are kept is the law's to say. Turned off, nobody is held by a health answer. How long things are kept applies to whoever is erased from now on. Admins only, and only a human can call it.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | boolean |   | default `false` | Whether a yes can hold anybody, and any hold counts |
| `letterMonths` | integer |   | ≥ 1, ≤ 60, default `12` | How long a doctor's letter is good for, unless staff say another date |
| `keepYears` | integer |   | ≥ 1, ≤ 50, default `7` | How long answers and letters are kept after someone is erased |
| `childrenUntil` | integer |   | ≥ 18, ≤ 40, default `25` | A child's are kept until they are this old, when that is later |
| `letterWords` | string |   | min length 1, max length 300, default `"It should say you're OK to train, and anything to avoid."` | What a doctor's letter should say, as the person reads it |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | boolean | yes | default `false` | Whether a yes can hold anybody, and any hold counts |
| `letterMonths` | integer | yes | ≥ 1, ≤ 60, default `12` | How long a doctor's letter is good for, unless staff say another date |
| `keepYears` | integer | yes | ≥ 1, ≤ 50, default `7` | How long answers and letters are kept after someone is erased |
| `childrenUntil` | integer | yes | ≥ 18, ≤ 40, default `25` | A child's are kept until they are this old, when that is later |
| `letterWords` | string | yes | min length 1, max length 300, default `"It should say you're OK to train, and anything to avoid."` | What a doctor's letter should say, as the person reads it |
| `readers` | array of object | yes |   | Who reads answers and letters: every admin, and those given agreements:health |
| `readers[].id` | string | yes |   |   |
| `readers[].name` | string | yes |   |   |
| `readers[].admin` | boolean | yes |   |   |

## health.sweep

The host's minute step for health forms: tells admins of one that has waited more than a day to be read (once, naming nobody), and emails a person two weeks before what was read runs out. Nothing when nothing is due. The host's own cron only.

|  |  |
| --- | --- |
| Permission | `settings:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `automation` |
| Also | a host step: never queued for review when the host itself calls it (`hostStep`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `told` | number | yes |   |   |
| `reminded` | number | yes |   |   |

## health.waiting

Health forms and doctors' letters waiting to be read, the one that has waited longest first (at most 100): whose, what there is to read, since when, and whether they can't book until it is. Nothing of what they say. A person on the staff with agreements:health only; every read is audited. Read-only.

|  |  |
| --- | --- |
| Permission | `agreements:health` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].personId` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].what` | `"letter"`, `"words"`, `"answers"` | yes |   | What there is to read: a letter, their own words, or the form |
| `items[].source` | `"form"`, `"hurt"` | yes |   |   |
| `items[].since` | string or null | yes |   | Since when it has waited; null: nothing to read yet |
| `items[].held` | boolean | yes |   | They can't book (what it holds) until it is read |
| `items[].everything` | boolean | yes |   | It holds everything, the door too |
| `on` | boolean | yes |   |   |
