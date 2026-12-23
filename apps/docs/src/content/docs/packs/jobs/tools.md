---
title: "Jobs: operations and tools"
sidebar:
  label: "Operations and tools"
  order: 2
editUrl: false
---

Each tool is called as `x.jobs.<tool>`. Its description is the one a model reads. Input and output are the tool's schemas.

## Tools

### enquire

Takes an enquiry: a new job at the first stage of its pipeline (Trades unless another is named), for a customer (a Person id, or a new customer's name with a mobile or an email) and at a site (an existing site's id, or a new site's address, made for the same customer). A new customer who may already be on file is refused (conflict, rule `possible_duplicates` or `person_exists`, naming who): send it again with that person's id as customerId, or with confirmNew for someone new. A plain project names no site and the Projects pipeline. When another business ordered the work, name it (organisationId) and give its order: its own number and its spending limit. Pass requestId to make it safe to send again. Opens the new job.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:manage` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `title` | string | yes | min length 1, max length 200 |   |
| `customerId` | string |   | min length 1, max length 64 | The Person the work is for |
| `customer` | object |   |   | A new customer, when customerId is not given |
| `customer.firstName` | string | yes | min length 1, max length 100 |   |
| `customer.lastName` | string |   | max length 100 |   |
| `customer.mobile` | string |   | max length 40 |   |
| `customer.email` | string |   | max length 200 |   |
| `confirmNew` | boolean |   |   | The new customer is someone new, whoever else has that name or number |
| `organisationId` | string |   | min length 1, max length 64 |   |
| `siteId` | string |   | min length 1, max length 64 |   |
| `site` | object |   |   | A new site, when siteId is not given |
| `site.name` | string |   | min length 1, max length 200 | How the office knows it; the street address by default |
| `site.line1` | string | yes | min length 1, max length 200 |   |
| `site.line2` | string |   | max length 200 |   |
| `site.suburb` | string |   | max length 100 |   |
| `site.region` | string |   | max length 100 |   |
| `site.postcode` | string |   | max length 20 |   |
| `site.country` | string |   | max length 100 |   |
| `site.hazards` | string |   | max length 2000 |   |
| `site.gettingIn` | string |   | max length 2000 | How the crew finds the place and gets in; no access codes |
| `pipelineId` | string |   | min length 1, max length 64 |   |
| `billing` | `"fixed"`, `"time_and_materials"` |   |   |   |
| `workTypeId` | string |   | min length 1, max length 64 | The type of work (a visit type): it gives the way the job is priced |
| `pricing` | `"callout"`, `"fixed"`, `"quote"` |   |   | The way this job is priced, where it is not the type of work's own |
| `outOfHours` | boolean |   |   | The work is done out of hours |
| `urgent` | boolean |   |   | First in its group in every list of jobs |
| `description` | string |   | max length 5000 |   |
| `order` | object |   |   | The ordering business's work order; needs organisationId |
| `order.number` | string |   | max length 100 |   |
| `order.spendingLimit` | number |   | ≥ 0, ≤ 10000000 | In the base currency, before tax |
| `order.received` | `"typed"`, `"phone"`, `"email"` |   |   |   |
| `requestId` | string |   | min length 8, max length 64 | A key the caller makes once per action and sends again on a retry (a phone with poor signal): the same request finds what the first made instead of making it twice |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes |   |   |
| `orderId` | string or null | yes |   |   |
| `siteId` | string or null | yes |   |   |
| `stageId` | string or null | yes |   |   |
| `existing` | boolean | yes |   | True when this request had already made the job |
| `open` | object | yes |   |   |
| `open.object` | `"jobs.job"` | yes |   |   |
| `open.id` | string | yes |   |   |

### importJob

Brings in one open job from another system, named by the key that system gives it (stage 132). A new key makes the job at the first stage of the Trades pipeline, as enquire does, for a customer or an ordering business already on file, with its site, type of work, way to price and the ordering business's order number. A key seen before changes the job only while it is still as the import left it: a job with a visit, or one that has moved on a stage, is the office's and is left (`left`); a job someone edited is a `conflict` with the fields, and nothing is written. dryRun says what would happen and writes nothing. It sends nothing to anyone.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:manage` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `key` | string | yes | pattern `^[A-Za-z0-9._:-]{1,200}$` | The job's key in the other system |
| `title` | string | yes | min length 1, max length 200 |   |
| `customerId` | string |   | min length 1, max length 64 | The Person the work is for |
| `organisationId` | string |   | min length 1, max length 64 | The business that ordered it |
| `siteId` | string |   | min length 1, max length 64 |   |
| `workTypeId` | string |   | min length 1, max length 64 | The type of work (a visit type) |
| `pricing` | `"callout"`, `"fixed"`, `"quote"` |   |   |   |
| `urgent` | boolean |   |   |   |
| `description` | string |   | max length 5000 |   |
| `orderNumber` | string |   | max length 100 | The ordering business's work order number; needs organisationId |
| `dryRun` | boolean |   |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string or null | yes |   |   |
| `outcome` | `"created"`, `"updated"`, `"unchanged"`, `"left"`, `"conflict"` | yes |   |   |
| `fields` | array of string | yes |   | What changed, or what someone edited |
| `reason` | `"has_visit"`, `"moved_on"`, `"edited"`, `"not_imported"` or null | yes |   |   |

### importVisit

Brings in one visit another system had already booked for a later time, named by the key that system gives it (stage 132): booked as bookVisit books, with the people named or a crew, and refused the same way (someone in two places, a crew with nobody working that day). A key seen before is never booked twice and never changed: `unchanged` when the visit is still at that time, `left` when it has since been moved, cancelled or done here, or the other system's time is now another. The day and the time are the business's own (its time zone). dryRun says what would happen, with who of the crew does not work that day, and writes nothing. It sends nothing to anyone. An assistant's booking waits for a person.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:schedule` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `key` | string | yes | pattern `^[A-Za-z0-9._:-]{1,200}$` | The visit's key in the other system |
| `jobId` | string | yes | min length 1, max length 64 |   |
| `visitTypeId` | string | yes | min length 1, max length 64 |   |
| `date` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` | The day, in the business's time zone |
| `start` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | The start on the business's clock: 07:30 |
| `minutes` | integer |   | ≥ 15, ≤ 1440 | How long; the usual length of its type of work when left out |
| `arrivalWindow` | string |   | max length 100 |   |
| `crewNotes` | string |   | max length 2000 |   |
| `crew` | array of object |   | at most 10, default `[]` |   |
| `crew[].staffId` | string | yes | min length 1, max length 64 |   |
| `crew[].lead` | boolean |   |   |   |
| `crewTeamId` | string |   | min length 1, max length 64 | A crew: the people usually on it go on the visit |
| `dryRun` | boolean |   |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string or null | yes |   |   |
| `outcome` | `"created"`, `"unchanged"`, `"left"` | yes |   |   |
| `starts` | string | yes |   | The instant the day and time are |
| `notWorking` | array of string | yes |   | The crew's people who do not work that day |

### jobPhotos

A job's photos for the office, newest first: each one's picture (a record file's id; the host serves it at /api/files/&lt;id&gt; to whoever may read the photo), when it was taken and by whom, and the times of the visit it was taken on. Not those taken off a visit. The newest 100. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `jobs:manage` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes |   |   |
| `title` | string or null | yes |   | The job's title |
| `zone` | string | yes |   | The business's time zone, for a visit that names none |
| `photos` | array of object | yes |   |   |
| `photos[].id` | string | yes |   |   |
| `photos[].picture` | string or null | yes |   | The record file's id; null when it is gone |
| `photos[].takenAt` | string or null | yes |   |   |
| `photos[].sent` | boolean | yes |   | takenAt is when it was sent: the picture did not say when it was taken |
| `photos[].takenByName` | string or null | yes |   |   |
| `photos[].visit` | object or null | yes |   |   |
| `photos[].visit.id` | string | yes |   |   |
| `photos[].visit.starts` | string or null | yes |   |   |
| `photos[].visit.ends` | string or null | yes |   |   |
| `photos[].visit.zone` | string or null | yes |   |   |
| `more` | boolean | yes |   | More photos than the newest 100 shown |

### jobSummary

One job for the office: its stage, customer, site, billing basis, the facts the host keeps (accepted, signed off, invoiced), its visits with their crew (where it has more than are listed, the one its crew is on, those still to come and as many before them as fit; always in date order), its variations and how many lines it has of each kind and state. No prices: what is owed is unbilled's, for those who see prices. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `jobs:manage` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `title` | string or null | yes |   |   |
| `stage` | string or null | yes |   |   |
| `status` | string or null | yes |   |   |
| `pipeline` | string or null | yes |   |   |
| `customer` | string or null | yes |   |   |
| `organisation` | string or null | yes |   |   |
| `owner` | string or null | yes |   |   |
| `billing` | string or null | yes |   |   |
| `pricing` | `"callout"`, `"fixed"`, `"quote"` or null | yes |   | The way it is priced, where one is set |
| `workType` | string or null | yes |   | Its type of work (a visit type's id) |
| `outOfHours` | boolean | yes |   |   |
| `urgent` | boolean | yes |   |   |
| `site` | object or null | yes |   |   |
| `site.id` | string | yes |   |   |
| `site.name` | string or null | yes |   |   |
| `site.address` | string or null | yes |   |   |
| `site.hazards` | string or null | yes |   |   |
| `acceptedAt` | string or null | yes |   |   |
| `acceptedBy` | string or null | yes |   |   |
| `signedOffAt` | string or null | yes |   |   |
| `invoicedAt` | string or null | yes |   |   |
| `visits` | array of object | yes |   |   |
| `visits[].id` | string | yes |   |   |
| `visits[].title` | string or null | yes |   |   |
| `visits[].visitType` | string or null | yes |   |   |
| `visits[].starts` | string or null | yes |   |   |
| `visits[].ends` | string or null | yes |   |   |
| `visits[].zone` | string or null | yes |   |   |
| `visits[].arrivalWindow` | string or null | yes |   |   |
| `visits[].state` | `"booked"`, `"on_the_way"`, `"on_site"`, `"done"`, `"missed"`, `"cancelled"` or null | yes |   |   |
| `visits[].crew` | array of object | yes |   |   |
| `visits[].crew[].id` | string | yes |   |   |
| `visits[].crew[].staff` | string or null | yes |   |   |
| `visits[].crew[].lead` | boolean | yes |   |   |
| `visits[].crew[].state` | string or null | yes |   |   |
| `moreVisits` | boolean | yes |   |   |
| `variations` | array of object | yes |   |   |
| `variations[].id` | string | yes |   |   |
| `variations[].title` | string or null | yes |   |   |
| `variations[].state` | string or null | yes |   |   |
| `moreVariations` | boolean | yes |   |   |
| `lines` | array of object | yes |   | How many lines of each kind and state, at most the first 200 lines counted |
| `lines[].kind` | string | yes |   |   |
| `lines[].state` | string | yes |   |   |
| `lines[].count` | number | yes |   |   |

### recordAcceptance

Records that the customer accepted the work another way than on their quote's page, such as a phone call or a signed paper estimate: sets the job's Accepted fact as the office's (never the customer's), approves exactly the estimate lines named (what the customer accepted), and moves the job to a stage when one is named. Also approves, on a job accepted already, a line its quote's acceptance left as a draft (one with a discount). A person's own act; the assistant cannot do it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:manage` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `how` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes | min length 1, max length 64 |   |
| `how` | string | yes | min length 1, max length 500 | How the customer accepted: a signed paper estimate, a phone call |
| `estimateLines` | array of string | yes | at most 200 | The estimate lines the customer accepted; other drafts stay drafts |
| `stageId` | string |   | min length 1, max length 64 | A stage to move the job to in the same write (Accepted) |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes |   |   |
| `acceptedAt` | string or null | yes |   |   |
| `stage` | string or null | yes |   |   |
| `approvedLines` | array of string | yes |   |   |

### bookVisit

Books a visit to a job's site at a time, with its crew (each person a crew place, a shift on the roster). Name the people, or a crew (crewTeamId) for the people usually on it, or both. Of a crew, only those who work that day go (by their usual hours): `notWorking` names anyone left off, and a crew with nobody working that day is refused (`crew_not_working`) unless someone is named, and so is a crew with nobody on it (`crew_empty`). The end defaults to the visit type's usual length. Answers each crew member's warnings (away, not qualified for the visit type); if anyone would be in two places at once, nothing is booked and the refusal names them. An assistant's booking waits for a person. Pass requestId to make it safe to send again.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:schedule` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes | min length 1, max length 64 |   |
| `visitTypeId` | string | yes | min length 1, max length 64 |   |
| `starts` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` |   |
| `ends` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` |   |
| `zone` | string |   | max length 64 | An IANA time zone; the deployment's if left out |
| `arrivalWindow` | string |   | max length 100 |   |
| `crewNotes` | string |   | max length 2000 |   |
| `crew` | array of object |   | at most 10, default `[]` |   |
| `crew[].staffId` | string | yes | min length 1, max length 64 |   |
| `crew[].lead` | boolean |   |   |   |
| `crewTeamId` | string |   | min length 1, max length 64 | A crew: the people usually on it go on the visit |
| `requestId` | string |   | min length 8, max length 64 | A key the caller makes once per action and sends again on a retry (a phone with poor signal): the same request finds what the first made instead of making it twice |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string | yes |   |   |
| `existing` | boolean | yes |   |   |
| `crew` | array of object | yes |   |   |
| `crew[].id` | string | yes |   |   |
| `crew[].staff` | string | yes |   |   |
| `crew[].warnings` | array of object | yes |   |   |
| `crew[].warnings[].code` | string | yes |   |   |
| `crew[].warnings[].account` | string or null | yes |   |   |
| `crew[].warnings[].message` | string | yes |   |   |
| `notWorking` | array of string | yes |   | The crew's people who do not work that day |
| `open` | object | yes |   |   |
| `open.object` | `"jobs.visit"` | yes |   |   |
| `open.id` | string | yes |   |   |

### bookDays

Books a job for whole days (a painter on one site for a week): one visit for each day given, each with the same crew, drawn on the schedule as one bar. Give each day's start and end (the working day). Name the people, or a crew (crewTeamId), or both. Of a crew, only those who work a day go on it (by their usual hours): each visit's `notWorking` names anyone left off, and a day nobody on the crew works refuses the booking (`crew_not_working`) unless someone is named. If anyone would be in two places at once on any of the days, nothing is booked and the refusal names them. A day can be moved or cancelled alone afterwards. An assistant's booking waits for a person. Pass requestId to make it safe to send again.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:schedule` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes | min length 1, max length 64 |   |
| `visitTypeId` | string | yes | min length 1, max length 64 |   |
| `days` | array of object | yes | at least 1, at most 31 | Each working day's start and end, in date order |
| `days[].starts` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` |   |
| `days[].ends` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` |   |
| `zone` | string |   | max length 64 | An IANA time zone; the deployment's if left out |
| `crewNotes` | string |   | max length 2000 |   |
| `crew` | array of object |   | at most 10, default `[]` |   |
| `crew[].staffId` | string | yes | min length 1, max length 64 |   |
| `crew[].lead` | boolean |   |   |   |
| `crewTeamId` | string |   | min length 1, max length 64 | A crew: the people usually on it go on each day |
| `requestId` | string | yes | min length 8, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `span` | string | yes |   |   |
| `existing` | boolean | yes |   |   |
| `visits` | array of object | yes |   |   |
| `visits[].visitId` | string | yes |   |   |
| `visits[].starts` | string | yes |   |   |
| `visits[].crew` | array of object | yes |   |   |
| `visits[].crew[].id` | string | yes |   |   |
| `visits[].crew[].staff` | string | yes |   |   |
| `visits[].crew[].warnings` | array of object | yes |   |   |
| `visits[].crew[].warnings[].code` | string | yes |   |   |
| `visits[].crew[].warnings[].account` | string or null | yes |   |   |
| `visits[].crew[].warnings[].message` | string | yes |   |   |
| `visits[].notWorking` | array of string | yes |   | The crew's people who do not work that day |
| `visits[].existing` | boolean | yes |   | True when this day's visit was already there |

### crewDays

Who of each crew does not work each day asked about, by their usual hours, before anything is booked: the people `bookVisit` and `bookDays` would leave off a visit that starts then. Someone with no hours set works every day. Reads only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `jobs:schedule` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `crewTeamIds` | array of string | yes | at least 1, at most 200 |   |
| `starts` | array of string (date-time) | yes | at least 1, at most 31 | When each day's visit would start |
| `zone` | string |   | max length 64 | An IANA time zone; the deployment's if left out |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `crews` | array of object | yes |   |   |
| `crews[].crewTeamId` | string | yes |   |   |
| `crews[].days` | array of object | yes |   |   |
| `crews[].days[].starts` | string | yes |   |   |
| `crews[].days[].notWorking` | array of string | yes |   | Staff accounts not working that day |
| `crews[].days[].nobody` | boolean | yes |   | Nobody on the crew works that day |

### moveMyVisit

A tradie moves a visit they are on to another time, from the phone. Only a visit still booked (not started, done, missed or cancelled), and only to a time moveTimes would offer for that day: still to come, on the quarter hour, within the working day, everyone on the visit free, inside their usual hours, nobody away, and the travel gap clear (move_not_offered otherwise; move_not_checked when the host will not answer). There is no moving anyway: that is the office's (moveVisit). The whole crew moves with it, the visit keeps its length, and it keeps who moved it and from when, for the office. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:crew` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string | yes | min length 1, max length 64 |   |
| `starts` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string | yes |   |   |
| `starts` | string or null | yes |   |   |
| `ends` | string or null | yes |   |   |

### moveTimes

The times a visit can move to on a day (the business's own date), for its whole crew: everyone free, inside their usual hours, nobody away, and the travel gap (a Jobs setting, 30 minutes to start) clear either side of a visit at another site. Answers the crew, what else they have on that day, the times that work, and, when none does, the next day within 14 that has one. When nobody on the visit has usual hours, times from 7 am to 7 pm are offered. A person who rosters is also told who is not working all day and why; nobody else learns that someone is away. With `check` (a start the caller chose itself) it also answers what that time goes against: who would be in two places at once (a move there is refused), whose other visit at another site is inside the travel gap, and who is not working then. A visit booked for a whole day keeps its hours: the one time offered is those hours on the day asked, `checked` always judges it, and only someone away counts as not working (the day's hours are the job's, not a person's). For someone on the visit or someone who rosters. Reads only: moveVisit still checks on saving.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `jobs:crew`, `jobs:schedule` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string | yes | min length 1, max length 64 |   |
| `date` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `stepMinutes` | `15` or `30` or `60` |   | default `30` |   |
| `check` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` | A start of the caller's own choosing, to be judged |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string | yes |   |   |
| `date` | string | yes |   |   |
| `zone` | string | yes |   |   |
| `minutes` | number | yes |   | The visit's length |
| `travelGapMinutes` | number | yes |   |   |
| `crew` | array of object | yes |   |   |
| `crew[].staffId` | string | yes |   |   |
| `crew[].name` | string | yes |   |   |
| `title` | string or null | yes |   | The job's title |
| `wholeDay` | boolean | yes |   | The visit is booked for a whole day: it moves by its day and keeps its hours, so `times` holds at most that one and `checked` judges it |
| `client` | object or null | yes |   | Who is rung about the move: the job's tenant, else its customer; name and phone only |
| `client.as` | `"tenant"`, `"customer"` | yes |   |   |
| `client.label` | string | yes |   |   |
| `client.name` | string or null | yes |   |   |
| `client.phone` | string or null | yes |   |   |
| `others` | array of object | yes |   |   |
| `others[].starts` | string | yes |   |   |
| `others[].ends` | string | yes |   |   |
| `others[].staff` | array of string | yes |   |   |
| `others[].visitId` | string or null | yes |   |   |
| `others[].address` | string or null | yes |   | The site, where the caller may read it |
| `others[].suburb` | string or null | yes |   |   |
| `others[].sameSite` | boolean | yes |   |   |
| `times` | array of object | yes |   |   |
| `times[].starts` | string | yes |   |   |
| `times[].ends` | string | yes |   |   |
| `checked` | object |   |   | What `check` goes against; absent when it was not asked or is not a time |
| `checked.starts` | string | yes |   |   |
| `checked.ends` | string | yes |   |   |
| `checked.clash` | array of object | yes |   | Someone would be in two places: refused |
| `checked.clash[].starts` | string | yes |   |   |
| `checked.clash[].ends` | string | yes |   |   |
| `checked.clash[].staff` | array of string | yes |   |   |
| `checked.clash[].visitId` | string or null | yes |   |   |
| `checked.clash[].address` | string or null | yes |   | The site, where the caller may read it |
| `checked.clash[].suburb` | string or null | yes |   |   |
| `checked.clash[].sameSite` | boolean | yes |   |   |
| `checked.near` | array of object | yes |   | Another site's visit inside the travel gap |
| `checked.near[].starts` | string | yes |   |   |
| `checked.near[].ends` | string | yes |   |   |
| `checked.near[].staff` | array of string | yes |   |   |
| `checked.near[].visitId` | string or null | yes |   |   |
| `checked.near[].address` | string or null | yes |   | The site, where the caller may read it |
| `checked.near[].suburb` | string or null | yes |   |   |
| `checked.near[].sameSite` | boolean | yes |   |   |
| `checked.working` | boolean | yes |   | Everyone on the visit is working then |
| `checked.notWorking` | array of object |   |   | Who is not working then: only to a person who rosters |
| `checked.notWorking[].staffId` | string | yes |   |   |
| `checked.notWorking[].reason` | `"outside_hours"`, `"away"` | yes |   |   |
| `notWorking` | array of object |   |   | Who is not working at any time that day: only to a person who rosters |
| `notWorking[].staffId` | string | yes |   |   |
| `notWorking[].reason` | `"outside_hours"`, `"away"` | yes |   |   |
| `next` | string or null | yes |   | The next date with a time that works, when this has none |

### moveVisit

Moves a visit to another time. Its whole crew moves with it in the same write; if anyone would then be in two places at once, nothing moves and the refusal names them. Answers each crew member's warnings, with who would be outside their usual hours, and whose other visit at another site is inside the travel gap (outside_hours, travel_gap, not_working). With onlyIfClear, any of those, or someone away, refuses the move instead (move_not_clear), naming each: the caller shows them and asks again without it to move anyway. Where the caller is not told (someone who neither rosters nor is on the visit) onlyIfClear refuses as move_not_checked, and without it the move goes ahead unchecked. The end keeps the visit's length unless given. The arrival window the customer was told is cleared by a move unless one is given with it. A reason, when given, is kept on the visit with who moved it. An assistant's move waits for a person.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:schedule` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string | yes | min length 1, max length 64 |   |
| `starts` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` |   |
| `ends` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` |   |
| `zone` | string |   | max length 64 |   |
| `arrivalWindow` | string |   | max length 100 |   |
| `onlyIfClear` | boolean |   |   | Move only when the time works for the whole crew; otherwise refuse and say why |
| `reason` | string |   | max length 200 | Why it is moved, in a few words |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string | yes |   |   |
| `starts` | string or null | yes |   |   |
| `ends` | string or null | yes |   |   |
| `warnings` | array of object | yes |   |   |
| `warnings[].code` | string | yes |   |   |
| `warnings[].account` | string or null | yes |   |   |
| `warnings[].message` | string | yes |   |   |

### cancelVisit

Cancels a visit that has not happened: its crew places are cancelled with it, off the roster. An assistant's cancel waits for a person.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:schedule` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string | yes |   |   |
| `state` | string | yes |   |   |
| `changed` | boolean | yes |   | False when it was already in that state |

### assignCrew

Puts a staff member on a visit (a crew place: a shift at the visit's time). Answers their warnings (away, not qualified for the visit type), which never stop it; being on another shift at that time does, and the refusal names it. With Rostering installed only someone who rosters may do it. An assistant's call waits for a person.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:schedule` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string | yes | min length 1, max length 64 |   |
| `staffId` | string | yes | min length 1, max length 64 |   |
| `lead` | boolean |   |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `staff` | string | yes |   |   |
| `warnings` | array of object | yes |   |   |
| `warnings[].code` | string | yes |   |   |
| `warnings[].account` | string or null | yes |   |   |
| `warnings[].message` | string | yes |   |   |

### assignCrewTeam

Puts a crew on a visit: its people who work that day by their usual hours, its lead leading (as `bookVisit` with a crew does). `notWorking` names anyone left off; a crew nobody works that day, or with nobody on it, is refused. All of them or none: if anyone would be in two places at once, nobody is put on and the refusal names them. An assistant's call waits for a person.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:schedule` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string | yes | min length 1, max length 64 |   |
| `crewTeamId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `crew` | array of object | yes |   |   |
| `crew[].id` | string | yes |   |   |
| `crew[].staff` | string | yes |   |   |
| `crew[].warnings` | array of object | yes |   |   |
| `crew[].warnings[].code` | string | yes |   |   |
| `crew[].warnings[].account` | string or null | yes |   |   |
| `crew[].warnings[].message` | string | yes |   |   |
| `notWorking` | array of string | yes |   | The crew's people who do not work that day |

### removeCrew

Takes a staff member off a visit: their crew place is cancelled, off the roster. An assistant's call waits for a person.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:schedule` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `placeId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `placeId` | string | yes |   |   |
| `state` | string | yes |   |   |

### myVisits

The caller's own visits from today for the next days (7 by default, at most 14), soonest first: each visit's time, arrival window, state, notes for the crew, the job, the site's address (and its street address for directions, without a unit, or none for a lot), how to get in and its hazards, and the client's name and phone (the tenant, else the customer). No prices. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `jobs:crew`, `jobs:manage` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `days` | integer |   | ≥ 1, ≤ 14, default `7` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visits` | array of object | yes |   |   |
| `visits[].id` | string | yes |   |   |
| `visits[].title` | string or null | yes |   |   |
| `visits[].visitType` | string or null | yes |   |   |
| `visits[].starts` | string or null | yes |   |   |
| `visits[].ends` | string or null | yes |   |   |
| `visits[].zone` | string or null | yes |   |   |
| `visits[].arrivalWindow` | string or null | yes |   |   |
| `visits[].state` | `"booked"`, `"on_the_way"`, `"on_site"`, `"done"`, `"missed"`, `"cancelled"` or null | yes |   |   |
| `visits[].placeId` | string | yes |   |   |
| `visits[].lead` | boolean | yes |   |   |
| `visits[].crewNotes` | string or null | yes |   |   |
| `visits[].job` | object or null | yes |   |   |
| `visits[].job.id` | string | yes |   |   |
| `visits[].job.title` | string or null | yes |   |   |
| `visits[].job.urgent` | boolean | yes |   |   |
| `visits[].job.workDone` | string or null | yes |   | What has been written as done on the job so far |
| `visits[].client` | object or null | yes |   | Who lets the crew in: the job's tenant, else its customer; name and phone only |
| `visits[].client.as` | `"tenant"`, `"customer"` | yes |   |   |
| `visits[].client.label` | string | yes |   |   |
| `visits[].client.name` | string or null | yes |   |   |
| `visits[].client.phone` | string or null | yes |   |   |
| `visits[].site` | object or null | yes |   |   |
| `visits[].site.id` | string | yes |   |   |
| `visits[].site.name` | string or null | yes |   |   |
| `visits[].site.address` | string or null | yes |   |   |
| `visits[].site.street` | string or null | yes |   | The street address for directions, without the unit; null when there is none |
| `visits[].site.gettingIn` | string or null | yes |   | How to find the place and get in |
| `visits[].site.hazards` | string or null | yes |   |   |
| `truncated` | boolean | yes |   |   |

### myJob

A job as the crew sees it: its title and description, the site's address and hazards, its visits, the materials recorded on it (not those taken back), its variations and when each photo on it was taken and by whom. Quantities, never prices. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `jobs:crew`, `jobs:manage` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `title` | string or null | yes |   |   |
| `description` | string or null | yes |   |   |
| `site` | object or null | yes |   |   |
| `site.id` | string | yes |   |   |
| `site.name` | string or null | yes |   |   |
| `site.address` | string or null | yes |   |   |
| `site.street` | string or null | yes |   | The street address for directions, without the unit; null when there is none |
| `site.gettingIn` | string or null | yes |   | How to find the place and get in |
| `site.hazards` | string or null | yes |   |   |
| `visits` | array of object | yes |   |   |
| `visits[].id` | string | yes |   |   |
| `visits[].title` | string or null | yes |   |   |
| `visits[].visitType` | string or null | yes |   |   |
| `visits[].starts` | string or null | yes |   |   |
| `visits[].ends` | string or null | yes |   |   |
| `visits[].zone` | string or null | yes |   |   |
| `visits[].arrivalWindow` | string or null | yes |   |   |
| `visits[].state` | `"booked"`, `"on_the_way"`, `"on_site"`, `"done"`, `"missed"`, `"cancelled"` or null | yes |   |   |
| `materials` | array of object | yes |   |   |
| `materials[].id` | string | yes |   |   |
| `materials[].description` | string or null | yes |   |   |
| `materials[].quantity` | number or null | yes |   |   |
| `materials[].unit` | string or null | yes |   |   |
| `materials[].state` | `"draft"`, `"approved"`, `"billed"`, `"void"` or null | yes |   |   |
| `materials[].recordedByName` | string or null | yes |   |   |
| `materials[].itemCode` | string or null | yes |   |   |
| `materials[].mine` | boolean | yes |   | The caller recorded it |
| `variations` | array of object | yes |   |   |
| `variations[].id` | string | yes |   |   |
| `variations[].title` | string or null | yes |   |   |
| `variations[].state` | `"proposed"`, `"approved"`, `"declined"`, `"withdrawn"` or null | yes |   |   |
| `photos` | array of object | yes |   | The newest 50 photos on the job: when and by whom, never the picture |
| `photos[].id` | string | yes |   |   |
| `photos[].visitId` | string or null | yes |   |   |
| `photos[].takenAt` | string or null | yes |   |   |
| `photos[].sent` | boolean | yes |   | takenAt is when it was sent: the picture did not say when it was taken |
| `photos[].takenByName` | string or null | yes |   |   |
| `photos[].mine` | boolean | yes |   | The caller took it |
| `morePhotos` | boolean | yes |   | More photos than the newest 50 shown |
| `moreMaterials` | boolean | yes |   | More materials than the newest 50 shown |
| `truncated` | boolean | yes |   | More visits, materials or variations than shown (50 each) |

### markOnTheWay

Marks a booked visit on the way. A person's own act, by someone on the visit or the office; the assistant cannot do it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:crew`, `jobs:manage` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string | yes |   |   |
| `state` | string | yes |   |   |
| `changed` | boolean | yes |   | False when it was already in that state |

### markOnSite

Marks a visit on site: the crew has arrived. A person's own act, by someone on the visit or the office; the assistant cannot do it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:crew`, `jobs:manage` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string | yes |   |   |
| `state` | string | yes |   |   |
| `changed` | boolean | yes |   | False when it was already in that state |

### markDone

Marks a visit done: the work of the day is finished. A person's own act, by someone on the visit or the office; the assistant cannot do it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:crew`, `jobs:manage` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string | yes |   |   |
| `state` | string | yes |   |   |
| `changed` | boolean | yes |   | False when it was already in that state |

### markMissed

Marks a visit missed: nobody could get in, or the crew could not come. A person's own act, by someone on the visit or the office; the assistant cannot do it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:crew`, `jobs:manage` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string | yes |   |   |
| `state` | string | yes |   |   |
| `changed` | boolean | yes |   | False when it was already in that state |

### addMaterial

Records a material used on a job: what, how many and in what unit (and a catalogue item's code if it has one), as a draft line the office prices. By someone with a place on the job, or the office. No price is asked or shown. Pass requestId to make it safe to send again.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:crew`, `jobs:manage` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes | min length 1, max length 64 |   |
| `description` | string | yes | min length 1, max length 200 |   |
| `quantity` | number | yes | ≥ 0, ≤ 1000000 |   |
| `unit` | string |   | max length 60 |   |
| `itemCode` | string |   | max length 100 |   |
| `requestId` | string |   | min length 8, max length 64 | A key the caller makes once per action and sends again on a retry (a phone with poor signal): the same request finds what the first made instead of making it twice |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `lineId` | string | yes |   |   |
| `existing` | boolean | yes |   |   |

### removeMaterial

Takes back a material you recorded on a job by mistake, while it is still a draft the office has not approved: the line is voided. Refused for a line someone else recorded (the office voids those with voidLine) and for one approved or on an invoice. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:crew`, `jobs:manage` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `lineId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `lineId` | string | yes |   |   |

### addPhoto

Adds a photo to a visit: a picture you have just uploaded (its file id), kept on the visit's job. By someone with a place on the visit, or the office. Pass requestId to make it safe to send again. A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:crew`, `jobs:manage` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string | yes | min length 1, max length 64 |   |
| `fileId` | string | yes | min length 5, max length 64 | The upload's id, from the upload route |
| `takenAt` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` | When the picture was taken, if the phone knows; within the last 30 days. Without it, or with a time outside that, the photo keeps the time it was sent and says so |
| `requestId` | string |   | min length 8, max length 64 | A key the caller makes once per action and sends again on a retry (a phone with poor signal): the same request finds what the first made instead of making it twice |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `photoId` | string | yes |   |   |
| `existing` | boolean | yes |   |   |

### removePhoto

Takes a photo you added off a visit: its picture is deleted and the photo no longer shows on the job. Refused for a photo someone else took (the office removes those). A person's own act.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:crew`, `jobs:manage` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `photoId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `photoId` | string | yes |   |   |

### addLine

Adds a priced draft line to a job: an estimate line (what is quoted) or a material line. Prices are in the base currency, before tax. Approving an estimate is the customer's acceptance; a material line is approved with approveLine. Pass requestId to make it safe to send again.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:prices` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes | min length 1, max length 64 |   |
| `kind` | `"estimate"`, `"material"` | yes |   |   |
| `description` | string | yes | min length 1, max length 200 |   |
| `quantity` | number | yes | ≥ 0, ≤ 1000000 |   |
| `unit` | string |   | max length 20 |   |
| `unitPrice` | number |   | ≥ 0, ≤ 10000000 |   |
| `cost` | number |   | ≥ 0, ≤ 10000000 |   |
| `taxCode` | string |   | max length 40 |   |
| `itemCode` | string |   | max length 100 |   |
| `requestId` | string |   | min length 8, max length 64 | A key the caller makes once per action and sends again on a retry (a phone with poor signal): the same request finds what the first made instead of making it twice |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `lineId` | string | yes |   |   |
| `existing` | boolean | yes |   |   |

### editLine

Changes a draft line (its description, quantity, unit, price, cost, tax code or item; how the office prices a material the crew recorded): the draft is voided as replaced and a corrected draft made in its place, which this answers. A line's words and numbers never change once written, so an approved, billed or void line is never changed (the host refuses the void of anything but a draft). Safe to send again.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:prices` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `lineId` | string | yes | min length 1, max length 64 |   |
| `description` | string |   | min length 1, max length 200 |   |
| `quantity` | number |   | ≥ 0, ≤ 1000000 |   |
| `unit` | string or null |   |   |   |
| `unitPrice` | number or null |   |   |   |
| `cost` | number or null |   |   |   |
| `taxCode` | string or null |   |   |   |
| `itemCode` | string or null |   |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `job` | string or null | yes |   |   |
| `kind` | `"estimate"`, `"variation"`, `"material"`, `"labour"` or null | yes |   |   |
| `description` | string or null | yes |   |   |
| `quantity` | number or null | yes |   |   |
| `unit` | string or null | yes |   |   |
| `unitPrice` | number or null | yes |   |   |
| `cost` | number or null | yes |   |   |
| `taxCode` | string or null | yes |   |   |
| `state` | `"draft"`, `"approved"`, `"billed"`, `"void"` or null | yes |   |   |

### approveLine

Approves a draft material or labour line: it then counts as owed on a time and materials job (and as cost on a fixed-price one) and cannot be changed. An estimate line is approved by the customer's acceptance and a variation's lines with the variation, not here. An assistant's call waits for a person.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:prices` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `lineId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `job` | string or null | yes |   |   |
| `kind` | `"estimate"`, `"variation"`, `"material"`, `"labour"` or null | yes |   |   |
| `description` | string or null | yes |   |   |
| `quantity` | number or null | yes |   |   |
| `unit` | string or null | yes |   |   |
| `unitPrice` | number or null | yes |   |   |
| `cost` | number or null | yes |   |   |
| `taxCode` | string or null | yes |   |   |
| `state` | `"draft"`, `"approved"`, `"billed"`, `"void"` or null | yes |   |   |

### voidLine

Voids a draft or approved line: it no longer counts. A line on an invoice is refused (on_invoice, naming it) until it is taken off the draft; a billed line is given back only when its invoice is voided. An assistant's call waits for a person.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:prices` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `lineId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `job` | string or null | yes |   |   |
| `kind` | `"estimate"`, `"variation"`, `"material"`, `"labour"` or null | yes |   |   |
| `description` | string or null | yes |   |   |
| `quantity` | number or null | yes |   |   |
| `unit` | string or null | yes |   |   |
| `unitPrice` | number or null | yes |   |   |
| `cost` | number or null | yes |   |   |
| `taxCode` | string or null | yes |   |   |
| `state` | `"draft"`, `"approved"`, `"billed"`, `"void"` or null | yes |   |   |

### setPricing

Says how a job is priced: by the call-out fee then the hourly rate, at its type of work's fixed price, or by a quote first. Naming a type of work takes that type's own way unless another is named; out of hours takes the out-of-hours call-out where the business has one. Keeps how the job is charged in step (call-out: time and materials; fixed price and quote: fixed). Refused once the customer has accepted the work. Writes no price and shows none: priceJob does that. Safe to send again.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:manage` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes | min length 1, max length 64 |   |
| `workTypeId` | string |   | min length 1, max length 64 | The type of work (a visit type) |
| `pricing` | `"callout"`, `"fixed"`, `"quote"` |   |   |   |
| `outOfHours` | boolean |   |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes |   |   |
| `pricing` | `"callout"`, `"fixed"`, `"quote"` or null | yes |   |   |
| `billing` | string or null | yes |   |   |
| `workType` | string or null | yes |   |   |
| `outOfHours` | boolean | yes |   |   |

### priceJob

Writes a job's starting price from the way it is priced, as one draft line. Call-out then by the hour: the business's call-out fee (the out-of-hours one for a job out of hours), as a labour line that says what it includes. Fixed price: the type of work's price from the price list, or the amount given for this job, as an estimate line; refused (fixed_price_needed) where there is neither. Quote first: nothing is written, since the quote carries the price. A job has one such line: sent again, this answers the one it has. The amount is an integer in minor units (cents), before tax.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:prices` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes | min length 1, max length 64 |   |
| `amount` | number |   | ≥ 0, ≤ 10000000 | A fixed price for this job alone, in the base currency before tax |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes |   |   |
| `pricing` | `"callout"`, `"fixed"`, `"quote"` | yes |   |   |
| `lineId` | string or null | yes |   | The line holding the price; null where none is |
| `existing` | boolean | yes |   | True when the job already had the line |
| `amount` | integer or null | yes |   |   |
| `includesMinutes` | number or null | yes |   | The minutes of labour a call-out includes; null for the other ways |
| `outOfHours` | boolean | yes |   |   |

### jobPrice

What a job comes to so far, by the way it is priced. Call-out then by the hour: its labour and material lines, with the call-out fee and the minutes of labour it includes. Fixed price and quote first: its estimate and variation lines, with the price list's price for its type of work. Agreed is what is approved or billed, draft what is not yet approved; unpriced counts lines with no price (a material the crew recorded). Amounts are integers in minor units (cents), before tax. At most 200 lines counted. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `jobs:prices` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes |   |   |
| `pricing` | `"callout"`, `"fixed"`, `"quote"` or null | yes |   |   |
| `billing` | `"fixed"`, `"time_and_materials"` | yes |   |   |
| `outOfHours` | boolean | yes |   |   |
| `callOut` | object or null | yes |   |   |
| `callOut.fee` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `callOut.includesMinutes` | number | yes |   |   |
| `callOut.outOfHours` | boolean | yes |   |   |
| `callOut.lineId` | string or null | yes |   | The job's call-out line, once priceJob wrote it |
| `fixed` | object or null | yes |   |   |
| `fixed.priceList` | integer or null | yes |   | The type of work's price, if it has one |
| `fixed.lineId` | string or null | yes |   | The job's fixed price line, once written |
| `agreed` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `draft` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `total` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Agreed and draft together |
| `unpriced` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `truncated` | boolean | yes |   |   |

### addPriceListLine

Adds a type of work from the price list to what a job quotes, as a draft estimate line: the type's name and its fixed price, times how many. A type with no fixed price takes the price given, and is refused (price_needed) with neither. Prices are in the base currency, before tax. quoteFor then says the quote from the job's estimate lines. Pass requestId to make it safe to send again.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:prices` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes | min length 1, max length 64 |   |
| `workTypeId` | string | yes | min length 1, max length 64 | The type of work (a visit type) |
| `quantity` | number |   | &gt; 0, ≤ 1000000, default `1` |   |
| `unitPrice` | number |   | ≥ 0, ≤ 10000000 | A price for this job, in place of the price list's |
| `description` | string |   | min length 1, max length 200 | What the line says, in place of the type's name |
| `requestId` | string |   | min length 8, max length 64 | A key the caller makes once per action and sends again on a retry (a phone with poor signal): the same request finds what the first made instead of making it twice |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `lineId` | string | yes |   |   |
| `existing` | boolean | yes |   |   |
| `unitPrice` | number | yes |   | The price taken, in the base currency before tax |
| `fromPriceList` | boolean | yes |   |   |

### quoteFor

What a quote for a job says, from its estimate lines, ready to hand to quote.create as it stands: whom it is for (the job's organisation with its customer as contact, else the customer), the site, the job it is about, its title, each line's words, quantity and price in minor units before tax, and the business's usual deposit. Also the job's draft or sent quote if it has one, whether that quote still says what the job's lines say, and whether it is to the job's customer. This writes nothing and sends nothing: a person who may write quotes makes the draft with quote.create, changes it with the quote operations, and sends it. Refused for a job charged by the hour, one the customer has accepted, one with no estimate lines, a line with no price, or no customer. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `jobs:prices` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes |   |   |
| `create` | object | yes |   | The input of quote.create for this job |
| `create.billTo` | object | yes |   |   |
| `create.billTo.personId` | string | yes |   |   |
| `create.billTo.organisationId` | string |   |   |   |
| `create.siteAddress` | string |   |   |   |
| `create.about` | object | yes |   |   |
| `create.about.object` | string | yes |   |   |
| `create.about.id` | string | yes |   |   |
| `create.title` | string |   |   |   |
| `create.taxMode` | `"exclusive"` | yes |   |   |
| `create.deposit` | object | yes |   |   |
| `create.deposit.kind` | `"none"`, `"percent"`, `"amount"` | yes |   |   |
| `create.deposit.value` | integer or null | yes |   |   |
| `create.lines` | array of object | yes |   |   |
| `create.lines[].description` | string | yes |   |   |
| `create.lines[].quantity` | number | yes |   |   |
| `create.lines[].unit` | string |   |   |   |
| `create.lines[].unitPrice` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `create.lines[].taxRate` | string |   |   |   |
| `lineTotals` | array of integer | yes |   | What each of create.lines comes to before tax, in minor units, in their order |
| `netTotal` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | The lines' sum before tax, in minor units |
| `current` | object or null | yes |   | The job's draft, else the quote its customer holds; null where it has neither |
| `current.quoteId` | string | yes |   |   |
| `current.state` | `"draft"`, `"sent"`, `"accepted"`, `"declined"`, `"expired"`, `"withdrawn"` | yes |   |   |
| `inStep` | boolean or null | yes |   | Whether the current quote's lines are the job's lines; null with no quote |
| `sameCustomer` | boolean or null | yes |   | Whether the current quote is to the job's customer; null with no quote |

### jobQuote

A job's quote as it stands: the accepted one, else the draft being written, else the one the customer holds, else the newest. Its number, state, lines, totals, valid-until and deposit, with a warning where the deposit is over the state's limit for home building work at this price, and whether the job is accepted. Give a deposit to see what it would come to on this quote and whether it is over the limit, with the value to hand to quote.update: nothing is changed here. Null where the job has no quote. Amounts are integers in minor units (cents). Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `jobs:prices` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes | min length 1, max length 64 |   |
| `deposit` | object |   |   | The deposit this quote asks for, in place of the business's usual one |
| `deposit.kind` | `"none"`, `"percent"`, `"amount"` | yes |   |   |
| `deposit.value` | number |   | ≥ 0, ≤ 10000000 | A percent of the quote (10 is 10%), or an amount in the base currency |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes |   |   |
| `quote` | object or null | yes |   |   |
| `quote.quoteId` | string | yes |   |   |
| `quote.number` | string or null | yes |   | Given when the quote is sent |
| `quote.state` | `"draft"`, `"sent"`, `"accepted"`, `"declined"`, `"expired"`, `"withdrawn"` | yes |   |   |
| `quote.replaces` | string or null | yes |   | The sent quote this draft revises |
| `quote.lines` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `quote.netTotal` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `quote.taxTotal` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `quote.total` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `quote.validUntil` | string or null | yes |   |   |
| `quote.deposit` | object | yes |   |   |
| `quote.deposit.kind` | `"none"`, `"percent"`, `"amount"` | yes |   |   |
| `quote.deposit.percent` | number or null | yes |   | The share of the quote, where it is a share |
| `quote.deposit.amount` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | What it comes to on this quote, in minor units |
| `quote.depositWarning` | object or null | yes |   | Set where the deposit is more than the state's limit for home building work at this price. For a person to read: the quote is still written |
| `quote.depositWarning.code` | `"over_deposit_limit"` | yes |   |   |
| `quote.depositWarning.limitPercent` | number | yes |   |   |
| `quote.depositWarning.limitAmount` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `quote.depositWarning.message` | string | yes |   |   |
| `quote.items` | array of object | yes |   | The quote's lines as the customer reads them; they add up to the total |
| `quote.items[].description` | string | yes |   |   |
| `quote.items[].quantity` | number | yes |   |   |
| `quote.items[].unit` | string or null | yes |   |   |
| `quote.items[].total` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | What the line comes to with its tax, in minor units |
| `quote.currency` | string | yes |   |   |
| `quote.tax` | string or null | yes |   | What the tax in the total is called ("GST"); null where no line is taxed |
| `quote.sentAt` | string or null | yes |   |   |
| `quote.acceptedAt` | string or null | yes |   |   |
| `quote.version` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | What quote.send asks for: the quote as it was read |
| `depositToSet` | object or null | yes |   | The deposit asked about, as quote.update takes it; null where none was given |
| `depositToSet.kind` | `"none"`, `"percent"`, `"amount"` | yes |   |   |
| `depositToSet.value` | integer or null | yes |   |   |
| `jobAccepted` | boolean | yes |   | True once the job holds its Accepted fact |
| `quoteIds` | array of string | yes |   | Every quote about the job, newest first |
| `quotes` | array of object | yes |   | The same quotes with the state of each: a job can hold more than one |
| `quotes[].quoteId` | string | yes |   |   |
| `quotes[].state` | `"draft"`, `"sent"`, `"accepted"`, `"declined"`, `"expired"`, `"withdrawn"` | yes |   |   |

### clockIn

Starts recording the time you work, from now: on a visit you have a place on (it counts to the visit's job), or on a job itself (workshop or project work with no visit). One started entry at a time. Your own act, never an assistant's. Pass requestId to make it safe to send again.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:crew`, `jobs:manage` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `visitId` | string |   | min length 1, max length 64 |   |
| `jobId` | string |   | min length 1, max length 64 |   |
| `requestId` | string |   | min length 8, max length 64 | A key the caller makes once per action and sends again on a retry (a phone with poor signal): the same request finds what the first made instead of making it twice |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `entryId` | string | yes |   |   |
| `existing` | boolean | yes |   |   |

### clockOut

Finishes the time entry you started, now, with the unpaid break minutes you took. It is approved by the host when it matches your visit's times, and otherwise waits for whoever approves time. Your own act, never an assistant's.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:crew`, `jobs:manage` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `breakMinutes` | integer |   | ≥ 0, ≤ 600 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `entryId` | string | yes |   |   |

### jobTime

The time recorded against a job and its visits: each entry's person, day, minutes and state, whether it is already on a labour line, and the totals of approved minutes and of approved minutes not yet on a line. No prices. For a person in the office, never an assistant; every read is in the audit log.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `jobs:manage` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes |   |   |
| `entries` | array of object | yes |   |   |
| `entries[].id` | string | yes |   |   |
| `entries[].staff` | string | yes |   |   |
| `entries[].name` | string | yes |   |   |
| `entries[].date` | string | yes |   |   |
| `entries[].minutes` | integer or null | yes |   |   |
| `entries[].state` | `"open"`, `"waiting"`, `"approved"`, `"rejected"` | yes |   |   |
| `entries[].visitPlace` | string or null | yes |   |   |
| `entries[].lineId` | string or null | yes |   |   |
| `approvedMinutes` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `notOnALineMinutes` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |

### draftLabour

Drafts labour lines from a job's approved time that is not yet on a line: one draft line for each person, in hours at their rate (the rate named here for them, else their usual rate, else the job's default rate; with none of these the line has no price until the office voids it and drafts again with a rate). notCharged drafts the time at a price of zero, so it is accounted for and not billed. On a job priced by call-out, each person's first minutes on the job are what the call-out fee includes (the business's own number): they are left out of the hours charged, and coveredMinutes says how many. Each entry goes on one line only. Approve a line with approveLine; voiding it frees its time. For a person who sees prices, never an assistant. Pass requestId to make it safe to send again.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:prices` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes | min length 1, max length 64 |   |
| `rates` | array of object |   | at most 50 | A rate for one person's time on this draft (After hours), in place of their usual |
| `rates[].staffId` | string | yes | min length 1, max length 64 |   |
| `rates[].rateId` | string | yes | min length 1, max length 64 |   |
| `staffIds` | array of string |   | at most 50 | Only these people's time |
| `notCharged` | boolean |   |   |   |
| `requestId` | string |   | min length 8, max length 64 | A key the caller makes once per action and sends again on a retry (a phone with poor signal): the same request finds what the first made instead of making it twice |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `lines` | array of object | yes |   |   |
| `lines[].lineId` | string | yes |   |   |
| `lines[].staff` | string | yes |   |   |
| `lines[].name` | string | yes |   |   |
| `lines[].minutes` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `lines[].coveredMinutes` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Minutes the call-out includes for this person, not charged |
| `lines[].hours` | number | yes |   | The hours charged: the time less what the call-out covers |
| `lines[].rateId` | string or null | yes |   |   |
| `lines[].rate` | string or null | yes |   |   |
| `lines[].priced` | boolean | yes |   |   |
| `lines[].existing` | boolean | yes |   |   |
| `minutes` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |

### proposeVariation

Proposes extra work on a job (a variation): what, why and who asked, with its lines (what and how many; the office prices them). It is approved before the work is done. By someone with a place on the job, or the office. Pass requestId to make it safe to send again.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:crew`, `jobs:manage` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes | min length 1, max length 64 |   |
| `title` | string | yes | min length 1, max length 200 |   |
| `why` | string | yes | min length 1, max length 2000 |   |
| `askedBy` | `"customer"`, `"crew"`, `"office"` |   |   |   |
| `lines` | array of object | yes | at least 1, at most 20 |   |
| `lines[].description` | string | yes | min length 1, max length 200 |   |
| `lines[].quantity` | number | yes | ≥ 0, ≤ 1000000 |   |
| `lines[].unit` | string |   | max length 20 |   |
| `requestId` | string |   | min length 8, max length 64 | A key the caller makes once per action and sends again on a retry (a phone with poor signal): the same request finds what the first made instead of making it twice |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `variationId` | string | yes |   |   |
| `lineIds` | array of string | yes |   |   |
| `existing` | boolean | yes |   |   |

### approveVariation

Records that the customer approved a proposed variation, on their word (a phone call, an email): an acceptance recorded as the office's, never as the customer's own, of what the variation says now; what it covers is then held, and the customer is emailed a copy. Its lines are approved with it. A person's own act; the assistant cannot do it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:manage` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `note` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `variationId` | string | yes | min length 1, max length 64 |   |
| `note` | string | yes | min length 1, max length 500 | How the customer said so |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `variationId` | string | yes |   |   |
| `state` | `"proposed"`, `"approved"`, `"declined"`, `"withdrawn"` or null | yes |   |   |
| `decidedBy` | string or null | yes |   |   |

### declineVariation

Records that the customer declined a proposed variation, on their word (a phone call, an email): an acceptance recorded as the office's, never as the customer's own, of what the variation says now; what it covers is then held, and the customer is emailed a copy. Its lines are voided with it. A person's own act; the assistant cannot do it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:manage` |
| Who may call it | a person only (`humanOnly`) |
| Kept from the audit log | `note` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `variationId` | string | yes | min length 1, max length 64 |   |
| `note` | string | yes | min length 1, max length 500 | How the customer said so |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `variationId` | string | yes |   |   |
| `state` | `"proposed"`, `"approved"`, `"declined"`, `"withdrawn"` or null | yes |   |   |
| `decidedBy` | string or null | yes |   |   |

### withdrawVariation

Withdraws a proposed variation nobody wants any more: its lines are voided with it. An assistant's call waits for a person.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:manage` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `variationId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `variationId` | string | yes |   |   |
| `state` | `"proposed"`, `"approved"`, `"declined"`, `"withdrawn"` or null | yes |   |   |
| `decidedBy` | string or null | yes |   |   |

### writeWorkDone

Writes what was done on a job (Work done), in words the customer reads when they sign it off. By someone with a place on the job, or the office. Held once the job is signed off.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:crew`, `jobs:manage` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes | min length 1, max length 64 |   |
| `workDone` | string | yes | min length 1, max length 5000 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes |   |   |
| `workDone` | string or null | yes |   |   |

### startApproval

Starts the page on the business's phone where the job's customer approves a proposed variation (extra cost): answers its URL, to open in the phone's browser or show as a QR code, and when it ends. Only the job's customer approves: confirm the person in front of you is them (customerPresent). On a fixed-price job every line is priced first. By someone with a place on the job, or the office; a person's own act, the assistant cannot do it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:crew`, `jobs:manage` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `variationId` | string | yes | min length 1, max length 64 |   |
| `customerPresent` | boolean |   |   | The person in front of you is the job's customer: you have checked. Left out or false, the host refuses customer_only |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `url` | string | yes |   | The page to open on the phone, or show as a QR code; it opens once |
| `endsAt` | string | yes |   | When the page ends unless answered first (15 minutes) |

### startSignOff

Starts the page on the business's phone where the customer, or whoever is there for them, signs the finished work off: answers its URL, to open in the phone's browser or show as a QR code, and when it ends. Needs the work done written first, and no variation waiting. By someone with a place on the job, or the office; a person's own act, the assistant cannot do it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `jobs:crew`, `jobs:manage` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `url` | string | yes |   | The page to open on the phone, or show as a QR code; it opens once |
| `endsAt` | string | yes |   | When the page ends unless answered first (15 minutes) |

### visitsToArrange

What the office still has to book. toMove: booked visits in the next 60 days with nobody on them (their crew was taken off, or is away), soonest first. toArrange: open jobs at a site with no visit booked, on the way, on site or done, oldest first; missed says the last visit was missed, accepted that the customer has accepted the work. Every open job and upcoming visit is read; at most 199 of each are answered (truncated says when there were more, or when something could not be read to its end). Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `jobs:schedule` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `toMove` | array of object | yes |   |   |
| `toMove[].visitId` | string | yes |   |   |
| `toMove[].jobId` | string or null | yes |   |   |
| `toMove[].title` | string or null | yes |   |   |
| `toMove[].starts` | string or null | yes |   |   |
| `toMove[].ends` | string or null | yes |   |   |
| `toMove[].arrivalWindow` | string or null | yes |   |   |
| `toMove[].wholeDay` | boolean | yes |   |   |
| `toArrange` | array of object | yes |   |   |
| `toArrange[].jobId` | string | yes |   |   |
| `toArrange[].title` | string or null | yes |   |   |
| `toArrange[].site` | string or null | yes |   |   |
| `toArrange[].customer` | string or null | yes |   |   |
| `toArrange[].organisation` | string or null | yes |   |   |
| `toArrange[].stage` | string or null | yes |   |   |
| `toArrange[].accepted` | boolean | yes |   |   |
| `toArrange[].missed` | boolean | yes |   |   |
| `toArrange[].since` | string or null | yes |   | When the job was made |
| `truncated` | boolean | yes |   |   |

### unbilled

What is owed and not yet billed, by job: on a fixed-price job its approved estimate and variation lines, on a time and materials job its approved labour and material lines. A billed line is not listed; one on a draft invoice says so. Each line's amount and each job's total are integers in minor units of the base currency (cents), before tax. One job with jobId, else every job, at most 500 lines (truncated says when there were more). Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `jobs:prices` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobs` | array of object | yes |   |   |
| `jobs[].jobId` | string | yes |   |   |
| `jobs[].title` | string or null | yes |   |   |
| `jobs[].billing` | string or null | yes |   |   |
| `jobs[].total` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `jobs[].lines` | array of object | yes |   |   |
| `jobs[].lines[].lineId` | string | yes |   |   |
| `jobs[].lines[].kind` | string or null | yes |   |   |
| `jobs[].lines[].description` | string or null | yes |   |   |
| `jobs[].lines[].quantity` | number or null | yes |   |   |
| `jobs[].lines[].unit` | string or null | yes |   |   |
| `jobs[].lines[].unitPrice` | number or null | yes |   |   |
| `jobs[].lines[].amount` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `jobs[].lines[].taxCode` | string or null | yes |   |   |
| `jobs[].lines[].onInvoice` | string or null | yes |   | The draft invoice holding it, or null: not on one yet |
| `jobs[].lines[].status` | string or null | yes |   | "on a draft invoice" while a draft invoice holds it; null otherwise |
| `total` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `truncated` | boolean | yes |   |   |

### exportUnbilled

What is owed and not yet billed, as a CSV file for the accounting system: one row per approved line that is owed (unbilled's), amounts in minor units of the base currency before tax, a line on a draft invoice saying so in its status. At most 500 lines; truncated says when there were more. A person only, and every download is in the audit log.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `jobs:prices` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `jobId` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `filename` | string | yes |   |   |
| `contentType` | `"text/csv"` | yes |   |   |
| `csv` | string | yes |   |   |
| `lines` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `truncated` | boolean | yes |   |   |

## Automations

### quoteAccepted

**Move a job on when its quote is accepted.** When a customer accepts a job's quote, moves the job to the next stage of its pipeline that needs the job accepted. A job already past it, or no longer open, stays where it is.

|  |  |
| --- | --- |
| Trigger | fieldChanged on jobs.job, field acceptedAt |
| Steps | `move` Move the job to its Accepted stage |

### servicesDue

**Note the work that is due again.** Every morning, for each type of work with months set in Due again after, notes the customers whose last one was paid that long ago and who have none booked since. A customer with several has one noted a week, the longest due first, and one with a booking on the website that nobody has read yet waits. A board can move them and send their reminder.

|  |  |
| --- | --- |
| Trigger | schedule, 0 8 * * * |
| Steps | `booked` Mark the ones booked since; `due` Note the ones that have come due |

### serviceBooked

**Mark work that was due as booked.** When a visit is booked for a customer whose work was due again, marks that work booked, so their card moves on and no more reminders go.

|  |  |
| --- | --- |
| Trigger | record on jobs.visit (created) |
| Steps | `booked` Mark the customer's service booked |

### serviceDeleted

**Keep a deleted service as not needed.** When a service due is put in the Trash, brings it back as Not needed: the check each morning would otherwise note the same work again.

|  |  |
| --- | --- |
| Trigger | record on jobs.service (deleted) |
| Steps | `keep` Mark the service not needed |

### bookingSite

**Make the site for a website booking.** When a booking form on the website makes a job, makes the job's site from the address the customer typed, or uses the site they already have there. Where two of their sites fit, the office chooses.

|  |  |
| --- | --- |
| Trigger | record on jobs.job (created) |
| Steps | `site` Give the job its site |

## Core operations it may call

The operations its code may call through `ctx.ops`, as its manifest asks for them.

- [`person.createWith`](/reference/operations/person/#personcreatewith)
- [`query.sql`](/reference/operations/query/#querysql)
- [`agreement.record.handover`](/reference/operations/agreement/#agreementrecordhandover)
- [`agreement.record.office`](/reference/operations/agreement/#agreementrecordoffice)
- [`agreement.record.acceptances`](/reference/operations/agreement/#agreementrecordacceptances)
- [`record.contacts`](/reference/operations/record/#recordcontacts)
- [`extensionSettings.list`](/reference/operations/extensionsettings/#extensionsettingslist)
- [`quote.get`](/reference/operations/quote/#quoteget)
- [`quote.list`](/reference/operations/quote/#quotelist)
- [`invoice.settings.get`](/reference/operations/invoice/#invoicesettingsget)
- [`staffing.time.clockIn`](/reference/operations/staffing/#staffingtimeclockin)
- [`staffing.time.clockOut`](/reference/operations/staffing/#staffingtimeclockout)
- [`staffing.time.forRecord`](/reference/operations/staffing/#staffingtimeforrecord)
- [`staffing.hours.list`](/reference/operations/staffing/#staffinghourslist)
- [`staffing.me`](/reference/operations/staffing/#staffingme)
- [`staffing.fit`](/reference/operations/staffing/#staffingfit)
- [`settings.timezone`](/reference/operations/settings/#settingstimezone)

Host modules it asks for: `ops`.
