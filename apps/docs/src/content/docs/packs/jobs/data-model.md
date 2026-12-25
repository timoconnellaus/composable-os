---
title: "Jobs: data model"
sidebar:
  label: "Data model"
  order: 1
editUrl: false
---

A general pack: a business of another kind installs it unchanged. It requires no domain pack.

It requires no other pack.

## Pipeline (`jobs.pipeline`)

A kind of job: an ordered set of stages its jobs move through.

|  |  |
| --- | --- |
| Plural | Pipelines |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `jobs` |
| Behaviours | [`byHand`](/reference/behaviours/#byhand) |
| Indexes | `position` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `position` | `number` | Order |   |   |   |
| `description` | `longText` | Description |   |   |   |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New pipeline",
    "fields": [
      "name"
    ]
  }
}
```

</details>

## Job stage (`jobs.stage`)

One step of a pipeline: its order, whether jobs in it are open, won or lost, and what a job needs to enter it. Stages that wait on a fact only the host sets (Accepted, Signed off, Invoiced) are changed by an admin in person.

|  |  |
| --- | --- |
| Plural | Job stages |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `jobs` |
| Behaviours | [`byHand`](/reference/behaviours/#byhand) |
| Indexes | `pipeline, position` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `pipeline` | `relation` | Pipeline | yes | to `jobs.pipeline` |   |
| `position` | `number` | Order | yes |   |   |
| `type` | `select` | Type | yes | one of `open`, `won`, `lost` |   |
| `requiredFields` | `multiSelect` | Required to enter |   | one of `acceptedAt`, `signedOffAt`, `invoicedAt`, `customer`, `site`, `owner`, `description`, `lostReason` | What a job must have to enter this stage. |

### Relations

- `pipeline` → `jobs.pipeline`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New stage",
    "fields": [
      "name",
      "pipeline",
      "type",
      "position"
    ]
  }
}
```

</details>

## Job (`jobs.job`)

A piece of work for a customer, or an internal project, moving through the stages of its pipeline. Charged at a fixed price (the accepted estimate and approved variations) or by the time and materials used.

|  |  |
| --- | --- |
| Plural | Jobs |
| Title field | `title` |
| Listed in | the menu, in its suggested place |
| Suggested place | `jobs`, position 30 |
| Behaviours | [`stages`](/reference/behaviours/#stages), [`workedOn`](/reference/behaviours/#workedon), [`quoted`](/reference/behaviours/#quoted), [`agreements`](/reference/behaviours/#agreements), [`parties`](/reference/behaviours/#parties), [`intake`](/reference/behaviours/#intake), [`recordPage`](/reference/behaviours/#recordpage), [`brief`](/reference/behaviours/#brief), [`unique`](/reference/behaviours/#unique) |
| Indexes | `stage`; `pipeline, status`; `status, updatedAt`; `customer`; `site`; `organisation`; `owner, status` |
| Owner field | `owner` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `number` | `text` | Job number |   | read-only | Given to each new job in turn. Set by the host. |
| `title` | `text` | Title | yes |   |   |
| `customer` | `relation` | Customer |   | to `person` | Who the work is for. Empty for an internal project. |
| `organisation` | `relation` | Organisation |   | to `organisation` |   |
| `site` | `relation` | Site |   | to `jobs.site` | Where the work is. Empty for a plain project. |
| `pipeline` | `relation` | Pipeline |   | to `jobs.pipeline` | Defaults to the Default pipeline setting (Trades). |
| `stage` | `relation` | Stage |   | to `jobs.stage` | Defaults to the pipeline's first stage. What a stage requires applies on entering it. |
| `status` | `select` | Status |   | one of `open`, `won`, `lost`; read-only | Open, won or lost: the type of the job's stage. |
| `billing` | `select` | Charged | yes | one of `fixed`, `time_and_materials`; default `"fixed"` | Fixed price: the accepted estimate plus approved variations, with time and materials as cost only. Time and materials: the labour and materials used. |
| `pricing` | `select` | Priced by |   | one of `callout`, `fixed`, `quote`; read-only | The call-out fee then the hourly rate, the type of work's fixed price, or a quote first. Starts as the type of work's own way; the office changes it on one job with setPricing. |
| `workType` | `relation` | Type of work |   | to `jobs.visittype`; read-only | What the job is, from the price list: it gives the way the job is priced and, at a fixed price, the price. Set by enquire and setPricing. |
| `outOfHours` | `boolean` | Out of hours |   | read-only | The work is done out of hours: its call-out is the out-of-hours one where the business has out-of-hours prices. Set by enquire and setPricing. |
| `urgent` | `boolean` | Urgent |   | default `false` | First in its group in every list of jobs, and marked for the crew. The office sets it when the job is taken or at any time after. |
| `defaultRate` | `relation` | Default rate |   | to `jobs.rate` | The charge-out rate its labour is priced at unless changed. |
| `owner` | `user` | Owner |   |   |   |
| `description` | `longText` | Description |   |   |   |
| `workDone` | `longText` | Work done |   |   | What was done, in the customer's words: written by the crew or the office before the customer signs the work off, and held once they have. |
| `lostReason` | `select` | Lost reason |   | one of `price`, `competitor`, `timing`, `noResponse`, `cancelledByCustomer`, `notForUs`, `other` | Required to move a job to a lost stage. |
| `closedAt` | `datetime` | Closed |   | read-only | Set when the job enters a won or lost stage; cleared when it reopens. |
| `acceptedAt` | `datetime` | Accepted at |   | read-only | When the customer accepted the work: their quote, or the office's record of it (recordAcceptance). The Accepted stage needs it. |
| `acceptedBy` | `select` | Accepted by |   | one of `quote`, `office`; read-only | A quote the customer accepted, or the office on the customer's word. |
| `acceptedHow` | `text` | How it was accepted |   | read-only | The quote's number, or what the office recorded (a signed paper estimate, a phone call). |
| `acceptedByName` | `text` | Acceptance recorded by |   | read-only |   |
| `signedOffAt` | `datetime` | Signed off at |   | read-only | When the customer signed the work off. The Signed off stage needs it. |
| `invoicedAt` | `datetime` | Invoiced at |   | read-only | When an invoice was issued for it. The Invoiced stage needs it. |
| `source` | `select` | Came from |   | one of `website`; read-only | Website: a booking form made the job. Empty for a job the office took. Set by the host. |
| `addressGiven` | `text` | Address given |   |   | The address the customer typed on the booking form. The job's site is made from it. |
| `requestKey` | `text` | Request key |   | read-only | Set by enquire: the same enquiry sent again finds this job. |
| `importWritten` | `longText` | Import record |   | read-only | Set by importJob: what an import last wrote on a job it brought in from another system, so its next run changes the job only while it is still as it left it. |

### Relations

- `customer` → `person`
- `organisation` → `organisation`
- `site` → `jobs.site`
- `pipeline` → `jobs.pipeline`
- `stage` → `jobs.stage`
- `workType` → `jobs.visittype`
- `defaultRate` → `jobs.rate`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "stages": {
    "field": "stage",
    "stage": {
      "type": "type",
      "order": "position",
      "requiredFields": "requiredFields",
      "group": "pipeline"
    },
    "group": "pipeline",
    "closedDate": "closedAt",
    "status": "status",
    "requiredByType": {
      "lost": [
        "lostReason"
      ]
    },
    "defaultGroupSetting": "defaultPipeline"
  },
  "workedOn": {
    "live": [
      "open"
    ],
    "title": "title",
    "readers": "jobs:manage"
  },
  "quoted": {
    "acceptedAt": "acceptedAt",
    "acceptedBy": {
      "field": "acceptedBy",
      "value": "quote"
    },
    "acceptedHow": "acceptedHow",
    "lines": {
      "object": "line",
      "from": "draft",
      "only": {
        "field": "kind",
        "value": "estimate"
      }
    }
  },
  "agreements": {
    "point": "signoff",
    "label": "Signing off finished work",
    "suggests": [
      "terms"
    ],
    "record": {
      "customer": "customer",
      "shows": {
        "fields": [
          "title",
          "workDone"
        ],
        "from": [
          {
            "relation": "site",
            "fields": [
              "line1",
              "line2",
              "suburb",
              "region",
              "postcode"
            ]
          }
        ],
        "lists": [
          {
            "name": "visits",
            "object": "jobs.visit",
            "via": "job",
            "states": [
              "done"
            ],
            "fields": [
              "starts",
              "ends"
            ]
          },
          {
            "name": "variations",
            "object": "jobs.variation",
            "via": "job",
            "states": [
              "approved"
            ],
            "fields": [
              "title"
            ]
          }
        ]
      },
      "holds": {
        "fields": [
          "title",
          "workDone"
        ]
      },
      "accept": {
        "at": "signedOffAt"
      },
      "onSite": "present"
    }
  },
  "parties": {
    "roles": [
      {
        "value": "agency",
        "label": "Agency"
      },
      {
        "value": "propertyManager",
        "label": "Property manager"
      },
      {
        "value": "landlord",
        "label": "Landlord"
      },
      {
        "value": "tenant",
        "label": "Tenant"
      }
    ]
  },
  "intake": {
    "role": "destination",
    "person": "customer",
    "fields": [
      "title",
      "description",
      "addressGiven"
    ],
    "source": "source",
    "history": "Booking request from the website"
  },
  "recordPage": {
    "tabs": [
      {
        "key": "overview",
        "holds": {
          "fields": "Details",
          "timeline": "History",
          "history": "Changes"
        }
      },
      {
        "key": "visits"
      },
      {
        "key": "quote"
      },
      {
        "key": "invoice"
      },
      {
        "key": "photos"
      }
    ],
    "badge": "stage",
    "list": "workOrders"
  },
  "brief": {
    "number": "number",
    "next": {
      "object": "jobs.visit",
      "by": "job",
      "starts": "starts",
      "ends": "ends",
      "zone": "zone",
      "states": [
        "booked",
        "on_the_way",
        "on_site"
      ],
      "who": {
        "object": "jobs.assignment",
        "by": "visit",
        "user": "staff",
        "lead": "lead",
        "states": [
          "booked"
        ]
      }
    }
  },
  "unique": [
    {
      "fields": [
        "requestKey"
      ]
    }
  ]
}
```

</details>

## Site (`jobs.site`)

Where work is done: a customer's home, a shop, a block of flats. Its address and any hazards the crew should know of.

|  |  |
| --- | --- |
| Plural | Sites |
| Title field | `name` |
| Listed in | the menu, in its suggested place |
| Suggested place | `jobs`, position 31 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand) |
| Indexes | `customer`; `postcode` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   | How the office knows it: the street address, or a name. |
| `customer` | `relation` | Customer |   | to `person` |   |
| `line1` | `text` | Address |   |   |   |
| `line2` | `text` | Address line 2 |   |   |   |
| `suburb` | `text` | Suburb or town |   |   |   |
| `region` | `text` | State or region |   |   |   |
| `postcode` | `text` | Postcode |   |   |   |
| `country` | `text` | Country |   |   |   |
| `gettingIn` | `longText` | Getting in |   |   | How the crew finds the place and gets in (up the back stairs, the third lot on the left). No access codes: they are not kept here. |
| `hazards` | `longText` | Hazards |   |   | What the crew must know to work safely (asbestos, a steep roof, a dog). No access codes: they are not kept here. |

### Relations

- `customer` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New site",
    "fields": [
      "name",
      "customer",
      "line1",
      "suburb",
      "region",
      "postcode"
    ]
  }
}
```

</details>

## Visit type (`jobs.visittype`)

A kind of visit (a site visit, electrical work, a clean): how long it usually takes, the checklist the crew ticks, and what a person must be qualified for to be on it.

|  |  |
| --- | --- |
| Plural | Visit types |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `jobs` |
| Behaviours | [`byHand`](/reference/behaviours/#byhand) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `defaultMinutes` | `number` | Usual length (minutes) |   | default `60`; min 15; max 1440 |   |
| `checklist` | `checklist` | Checklist |   | a person's to change | Ticked off by each person on a visit of this type (a safety check). |
| `pricing` | `select` | Priced by |   | one of `callout`, `fixed`, `quote`; default `"callout"` | How a job of this type is priced unless the office changes it on the job: the call-out fee then the hourly rate, the type's fixed price, or a quote first. |
| `dueAgainMonths` | `number` | Due again after (months) |   | min 1; max 120 | For work a customer needs again (a yearly service): how long after the job is paid the next one is due. Empty: never. |
| `doneBy` | `text` | Done by |   |   | Who does it, where it takes a licence or a ticket (Gasfitter). Words only: who is qualified for a visit type is kept with the roster. |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New visit type",
    "fields": [
      "name",
      "defaultMinutes"
    ]
  }
}
```

</details>

## Visit (`jobs.visit`)

One booked time at a job's site, with its crew. Moving it moves everyone on it; it is marked on the way, on site and done by the crew, or cancelled by the office.

|  |  |
| --- | --- |
| Plural | Visits |
| Title field | `title` |
| Listed in | the menu, in its suggested place |
| Suggested place | `jobs`, position 32 |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`states`](/reference/behaviours/#states) |
| Indexes | `job, starts`; `state, starts`; `starts` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `job` | `relation` | Job |   | to `jobs.job`; read-only; a person's to change |   |
| `visitType` | `relation` | Visit type | yes | to `jobs.visittype`; a person's to change |   |
| `starts` | `datetime` | Starts | yes | a person's to change |   |
| `ends` | `datetime` | Ends | yes | a person's to change |   |
| `zone` | `timezone` | Time zone |   |   |   |
| `arrivalWindow` | `text` | Arrival window |   |   | What the customer is told (between 8 and 10). |
| `crewNotes` | `longText` | Notes for the crew |   |   |   |
| `movedAt` | `datetime` | Last moved |   | read-only |   |
| `movedBy` | `user` | Moved by |   | read-only |   |
| `movedByName` | `text` | Moved by (name) |   | read-only |   |
| `movedVia` | `select` | Moved from |   | one of `office`, `phone`; read-only |   |
| `movedReason` | `text` | Reason for the move |   | read-only |   |
| `movedFromStarts` | `datetime` | Was to start |   | read-only |   |
| `movedFromEnds` | `datetime` | Was to end |   | read-only |   |
| `state` | `select` | State |   | one of `booked`, `on_the_way`, `on_site`, `done`, `missed`, `cancelled`; default `"booked"` |   |
| `wholeDay` | `boolean` | A whole day |   | read-only | Booked for the working day, not a window: the schedule draws it across the day. |
| `span` | `text` | Booked together |   | read-only | Shared by the visits of one booking over several days (set by bookDays): the schedule draws them as one bar. Each day can still be moved or cancelled alone. |
| `requestKey` | `text` | Request key |   | read-only | Set by bookVisit: the same booking sent again finds this visit. |

### Relations

- `job` → `jobs.job`
- `visitType` → `jobs.visittype`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "requestKey"
      ],
      "states": [
        "booked",
        "on_the_way",
        "on_site"
      ]
    }
  ],
  "states": {
    "field": "state",
    "initial": "booked",
    "create": {
      "requires": [
        "job"
      ]
    },
    "moves": [
      {
        "from": "booked",
        "to": "on_the_way",
        "by": [
          "host"
        ],
        "tools": [
          "markOnTheWay"
        ]
      },
      {
        "from": [
          "booked",
          "on_the_way"
        ],
        "to": "on_site",
        "by": [
          "host"
        ],
        "tools": [
          "markOnSite"
        ]
      },
      {
        "from": [
          "booked",
          "on_the_way",
          "on_site"
        ],
        "to": "done",
        "by": [
          "host"
        ],
        "tools": [
          "markDone"
        ],
        "final": true
      },
      {
        "from": [
          "booked",
          "on_the_way"
        ],
        "to": "missed",
        "by": [
          "host"
        ],
        "tools": [
          "markMissed"
        ],
        "final": true
      },
      {
        "from": [
          "booked",
          "on_the_way",
          "on_site"
        ],
        "to": "cancelled",
        "by": [
          "host"
        ],
        "tools": [
          "cancelVisit",
          "bookVisit",
          "bookDays",
          "importVisit"
        ],
        "final": true
      }
    ]
  }
}
```

</details>

## Crew place (`jobs.assignment`)

One person's place on a visit: a shift at the visit's time, on the roster and in their calendar. Cancelled with its visit, or when the person is taken off it.

|  |  |
| --- | --- |
| Plural | Crew places |
| Title field | `title` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`staffed`](/reference/behaviours/#staffed), [`workedOn`](/reference/behaviours/#workedon), [`checklists`](/reference/behaviours/#checklists), [`states`](/reference/behaviours/#states) |
| Indexes | `visit`; `staff, starts`; `state, starts` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `visit` | `relation` | Visit | yes | to `jobs.visit`; a person's to change |   |
| `staff` | `user` | Who | yes | a person's to change |   |
| `lead` | `boolean` | Leads the visit |   |   | The person the customer deals with on the day. |
| `visitType` | `relation` | Visit type |   | to `jobs.visittype`; read-only |   |
| `starts` | `datetime` | Starts |   | read-only; a person's to change |   |
| `ends` | `datetime` | Ends |   | read-only; a person's to change |   |
| `zone` | `timezone` | Time zone |   | read-only |   |
| `state` | `select` | State |   | one of `booked`, `cancelled`; default `"booked"`; a person's to change |   |

### Relations

- `visit` → `jobs.visit`
- `visitType` → `jobs.visittype`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "visit",
        "staff"
      ],
      "states": [
        "booked"
      ]
    }
  ],
  "staffed": {
    "who": {
      "field": "staff"
    },
    "starts": "starts",
    "ends": "ends",
    "zone": "zone",
    "kind": "visitType",
    "live": [
      "booked"
    ],
    "timesFrom": "visit",
    "private": true
  },
  "workedOn": {
    "live": [
      "booked"
    ],
    "title": "title",
    "readers": "jobs:manage",
    "partOf": "visit.job"
  },
  "checklists": {
    "template": "visitType.checklist",
    "who": "staff",
    "opens": "starts",
    "closes": "ends",
    "live": [
      "booked"
    ]
  },
  "states": {
    "field": "state",
    "initial": "booked",
    "moves": [
      {
        "from": "booked",
        "to": "cancelled",
        "by": [
          "host"
        ],
        "tools": [
          "removeCrew"
        ],
        "final": true
      }
    ],
    "follows": {
      "relation": "visit",
      "when": {
        "cancelled": "cancelled"
      },
      "from": [
        "booked"
      ]
    }
  }
}
```

</details>

## Job photo (`jobs.photo`)

A photo taken on a visit, kept on its job: the picture, who took it and when. Added by the pack's tool from the phone; read by the office with the job.

|  |  |
| --- | --- |
| Plural | Job photos |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique) |
| Indexes | `job, takenAt`; `visit` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name |   | read-only |   |
| `job` | `relation` | Job |   | to `jobs.job`; read-only |   |
| `visit` | `relation` | Visit |   | to `jobs.visit`; read-only |   |
| `picture` | `file` | Picture |   | read-only |   |
| `takenBy` | `user` | Taken by |   | read-only |   |
| `takenByName` | `text` | Taken by (name) |   | read-only |   |
| `takenAt` | `datetime` | Taken |   | read-only |   |
| `timeIs` | `select` | Time is |   | one of `taken`, `sent`; read-only |   |
| `state` | `select` | State |   | one of `kept`, `removed`; default `"kept"`; read-only |   |
| `requestKey` | `text` | Request key |   | read-only |   |

### Relations

- `job` → `jobs.job`
- `visit` → `jobs.visit`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "requestKey"
      ]
    }
  ]
}
```

</details>

## Job line (`jobs.line`)

Something quoted, added, used or owed on a job: an estimate line, a variation's line, a material used or labour. Written by the pack's tools while a draft; approved, voided and billed only by its tools and the host.

|  |  |
| --- | --- |
| Plural | Job lines |
| Title field | `description` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`billable`](/reference/behaviours/#billable), [`states`](/reference/behaviours/#states) |
| Indexes | `job, kind, state`; `variation`; `state, kind` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `description` | `text` | Description |   | read-only |   |
| `job` | `relation` | Job |   | to `jobs.job`; read-only |   |
| `kind` | `select` | Kind |   | one of `estimate`, `variation`, `material`, `labour`; read-only |   |
| `variation` | `relation` | Variation |   | to `jobs.variation`; read-only | The variation a variation line belongs to. |
| `quantity` | `number` | Quantity |   | min 0; max 1000000; read-only |   |
| `unit` | `text` | Unit |   | read-only | What the quantity counts (m, each, hours). |
| `unitPrice` | `currency` | Unit price |   | min 0; max 10000000; read-only | In the base currency, before tax. Set by someone who sees prices. |
| `cost` | `currency` | Cost |   | min 0; max 10000000; read-only | What it cost the business, in total. |
| `itemCode` | `text` | Item |   | read-only | A catalogue or price-list item's code it names, if any. |
| `taxCode` | `text` | Tax code |   | read-only |   |
| `replaces` | `relation` | Replaces |   | to `jobs.line`; read-only | The draft this line corrected (a line's words and numbers never change). |
| `voidReason` | `select` | Why void |   | one of `voided`, `replaced`; read-only |   |
| `recordedBy` | `user` | Recorded by |   | read-only |   |
| `recordedByName` | `text` | Recorded by (name) |   | read-only |   |
| `worker` | `user` | Whose time |   | read-only | On a labour line made from recorded time: the person who worked it. |
| `minutes` | `number` | Minutes |   | min 0; max 6000000; read-only | On a labour line made from recorded time: the approved minutes it stands for. |
| `coveredMinutes` | `number` | Minutes the call-out covers |   | min 0; max 6000000; read-only | On a labour line made from recorded time, on a job priced by call-out: the minutes of it the call-out fee includes for this person, left out of the hours charged. |
| `rate` | `relation` | Rate |   | to `jobs.rate`; read-only | On a labour line made from recorded time: the rate it was priced at. |
| `invoice` | `text` | Invoice |   | read-only | The invoice holding the line, a draft or issued one. Set by the host when the line is put on an invoice, cleared when it is taken off or the invoice is voided. |
| `requestKey` | `text` | Request key |   | read-only | Set by the tool that added it: the same request again finds this line. |
| `state` | `select` | State |   | one of `draft`, `approved`, `billed`, `void`; default `"draft"` |   |

### Relations

- `job` → `jobs.job`
- `variation` → `jobs.variation`
- `replaces` → `jobs.line`
- `rate` → `jobs.rate`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "requestKey"
      ]
    }
  ],
  "billable": {
    "of": "job",
    "billTo": {
      "person": "customer",
      "organisation": "organisation"
    },
    "invoicedAt": "invoicedAt",
    "description": "description",
    "quantity": "quantity",
    "unit": "unit",
    "unitPrice": "unitPrice",
    "taxCode": "taxCode",
    "claimable": "approved",
    "billed": "billed",
    "invoice": "invoice",
    "takes": {
      "by": "billing",
      "field": "kind",
      "when": {
        "fixed": [
          "estimate",
          "variation"
        ],
        "time_and_materials": [
          "labour",
          "material"
        ]
      }
    },
    "permission": "jobs:prices"
  },
  "states": {
    "field": "state",
    "initial": "draft",
    "create": {
      "requires": [
        "description",
        "job",
        "kind",
        "quantity"
      ]
    },
    "moves": [
      {
        "from": "draft",
        "to": "approved",
        "by": [
          "host"
        ],
        "tools": [
          "approveLine",
          "recordAcceptance"
        ]
      },
      {
        "from": "approved",
        "to": "billed",
        "by": [
          "host"
        ]
      },
      {
        "from": "billed",
        "to": "approved",
        "by": [
          "host"
        ]
      },
      {
        "from": "draft",
        "to": "void",
        "by": [
          "host"
        ],
        "tools": [
          "voidLine",
          "editLine",
          "removeMaterial"
        ],
        "final": true
      },
      {
        "from": "approved",
        "to": "void",
        "by": [
          "host"
        ],
        "tools": [
          "voidLine",
          "editLine"
        ],
        "final": true
      }
    ],
    "follows": {
      "relation": "variation",
      "when": {
        "approved": "approved",
        "declined": "void",
        "withdrawn": "void"
      },
      "from": [
        "draft"
      ]
    }
  }
}
```

</details>

## Variation (`jobs.variation`)

A change to agreed work: why, who asked, and its lines. Approved before the work is done, by the customer or by the office on the customer's word (recorded as which).

|  |  |
| --- | --- |
| Plural | Variations |
| Title field | `title` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`agreements`](/reference/behaviours/#agreements), [`unique`](/reference/behaviours/#unique), [`states`](/reference/behaviours/#states) |
| Indexes | `job, state` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title | yes |   |   |
| `job` | `relation` | Job |   | to `jobs.job`; read-only |   |
| `why` | `longText` | Why | yes |   |   |
| `askedBy` | `select` | Asked by |   | one of `customer`, `crew`, `office` |   |
| `proposedBy` | `user` | Proposed by |   | read-only |   |
| `proposedByName` | `text` | Proposed by (name) |   | read-only |   |
| `decidedBy` | `select` | Decided by |   | one of `customer`, `office`; read-only |   |
| `decidedAt` | `datetime` | Decided at |   | read-only |   |
| `decidedByName` | `text` | Recorded by |   | read-only |   |
| `decisionNote` | `text` | Decision note |   | read-only | What the office recorded: how the customer agreed or declined. |
| `requestKey` | `text` | Request key |   | read-only |   |
| `state` | `select` | State |   | one of `proposed`, `approved`, `declined`, `withdrawn`; default `"proposed"` |   |

### Relations

- `job` → `jobs.job`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "agreements": {
    "point": "variation",
    "label": "Approving a change to the work",
    "suggests": [
      "terms"
    ],
    "record": {
      "customer": "job.customer",
      "shows": {
        "fields": [
          "title",
          "why",
          "askedBy"
        ],
        "from": [
          {
            "relation": "job",
            "fields": [
              "title"
            ]
          }
        ],
        "lists": [
          {
            "name": "lines",
            "object": "jobs.line",
            "via": "variation",
            "states": [
              "draft",
              "approved"
            ],
            "fields": [
              "description",
              "quantity",
              "unit",
              "unitPrice"
            ],
            "total": {
              "quantity": "quantity",
              "price": "unitPrice"
            }
          }
        ]
      },
      "holds": {
        "fields": [
          "title",
          "why",
          "askedBy"
        ],
        "lists": [
          "lines"
        ]
      },
      "while": [
        "proposed"
      ],
      "accept": {
        "state": "approved",
        "at": "decidedAt",
        "by": "decidedBy",
        "name": "decidedByName",
        "note": "decisionNote"
      },
      "decline": {
        "state": "declined",
        "at": "decidedAt",
        "by": "decidedBy",
        "name": "decidedByName",
        "note": "decisionNote"
      },
      "onSite": "customer",
      "office": true
    }
  },
  "unique": [
    {
      "fields": [
        "requestKey"
      ]
    }
  ],
  "states": {
    "field": "state",
    "initial": "proposed",
    "create": {
      "requires": [
        "job"
      ]
    },
    "moves": [
      {
        "from": "proposed",
        "to": "approved",
        "by": [
          "host"
        ],
        "tools": [
          "approveVariation"
        ],
        "requires": [
          "decidedBy",
          "decidedAt"
        ],
        "final": true
      },
      {
        "from": "proposed",
        "to": "declined",
        "by": [
          "host"
        ],
        "tools": [
          "declineVariation"
        ],
        "requires": [
          "decidedBy",
          "decidedAt"
        ],
        "final": true
      },
      {
        "from": "proposed",
        "to": "withdrawn",
        "by": [
          "host"
        ],
        "tools": [
          "withdrawVariation"
        ],
        "final": true
      }
    ]
  }
}
```

</details>

## Fixed price (`jobs.price`)

The price of a type of work that is charged at a fixed price (a gas appliance service, a ceiling fan install): one price for each visit type.

|  |  |
| --- | --- |
| Plural | Fixed prices |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `jobs` |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`unique`](/reference/behaviours/#unique) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   | What is priced: usually the type of work's own name. |
| `visitType` | `relation` | Type of work | yes | to `jobs.visittype` |   |
| `amount` | `currency` | Price | yes | min 0; max 10000000 | In the base currency, before tax. |

### Relations

- `visitType` → `jobs.visittype`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New fixed price",
    "fields": [
      "name",
      "visitType",
      "amount"
    ]
  },
  "unique": [
    {
      "fields": [
        "visitType"
      ]
    }
  ]
}
```

</details>

## Work order (`jobs.order`)

What another business sent when it ordered a job (an agency, a strata manager, a builder): its own number for the work and the most it lets be spent without asking. One for a job. The business itself is the job's organisation, and its people are the job's parties. The crew does not read it.

|  |  |
| --- | --- |
| Plural | Work orders |
| Title field | `title` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `job` | `relation` | Job | yes | to `jobs.job` |   |
| `number` | `text` | Their number |   |   | The ordering business's own reference, quoted on the invoice. |
| `spendingLimit` | `currency` | Spending limit |   | min 0; max 10000000 | The most the work may cost before the ordering business is asked, in the base currency, before tax. Empty: it gave none. |
| `received` | `select` | How it came |   | one of `typed`, `phone`, `email`; default `"typed"` |   |

### Relations

- `job` → `jobs.job`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "job"
      ]
    }
  ]
}
```

</details>

## Service due (`jobs.service`)

Work a customer had done that is due again (a yearly hot water service), counted from the job it was last done on. Booked once they have a visit for it, or have had it done since. Not needed when the office says so.

|  |  |
| --- | --- |
| Plural | Services due |
| Title field | `title` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`brief`](/reference/behaviours/#brief), [`unique`](/reference/behaviours/#unique), [`states`](/reference/behaviours/#states) |
| Indexes | `customer, state`; `state` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   | read-only |   |
| `customer` | `relation` | Customer |   | to `person`; read-only |   |
| `workType` | `relation` | Type of work |   | to `jobs.visittype`; read-only |   |
| `job` | `relation` | Last job |   | to `jobs.job`; read-only |   |
| `nextJob` | `relation` | Next job |   | to `jobs.job`; read-only |   |
| `dueOn` | `date` | Due |   | read-only |   |
| `state` | `select` | State |   | one of `due`, `booked`, `notNeeded`; default `"due"` |   |

### Relations

- `customer` → `person`
- `workType` → `jobs.visittype`
- `job` → `jobs.job`
- `nextJob` → `jobs.job`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "brief": {
    "about": [
      "nextJob",
      "job"
    ]
  },
  "unique": [
    {
      "fields": [
        "job"
      ]
    }
  ],
  "states": {
    "field": "state",
    "initial": "due",
    "create": {
      "requires": [
        "customer",
        "workType",
        "job"
      ]
    },
    "moves": [
      {
        "from": "due",
        "to": "booked",
        "by": [
          "staff"
        ],
        "final": true
      },
      {
        "from": "due",
        "to": "notNeeded",
        "by": [
          "staff"
        ],
        "final": true
      }
    ]
  }
}
```

</details>

## Crew (`jobs.crewteam`)

The people who usually go out together, named for their vehicle (Van 2) or, for someone who works alone, for the person. The schedule has a row for each. A visit is still booked to people: a crew only says who is offered together.

|  |  |
| --- | --- |
| Plural | Crews |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `jobs` |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`unique`](/reference/behaviours/#unique) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   | What the office calls it: the vehicle, or the person. |
| `vehicle` | `text` | Vehicle |   |   | Its registration or what it is, when the name does not say. |
| `sort` | `number` | Order |   | min 0; max 10000 | Where its row sits on the schedule: lowest first, then by name. |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New crew",
    "fields": [
      "name"
    ]
  },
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

## Crew member (`jobs.crewmember`)

One person usually on a crew. A person is usually on one crew; the one who leads it is who the customer deals with on the day.

|  |  |
| --- | --- |
| Plural | Crew members |
| Title field | `title` |
| Listed in | Settings (a set-up list) |
| Suggested place | `jobs` |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`unique`](/reference/behaviours/#unique) |
| Indexes | `crew` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `crew` | `relation` | Crew | yes | to `jobs.crewteam` |   |
| `staff` | `user` | Who | yes |   |   |
| `lead` | `boolean` | Leads the crew |   |   | Leads each visit the crew is booked on. |
| `rate` | `relation` | Usual rate |   | to `jobs.rate` | The rate this person's time on a job is charged at (Standard, Apprentice). Left empty, the job's default rate is used. |

### Relations

- `crew` → `jobs.crewteam`
- `rate` → `jobs.rate`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "Add to a crew",
    "fields": [
      "crew",
      "staff",
      "lead"
    ]
  },
  "unique": [
    {
      "fields": [
        "staff"
      ]
    }
  ]
}
```

</details>

## Time on a labour line (`jobs.labourtime`)

One approved time entry a labour line stands for. An entry is on one labour line at a time; voiding the line frees it to be put on another.

|  |  |
| --- | --- |
| Plural | Time on labour lines |
| Title field | `entry` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`states`](/reference/behaviours/#states) |
| Indexes | `line, state` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `entry` | `text` | Time entry |   | read-only | The time entry's id (the host keeps the entry itself). |
| `line` | `relation` | Labour line |   | to `jobs.line`; read-only |   |
| `worker` | `user` | Whose time |   | read-only |   |
| `minutes` | `number` | Minutes |   | min 0; max 100000; read-only |   |
| `state` | `select` | State |   | one of `counted`, `released`; default `"counted"` |   |

### Relations

- `line` → `jobs.line`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "entry"
      ],
      "states": [
        "counted"
      ]
    }
  ],
  "states": {
    "field": "state",
    "initial": "counted",
    "create": {
      "requires": [
        "entry",
        "line",
        "minutes"
      ]
    },
    "moves": [
      {
        "from": "counted",
        "to": "released",
        "by": [
          "host"
        ],
        "tools": [
          "voidLine",
          "draftLabour"
        ],
        "final": true
      }
    ]
  }
}
```

</details>

## Rate (`jobs.rate`)

A charge-out rate for labour (standard, after hours, an apprentice's).

|  |  |
| --- | --- |
| Plural | Rates |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `jobs` |
| Behaviours | [`byHand`](/reference/behaviours/#byhand) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `perHour` | `currency` | Per hour |   | min 0; max 100000 | In the base currency, before tax. |
| `active` | `boolean` | In use |   | default `true` |   |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New rate",
    "fields": [
      "name",
      "perHour"
    ]
  }
}
```

</details>

## Views

| View | Object | Label |
| --- | --- | --- |
| `jobsBoard` | `jobs.job` | Jobs board |
| `openJobs` | `jobs.job` | Open jobs |
| `myJobs` | `jobs.job` | My jobs |
| `schedule` | `jobs.visit` | Schedule |
| `upcomingVisits` | `jobs.visit` | Upcoming visits |
| `variationsWaiting` | `jobs.variation` | Variations waiting |

## On other records' pages

| Kind | Key | On | In the tab | Label |
| --- | --- | --- | --- | --- |
| tab | `jobVisits` | `jobs.job` | `visits` | Visits |
| tab | `jobOrder` | `jobs.job` | `quote` | Work order |
| tab | `jobLines` | `jobs.job` | `quote` | Lines |
| tab | `jobVariations` | `jobs.job` | `quote` | Variations |
| tab | `visitCrew` | `jobs.visit` | `crew` | Crew |
| tab | `crewMembers` | `jobs.crewteam` | `members` | Members |
| tab | `visitTypePrice` | `jobs.visittype` | `price` | Fixed price |
| tab | `siteJobs` | `jobs.site` | `jobs` | Jobs |
| tab | `personJobs` | `person` | `jobs` | Jobs |
| tab | `organisationJobs` | `organisation` | `jobs` | Jobs |
