---
title: "me.* operations"
description: "The core operations named me.*"
sidebar:
  label: "me"
editUrl: false
---

## me.agreements.accept

Agree to a version of a document, as a signed-in customer: for yourself, or with forPersonId for a child linked to you. Give the name you type, a signature for a document agreed to by drawing, and every answer for a health form. Recorded for good and never changed. Refused for yourself when a parent or guardian agrees for you.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `versionId` | string | yes | min length 1, max length 64 | The version's id (agv_…), as me.agreements.due gave it |
| `alsoVersionIds` | array of string |   | at most 10 | The versions signed in the same step: those whose partOf is this document |
| `forPersonId` | string |   | min length 1, max length 64 | A child linked to you (per_…); left out: yourself |
| `typedName` | string | yes | min length 1, max length 200 | The name the person typed beside the box: personal data, never shown to an AI |
| `signature` | object |   |   | A drawn signature as strokes in a 1000 by 400 box: personal data |
| `signature.width` | `1000` | yes |   |   |
| `signature.height` | `400` | yes |   |   |
| `signature.strokes` | array of array of array of any | yes | at least 1, at most 30 |   |
| `answers` | array of object |   | at least 1, at most 40 | A health form's answers: health information, never shown to an AI or logged |
| `answers[].key` | string | yes | min length 1, max length 40 |   |
| `answers[].yes` | boolean | yes |   |   |
| `answers[].note` | string |   | max length 1000 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `documentId` | string | yes |   |   |
| `versionNumber` | number | yes |   |   |
| `acceptedAt` | string | yes |   |   |
| `copyTo` | string or null | yes |   | The address the copy is emailed to (your sign-in address), or null for none |
| `told` | boolean | yes |   | They had asked for this, it was the last of it, and an email now tells them |

## me.agreements.ask

As a signed-in customer a parent or guardian agrees for: ask every parent or guardian linked to you, by email, to agree to what is due for you. You are emailed once nothing you asked for is due. Asking again sends nothing until askAgainFrom, unless something new is due or someone new is linked. It agrees to nothing and holds no place.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `documentIds` | array of string |   | at least 1, at most 50 | The documents that stopped you (an agreements_due refusal's); left out: all due |
| `about` | object |   |   | What you were on when it stopped you, such as a class |
| `about.object` | string | yes | min length 1, max length 80 | The object, such as a class |
| `about.id` | string | yes | min length 1, max length 64 | The record's id |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `needsGuardian` | boolean | yes |   | A parent or guardian agrees for you |
| `guardians` | array of object | yes |   | The parents and guardians linked to you now |
| `guardians[].name` | string | yes |   |   |
| `guardians[].reachable` | boolean | yes |   | The business can email them |
| `guardians[].asked` | boolean | yes |   | The open ask was sent, or is on its way, to them |
| `ask` | object or null | yes |   | Your open ask, until someone has agreed to all of it |
| `ask.documentIds` | array of string | yes |   |   |
| `ask.about` | object or null | yes |   |   |
| `ask.about.object` | string | yes | min length 1, max length 80 | The object, such as a class |
| `ask.about.id` | string | yes | min length 1, max length 64 | The record's id |
| `ask.askedAt` | string | yes |   |   |
| `ask.againAt` | string or null | yes |   |   |
| `ask.askAgainFrom` | string | yes |   | From when me.agreements.ask sends it again |
| `businessAskedAt` | string or null | yes |   | When you last asked the business to link a parent or guardian, while nobody is |
| `agreed` | object or null | yes |   | What you were on when you last asked, once all of it has been agreed to |
| `agreed.about` | object | yes |   |   |
| `agreed.about.object` | string | yes | min length 1, max length 80 | The object, such as a class |
| `agreed.about.id` | string | yes | min length 1, max length 64 | The record's id |
| `agreed.at` | string | yes |   |   |

## me.agreements.askBusiness

As a signed-in customer a parent or guardian agrees for, with nobody linked to you: tell the staff who can link one. Again at most once a day; a repeat sooner tells nobody.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `needsGuardian` | boolean | yes |   | A parent or guardian agrees for you |
| `guardians` | array of object | yes |   | The parents and guardians linked to you now |
| `guardians[].name` | string | yes |   |   |
| `guardians[].reachable` | boolean | yes |   | The business can email them |
| `guardians[].asked` | boolean | yes |   | The open ask was sent, or is on its way, to them |
| `ask` | object or null | yes |   | Your open ask, until someone has agreed to all of it |
| `ask.documentIds` | array of string | yes |   |   |
| `ask.about` | object or null | yes |   |   |
| `ask.about.object` | string | yes | min length 1, max length 80 | The object, such as a class |
| `ask.about.id` | string | yes | min length 1, max length 64 | The record's id |
| `ask.askedAt` | string | yes |   |   |
| `ask.againAt` | string or null | yes |   |   |
| `ask.askAgainFrom` | string | yes |   | From when me.agreements.ask sends it again |
| `businessAskedAt` | string or null | yes |   | When you last asked the business to link a parent or guardian, while nobody is |
| `agreed` | object or null | yes |   | What you were on when you last asked, once all of it has been agreed to |
| `agreed.about` | object | yes |   |   |
| `agreed.about.object` | string | yes | min length 1, max length 80 | The object, such as a class |
| `agreed.about.id` | string | yes | min length 1, max length 64 | The record's id |
| `agreed.at` | string | yes |   |   |

## me.agreements.asked

For a signed-in customer a parent or guardian agrees for: the parents and guardians linked to you, whether each can be asked by email, and what you asked already with me.agreements.ask. Names only, never an address. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `needsGuardian` | boolean | yes |   | A parent or guardian agrees for you |
| `guardians` | array of object | yes |   | The parents and guardians linked to you now |
| `guardians[].name` | string | yes |   |   |
| `guardians[].reachable` | boolean | yes |   | The business can email them |
| `guardians[].asked` | boolean | yes |   | The open ask was sent, or is on its way, to them |
| `ask` | object or null | yes |   | Your open ask, until someone has agreed to all of it |
| `ask.documentIds` | array of string | yes |   |   |
| `ask.about` | object or null | yes |   |   |
| `ask.about.object` | string | yes | min length 1, max length 80 | The object, such as a class |
| `ask.about.id` | string | yes | min length 1, max length 64 | The record's id |
| `ask.askedAt` | string | yes |   |   |
| `ask.againAt` | string or null | yes |   |   |
| `ask.askAgainFrom` | string | yes |   | From when me.agreements.ask sends it again |
| `businessAskedAt` | string or null | yes |   | When you last asked the business to link a parent or guardian, while nobody is |
| `agreed` | object or null | yes |   | What you were on when you last asked, once all of it has been agreed to |
| `agreed.about` | object | yes |   |   |
| `agreed.about.object` | string | yes | min length 1, max length 80 | The object, such as a class |
| `agreed.about.id` | string | yes | min length 1, max length 64 | The record's id |
| `agreed.at` | string | yes |   |   |

## me.agreements.due

What you, as a signed-in customer, and each child linked to you still have to agree to: each due document's version in effect, to read and agree to with me.agreements.accept. canAgree is false for someone a parent or guardian agrees for. soon is what still counts and runs out within two weeks: it can be signed again now. documentIds adds what a refusal named (agreements_due), such as a document of another location. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `documentIds` | array of string |   | at most 20 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of object | yes |   |   |
| `people[].personId` | string | yes |   |   |
| `people[].name` | string | yes |   |   |
| `people[].firstName` | string or null | yes |   | A child's first name, for the words a parent agrees to; null for yourself |
| `people[].self` | boolean | yes |   |   |
| `people[].canAgree` | boolean | yes |   | False when a parent or guardian agrees for them |
| `people[].due` | array of object | yes |   |   |
| `people[].due[].documentId` | string | yes |   |   |
| `people[].due[].kind` | string | yes |   |   |
| `people[].due[].title` | string | yes |   |   |
| `people[].due[].reason` | `"never"`, `"agree_again"`, `"ask_again"`, `"guardian"`, `"ended"`, `"witness"` | yes |   |   |
| `people[].due[].partOf` | string or null | yes |   | Signed in one step with this document, which is in the same list (agd_…) |
| `people[].due[].version` | object | yes |   |   |
| `people[].due[].version.id` | string | yes |   |   |
| `people[].due[].version.documentId` | string | yes |   |   |
| `people[].due[].version.number` | number | yes |   |   |
| `people[].due[].version.kind` | string | yes |   |   |
| `people[].due[].version.title` | string | yes |   |   |
| `people[].due[].version.body` | any | yes |   |   |
| `people[].due[].version.tickLabel` | string | yes |   |   |
| `people[].due[].version.childTickLabel` | string or null | yes |   | The tick label for a parent or guardian agreeing for a child, {name} for the child |
| `people[].due[].version.questions` | array of object or null | yes |   |   |
| `people[].due[].version.questions.key` | string | yes |   |   |
| `people[].due[].version.questions.text` | string | yes |   |   |
| `people[].due[].version.questions.childText` | string |   |   | As a parent or guardian is asked it, {name} where the child's first name goes |
| `people[].due[].version.questions.noteOnYes` | boolean | yes |   |   |
| `people[].due[].version.how` | `"typed"`, `"drawn"` | yes |   |   |
| `people[].due[].version.effectiveFrom` | string | yes |   |   |
| `people[].due[].version.hash` | string | yes |   |   |
| `people[].soon` | array of object | yes |   |   |
| `people[].soon[].documentId` | string | yes |   |   |
| `people[].soon[].kind` | string | yes |   |   |
| `people[].soon[].title` | string | yes |   |   |
| `people[].soon[].reason` | `"never"`, `"agree_again"`, `"ask_again"`, `"guardian"`, `"ended"`, `"witness"` | yes |   |   |
| `people[].soon[].partOf` | string or null | yes |   | Signed in one step with this document, which is in the same list (agd_…) |
| `people[].soon[].version` | object | yes |   |   |
| `people[].soon[].version.id` | string | yes |   |   |
| `people[].soon[].version.documentId` | string | yes |   |   |
| `people[].soon[].version.number` | number | yes |   |   |
| `people[].soon[].version.kind` | string | yes |   |   |
| `people[].soon[].version.title` | string | yes |   |   |
| `people[].soon[].version.body` | any | yes |   |   |
| `people[].soon[].version.tickLabel` | string | yes |   |   |
| `people[].soon[].version.childTickLabel` | string or null | yes |   | The tick label for a parent or guardian agreeing for a child, {name} for the child |
| `people[].soon[].version.questions` | array of object or null | yes |   |   |
| `people[].soon[].version.questions.key` | string | yes |   |   |
| `people[].soon[].version.questions.text` | string | yes |   |   |
| `people[].soon[].version.questions.childText` | string |   |   | As a parent or guardian is asked it, {name} where the child's first name goes |
| `people[].soon[].version.questions.noteOnYes` | boolean | yes |   |   |
| `people[].soon[].version.how` | `"typed"`, `"drawn"` | yes |   |   |
| `people[].soon[].version.effectiveFrom` | string | yes |   |   |
| `people[].soon[].version.hash` | string | yes |   |   |
| `people[].soon[].endsOn` | string | yes |   |   |

## me.agreements.get

One of your acceptances, or a linked child's, as a signed-in customer: the version as you were shown it, and the name typed, the signature drawn and a health form's answers when you are the one who gave them (another guardian's are not shown, nor a guardian's to the child; a child's paper form's answers are shown to a parent or guardian linked to them). Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The acceptance's id (aga_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `documentId` | string | yes |   |   |
| `title` | string | yes |   |   |
| `kind` | string | yes |   |   |
| `versionId` | string | yes |   |   |
| `versionNumber` | number | yes |   |   |
| `personId` | string or null | yes |   |   |
| `by` | `"self"`, `"guardian"`, `"guest"`, `"paper"` | yes |   |   |
| `how` | `"typed"`, `"drawn"`, `"paper"` | yes |   |   |
| `channel` | `"web"`, `"app"`, `"paper"`, `"desk"`, `"link"` | yes |   |   |
| `acceptedAt` | string | yes |   |   |
| `agentPersonId` | string or null | yes |   | The guardian who agreed for a dependant |
| `recordedBy` | string or null | yes |   | Paper: the staff user who recorded it |
| `signedOn` | string or null | yes |   | Paper: the date on the form |
| `counts` | boolean | yes |   | Whether it is the acceptance that counts for its document now |
| `endsOn` | string or null | yes |   | The last day it counts (YYYY-MM-DD); null: for ever |
| `byLink` | boolean | yes |   | Signed by a guest from the link emailed to them |
| `version` | object | yes |   |   |
| `version.id` | string | yes |   |   |
| `version.documentId` | string | yes |   |   |
| `version.number` | number | yes |   |   |
| `version.kind` | string | yes |   |   |
| `version.title` | string | yes |   |   |
| `version.body` | any | yes |   |   |
| `version.tickLabel` | string | yes |   |   |
| `version.childTickLabel` | string or null | yes |   | The tick label for a parent or guardian agreeing for a child, {name} for the child |
| `version.questions` | array of object or null | yes |   |   |
| `version.questions.key` | string | yes |   |   |
| `version.questions.text` | string | yes |   |   |
| `version.questions.childText` | string |   |   | As a parent or guardian is asked it, {name} where the child's first name goes |
| `version.questions.noteOnYes` | boolean | yes |   |   |
| `version.how` | `"typed"`, `"drawn"` | yes |   |   |
| `version.effectiveFrom` | string | yes |   |   |
| `version.hash` | string | yes |   |   |
| `typedName` | string or null | yes |   |   |
| `signature` | object or null | yes |   |   |
| `signature.width` | number | yes |   |   |
| `signature.height` | number | yes |   |   |
| `signature.strokes` | array of array of array of number | yes |   |   |
| `answers` | array of object or null | yes |   |   |
| `answers.key` | string | yes |   |   |
| `answers.yes` | boolean | yes |   |   |
| `answers.note` | string |   |   |   |
| `answersWithheld` | boolean | yes |   | There are answers, and you did not give them: only that they exist is shown |
| `childName` | string or null | yes |   | The child's first name when you agreed for them, for the words you agreed to |

## me.agreements.list

Your agreements, as a signed-in customer, and those of each child linked to you: every acceptance, newest first, with the document, the version, who agreed and how, and whether it is the one that counts now. me.agreements.get reads one. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].documentId` | string | yes |   |   |
| `items[].title` | string | yes |   |   |
| `items[].kind` | string | yes |   |   |
| `items[].versionId` | string | yes |   |   |
| `items[].versionNumber` | number | yes |   |   |
| `items[].personId` | string or null | yes |   |   |
| `items[].by` | `"self"`, `"guardian"`, `"guest"`, `"paper"` | yes |   |   |
| `items[].how` | `"typed"`, `"drawn"`, `"paper"` | yes |   |   |
| `items[].channel` | `"web"`, `"app"`, `"paper"`, `"desk"`, `"link"` | yes |   |   |
| `items[].acceptedAt` | string | yes |   |   |
| `items[].agentPersonId` | string or null | yes |   | The guardian who agreed for a dependant |
| `items[].recordedBy` | string or null | yes |   | Paper: the staff user who recorded it |
| `items[].signedOn` | string or null | yes |   | Paper: the date on the form |
| `items[].counts` | boolean | yes |   | Whether it is the acceptance that counts for its document now |
| `items[].endsOn` | string or null | yes |   | The last day it counts (YYYY-MM-DD); null: for ever |
| `items[].byLink` | boolean | yes |   | Signed by a guest from the link emailed to them |

## me.agreements.pdf

The signed PDF of one of your acceptances, as a signed-in customer, or a linked child's: the version as you were shown it and the record of who agreed, how and when. The name typed, the signature drawn and a health form's answers are in it when you are the one who gave them. Built when asked, never stored. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `acceptanceId` | string | yes | min length 1, max length 64 | The acceptance's id (aga_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `filename` | string | yes |   | The file name to save it as |
| `document` | object | yes |   | What the signed PDF says; the download route draws it |
| `document.business` | string | yes |   |   |
| `document.title` | string | yes |   |   |
| `document.versionNumber` | number | yes |   |   |
| `document.versionHash` | string | yes |   |   |
| `document.body` | object | yes |   |   |
| `document.body.blocks` | array of any | yes |   |   |
| `document.tickLabel` | string | yes |   |   |
| `document.questions` | array of object |   |   |   |
| `document.questions[].key` | string | yes |   |   |
| `document.questions[].text` | string | yes |   |   |
| `document.answers` | array of object or `"in-app"` or `"withheld"` |   |   |   |
| `document.answers.key` | string | yes |   |   |
| `document.answers.yes` | boolean | yes |   |   |
| `document.answers.note` | string |   |   |   |
| `document.record` | array of object |   |   |   |
| `document.record[].label` | string | yes |   |   |
| `document.record[].value` | string | yes |   |   |
| `document.signature` | object |   |   |   |
| `document.signature.width` | number | yes |   |   |
| `document.signature.height` | number | yes |   |   |
| `document.signature.strokes` | array of array of array of number | yes |   |   |
| `document.acceptanceId` | string |   |   |   |
| `document.blank` | boolean |   |   |   |

## me.attention

What needs your attention, as a signed-in customer, soonest first: a document to agree to (for you or a child linked to you), a card payment that failed, an amount you owe, a payment waiting for you to confirm with your bank, the rest of a deposit to pay, an order you started paying for and did not finish, a pass about to expire with uses left or with none left (yours or a child's), a free trial about to end, and a form you were asked to answer (yours or a child's). `days` is how far ahead it looks for a pass or a trial ending. An item goes once its cause is fixed. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `days` | number | yes |   | How many days ahead a pass or trial ending is listed |
| `items` | array of object | yes |   |   |
| `items[].key` | string | yes |   | Stable for the same cause: kind, record and Person |
| `items[].kind` | `"agree"`, `"agree_soon"`, `"card_failing"`, `"to_pay"`, `"confirm_payment"`, `"balance_due"`, `"finish_paying"`, `"pass_expiring"`, `"pass_used_up"`, `"trial_ending"`, `"form_to_fill"` | yes |   | agree: a document to agree to (me.agreements.due has it). agree_soon: one whose signature runs out within two weeks, to sign again now (its soon). card_failing: a card payment for a subscription you pay failed. to_pay: an amount you owe and have not paid. confirm_payment: a payment waits for you to confirm it with your bank. balance_due: the rest of a deposit to pay. finish_paying: an order holding places you started paying for and did not finish. pass_expiring: a pass about to expire with uses still on it. pass_used_up: a pass with no uses left. trial_ending: a free trial about to end. form_to_fill: a form the business asked you (or a child linked to you) to answer, such as feedback after a class, until it is answered or its link expires. |
| `items[].person` | object | yes |   | Whose it is: you (self), or a child linked to you |
| `items[].person.id` | string | yes |   |   |
| `items[].person.name` | string | yes |   |   |
| `items[].person.self` | boolean | yes |   |   |
| `items[].record` | object | yes |   | What it is about: an agreement document, a subscription, an order, a pass by its object, or the form to answer |
| `items[].record.object` | string | yes |   |   |
| `items[].record.id` | string | yes |   |   |
| `items[].record.title` | string | yes |   |   |
| `items[].at` | string or null | yes |   | The moment it is about: the version taking effect, the last day a signature counts, the first failed payment, the payment started, the balance due, the held order expiring, the pass or trial ending, the form's link expiring |
| `items[].amount` | number or null | yes |   | Money due or to be charged, in the currency's minor unit; null where none |
| `items[].currency` | string or null | yes |   |   |
| `items[].usesLeft` | number or null | yes |   | A pass's uses left; null for other kinds |
| `items[].link` | string or null | yes |   | form_to_fill: the personal link's id, sent back as linkId to open and answer the form (signed in only); null for other kinds |
| `items[].payUrl` | string or null | yes |   | card_failing: the payment provider's page to pay it on, with any card |
| `items[].stopsBookings` | boolean | yes |   | You can't book until this is paid (card_failing and to_pay) |

## me.birthDate.get

Your own date of birth as the business has it, or that of someone you act for, as a signed-in customer. Null when none is held. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | Someone you act for (per_…); leave out for yourself |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `birthDate` | string or null | yes |   | YYYY-MM-DD; null when none is held |
| `age` | integer or null | yes |   | Age today, in whole years |

## me.birthDate.set

Give your date of birth, or that of someone you act for, as a signed-in customer. Given once: the business changes it after that. Your birthday's day and month follow it.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `birthDate` | string | yes |   | A date of birth, YYYY-MM-DD |
| `personId` | string |   | min length 1, max length 64 | Someone you act for (per_…); leave out for yourself |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `birthDate` | string or null | yes |   | YYYY-MM-DD; null when none is held |
| `age` | integer or null | yes |   | Age today, in whole years |

## me.birthday.get

Your birthday as the business has it, as a signed-in customer: day and month only, or null when none is recorded. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `birthday` | object or null | yes |   | Day and month; null when none is recorded |
| `birthday.day` | integer | yes | ≥ 1, ≤ 31 | Day of the month, 1 to 31 |
| `birthday.month` | integer | yes | ≥ 1, ≤ 12 | Month, 1 (January) to 12 (December) |

## me.birthday.set

Give your birthday, as a signed-in customer: day and month only, never a year; null removes it. The business may send you a message on the day. Returns your birthday.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `birthday` | object or null | yes |   | Day and month; null when none is recorded |
| `birthday.day` | integer | yes | ≥ 1, ≤ 31 | Day of the month, 1 to 31 |
| `birthday.month` | integer | yes | ≥ 1, ≤ 12 | Month, 1 (January) to 12 (December) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `birthday` | object or null | yes |   | Day and month; null when none is recorded |
| `birthday.day` | integer | yes | ≥ 1, ≤ 31 | Day of the month, 1 to 31 |
| `birthday.month` | integer | yes | ≥ 1, ≤ 12 | Month, 1 (January) to 12 (December) |

## me.calendar

Everything booked for you and the children you act for, as a signed-in customer, in time order: classes, one to ones, event tickets and whatever else can be booked, with whose each is, when, where and how it stands. Past ones say whether you came. From one date to another, both included, at most 62 days. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `from` | string (date) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))$` | The first day, YYYY-MM-DD |
| `until` | string (date) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))$` | The last day, included, YYYY-MM-DD |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `entries` | array of object | yes |   |   |
| `entries[].kind` | string | yes |   | What it is a record of (bookings.booking, ticketing.ticket) |
| `entries[].label` | string | yes |   | What that is called (Booking, Ticket) |
| `entries[].id` | string | yes |   |   |
| `entries[].title` | string | yes |   |   |
| `entries[].startsAt` | string | yes |   |   |
| `entries[].endsAt` | string | yes |   |   |
| `entries[].timeZone` | string | yes |   | The time zone its times are read in |
| `entries[].place` | string or null | yes |   |   |
| `entries[].who` | string or null | yes |   | Who runs it, where the pack says |
| `entries[].person` | object | yes |   |   |
| `entries[].person.id` | string | yes |   |   |
| `entries[].person.self` | boolean | yes |   | Yours; otherwise a child's you act for |
| `entries[].person.name` | string or null | yes |   | The child's first name; null for yours |
| `entries[].with` | object or null | yes |   | Who comes with them, the adult with a child; null when nobody has to |
| `entries[].with.self` | boolean | yes |   | You |
| `entries[].with.name` | string | yes |   | Their first name |
| `entries[].state` | `"booked"`, `"waiting"`, `"to_pay"`, `"came"`, `"missed"`, `"cancelled"`, `"called_off"` | yes |   | booked; waiting (on the waitlist); to_pay (held until paid); came; missed; cancelled (by you, shown once its time has passed); called_off (by the business) |
| `entries[].section` | string or null | yes |   | The section of your account it is under (me.portal) |
| `more` | boolean | yes |   | There were more than one answer holds: ask for fewer days |
| `children` | array of object | yes |   | The children you act for, by first name |
| `children[].id` | string | yes |   |   |
| `children[].name` | string | yes |   |   |
| `timeZone` | string | yes |   | The business's time zone |

## me.calendarFeed.revoke

Turn off your private calendar link, as a signed-in customer: it then answers as if it never existed (a calendar app subscribed to it keeps what it last fetched, and gets no more). Make a new one with me.calendarFeed.rotate.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `revoked` | boolean | yes |   |   |

## me.calendarFeed.rotate

A new private link for your calendar, as a signed-in customer: your bookings and your children's, from two weeks ago to four months ahead, for a calendar app to subscribe to. It replaces any old link, which stops working at once. The link is shown this once and never again: anyone who has it sees your bookings, so do not share it. Your own act.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `path` | string | yes |   | The link's address on this host (put the host's origin before it; webcal:// opens it in a calendar app). Shown once. |
| `createdAt` | string | yes |   |   |

## me.calendarFeed.status

Whether you have a private calendar link (your bookings, and your children's, for a calendar app to subscribe to), and when it was made, as a signed-in customer. Never the link itself: it is shown once, when made. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `active` | boolean | yes |   | Whether a calendar link exists (it is never shown again) |
| `createdAt` | string or null | yes |   | When the current link was made |

## me.care.update

Change what the business knows about you, as a signed-in customer, or about a child you act for: whether photos may be used (each use on its own), whom to call in an emergency, and a child's allergies, medicine and who can collect them. Only what is given changes, at once. Refused for a child's own account: their parent or guardian answers.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | A child you act for; out: yourself |
| `photos` | object |   |   | Whether photos of them may be used, those named only |
| `photos.app` | boolean |   |   |   |
| `photos.ads` | boolean |   |   |   |
| `contact` | object or null |   |   | Whom to call; null takes it off |
| `contact.firstName` | string | yes | min length 1, max length 100 |   |
| `contact.lastName` | string |   | max length 100, default `""` | Empty when they gave none |
| `contact.relation` | string | yes | min length 1, max length 80 | What they are to the person: Mother, Partner, Friend |
| `contact.phone` | string | yes | min length 1, max length 40 |   |
| `details` | object |   |   | A child's care details, in the parent's words |
| `details.allergies` | string or null | yes |   | Allergies, in the parent's words |
| `details.medicine` | string or null | yes |   | Medicine, in the parent's words |
| `details.collect` | string or null | yes |   | Who can collect them, in the parent's words |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes |   |   |
| `firstName` | string | yes |   |   |
| `self` | boolean | yes |   |   |
| `child` | boolean | yes |   |   |
| `mayChange` | boolean | yes |   | False for a child: a parent or guardian answers |
| `photos` | object | yes |   | Whether photos of them may be used. Not asked yet is never a yes |
| `photos.app` | boolean or null | yes |   | Photos in the business's app; null: not asked yet |
| `photos.ads` | boolean or null | yes |   | Photos in ads and social media; null: not asked yet |
| `contact` | object or null | yes |   |   |
| `contact.firstName` | string | yes |   |   |
| `contact.lastName` | string | yes |   |   |
| `contact.relation` | string | yes |   |   |
| `contact.phone` | string | yes |   |   |
| `details` | object or null | yes |   | A child's; null when none are given |
| `details.allergies` | string or null | yes |   |   |
| `details.medicine` | string or null | yes |   |   |
| `details.collect` | string or null | yes |   | Who can collect them |

## me.care.view

What you told the business about photos and emergencies, as a signed-in customer, and what you told it about each child you act for: photo answers, whom to call, and a child's allergies, medicine and who can collect them. With which of them the business asks for. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `asks` | object | yes |   |   |
| `asks.photos` | boolean | yes |   |   |
| `asks.emergency` | `"off"`, `"asked"`, `"needed"` | yes |   | Whom to call: off, asked, or needed before someone books or buys for themselves |
| `people` | array of object | yes |   |   |
| `people[].personId` | string | yes |   |   |
| `people[].firstName` | string | yes |   |   |
| `people[].self` | boolean | yes |   |   |
| `people[].child` | boolean | yes |   |   |
| `people[].mayChange` | boolean | yes |   | False for a child: a parent or guardian answers |
| `people[].photos` | object | yes |   | Whether photos of them may be used. Not asked yet is never a yes |
| `people[].photos.app` | boolean or null | yes |   | Photos in the business's app; null: not asked yet |
| `people[].photos.ads` | boolean or null | yes |   | Photos in ads and social media; null: not asked yet |
| `people[].contact` | object or null | yes |   |   |
| `people[].contact.firstName` | string | yes |   |   |
| `people[].contact.lastName` | string | yes |   |   |
| `people[].contact.relation` | string | yes |   |   |
| `people[].contact.phone` | string | yes |   |   |
| `people[].details` | object or null | yes |   | A child's; null when none are given |
| `people[].details.allergies` | string or null | yes |   |   |
| `people[].details.medicine` | string or null | yes |   |   |
| `people[].details.collect` | string or null | yes |   | Who can collect them |

## me.code

Your check-in code, as a signed-in customer: the code to hold up at the business's check-in tablet, and one for each child linked to you (by their given name), each changing every 30 seconds. It works only while this sign-in lasts. In the native app it also carries the secret the app makes the code from offline. Made the first time it is asked for on a sign-in.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `codes` | array of object | yes |   |   |
| `codes[].givenName` | string or null | yes |   |   |
| `codes[].own` | boolean | yes |   |   |
| `codes[].payload` | string | yes |   |   |
| `codes[].secret` | string or null | yes |   |   |
| `refreshAt` | string | yes |   |   |
| `algorithm` | object | yes |   |   |
| `algorithm.kind` | `"totp"` | yes |   |   |
| `algorithm.hash` | `"SHA-1"` | yes |   |   |
| `algorithm.periodSeconds` | number | yes |   |   |
| `algorithm.digits` | number | yes |   |   |

## me.contact.choices

Your contact preferences, as a signed-in customer, and those of each child you act for: each kind of message you may get, on each channel it goes by (email, text, push), with what is in force. Messages about something booked or paid for are always emailed (fixed); follow-ups and news and offers are per channel. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of object | yes |   |   |
| `people[].personId` | string | yes |   |   |
| `people[].name` | string | yes |   |   |
| `people[].self` | boolean | yes |   | The caller's own Person (false: a child they act for) |
| `people[].child` | boolean | yes |   | A child: news and offers never go to them |
| `people[].lines` | array of object | yes |   |   |
| `people[].lines[].scope` | string | yes |   |   |
| `people[].lines[].label` | string | yes |   |   |
| `people[].lines[].description` | string | yes |   |   |
| `people[].lines[].purpose` | `"account"`, `"follow_up"`, `"news_and_offers"` | yes |   |   |
| `people[].lines[].essential` | boolean | yes |   | Its email always goes |
| `people[].lines[].channels` | array of object | yes |   |   |
| `people[].lines[].channels[].channel` | `"email"`, `"text"`, `"push"` | yes |   |   |
| `people[].lines[].channels[].value` | `"on"`, `"off"`, `"yes"`, `"no"` | yes |   | What is in force (a default when unset) |
| `people[].lines[].channels[].fixed` | boolean | yes |   | Cannot be changed here: an essential kind's email always goes |
| `people[].lines[].channels[].stopped` | boolean | yes |   | Stopped by a stop link or a STOP reply |
| `people[].lines[].channels[].since` | string or null | yes |   | When the choice in force was made; null: the default |

## me.contact.setChoices

Changes your contact preferences, as a signed-in customer, or those of a child you act for (personId). Each choice is a kind of message, a channel and on or off (news_and_offers: yes or no, with the words you were shown). A booking's or a payment's email cannot be turned off. You may turn back on what you stopped by a link or a STOP reply.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | A child you act for; default you |
| `choices` | array of object | yes | at least 1, at most 40 |   |
| `choices[].scope` | string | yes | min length 1, max length 80 | A kind of message: a routine message kind (bookings.reminder), follow_up, or news_and_offers |
| `choices[].channel` | `"email"`, `"text"`, `"push"` | yes |   |   |
| `choices[].value` | `"on"`, `"off"`, `"yes"`, `"no"` | yes |   | on or off; for news_and_offers, yes or no |
| `wording` | string |   | max length 1000 | For a yes to news and offers: the words you were shown |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `changed` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |

## me.deleteAccount

Delete your customer account and ask for your personal data to be erased, signed in within the last 15 minutes (else sign_in_again, for the preview too). Without `confirm` it changes nothing and says what will happen: each subscription you pay ends when the period already paid for ends (nothing refunded, nothing more charged), or with a cooling off you asked for (while the provider has not confirmed that one, preview and confirm are refused: cooling_off_unconfirmed); one that cannot be ended that way (an end date set later, or waiting for payment, unpaid or paused) is left for staff and may charge until they end it. Your unpaid orders are cancelled, and your bookings, tickets and other records stay for staff to decide when they erase your data. With `confirm: true` and the preview's `expect` it does that: you are signed out everywhere at once and can no longer sign in, and staff erase your data, or tell you by email why some of it must be kept, by the due date returned. A preview that changed meanwhile is a conflict: ask for it again.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `confirm` | boolean |   | default `false` | Delete now, as the preview said |
| `expect` | string |   | max length 64 | The preview's `expect`; required with confirm: true |

### Output

No fields.

## me.documents.get

Read one note the business shared with you (or with a child linked to you), or one you sent: its text and the names of its files. Opening a shared note marks it as seen, so it is no longer listed as new. A note that is not shared with you now is not found.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string (starts_with) | yes | max length 64, pattern `^act_.*` | The document's id |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `kind` | string | yes |   | The kind of note, as the business names it |
| `title` | string or null | yes |   | The note's subject, when it has one |
| `person` | object | yes |   | Whose it is: you (self), or a child linked to you |
| `person.id` | string | yes |   |   |
| `person.name` | string | yes |   |   |
| `person.self` | boolean | yes |   |   |
| `at` | string | yes |   | When it was shared with you, or when you sent it |
| `sent` | boolean | yes |   | True when you sent it yourself |
| `isNew` | boolean | yes |   | Shared with you and not opened yet |
| `files` | array of object | yes |   |   |
| `files[].id` | string | yes |   |   |
| `files[].name` | string | yes |   | The name it was uploaded with |
| `files[].type` | `"image/jpeg"`, `"image/png"`, `"image/webp"`, `"application/pdf"` | yes |   |   |
| `files[].bytes` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `files[].width` | integer or null | yes |   |   |
| `files[].height` | integer or null | yes |   |   |
| `files[].createdAt` | string | yes |   |   |
| `text` | string or null | yes |   | The note's text, as Markdown |
| `sections` | array of object or null | yes |   | A note written from a template: its sections, as their labels were |
| `sections.label` | string | yes |   |   |
| `sections.text` | string | yes |   |   |

## me.documents.list

The notes and files the business shared with you, as a signed-in customer, and the files you sent, newest first: yours, and those of a child linked to you. Each says its kind, whose it is, when it was shared, whether you have opened it and the names of its files. Open one with me.documents.get to read it. Something the business stops sharing leaves this list at once. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].kind` | string | yes |   | The kind of note, as the business names it |
| `items[].title` | string or null | yes |   | The note's subject, when it has one |
| `items[].person` | object | yes |   | Whose it is: you (self), or a child linked to you |
| `items[].person.id` | string | yes |   |   |
| `items[].person.name` | string | yes |   |   |
| `items[].person.self` | boolean | yes |   |   |
| `items[].at` | string | yes |   | When it was shared with you, or when you sent it |
| `items[].sent` | boolean | yes |   | True when you sent it yourself |
| `items[].isNew` | boolean | yes |   | Shared with you and not opened yet |
| `items[].files` | array of object | yes |   |   |
| `items[].files[].id` | string | yes |   |   |
| `items[].files[].name` | string | yes |   | The name it was uploaded with |
| `items[].files[].type` | `"image/jpeg"`, `"image/png"`, `"image/webp"`, `"application/pdf"` | yes |   |   |
| `items[].files[].bytes` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `items[].files[].width` | integer or null | yes |   |   |
| `items[].files[].height` | integer or null | yes |   |   |
| `items[].files[].createdAt` | string | yes |   |   |

## me.door.code

Your own code for the doors, as a signed-in customer who may come in; otherwise the reason why not. Made the first time it is asked for (fresh: the doors know it within a minute). Show it for showFor seconds and ask again. another stops the one you have and makes a new one.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string |   | min length 1, max length 64 |   |
| `another` | boolean |   | default `false` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `code` | string or null | yes |   |   |
| `fresh` | boolean | yes |   |   |
| `showFor` | number or null | yes |   |   |
| `reason` | object or null | yes |   |   |
| `reason.code` | `"on_hold"`, `"paused"`, `"no_plan"`, `"not_here"`, `"closed"`, `"plan_hours"`, `"bookings_only"`, `"checkin_closed"`, `"staffed_only"`, `"needs"`, `"guest_limit"`, `"guest_age"`, `"guest_member"`, `"birth_date_needed"`, `"too_young"`, `"with_adult"`, `"sign_alone"`, `"sign"`, `"owing"` | yes |   |   |
| `reason.words` | string | yes |   |   |
| `reason.step` | `"message"`, `"pay"`, `"sign"`, `"birth_date"`, `"book"`, `"plans"`, `"wait"`, `"health"` | yes |   |   |
| `reason.from` | string or null | yes |   |   |
| `reason.documentIds` | array of string | yes |   |   |

## me.door.open

Open a door you, a signed-in customer, are at. Judged as you press: result is open, no (with the reason, as me.getIn gives it) or far (move closer to the door). at is where the phone is: used for this one answer and kept nowhere. An entry is a visit.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `door` | string | yes | min length 1, max length 64 | The door (drl_…) |
| `at` | object | yes |   |   |
| `at.lat` | number | yes | ≥ -90, ≤ 90 |   |
| `at.lng` | number | yes | ≥ -180, ≤ 180 |   |
| `at.accuracy` | number | yes | ≥ 0, ≤ 100000 | Metres, as the phone says |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"open"`, `"no"`, `"far"` | yes |   |   |
| `reason` | object or null | yes |   |   |
| `reason.code` | `"on_hold"`, `"paused"`, `"no_plan"`, `"not_here"`, `"closed"`, `"plan_hours"`, `"bookings_only"`, `"checkin_closed"`, `"staffed_only"`, `"needs"`, `"guest_limit"`, `"guest_age"`, `"guest_member"`, `"birth_date_needed"`, `"too_young"`, `"with_adult"`, `"sign_alone"`, `"sign"`, `"owing"` | yes |   |   |
| `reason.words` | string | yes |   |   |
| `reason.step` | `"message"`, `"pay"`, `"sign"`, `"birth_date"`, `"book"`, `"plans"`, `"wait"`, `"health"` | yes |   |   |
| `reason.from` | string or null | yes |   |   |
| `reason.documentIds` | array of string | yes |   |   |

## me.email.change

Ask to change the address you sign in with, as a signed-in customer who signed in within the last 15 minutes (else sign_in_again). A code is emailed to the new address; enter it with me.email.confirm within 15 minutes. Nothing changes until then. Asking again replaces the earlier request. The answer is the same whatever the address: whether it can be used is said only when the code is entered.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `email` | string | yes | min length 3, max length 320 | The new sign-in address |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `newEmail` | string | yes |   | The address the code was sent to |
| `expiresAt` | string | yes |   | When the code stops working |

## me.email.confirm

Finish changing your sign-in address with the code emailed to the new address, as the signed-in customer it was asked for (by you, or by staff for you), signed in within the last 15 minutes (else sign_in_again; the code keeps working). From then on you sign in with the new address, which is also your primary email; the old one is removed from your details and told of the change; every other place you are signed in is signed out. A wrong code five times ends the request. Refused, changing nothing, when the new address is already in use at the business.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `code` | string | yes | min length 1, max length 20 | The emailed code |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `signInEmail` | string | yes |   | Your sign-in address now |
| `sessionsEnded` | number | yes |   | Other sessions signed out |

## me.family

Your family, as a signed-in customer: yourself, the dependants (children) the business has linked to you, whom you may book for, and the guardians linked to you, each with their name and id. Only live links; the business's staff make and end them. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `self` | object | yes |   |   |
| `self.personId` | string | yes |   |   |
| `self.name` | string | yes |   |   |
| `dependants` | array of object | yes |   |   |
| `dependants[].personId` | string | yes |   |   |
| `dependants[].name` | string | yes |   |   |
| `guardians` | array of object | yes |   |   |
| `guardians[].personId` | string | yes |   |   |
| `guardians[].name` | string | yes |   |   |

## me.family.add

Add your child to your account, as a signed-in customer: their first and last name, their date of birth and anything the business should know, which only staff read. You can then join them to a plan, book for them and pay. When someone with that name and birthday is here already, staff check first and link them (state: checking). Only where the business lets parents add children, and only for a child under 18.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `givenName` | string | yes | min length 1, max length 80 | Their first name |
| `familyName` | string | yes | min length 1, max length 80 | Their last name |
| `birthDate` | string | yes |   | A date of birth, YYYY-MM-DD |
| `note` | string |   | max length 1000 | Anything we should know. Staff only |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `state` | `"added"`, `"checking"` | yes |   |   |
| `personId` | string or null | yes |   |   |
| `says` | string | yes |   | What to tell the parent |

## me.family.askToSign

When a parent or guardian has to sign before you join: give their name and email, and they are sent a link to read and sign. It works for two weeks, and a new one replaces it. You are emailed once they have signed. At most three a day.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `name` | string | yes | min length 1, max length 120 | The parent's or guardian's name; never with a web address in it |
| `email` | string | yes | min length 3, max length 320 | Their own address: the link to sign goes to it |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `state` | `"none"`, `"needed"`, `"waiting"`, `"signed"` | yes |   | none: nobody has to; needed: a parent has to; waiting: their link is not used yet |
| `by` | string or null | yes |   | Who is waited for, or who signed |

## me.family.keepParent

When you turn 18, or in the weeks before: say whether a parent or guardian may go on seeing and booking for you. Without a yes their access ends on your birthday. You can change it at any time. It changes nothing about who pays.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `guardianId` | string | yes | min length 1, max length 64 | The parent or guardian (per_…) |
| `keep` | boolean | yes |   |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kept` | boolean | yes |   |   |

## me.family.remove

Take a child off your account, as a signed-in customer. You stop seeing and booking for them at once, unless they have a plan: then staff are asked, and nothing changes until they answer (state: asked). Bookings already made stay.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 | The child (per_…), linked to you |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `state` | `"removed"`, `"asked"` | yes |   |   |

## me.family.sign

Sign, as a parent or guardian signed in to your own account, that your child may join: type your name and say what you are to them. Kept with the sentence you were shown. The business's own documents are agreed to apart, with me.agreements.accept.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 | The child (per_…), linked to you |
| `typedName` | string | yes | min length 1, max length 200 | The name the person typed beside the box: personal data, never shown to an AI |
| `relationship` | string | yes | min length 1, max length 60 | What they are to the child, in their own words: mother, father, legal guardian |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `state` | `"none"`, `"needed"`, `"waiting"`, `"signed"` | yes |   | none: nobody has to; needed: a parent has to; waiting: their link is not used yet |
| `by` | string or null | yes |   | Who is waited for, or who signed |

## me.family.signIn

Give your child an email address to sign in with, as a signed-in customer, from the age the business sets. They see their own bookings and plans only, never yours or a brother's or sister's. When the address is on another record, staff check first (state: asked).

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 | The child (per_…), linked to you |
| `email` | string | yes | min length 3, max length 320 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `state` | `"added"`, `"asked"` | yes |   |   |

## me.family.statement

The sentence you sign for your child with me.family.sign. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 | The child (per_…), linked to you |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `statement` | string | yes |   |   |

## me.family.tooOldAnswer

Choose what happens to a plan on a birthday that makes its holder too old for it, as whoever pays: move to another plan at its price, or end. Nothing is charged now; it happens on happensOn. You can change it until then.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The birthday's id (ags_…) |
| `what` | `"move"`, `"end"` | yes |   |   |
| `planId` | string |   | min length 1, max length 64 | For move: one of the plans offered |
| `priceId` | string |   | min length 1, max length 64 | For move: its price, when it has several |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `what` | `"move"`, `"end"`, `"keep"` | yes |   |   |

## me.family.tooOldOptions

The plans and prices someone may move to on a birthday that makes them too old for theirs: those on sale to you that fit the age they turn. Only for whoever pays. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The birthday's id (ags_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `options` | array of object | yes |   |   |
| `options[].planId` | string | yes |   |   |
| `options[].planTitle` | string | yes |   |   |
| `options[].priceId` | string or null | yes |   |   |
| `options[].amount` | number | yes |   | In minor units |
| `options[].interval` | `"week"`, `"month"`, `"year"` | yes |   |   |
| `options[].intervalCount` | number | yes |   |   |
| `currency` | string | yes |   |   |

## me.family.view

Your family, as a signed-in customer: each child linked to you with their age, what they hold, their next booking, whether you still have to sign for them and whether they may have a sign-in of their own; children you added that staff are checking; birthdays near that make someone too old for a plan, with what happens and at what price; and, for yourself, whether a parent has to sign for you and who keeps their access when you turn 18. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `mayAdd` | boolean | yes |   | You may add a child here; false: ask the business |
| `children` | array of object | yes |   |   |
| `children[].personId` | string | yes |   |   |
| `children[].firstName` | string | yes |   |   |
| `children[].name` | string | yes |   |   |
| `children[].age` | integer or null | yes |   | Today, in whole years; null with no date of birth |
| `children[].plans` | array of object | yes |   | What they hold now |
| `children[].plans[].title` | string | yes |   |   |
| `children[].plans[].subscriptionId` | string or null | yes |   | Null: paid once, upfront |
| `children[].plans[].state` | `"on"`, `"trial"`, `"paused"`, `"owing"` | yes |   |   |
| `children[].plans[].endsAt` | string or null | yes |   | When it ends by itself or by being cancelled |
| `children[].plans[].yours` | boolean | yes |   | You pay for it |
| `children[].plans[].price` | object or null | yes |   | Only for whoever pays |
| `children[].plans[].price.amount` | number | yes |   |   |
| `children[].plans[].price.currency` | string | yes |   |   |
| `children[].plans[].price.interval` | `"week"`, `"month"`, `"year"` | yes |   |   |
| `children[].plans[].price.intervalCount` | number | yes |   |   |
| `children[].plans[].price.nextAt` | string or null | yes |   | The next payment |
| `children[].next` | object or null | yes |   | Their next booking, in the 30 days ahead |
| `children[].next.title` | string | yes |   |   |
| `children[].next.startsAt` | string | yes |   |   |
| `children[].next.timeZone` | string | yes |   |   |
| `children[].signing` | object | yes |   | Whether a parent or guardian has to sign before they join or book |
| `children[].signing.state` | `"none"`, `"needed"`, `"waiting"`, `"signed"` | yes |   | none: nobody has to; needed: a parent has to; waiting: their link is not used yet |
| `children[].signing.by` | string or null | yes |   | Who is waited for, or who signed |
| `children[].turns18On` | string or null | yes |   | Set in the weeks before their 18th birthday, when your access ends: YYYY-MM-DD |
| `children[].kept` | boolean | yes |   | They are grown and said you may keep your access |
| `children[].signIn` | object | yes |   |   |
| `children[].signIn.may` | boolean | yes |   | Old enough for a sign-in of their own, and they have none |
| `children[].signIn.has` | boolean | yes |   |   |
| `children[].signIn.email` | string or null | yes |   | The address you gave them, until they sign in with it |
| `children[].signIn.from` | number | yes |   | The age it starts at |
| `children[].waiting` | array of `"remove"`, `"sign_in"` | yes |   | What you asked and staff are checking |
| `checking` | array of object | yes |   | Children you added that staff are checking against the people on file |
| `checking[].id` | string | yes |   |   |
| `checking[].firstName` | string | yes |   |   |
| `tooOld` | array of object | yes |   | A birthday near, too old for a plan |
| `tooOld[].id` | string | yes |   |   |
| `tooOld[].subscriptionId` | string | yes |   |   |
| `tooOld[].personId` | string | yes |   |   |
| `tooOld[].firstName` | string | yes |   |   |
| `tooOld[].planTitle` | string | yes |   |   |
| `tooOld[].age` | number | yes |   | The age they turn that day |
| `tooOld[].birthday` | string | yes |   | YYYY-MM-DD |
| `tooOld[].what` | `"move"`, `"end"`, `"ask"` | yes |   | What happens then; ask: whoever pays chooses |
| `tooOld[].happensOn` | string | yes |   | YYYY-MM-DD: the birthday, or when what is paid by then runs out |
| `tooOld[].toPlanTitle` | string or null | yes |   |   |
| `tooOld[].price` | object or null | yes |   | What it costs then; only for whoever pays, and staff |
| `tooOld[].price.amount` | number | yes |   |   |
| `tooOld[].price.currency` | string | yes |   |   |
| `tooOld[].price.interval` | `"week"`, `"month"`, `"year"` | yes |   |   |
| `tooOld[].price.intervalCount` | number | yes |   |   |
| `tooOld[].yours` | boolean | yes |   | You pay, so you choose |
| `tooOld[].answered` | boolean | yes |   |   |
| `tooOld[].says` | string | yes |   | It in words: "Leo turns 13 on 4 May. Junior ends then." |
| `self` | object | yes |   |   |
| `self.signing` | object | yes |   | Whether a parent or guardian has to sign before they join or book |
| `self.signing.state` | `"none"`, `"needed"`, `"waiting"`, `"signed"` | yes |   | none: nobody has to; needed: a parent has to; waiting: their link is not used yet |
| `self.signing.by` | string or null | yes |   | Who is waited for, or who signed |
| `self.turns18On` | string or null | yes |   |   |
| `self.parents` | array of object | yes |   | Your parents or guardians here, and whether they see and book for you |
| `self.parents[].personId` | string | yes |   |   |
| `self.parents[].name` | string | yes |   |   |
| `self.parents[].access` | `"now"`, `"ended"` | yes |   | ended: it ended when you turned 18 |
| `self.parents[].kept` | boolean | yes |   |   |
| `self.mayChoose` | boolean | yes |   | You are 18 or nearly: you say who keeps their access |

## me.friends

Bringing a friend, as a signed-in customer: what each of you gets and when, your link, how far each friend has got (a first name only), and a visit you can give away. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | boolean | yes |   |   |
| `terms` | object or null | yes |   |   |
| `terms.words` | string | yes |   | You both get $30.00 off your next payment. |
| `terms.stay` | object | yes |   |   |
| `terms.stay.unit` | `"days"`, `"payments"` | yes |   |   |
| `terms.stay.count` | number | yes |   |   |
| `terms.joinWithin` | number | yes |   | Days to join after using the link |
| `url` | string or null | yes |   | Null until me.friends.link makes it |
| `most` | number or null | yes |   | The most rewards in 12 months |
| `had` | number | yes |   | Those you had in the last 12 months |
| `invites` | array of object | yes |   |   |
| `invites[].id` | string | yes |   |   |
| `invites[].name` | string | yes |   | The friend's first name |
| `invites[].state` | `"invited"`, `"joined"`, `"given"`, `"left"`, `"late"`, `"second"`, `"not_new"` | yes |   | invited: used the link; joined: staying long enough; given; left first; late: did not join in time; second: used another customer's link first; not_new: was a customer before |
| `invites[].usedAt` | string | yes |   |   |
| `invites[].joinBy` | string | yes |   |   |
| `invites[].joinedAt` | string or null | yes |   |   |
| `invites[].readyAt` | string or null | yes |   | When their days are up |
| `invites[].payments` | number or null | yes |   | The payments they make first, where that is asked |
| `invites[].capped` | boolean | yes |   | They joined, but the most in 12 months was given already |
| `invites[].reward` | string or null | yes |   |   |
| `invites[].given` | object or null | yes |   |   |
| `invites[].given.state` | `"waiting"`, `"done"`, `"taken_back"`, `"let_go"` | yes |   | waiting: not used yet; let_go: there was no plan to add it to |
| `invites[].given.at` | string or null | yes |   |   |
| `invites[].given.what` | `"credit"`, `"off"`, `"free"`, `"words"`, `"visit"` | yes |   |   |
| `visit` | object or null | yes |   | Null when there is none to give |
| `visit.title` | string | yes |   | The pass a friend gets |
| `visit.left` | number | yes |   |   |
| `visit.url` | string or null | yes |   | The link made and not used yet |
| `visit.until` | string or null | yes |   |   |
| `visit.every` | `"month"`, `"once"` | yes |   |   |
| `timezone` | string | yes |   |   |

## me.friends.link

Your own link to send a friend, as a signed-in customer: made the first time, the same one after that.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `url` | string | yes |   |   |

## me.friends.use

Say whose link you came through, as a signed-in customer who has not joined yet. Refused with the reason when you are a customer already, were one in the last two years, or used another friend's link first.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `code` | string | yes | min length 1, max length 40 | The code in the link |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `used` | `true` | yes |   |   |

## me.friends.visit

A link that gives a friend their own free visit, as a signed-in customer: the one not used yet, or a new one when you have one to give. It is for somebody new, and runs out.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `url` | string | yes |   |   |
| `until` | string | yes |   |   |

## me.get

Your own Person, as a signed-in customer: your name, primary email and primary phone, and your account's sign-in address (signInEmail, the one the emailed code verified, with signInEmailVerified). Link records kept elsewhere to a customer by signInEmail only: primaryEmail is a contact address staff can change. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `displayName` | string | yes |   |   |
| `givenName` | string or null | yes |   |   |
| `familyName` | string or null | yes |   |   |
| `primaryEmail` | string or null | yes |   |   |
| `primaryPhone` | string or null | yes |   |   |
| `signInEmail` | string | yes |   | The address you sign in with: the one the emailed code verified, lower-cased. Not the Person's contact email (primaryEmail), which staff can change. The only address to trust when linking records kept elsewhere to this customer. |
| `signInEmailVerified` | boolean | yes |   | Whether signInEmail was verified by an emailed code. True for every signed-in customer. |

## me.getIn

Whether you, a signed-in customer, may come in right now, and if not the first reason and what to do about it. way says how you get in: door (doors that open by themselves, from me.door.open, or with a code of your own, me.door.code), code (one door code, from me.getIn.code), tablet (hold your own check-in code up to the tablet) or null (staff let you in: show no button). button says whether to show Get in at all. help is what to know when nobody is on. Never the code. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string |   | min length 1, max length 64 | The location (loc_…); left out, the person's home one |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | object | yes |   |   |
| `location.id` | string | yes |   |   |
| `location.name` | string | yes |   |   |
| `location.timezone` | string | yes |   |   |
| `way` | `"door"`, `"code"`, `"tablet"` or null | yes |   |   |
| `doors` | array of object | yes |   | The doors you can open from the app now, when you are at them |
| `doors[].id` | string | yes |   |   |
| `doors[].name` | string | yes |   |   |
| `ownCode` | boolean | yes |   | You can have a code of your own (me.door.code) |
| `stopped` | array of object | yes |   | Your cards that were stopped lately, by the end of their number |
| `stopped[].label` | string | yes |   |   |
| `stopped[].at` | string | yes |   |   |
| `button` | boolean | yes |   |   |
| `comeIn` | boolean | yes |   |   |
| `reason` | object or null | yes |   |   |
| `reason.code` | `"on_hold"`, `"paused"`, `"no_plan"`, `"not_here"`, `"closed"`, `"plan_hours"`, `"bookings_only"`, `"checkin_closed"`, `"staffed_only"`, `"needs"`, `"guest_limit"`, `"guest_age"`, `"guest_member"`, `"birth_date_needed"`, `"too_young"`, `"with_adult"`, `"sign_alone"`, `"sign"`, `"owing"` | yes |   |   |
| `reason.words` | string | yes |   |   |
| `reason.step` | `"message"`, `"pay"`, `"sign"`, `"birth_date"`, `"book"`, `"plans"`, `"wait"`, `"health"` | yes |   |   |
| `reason.from` | string or null | yes |   |   |
| `reason.documentIds` | array of string | yes |   | For sign: what to sign, by document |
| `at` | string | yes |   |   |
| `open` | boolean or null | yes |   | Null: the business has not said |
| `nobodyOn` | boolean | yes |   |   |
| `staffFrom` | string or null | yes |   | When staff are next here, when nobody is on |
| `help` | object or null | yes |   | Null while staff are here |
| `help.emergency` | string or null | yes |   | Who to call when someone is hurt: 000 in Australia |
| `help.phone` | string or null | yes |   |   |
| `help.defibrillator` | string or null | yes |   |   |
| `help.firstAid` | string or null | yes |   |   |
| `help.address` | string or null | yes |   |   |

## me.getIn.code

The door code, as a signed-in customer who may come in right now; otherwise the first reason why not. Judged afresh on every call: show the code only for showFor seconds, ask again, and hide it if the answer changes. Each showing is recorded, and counts as coming in. warning is said the first time: what bringing someone in leads to.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string |   | min length 1, max length 64 | The location (loc_…); left out, the person's home one |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `code` | string or null | yes |   |   |
| `showFor` | number or null | yes |   | Seconds |
| `warning` | string or null | yes |   |   |
| `reason` | object or null | yes |   |   |
| `reason.code` | `"on_hold"`, `"paused"`, `"no_plan"`, `"not_here"`, `"closed"`, `"plan_hours"`, `"bookings_only"`, `"checkin_closed"`, `"staffed_only"`, `"needs"`, `"guest_limit"`, `"guest_age"`, `"guest_member"`, `"birth_date_needed"`, `"too_young"`, `"with_adult"`, `"sign_alone"`, `"sign"`, `"owing"` | yes |   |   |
| `reason.words` | string | yes |   |   |
| `reason.step` | `"message"`, `"pay"`, `"sign"`, `"birth_date"`, `"book"`, `"plans"`, `"wait"`, `"health"` | yes |   |   |
| `reason.from` | string or null | yes |   |   |
| `reason.documentIds` | array of string | yes |   | For sign: what to sign, by document |

## me.guests

Bringing a guest, as a signed-in customer: whether you can, who is coming with you, the free guest visits you have left and when they start again, and who you brought before, to pick again. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | boolean | yes |   |   |
| `visits` | boolean | yes |   | You may bring one on a day you have nothing booked |
| `memberThere` | boolean | yes |   | You have to be there too |
| `youngest` | number or null | yes |   |   |
| `free` | array of object | yes |   |   |
| `free[].plan` | string | yes |   |   |
| `free[].left` | number | yes |   |   |
| `free[].of` | number | yes |   |   |
| `free[].per` | `"month"`, `"year"` | yes |   |   |
| `free[].again` | string | yes |   | The day they start again |
| `to` | array of object | yes |   | Classes and rooms booked that somebody could be brought to, soonest first |
| `to[].to` | object | yes |   |   |
| `to[].to.object` | string | yes |   |   |
| `to[].to.id` | string | yes |   |   |
| `to[].title` | string | yes |   |   |
| `to[].startsAt` | string | yes |   |   |
| `to[].timezone` | string | yes |   |   |
| `coming` | array of object | yes |   |   |
| `coming[].id` | string | yes |   |   |
| `coming[].name` | string | yes |   |   |
| `coming[].title` | string or null | yes |   | The class type or the room; null: a visit |
| `coming[].startsAt` | string | yes |   |   |
| `coming[].allDay` | boolean | yes |   |   |
| `coming[].timezone` | string | yes |   |   |
| `coming[].location` | string | yes |   |   |
| `coming[].record` | object or null | yes |   |   |
| `coming[].record.object` | string | yes |   |   |
| `coming[].record.id` | string | yes |   |   |
| `coming[].ready` | boolean | yes |   | They have said they are coming |
| `coming[].emailed` | boolean | yes |   | Their link was emailed; if not, you can pass it on |
| `before` | array of object | yes |   | Each person brought before, once, the newest first |
| `before[].visitId` | string | yes |   |   |
| `before[].name` | string | yes |   |   |

## me.guests.bring

Bring somebody, as a signed-in customer: to a class, which books your own place too when you have none; to a room you have booked; or for a visit on a day. Both places are booked or neither is. expect is what me.guests.check said it costs: it is refused when that has changed. Their link is emailed when you give an address, else url is their page, to pass on.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `to` | object | yes |   | What to bring them to |
| `guest` | object | yes |   | Who to bring |
| `expect` | object | yes |   | What you were told it costs |
| `expect.pay` | `"free"`, `"pass"`, `"price"`, `"none"`, `"room"` | yes |   | free: one of a plan's free guest visits; pass: a visit from one of their passes; price: an amount; none: nothing; room: the room's own price is for everybody it is booked for |
| `expect.amount` | integer or null | yes |   |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string | yes |   | Their first name |
| `title` | string | yes |   |   |
| `startsAt` | string | yes |   |   |
| `bookedBoth` | boolean | yes |   | The customer's own place was booked with it |
| `cost` | object | yes |   |   |
| `cost.pay` | `"free"`, `"pass"`, `"price"`, `"none"`, `"room"` | yes |   | free: one of a plan's free guest visits; pass: a visit from one of their passes; price: an amount; none: nothing; room: the room's own price is for everybody it is booked for |
| `cost.amount` | number or null | yes |   | Minor units, for price |
| `cost.currency` | string or null | yes |   |   |
| `cost.free` | object or null | yes |   | With this one used |
| `cost.free.left` | number | yes |   |   |
| `cost.free.of` | number | yes |   |   |
| `cost.free.per` | `"month"`, `"year"` | yes |   |   |
| `cost.pass` | object or null | yes |   |   |
| `cost.pass.title` | string | yes |   |   |
| `cost.pass.left` | number or null | yes |   |   |
| `link` | object | yes |   |   |
| `link.sent` | `"email"`, `"member"`, `"none"` | yes |   | email: it was emailed to them; none: they give their details at the desk; else pass url on to them yourself |
| `link.url` | string or null | yes |   | Their page, when it is yours to pass on. Shown once |

## me.guests.cancel

Take back a guest you are bringing, as a signed-in customer. You keep your own place. They are told by email when we have their address.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The guest's visit (gvi_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

## me.guests.check

What it would cost to bring somebody to a class, a room you have booked, or for a visit on a day, as a signed-in customer; refused with why you can't. guest, somebody you brought before, is checked too. bookBoth says that your own place is booked with it. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `to` | object | yes |   | What to bring them to |
| `guest` | object |   |   |   |
| `guest.visitId` | string | yes | min length 1, max length 64 | The guest's visit (gvi_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `title` | string | yes |   |   |
| `startsAt` | string | yes |   |   |
| `allDay` | boolean | yes |   |   |
| `timezone` | string | yes |   |   |
| `bookBoth` | boolean | yes |   |   |
| `cost` | object | yes |   |   |
| `cost.pay` | `"free"`, `"pass"`, `"price"`, `"none"`, `"room"` | yes |   | free: one of a plan's free guest visits; pass: a visit from one of their passes; price: an amount; none: nothing; room: the room's own price is for everybody it is booked for |
| `cost.amount` | number or null | yes |   | Minor units, for price |
| `cost.currency` | string or null | yes |   |   |
| `cost.free` | object or null | yes |   | With this one used |
| `cost.free.left` | number | yes |   |   |
| `cost.free.of` | number | yes |   |   |
| `cost.free.per` | `"month"`, `"year"` | yes |   |   |
| `cost.pass` | object or null | yes |   |   |
| `cost.pass.title` | string | yes |   |   |
| `cost.pass.left` | number or null | yes |   |   |

## me.guests.link

A new link for a guest you are bringing, as a signed-in customer: emailed again, or given to you to pass on. The one before it stops working. At most 5 for one visit.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The guest's visit (gvi_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `sent` | `"email"`, `"member"`, `"none"` | yes |   | email: it was emailed to them; none: they give their details at the desk; else pass url on to them yourself |
| `url` | string or null | yes |   | Their page, when it is yours to pass on. Shown once |

## me.health

Your health, as a signed-in customer, and each child's linked to you: what staff need before they can train (a doctor's letter, how they are now, or only time), what was sent, who reads it, and once it is read, until when they are OK to train and the one line other staff see. Also whether a first payment waits until they can train. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | boolean | yes |   |   |
| `readers` | array of string | yes |   | First names of the staff who read answers and letters |
| `letterWords` | string | yes |   | What a doctor's letter should say |
| `people` | array of object | yes |   |   |
| `people[].personId` | string | yes |   |   |
| `people[].firstName` | string or null | yes |   | A child's; null for yourself |
| `people[].parentAnswers` | boolean | yes |   | Yours, and a parent or guardian answers for you |
| `people[].paymentWaits` | boolean | yes |   | The first payment starts when they can train |
| `people[].checks` | array of object | yes |   |   |
| `people[].checks[].id` | string | yes |   |   |
| `people[].checks[].source` | `"form"`, `"hurt"` | yes |   | Their health form, or something that happened here |
| `people[].checks[].wants` | `"letter"`, `"words"`, `"staff"`, `"days"` or null | yes |   | letter: a doctor's letter; words: how they are now; staff: wait, we are reading it; days: time off; null: nothing, they are OK to train |
| `people[].checks[].held` | boolean | yes |   | They can't book what it holds now |
| `people[].checks[].things` | array of string | yes |   | What it holds, by name; empty: everything |
| `people[].checks[].asked` | string or null | yes |   | What staff asked for, in their words |
| `people[].checks[].sentAt` | string or null | yes |   | When the last thing was sent that staff have not read |
| `people[].checks[].until` | string or null | yes |   | Time off: when it is over |
| `people[].checks[].goodUntil` | string or null | yes |   | OK to train until then; we remind you before |
| `people[].checks[].coachLine` | string or null | yes |   | What other staff are told, and only that |
| `people[].checks[].canSend` | boolean | yes |   |   |
| `people[].checks[].sent` | array of object | yes |   | What you sent, the newest first |
| `people[].checks[].sent[].id` | string | yes |   |   |
| `people[].checks[].sent[].fileId` | string or null | yes |   |   |
| `people[].checks[].sent[].type` | `"image/jpeg"`, `"application/pdf"` or null | yes |   |   |
| `people[].checks[].sent[].words` | string or null | yes |   |   |
| `people[].checks[].sent[].sentAt` | string | yes |   |   |

## me.health.letterForm

What to take to the doctor: a page with your name (or your child's), the business's, what the letter should say, and boxes for the doctor to fill in. It says nothing of what was answered. The host draws it as a PDF (`/api/v1/health/letter-form/<check>.pdf`). Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `checkId` | string | yes | min length 1, max length 64 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `filename` | string | yes |   |   |
| `form` | object | yes |   |   |
| `form.business` | string | yes |   |   |
| `form.name` | string | yes |   |   |
| `form.says` | string | yes |   |   |

## me.health.send

Send what staff need before you, or a child linked to you, can train: a doctor's letter (the id of a private file just added with photo.upload, a photo or a PDF), or how you are now in your own words. Only the staff who read health answers see it. Once sent, a letter stays. Bookings open when they have read it.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `checkId` | string | yes | min length 1, max length 64 | Which one, from me.health (hck_…) |
| `file` | string (starts_with) |   | max length 64, pattern `^mfl_.*` | The letter (mfl_…) |
| `words` | string |   | min length 1, max length 1000 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `sentAt` | string | yes |   |   |

## me.location.get

Your home location, or that of someone you act for, as a signed-in customer: which it is, whether you may change it yourself and from when, and, with `to`, what you would pay there. What someone else pays is never said: where it would change, `canChange` is false. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | Someone you act for; leave out for yourself |
| `to` | string |   | min length 1, max length 64 | Also say what moving here would change |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string or null | yes |   | The home location; the main one until they choose |
| `chosen` | boolean | yes |   | Whether anyone has said it for them, or it is only the main one |
| `prices` | array of object | yes |   | What they pay that changes with it; empty: nothing does |
| `prices[].subscriptionId` | string | yes |   |   |
| `prices[].title` | string | yes |   | The plan |
| `prices[].was` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | One payment now, in minor units |
| `prices[].amount` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | One payment there, in minor units |
| `prices[].currency` | string | yes |   |   |
| `prices[].every` | object | yes |   |   |
| `prices[].every.interval` | `"week"`, `"month"`, `"year"` | yes |   |   |
| `prices[].every.count` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `prices[].from` | string | yes |   | The first payment at the new price |
| `canChange` | boolean | yes |   |   |
| `from` | string or null | yes |   | The first day it can be changed (YYYY-MM-DD) |

## me.location.set

Change your home location, or that of someone you act for, as a signed-in customer. What you pay moves to the new location's price when the business says; pass `prices` as me.location.get showed them, or it is refused with rule home_prices. Refused while the business does not let customers change it, or too soon after the last time.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string | yes | min length 1, max length 64 | A location's id (loc_…) |
| `personId` | string |   | min length 1, max length 64 | Someone you act for; leave out for yourself |
| `prices` | array of object |   | at most 20, default `[]` | The new prices you were shown |
| `prices[].subscriptionId` | string | yes | max length 64 |   |
| `prices[].amount` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string or null | yes |   | The home location; the main one until they choose |
| `chosen` | boolean | yes |   | Whether anyone has said it for them, or it is only the main one |
| `prices` | array of object | yes |   | What they pay that changes with it; empty: nothing does |
| `prices[].subscriptionId` | string | yes |   |   |
| `prices[].title` | string | yes |   | The plan |
| `prices[].was` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | One payment now, in minor units |
| `prices[].amount` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | One payment there, in minor units |
| `prices[].currency` | string | yes |   |   |
| `prices[].every` | object | yes |   |   |
| `prices[].every.interval` | `"week"`, `"month"`, `"year"` | yes |   |   |
| `prices[].every.count` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `prices[].from` | string | yes |   | The first payment at the new price |

## me.may

Whether you may book and come in right now, as a signed-in customer, or a child linked to you may (forPersonId): when your bookings are on hold, until when, why and what to do. Your account, what you owe and your messages stay open either way. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `forPersonId` | string |   | min length 1, max length 64 | A child linked to you; left out: yourself |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `book` | boolean | yes |   | They may book now |
| `comeIn` | boolean | yes |   | They may come in now |
| `bookFrom` | string or null | yes |   | When they may book again, when a date is known |
| `comeInFrom` | string or null | yes |   |   |
| `limited` | boolean | yes |   | They can book only some things, or only at some hours |
| `message` | string or null | yes |   | What stops them from booking, in a sentence; null when nothing does |
| `doorMessage` | string or null | yes |   | What stops them from coming in, in a sentence |
| `steps` | array of `"message"`, `"pay"`, `"letter"`, `"tell"`, `"read"`, `"rest"` | yes |   | What to do about it |
| `limitMessage` | string or null | yes |   | Said of what a limit keeps from them |
| `someMessage` | string or null | yes |   | Said of what a health answer keeps from them, when it is only some things |

## me.notices.list

What the business told you has changed in the last year, the newest first: hours, rules, your price. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].title` | string | yes |   |   |
| `items[].words` | string | yes |   |   |
| `items[].at` | string | yes |   | When you were told |
| `items[].startsOn` | string or null | yes |   |   |
| `items[].isNew` | boolean | yes |   | Sent to you and not opened yet |
| `items[].price` | object or null | yes |   |   |
| `items[].price.subscriptionId` | string | yes |   | The membership it is about, for the cancel screen |
| `items[].price.planObject` | string or null | yes |   | What kind of plan it is on (memberships.plan) |
| `items[].price.lines` | array of string | yes |   | Your price now, the new one, and by when to leave |
| `items[].price.from` | number | yes |   |   |
| `items[].price.to` | number | yes |   |   |
| `items[].price.currency` | string | yes |   |   |
| `items[].price.on` | string | yes |   | The first payment at the new price |
| `items[].price.leaveBefore` | string | yes |   |   |

## me.notices.open

Read one thing the business told you has changed. Opening it is remembered, so the business does not send it to you again.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); bookkeeping, never queued for review; not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string (starts_with) | yes | max length 64, pattern `^ntc_.*` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   | One for each membership it is about |
| `items[].id` | string | yes |   |   |
| `items[].title` | string | yes |   |   |
| `items[].words` | string | yes |   |   |
| `items[].at` | string | yes |   | When you were told |
| `items[].startsOn` | string or null | yes |   |   |
| `items[].isNew` | boolean | yes |   | Sent to you and not opened yet |
| `items[].price` | object or null | yes |   |   |
| `items[].price.subscriptionId` | string | yes |   | The membership it is about, for the cancel screen |
| `items[].price.planObject` | string or null | yes |   | What kind of plan it is on (memberships.plan) |
| `items[].price.lines` | array of string | yes |   | Your price now, the new one, and by when to leave |
| `items[].price.from` | number | yes |   |   |
| `items[].price.to` | number | yes |   |   |
| `items[].price.currency` | string | yes |   |   |
| `items[].price.on` | string | yes |   | The first payment at the new price |
| `items[].price.leaveBefore` | string | yes |   |   |

## me.perks

The offers from other businesses you may use, as a signed-in customer: by your plan, your location and how long you have been one. A code is not here: me.perks.code gives it. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].name` | string | yes |   | The business that gives it |
| `items[].words` | string | yes |   |   |
| `items[].picture` | string or null | yes |   | A picture (med_…) |
| `items[].code` | boolean | yes |   | There is a code; else they show the screen |

## me.perks.code

The code of one offer you may use, as a signed-in customer; null for one that is used by showing the screen. Judged afresh, and each showing is recorded.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 40 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `code` | string or null | yes |   |   |

## me.phone.alerts

Whether the business sends alerts to its app, and whether they can reach the phone this call was made from, as a signed-in customer. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `available` | boolean | yes |   | The business has set up alerts on its app |
| `registered` | boolean | yes |   | Alerts can reach the phone this call was made from |

## me.phone.check

Checks the code a text sent to one of your own numbers (me.phone.startCheck). A match marks the number as checked: your routine texts may go to it.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `number` | string | yes | min length 3, max length 40 | One of your own numbers, as it is in your details |
| `code` | string | yes | pattern `^\d{4,10}$` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `checked` | boolean | yes |   |   |

## me.phone.register

Turns on the business's alerts for the phone the app is on, as a signed-in customer. Called by the app itself, once the phone's owner has allowed alerts, and again when the phone platform gives it a new token. Signing out turns them off for that phone.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `platform` | `"ios"`, `"android"` | yes |   |   |
| `token` | string | yes | min length 20, max length 4096, pattern `^[A-Za-z0-9_:-]+$` | The token the phone platform gave the app |
| `appVersion` | string |   | min length 1, max length 40 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `registered` | `true` | yes |   |   |

## me.phone.remove

Turns off the business's alerts for the phone the app is on, as a signed-in customer. Your other phones keep theirs.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `removed` | boolean | yes |   |   |

## me.phone.startCheck

Sends a code by text to one of your own mobile numbers, to check it is yours. Type it back with me.phone.check within 10 minutes. At most three codes a day.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `number` | string | yes | min length 3, max length 40 | One of your own numbers, as it is in your details |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `started` | `true` | yes |   |   |
| `number` | string | yes |   | The number the code went to, partly hidden |
| `minutes` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How long the code may be typed back |

## me.pin.clear

Remove your PIN, as a signed-in customer: nobody can then check in as you by name and PIN. Your check-in code and cards still work. Clearing when there is none changes nothing.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `cleared` | boolean | yes |   |   |

## me.pin.set

Choose your 4-digit PIN, as a signed-in customer, to check in at the business's tablet by typing your full name and the PIN when you do not have your phone. The most common PINs (1234, 0000 and the like) are refused. Setting it again replaces it, and turns it back on after too many wrong tries turned it off.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `pin` | string | yes | max length 16 | 4 digits |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `set` | `true` | yes |   |   |

## me.portal

The sections of your account, as a signed-in customer, in the order they show: your orders, agreements, photos and emergencies (where the business asks), family, payment method (only when you pay a subscription), details and where you are signed in, and each installed pack's section (bookings, memberships and passes, courses, tickets, training) when you, or a child linked to you, have something there. `paysSubscription` says whether you pay a subscription. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `sections` | array of object | yes |   |   |
| `sections[].key` | string | yes |   | A base section's key (orders, agreements, family, payment, details, devices), or a pack's as &lt;pack&gt;.&lt;key&gt; |
| `sections[].pack` | string or null | yes |   | The pack the section is from; null for a base section |
| `sections[].label` | string | yes |   |   |
| `sections[].order` | number | yes |   | Lower first: a pack's sections come before the base ones |
| `sections[].web` | object or null | yes |   | The block of the client app that draws a pack's section, and its component |
| `sections[].web.block` | string | yes |   |   |
| `sections[].web.export` | string | yes |   |   |
| `sections[].native` | object or null | yes |   | The block of the client app that draws a pack's section, and its component |
| `sections[].native.block` | string | yes |   |   |
| `sections[].native.export` | string | yes |   |   |
| `paysSubscription` | boolean | yes |   | Whether you pay a subscription that has not ended |

## me.postcode.get

The postcode the business has for you, or for someone you act for, as a signed-in customer. Null when none is held. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | Someone you act for (per_…); leave out for yourself |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `postcode` | string or null | yes |   |   |

## me.postcode.set

Give the postcode you live in, or that of someone you act for, as a signed-in customer, for prices that are for locals. Given once: the business changes it after that.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `postcode` | string | yes | min length 2, max length 12, pattern `^[A-Za-z0-9][A-Za-z0-9 -]*$` |   |
| `personId` | string |   | min length 1, max length 64 | Someone you act for (per_…); leave out for yourself |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `postcode` | string or null | yes |   |   |

## me.proof.list

The kinds of proof this business takes for its prices, and where yours is with each, or that of someone you act for, as a signed-in customer. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | Someone you act for (per_…); leave out for yourself |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   | Each kind of proof the business takes, with yours |
| `items[].kindId` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].ask` | string or null | yes |   | What to show |
| `items[].state` | `"none"`, `"waiting"`, `"approved"`, `"refused"`, `"ended"` | yes |   | Where theirs is: none sent yet, being checked, good, not accepted, or over |
| `items[].goodUntil` | string or null | yes |   |   |
| `items[].words` | string or null | yes |   | Why it was not accepted |
| `items[].checking` | boolean | yes |   | A newer one is being checked while this one still counts |

## me.proof.send

Ask for a price that needs proof, for yourself or someone you act for, as a signed-in customer: with a private photo of your card, or none when you will show it at the desk. The business is told to check it, and the photo is deleted once they have. The price is yours once they say yes. One at a time for each kind.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kindId` | string | yes | min length 1, max length 64 |   |
| `personId` | string |   | min length 1, max length 64 | Someone you act for (per_…); leave out for yourself |
| `photoId` | string (starts_with) |   | max length 64, pattern `^mfl_.*` | A photo of the card, sent first as a private file of whoever it is for |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

## me.rewards

What you were given for a friend or a milestone, as a signed-in customer, newest first, and the milestone you just reached, until you close it. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `rewards` | array of object | yes |   |   |
| `rewards[].id` | string | yes |   |   |
| `rewards[].why` | `"friend"`, `"joined"`, `"milestone"` | yes |   |   |
| `rewards[].what` | `"credit"`, `"off"`, `"free"`, `"words"`, `"visit"` | yes |   |   |
| `rewards[].words` | string | yes |   | What it is: $30.00 off your next payment, 4 free weeks |
| `rewards[].state` | `"waiting"`, `"done"`, `"taken_back"`, `"let_go"` | yes |   | waiting: not used yet; let_go: there was no plan to add it to |
| `rewards[].at` | string | yes |   |   |
| `rewards[].doneAt` | string or null | yes |   |   |
| `rewards[].friend` | string or null | yes |   | The first name of the friend it is for |
| `rewards[].milestone` | object or null | yes |   |   |
| `rewards[].milestone.unit` | `"visits"`, `"years"` | yes |   |   |
| `rewards[].milestone.reached` | number | yes |   |   |
| `reached` | object or null | yes |   |   |
| `reached.id` | string | yes |   |   |
| `reached.unit` | `"visits"`, `"years"` | yes |   |   |
| `reached.reached` | number | yes |   |   |
| `reached.gives` | string or null | yes |   | What came with it |
| `reached.what` | `"credit"`, `"off"`, `"free"`, `"words"`, `"visit"` or null | yes |   |   |

## me.rewards.seen

Close the card about a milestone you reached, as a signed-in customer.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The milestone (mst_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `seen` | `true` | yes |   |   |

## me.sessions.list

The places you are signed in, as a signed-in customer: each session's id, whether it is a browser or an app on a device (with the device's name), when it began, when it was last used and when it expires, and which one is this one. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].kind` | `"browser"`, `"device"` | yes |   |   |
| `items[].deviceName` | string or null | yes |   |   |
| `items[].createdAt` | string | yes |   |   |
| `items[].lastActiveAt` | string | yes |   |   |
| `items[].expiresAt` | string or null | yes |   |   |
| `items[].current` | boolean | yes |   |   |

## me.sessions.revoke

Sign out one of your sessions, as a signed-in customer, by its id from me.sessions.list. A session that is not yours is not found.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 128 | Session id from me.sessions.list |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `revoked` | `true` | yes |   |   |

## me.signOut

Sign out of this session, as a signed-in customer. Your other sessions stay signed in (end them with me.sessions.revoke).

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `signedOut` | boolean | yes |   |   |

## me.update

Change your own name or primary phone, as a signed-in customer. Only the fields you pass change; pass null to clear one. Your email cannot be changed here: change your sign-in address with me.email.change and me.email.confirm. Returns your Person.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `displayName` | string |   | min length 1, max length 200 |   |
| `givenName` | string or null |   |   |   |
| `familyName` | string or null |   |   |   |
| `primaryPhone` | string or null |   |   |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `displayName` | string | yes |   |   |
| `givenName` | string or null | yes |   |   |
| `familyName` | string or null | yes |   |   |
| `primaryEmail` | string or null | yes |   |   |
| `primaryPhone` | string or null | yes |   |   |

## me.warning.answer

Tell the business your side of a warning you were given, or a child linked to you was. Staff who may put people on hold read it and can answer.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `customer` |
| Actors | `human` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The warning (wrn_…) |
| `words` | string | yes | min length 1, max length 2000 |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

## me.warnings

The warnings, suspensions and set fees you were given, as a signed-in customer, or a child linked to you was, the newest first: which house rule, what you were told, until when, whether it was taken back, and what you and the business said since. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `customer` |
| Also | host-internal (`hostInternal`); not offered to MCP clients (`mcp.expose: false`) |

### Input

No fields.

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].person` | object | yes |   |   |
| `items[].person.id` | string | yes |   |   |
| `items[].person.name` | string | yes |   |   |
| `items[].person.self` | boolean | yes |   |   |
| `items[].does` | `"warn"`, `"suspend"`, `"end"`, `"fee"` | yes |   |   |
| `items[].about` | string or null | yes |   | The house rule, or the fee's name |
| `items[].told` | string or null | yes |   |   |
| `items[].at` | string | yes |   |   |
| `items[].from` | string or null | yes |   |   |
| `items[].until` | string or null | yes |   | When a suspension ends; null: when staff say |
| `items[].live` | boolean | yes |   | It stops them booking and coming in now |
| `items[].over` | boolean | yes |   | A suspension that has ended |
| `items[].fee` | object or null | yes |   |   |
| `items[].fee.amount` | number | yes |   |   |
| `items[].fee.currency` | string | yes |   |   |
| `items[].takenBackAt` | string or null | yes |   |   |
| `items[].mayAnswer` | boolean | yes |   |   |
| `items[].messages` | array of object | yes |   |   |
| `items[].messages[].mine` | boolean | yes |   | You wrote it |
| `items[].messages[].name` | string or null | yes |   | Who else on your side wrote it; null: you, or the business |
| `items[].messages[].words` | string | yes |   |   |
| `items[].messages[].at` | string | yes |   |   |
