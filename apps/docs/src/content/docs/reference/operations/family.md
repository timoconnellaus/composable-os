---
title: "family.* operations"
description: "The core operations named family.*"
sidebar:
  label: "family"
editUrl: false
---

## family.askToSign

Email a parent or guardian a link to read and sign so a child may join, on the child's behalf: their name and address. It replaces a link still waiting. Only a person on the staff with people:link.

|  |  |
| --- | --- |
| Permission | `people:link` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 | The person (per_…) |
| `name` | string | yes | min length 1, max length 120 | The parent's or guardian's name; never with a web address in it |
| `email` | string | yes | min length 3, max length 320 | Their own address: the link to sign goes to it |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `state` | `"none"`, `"needed"`, `"waiting"`, `"signed"` | yes |   | none: nobody has to; needed: a parent has to; waiting: their link is not used yet |
| `by` | string or null | yes |   | Who is waited for, or who signed |

## family.get

What a person's family needs from staff: requests their parent made (a child to check and link, one to take off, a sign-in address), whether a parent has signed for them and who, and birthdays near that make them too old for a plan. Only for a person on the staff; requests, notes and who signed only with people:link. Read-only.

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
| `personId` | string | yes | min length 1, max length 64 | The person (per_…) |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `requests` | array of object | yes |   |   |
| `requests[].id` | string | yes |   |   |
| `requests[].kind` | `"add"`, `"remove"`, `"sign_in"` | yes |   |   |
| `requests[].state` | `"waiting"`, `"done"`, `"refused"` | yes |   |   |
| `requests[].guardian` | object | yes |   |   |
| `requests[].guardian.id` | string | yes |   |   |
| `requests[].guardian.name` | string | yes |   |   |
| `requests[].child` | object | yes |   |   |
| `requests[].child.id` | string or null | yes |   |   |
| `requests[].child.name` | string | yes |   |   |
| `requests[].age` | integer or null | yes |   | The child's age today, from the birthday given |
| `requests[].email` | string or null | yes |   |   |
| `requests[].note` | string or null | yes |   | What the parent wrote for staff |
| `requests[].createdAt` | string | yes |   |   |
| `requests[].matches` | array of object | yes |   | People on file with this name and birthday, for a waiting add |
| `requests[].matches[].id` | string | yes |   |   |
| `requests[].matches[].name` | string | yes |   |   |
| `signing` | object | yes |   |   |
| `signing.state` | `"none"`, `"needed"`, `"waiting"`, `"signed"` | yes |   | none: nobody has to; needed: a parent has to; waiting: their link is not used yet |
| `signing.by` | string or null | yes |   | Who is waited for, or who signed |
| `signing.relationship` | string or null | yes |   |   |
| `signing.how` | `"guardian"`, `"link"`, `"paper"` or null | yes |   |   |
| `signing.at` | string or null | yes |   | When it was signed or sent |
| `tooOld` | array of object | yes |   |   |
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
| `may` | object | yes |   | What the reader may do here: family links and signing, and changing plans |
| `may.link` | boolean | yes |   |   |
| `may.plans` | boolean | yes |   |   |

## family.recordSignature

Record that a parent or guardian signed on paper so a child may join: their name, what they are to the child and the day they signed. Only a person on the staff with people:link.

|  |  |
| --- | --- |
| Permission | `people:link` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 | The person (per_…) |
| `signerName` | string | yes | min length 1, max length 200 | The name the person typed beside the box: personal data, never shown to an AI |
| `relationship` | string | yes | min length 1, max length 60 | What they are to the child, in their own words: mother, father, legal guardian |
| `signedOn` | string (date) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))$` | The date on the form, YYYY-MM-DD |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `state` | `"none"`, `"needed"`, `"waiting"`, `"signed"` | yes |   | none: nobody has to; needed: a parent has to; waiting: their link is not used yet |
| `by` | string or null | yes |   | Who is waited for, or who signed |

## family.requestAnswer

Answer what a parent asked of their family. For a child who may be on file: link (with the person who has that name and birthday) or add someone new; the parent is emailed. For one to take off, or a sign-in address: accept. Or refuse any of them. Only a person on the staff with people:link.

|  |  |
| --- | --- |
| Permission | `people:link` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The request's id (fmr_…) |
| `do` | `"link"`, `"add"`, `"accept"`, `"refuse"` | yes |   |   |
| `personId` | string |   | min length 1, max length 64 | For link: who to link |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `state` | `"done"`, `"refused"` | yes |   |   |

## family.sweep

The host's own step for families: tells whoever pays about a birthday that makes someone too old for a plan, follows what was agreed, and ends a parent's access on an 18th birthday. Bounded; nothing when nothing is due. The host's own cron only.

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
| `told` | number | yes |   |   |
| `ended` | number | yes |   |   |

## family.tooOldAnswer

Choose for a family what happens to a plan on a birthday that makes its holder too old for it: move to another plan, end, or keep it as it is. Only a person on the staff with subscriptions:manage.

|  |  |
| --- | --- |
| Permission | `subscriptions:manage` |
| Risk | `write` |
| Audiences | `staff` |
| Actors | `human` |
| Also | not offered to MCP clients (`mcp.expose: false`) |

### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 | The birthday's id (ags_…) |
| `what` | `"move"`, `"end"`, `"keep"` | yes |   | move: to planId; end; keep: the plan carries on |
| `planId` | string |   | min length 1, max length 64 | For move: one of the plans offered |
| `priceId` | string |   | min length 1, max length 64 | For move: its price, when it has several |

### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `what` | `"move"`, `"end"`, `"keep"` | yes |   |   |

## family.tooOldOptions

The plans and prices someone may move to on a birthday that makes them too old for theirs. Only for a person on the staff with subscriptions:manage. Read-only.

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
