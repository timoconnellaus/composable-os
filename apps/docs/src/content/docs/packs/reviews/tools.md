---
title: "Reviews: operations and tools"
sidebar:
  label: "Operations and tools"
  order: 2
editUrl: false
---

Each tool is called as `x.reviews.<tool>`. Its description is the one a model reads. Input and output are the tool's schemas.

## Tools

### ask

Asks one Person, or up to 25, for a review, by hand. Each gets one ask; a Person is left out, with the reason, when they are a child, have an ask they have not answered, were asked within the cool-down (180 days unless Settings says otherwise) or have no email address. Use it when staff want a review from someone in particular. `about` says what the review is about (a class type, a service), at most 60 characters. An AI's call waits for a person.

|  |  |
| --- | --- |
| Risk | `bulk-write` |
| Audiences | `staff` |
| Permission | `reviews:ask` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personIds` | array of string | yes | at least 1, at most 25 |   |
| `about` | string |   | min length 1, max length 60 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `asked` | array of object | yes |   |   |
| `asked[].personId` | string | yes |   |   |
| `asked[].askId` | string | yes |   |   |
| `notAsked` | array of object | yes |   |   |
| `notAsked[].personId` | string | yes |   |   |
| `notAsked[].reason` | string | yes |   |   |
| `notAsked[].words` | string | yes |   |   |

### cancelAsk

Cancels an ask the Person has not answered yet, so it can no longer be answered. A cancelled ask does not count towards the cool-down. Refused for an ask that is answered, expired or already cancelled.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `reviews:ask` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `askId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `askId` | string | yes |   |   |
| `state` | string | yes |   |   |

### links

The public review sites the business listed in Settings (up to three, each a label and an https address), shown to everyone after they answer, happy or not. Read-only. Empty when the business listed none.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `links` | array of object | yes |   |   |
| `links[].label` | string | yes |   |   |
| `links[].url` | string | yes |   |   |

### list

The reviews the business shows: only those whose author agreed to show them and a person approved, as approved. Newest first, at most 50 a page; `about` narrows to one subject (a class type, a service). Each has its rating, words, the name its author chose, what it is about and its date, and nothing else. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `about` | string |   | min length 1, max length 60 |   |
| `limit` | integer |   | ≥ 1, ≤ 50, default `20` |   |
| `cursor` | string |   | max length 500 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `reviews` | array of object | yes |   |   |
| `reviews[].id` | string | yes |   |   |
| `reviews[].rating` | number or null | yes |   |   |
| `reviews[].words` | string or null | yes |   |   |
| `reviews[].shownName` | string or null | yes |   |   |
| `reviews[].about` | string or null | yes |   |   |
| `reviews[].date` | string or null | yes |   |   |
| `nextCursor` | string or null | yes |   |   |

### withdraw

Withdraws one of your own reviews: it stops being shown at once and cannot be shown again. For the signed-in customer who wrote it. It cannot be undone.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `reviewId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `reviewId` | string | yes |   |   |
| `state` | string | yes |   |   |

### withdrawFor

Records that the author asked, by phone or in person, for their review to be withdrawn: it stops being shown at once and cannot be shown again. Give the reason in a few words ("asked at the front desk"). Only a person on the staff may call it; it cannot be undone.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `reviews:ask` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `reviewId` | string | yes | min length 1, max length 64 |   |
| `reason` | string | yes | min length 3, max length 300 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `reviewId` | string | yes |   |   |
| `state` | string | yes |   |   |

### feedback

What unhappy reviewers told the business privately, for up to 50 reviews by id: each review's private feedback, or none when they left none. Only a person holding the Reviews private feedback permission may call it, and every read is recorded. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `reviews:feedback` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `reviewIds` | array of string | yes | at least 1, at most 50 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `feedback` | array of object | yes |   |   |
| `feedback[].reviewId` | string | yes |   |   |
| `feedback[].words` | string or null | yes |   |   |

## Automations

### askAfterClasses

**Ask after a number of classes.** When a {term:customer} is marked as attended for the class that brings them to the number in Settings (the 10th unless changed; 0 turns it off), asks them for a review about that class type. A child is never asked, and nobody is asked twice within the cool-down.

|  |  |
| --- | --- |
| Trigger | fieldChanged on bookings.booking, field state |
| Steps | `count` Count the classes they have attended; `isTheNumber` Is this the class that counts?; `ask` Ask them for a review |

### askByHand

**Ask for a review.** Asks the Person, or each Person selected on a list, for a review. A child is never asked, and nobody with an ask they have not answered, or asked within the cool-down.

|  |  |
| --- | --- |
| Trigger | manual on person |
| Steps | `ask` Ask them for a review |

### unhappyAnswer

**Follow up an unhappy review.** When a review comes in at or below the rating in Settings (3 stars unless changed), tells the admins and makes a task to follow it up, linked to the Person. Neither says what the review or the private feedback said.

|  |  |
| --- | --- |
| Trigger | record on reviews.review (created) |
| Steps | `isUnhappy` Is the rating low?; `followUp` Tell the admins and make a follow-up task |

### reviewsWaiting

**Tell of reviews waiting to be approved.** Every morning, tells the admins how many reviews their authors agreed to show are waiting for a person to approve them. Says nothing when none are.

|  |  |
| --- | --- |
| Trigger | schedule, 0 8 * * * |
| Steps | `count` Count the reviews waiting |

## Core operations it may call

The operations its code may call through `ctx.ops`, as its manifest asks for them.

- [`agreement.person`](/reference/operations/agreement/#agreementperson)
- [`content.list`](/reference/operations/content/#contentlist)
- [`extensionSettings.list`](/reference/operations/extensionsettings/#extensionsettingslist)
- [`notification.send`](/reference/operations/notification/#notificationsend)
- [`record.readRestricted`](/reference/operations/record/#recordreadrestricted)

Host modules it asks for: `ops`.
