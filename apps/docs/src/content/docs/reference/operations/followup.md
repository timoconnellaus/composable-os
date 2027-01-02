---
title: "followUp.* operations"
description: "The core operations named followUp.*"
sidebar:
  label: "followUp"
editUrl: false
---

## followUp.forGroups

For a board of cards: each card's next follow-up (what it is, when it is due, whether it is held for a person to send) and whether its person replied and stopped the rest; and, for the people given, when a staff member last texted them and when they last texted the business. Times only, never a text's words. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `groups` | array of string | yes | at most 1000 |   |
| `people` | array of string (starts_with) |   | at most 1000, default `[]` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `groups` | array of object | yes |   |   |
| `groups[].group` | string | yes |   |   |
| `groups[].next` | object or null | yes |   |   |
| `groups[].next.id` | string | yes |   |   |
| `groups[].next.kind` | `"text"`, `"task"` | yes |   |   |
| `groups[].next.dueAt` | string | yes |   |   |
| `groups[].next.held` | boolean | yes |   |   |
| `groups[].coming` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `groups[].replied` | boolean | yes |   |   |
| `people` | array of object | yes |   |   |
| `people[].personId` | string | yes |   |   |
| `people[].lastStaffTextAt` | string or null | yes |   |   |
| `people[].lastReplyAt` | string or null | yes |   |   |

## followUp.list

Follow-ups across every card, or one card's (group): coming up (soonest first; held ones are due and wait for a person to send them), sent (texts that went and tasks that were made, newest first) or not sent (newest first, each with why in words). Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `tab` | `"coming"`, `"sent"`, `"not_sent"` |   | default `"coming"` |   |
| `group` | string |   | pattern `^[a-z][a-z0-9]*\.[a-z][a-zA-Z0-9]*:[A-Za-z0-9_:-]{1,120}$` | What the follow-ups are lined up for: &lt;pack&gt;.&lt;what&gt;:&lt;id&gt;:&lt;round&gt; |
| `limit` | integer |   | ≥ 1, ≤ 200, default `50` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].kind` | `"text"`, `"task"` | yes |   |   |
| `items[].words` | string | yes |   | The words with their details filled for the person, as the caller may read them; one with nothing to fill it reads [missing: first name]. Of one that went, the text or the task itself, or where that cannot be read the words with each detail's name and no value |
| `items[].personId` | string | yes |   |   |
| `items[].personName` | string | yes |   |   |
| `items[].label` | string or null | yes |   | The step |
| `items[].about` | string or null | yes |   | The pipeline |
| `items[].group` | string | yes |   |   |
| `items[].record` | object or null | yes |   |   |
| `items[].record.object` | string | yes |   |   |
| `items[].record.id` | string | yes |   |   |
| `items[].dueAt` | string | yes |   |   |
| `items[].waitUntil` | string or null | yes |   | Quiet hours or the weekly limit hold it until then |
| `items[].status` | `"due"`, `"held"`, `"sending"`, `"sent"`, `"done"`, `"not_sent"` | yes |   |   |
| `items[].held` | boolean | yes |   | Due, and waiting for a person to send it |
| `items[].reason` | `"moved"`, `"ended"`, `"replied"`, `"skipped"`, `"stopped"`, `"no_consent"`, `"said_no"`, `"stopped_texts"`, `"no_number"`, `"texts_off"`, `"not_set_up"`, `"too_long"`, `"missing_detail"`, `"failed"`, `"child"` or null | yes |   |   |
| `items[].why` | string or null | yes |   | Why it was not sent, in words |
| `items[].from` | string or null | yes |   | For one stopped by their no to offers: where that no came from, in words |
| `items[].settledAt` | string or null | yes |   |   |
| `more` | boolean | yes |   |   |

## followUp.plan.get

The follow-ups of one step: each a text or a task, how long after a card arrives it is due (minutes), its words, and whether a reply from the person stops what is left. A step with none answers an empty list. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `key` | string | yes | pattern `^[a-z][a-z0-9]*\.[a-z][a-zA-Z0-9]*:[A-Za-z0-9_-]{1,80}$` | The plan's key: &lt;pack&gt;.&lt;what&gt;:&lt;id&gt;, e.g. pipelines.step:rec_… |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `key` | string | yes |   |   |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes | pattern `^[a-z0-9_-]{1,40}$` | The item's own id within the plan, kept when it is edited |
| `items[].after` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Minutes after the card arrives, one of: 0, 60, 120, 1440, 2880, 4320, 7200, 10080, 20160, 30240, 43200, 64800, 86400, 129600 |
| `items[].kind` | `"text"`, `"task"` | yes |   |   |
| `items[].words` | string | yes | min length 1, max length 600 | The text, or the task's title |
| `items[].assigneeId` | string or null |   |   | A task: the staff member it is for; left out, whoever looks after the card |
| `stopOnReply` | boolean | yes |   | A reply from the person stops what is left |
| `marketing` | boolean | yes |   | True: texts after the first are offers and need the person's yes. False: they are about the person's own enquiry, quote or job |
| `updatedAt` | string or null | yes |   |   |

## followUp.plan.save

Saves the follow-ups of one step as a whole: at most eight, each a text or a task, due at once or 1 or 2 hours, 1, 2, 3 or 5 days or a week after a card arrives. A text's words may hold {first name}, {business name}, {my first name} and {booking link}, and the blanks a pack declares for the record that moves cards here (`journey.signals` lists them); the host adds the business's name first and the stop line last, and it must fit two texts. Cards already on the step keep what was lined up for them. `marketing` (true unless a person says otherwise): every text after the one that answers the enquiry is an offer and needs the person's yes to offers by text; false says the step's texts are about the person's own enquiry, quote or job, which need no yes (a STOP still stops them). Admins only, and only a person: these words go out with nobody pressing Send, and which texts are marketing is a legal matter.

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
| `key` | string | yes | pattern `^[a-z][a-z0-9]*\.[a-z][a-zA-Z0-9]*:[A-Za-z0-9_-]{1,80}$` | The plan's key: &lt;pack&gt;.&lt;what&gt;:&lt;id&gt;, e.g. pipelines.step:rec_… |
| `items` | array of object | yes | at most 8 |   |
| `items[].id` | string | yes | pattern `^[a-z0-9_-]{1,40}$` | The item's own id within the plan, kept when it is edited |
| `items[].after` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Minutes after the card arrives, one of: 0, 60, 120, 1440, 2880, 4320, 7200, 10080, 20160, 30240, 43200, 64800, 86400, 129600 |
| `items[].kind` | `"text"`, `"task"` | yes |   |   |
| `items[].words` | string | yes | min length 1, max length 600 | The text, or the task's title |
| `items[].assigneeId` | string or null |   |   | A task: the staff member it is for; left out, whoever looks after the card |
| `stopOnReply` | boolean |   | default `true` |   |
| `marketing` | boolean |   |   |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `key` | string | yes |   |   |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes | pattern `^[a-z0-9_-]{1,40}$` | The item's own id within the plan, kept when it is edited |
| `items[].after` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Minutes after the card arrives, one of: 0, 60, 120, 1440, 2880, 4320, 7200, 10080, 20160, 30240, 43200, 64800, 86400, 129600 |
| `items[].kind` | `"text"`, `"task"` | yes |   |   |
| `items[].words` | string | yes | min length 1, max length 600 | The text, or the task's title |
| `items[].assigneeId` | string or null |   |   | A task: the staff member it is for; left out, whoever looks after the card |
| `stopOnReply` | boolean | yes |   | A reply from the person stops what is left |
| `marketing` | boolean | yes |   | True: texts after the first are offers and need the person's yes. False: they are about the person's own enquiry, quote or job |
| `updatedAt` | string or null | yes |   |   |

## followUp.preview

One follow-up text as one person would get it: the business's name first, the details filled, the stop line last, and how many texts long it is. With no person, as a made-up one would. Sends nothing. Read-only.

|  |  |
| --- | --- |
| Permission | `records:read` |
| Risk | `read` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `words` | string | yes | min length 1, max length 600 |   |
| `personId` | string (starts_with) |   | max length 64, pattern `^per_.*` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `text` | string | yes |   |   |
| `segments` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `tooLong` | boolean | yes |   |   |
| `missing` | array of string | yes |   |   |

## followUp.send

Sends one follow-up text now, as the staff member calling: one that is held because follow-ups do not send by themselves, or one still to come. Every check is asked again (the number, a STOP, the person's yes to offers by text, two texts at most, quiet hours, the weekly limit): a refusal lists it under not sent with why; quiet hours and the limit leave it where it was and say when it may go. People only.

|  |  |
| --- | --- |
| Permission | `texts:send` |
| Risk | `outbound` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string (starts_with) | yes | max length 64, pattern `^fup_.*` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `status` | `"sent"`, `"not_sent"` | yes |   |   |
| `why` | string or null | yes |   |   |

## followUp.settings.get

How follow-ups and campaigns send: whether follow-up texts go by themselves, the most texts a week one person gets from follow-ups and campaigns together (also at most one a day), and whether accepted terms count as a yes to offers by text. Read-only.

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
| `sendOnOwn` | boolean | yes |   | Follow-up texts go when due; off, each waits for a person |
| `weekLimit` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | The most texts a week one person gets from follow-ups and campaigns |
| `termsCount` | boolean | yes |   | Accepted terms count as a yes to offers by text |
| `termsLine` | string | yes |   | The line in the business's terms that says so |

## followUp.settings.update

Changes how follow-ups and campaigns send: sendOnOwn (follow-up texts go when due, with nobody pressing Send), weekLimit (1, 2 or 3 texts a week to one person, never more) and termsCount (accepted terms count as a yes to offers by text: get legal advice first; a no or a STOP always beats the terms; it needs termsLine, the line in the terms that says so). Only what you pass changes. Admins only, and only a person can call it.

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
| `sendOnOwn` | boolean |   |   |   |
| `weekLimit` | integer |   | ≥ 1, ≤ 3 |   |
| `termsCount` | boolean |   |   |   |
| `termsLine` | string |   | max length 500 | The line in the terms: kept as the words of every yes that comes from them |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `sendOnOwn` | boolean | yes |   | Follow-up texts go when due; off, each waits for a person |
| `weekLimit` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | The most texts a week one person gets from follow-ups and campaigns |
| `termsCount` | boolean | yes |   | Accepted terms count as a yes to offers by text |
| `termsLine` | string | yes |   | The line in the business's terms that says so |

## followUp.skip

Skips one follow-up that is still to come: it is not sent and is listed under not sent with who skipped it. The rest of the card's stay. People only.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string (starts_with) | yes | max length 64, pattern `^fup_.*` |   |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `stopped` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |

## followUp.start

A pack's code says a card reached a step: the step's follow-ups are lined up for it, and what was still due for the card from another step is stopped. Said twice for the same card and step, nothing more is lined up. Only a shipped pack's own code calls it, for its own keys; it sends nothing itself.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `plan` | string | yes | pattern `^[a-z][a-z0-9]*\.[a-z][a-zA-Z0-9]*:[A-Za-z0-9_-]{1,80}$` | The plan's key: &lt;pack&gt;.&lt;what&gt;:&lt;id&gt;, e.g. pipelines.step:rec_… |
| `group` | string | yes | pattern `^[a-z][a-z0-9]*\.[a-z][a-zA-Z0-9]*:[A-Za-z0-9_:-]{1,120}$` | What the follow-ups are lined up for: &lt;pack&gt;.&lt;what&gt;:&lt;id&gt;:&lt;round&gt; |
| `personId` | string (starts_with) | yes | max length 64, pattern `^per_.*` |   |
| `label` | string or null |   |   | The step's name |
| `about` | string or null |   |   | The pipeline's name |
| `ownerId` | string or null |   |   | Whoever looks after the card |
| `record` | object or null |   |   |   |
| `record.object` | string | yes | max length 81 |   |
| `record.id` | string | yes | max length 100 |   |
| `subject` | object or null |   |   | The person's record the words are about (a service come due): the blanks its pack declares are filled from it when a follow-up is due |
| `subject.object` | string | yes | max length 81 |   |
| `subject.id` | string | yes | max length 100 |   |
| `enquiry` | boolean |   | default `false` | True only when the person made this enquiry themselves (a form they sent, a new person staff added as an enquiry): the step's first text may then go without a yes to offers by text. Never for a person already on file added by hand, a card another pack's event made, or a card that came back |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `started` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `stopped` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |

## followUp.stop

A pack's code says a card ended: what was still lined up for it is stopped and listed as not sent, with the ending's name. With `record` in place of `group`, everything lined up for that record, every round of it: for a card that was deleted. Only a shipped pack's own code calls it, for its own keys.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `group` | string |   | pattern `^[a-z][a-z0-9]*\.[a-z][a-zA-Z0-9]*:[A-Za-z0-9_:-]{1,120}$` | What the follow-ups are lined up for: &lt;pack&gt;.&lt;what&gt;:&lt;id&gt;:&lt;round&gt; |
| `record` | object |   |   | The pack's own record the follow-ups were lined up for |
| `record.object` | string | yes | max length 81 |   |
| `record.id` | string | yes | max length 100 |   |
| `reason` | `"ended"`, `"moved"` |   | default `"ended"` |   |
| `detail` | string or null |   |   | The ending's name |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `stopped` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |

## followUp.stopGroup

Stops every follow-up still to come for one card: none is sent, and each is listed under not sent with who stopped it. The card stays where it is. People only.

|  |  |
| --- | --- |
| Permission | `records:write` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `group` | string | yes | pattern `^[a-z][a-z0-9]*\.[a-z][a-zA-Z0-9]*:[A-Za-z0-9_:-]{1,120}$` | What the follow-ups are lined up for: &lt;pack&gt;.&lt;what&gt;:&lt;id&gt;:&lt;round&gt; |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `stopped` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
