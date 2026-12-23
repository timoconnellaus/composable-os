---
title: "Pipelines: operations and tools"
sidebar:
  label: "Operations and tools"
  order: 2
editUrl: false
---

Each tool is called as `x.pipelines.<tool>`. Its description is the one a model reads. Input and output are the tool's schemas.

## Tools

### pipelines

Lists the business's pipelines in order, each with its steps and endings (what moves a card to each, and after how many days without contact a card there is quiet) and how many open cards it has, in all and on each step. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].newCardsGoTo` | string or null | yes |   |   |
| `items[].oneCardFor` | `"person"`, `"record"` | yes |   |   |
| `items[].steps` | array of object | yes |   |   |
| `items[].steps[].id` | string | yes |   |   |
| `items[].steps[].name` | string | yes |   |   |
| `items[].steps[].type` | `"open"`, `"won"`, `"lost"` | yes |   |   |
| `items[].steps[].position` | number | yes |   |   |
| `items[].steps[].movesOn` | string or null | yes |   |   |
| `items[].steps[].quietDays` | number | yes |   |   |
| `items[].open` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `items[].onSteps` | map of integer | yes |   |   |

### board

One pipeline's board: its steps and endings in order and every card on it, each with the person's name and contact details, the step, who looks after it, the last note, its source, when it reached the step, what moved it there, its next follow-up, whether the person replied, and for how many days it has been quiet (no contact for longer than its step allows). Name a pipeline by its id, or by the id of a card on it: openCard then says which card. With neither, the first pipeline. Cards that ended more than 30 days ago are left out. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `pipelineId` | string |   | min length 1, max length 100 | A pipelines.pipeline id, or a pipelines.card id for the board that card is on |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `pipelines` | array of object | yes |   |   |
| `pipelines[].id` | string | yes |   |   |
| `pipelines[].name` | string | yes |   |   |
| `pipeline` | object or null | yes |   |   |
| `pipeline.id` | string | yes |   |   |
| `pipeline.name` | string | yes |   |   |
| `pipeline.newCardsGoTo` | string or null | yes |   |   |
| `pipeline.oneCardFor` | `"person"`, `"record"` | yes |   |   |
| `pipeline.steps` | array of object | yes |   |   |
| `pipeline.steps[].id` | string | yes |   |   |
| `pipeline.steps[].name` | string | yes |   |   |
| `pipeline.steps[].type` | `"open"`, `"won"`, `"lost"` | yes |   |   |
| `pipeline.steps[].position` | number | yes |   |   |
| `pipeline.steps[].movesOn` | string or null | yes |   |   |
| `pipeline.steps[].quietDays` | number | yes |   |   |
| `cards` | array of object | yes |   |   |
| `cards[].id` | string | yes |   |   |
| `cards[].person` | object | yes |   |   |
| `cards[].person.id` | string | yes |   |   |
| `cards[].person.name` | string | yes |   |   |
| `cards[].person.firstName` | string or null | yes |   |   |
| `cards[].person.mobile` | string or null | yes |   |   |
| `cards[].person.email` | string or null | yes |   |   |
| `cards[].person.instagram` | string or null | yes |   |   |
| `cards[].pipelineId` | string | yes |   |   |
| `cards[].stepId` | string or null | yes |   |   |
| `cards[].status` | `"open"`, `"won"`, `"lost"` | yes |   |   |
| `cards[].ownerId` | string or null | yes |   |   |
| `cards[].sourceId` | string or null | yes |   |   |
| `cards[].source` | string or null | yes |   |   |
| `cards[].note` | string or null | yes |   |   |
| `cards[].stepSince` | string or null | yes |   |   |
| `cards[].movedBy` | `"hand"`, `"itself"` | yes |   |   |
| `cards[].movedWhy` | string or null | yes |   |   |
| `cards[].lastContactAt` | string or null | yes |   |   |
| `cards[].about` | object or null | yes |   |   |
| `cards[].about.object` | string | yes |   |   |
| `cards[].about.id` | string | yes |   |   |
| `cards[].group` | string | yes |   |   |
| `cards[].createdAt` | string or null | yes |   |   |
| `cards[].next` | object or null | yes |   |   |
| `cards[].next.id` | string | yes |   |   |
| `cards[].next.kind` | `"text"`, `"task"` | yes |   |   |
| `cards[].next.dueAt` | string | yes |   |   |
| `cards[].next.held` | boolean | yes |   |   |
| `cards[].replied` | boolean | yes |   |   |
| `cards[].quietDays` | integer or null | yes |   |   |
| `openCard` | string or null | yes |   |   |
| `more` | boolean | yes |   |   |
| `now` | string | yes |   |   |

### card

One card: the person and their contact details, the step, who looks after it, the last note, its source, and its history (moves, notes and contacts staff logged), newest first. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `cardId` | string | yes | min length 1, max length 100 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `card` | object | yes |   |   |
| `card.id` | string | yes |   |   |
| `card.person` | object | yes |   |   |
| `card.person.id` | string | yes |   |   |
| `card.person.name` | string | yes |   |   |
| `card.person.firstName` | string or null | yes |   |   |
| `card.person.mobile` | string or null | yes |   |   |
| `card.person.email` | string or null | yes |   |   |
| `card.person.instagram` | string or null | yes |   |   |
| `card.pipelineId` | string | yes |   |   |
| `card.stepId` | string or null | yes |   |   |
| `card.status` | `"open"`, `"won"`, `"lost"` | yes |   |   |
| `card.ownerId` | string or null | yes |   |   |
| `card.sourceId` | string or null | yes |   |   |
| `card.source` | string or null | yes |   |   |
| `card.note` | string or null | yes |   |   |
| `card.stepSince` | string or null | yes |   |   |
| `card.movedBy` | `"hand"`, `"itself"` | yes |   |   |
| `card.movedWhy` | string or null | yes |   |   |
| `card.lastContactAt` | string or null | yes |   |   |
| `card.about` | object or null | yes |   |   |
| `card.about.object` | string | yes |   |   |
| `card.about.id` | string | yes |   |   |
| `card.group` | string | yes |   |   |
| `card.createdAt` | string or null | yes |   |   |
| `card.next` | object or null | yes |   |   |
| `card.next.id` | string | yes |   |   |
| `card.next.kind` | `"text"`, `"task"` | yes |   |   |
| `card.next.dueAt` | string | yes |   |   |
| `card.next.held` | boolean | yes |   |   |
| `card.replied` | boolean | yes |   |   |
| `card.quietDays` | integer or null | yes |   |   |
| `steps` | array of object | yes |   |   |
| `steps[].id` | string | yes |   |   |
| `steps[].name` | string | yes |   |   |
| `steps[].type` | `"open"`, `"won"`, `"lost"` | yes |   |   |
| `steps[].position` | number | yes |   |   |
| `steps[].movesOn` | string or null | yes |   |   |
| `steps[].quietDays` | number | yes |   |   |
| `pipeline` | string | yes |   |   |
| `history` | array of object | yes |   |   |
| `history[].id` | string | yes |   |   |
| `history[].kind` | `"moved"`, `"note"`, `"call"`, `"email"`, `"message"`, `"other"` | yes |   |   |
| `history[].words` | string | yes |   |   |
| `history[].by` | string or null | yes |   |   |
| `history[].at` | string | yes |   |   |
| `now` | string | yes |   |   |

### cardsAbout

Where records stand on the pipelines that have a card for each record: for each record given (an object and an id), its card with the pipeline's and the step's name, since when it is there and who looks after it. A record with no card is left out. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `records` | array of object | yes | at least 1, at most 50 |   |
| `records[].object` | string | yes | min length 1, max length 100 |   |
| `records[].id` | string | yes | min length 1, max length 100 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].pipelineId` | string | yes |   |   |
| `items[].pipeline` | string | yes |   |   |
| `items[].step` | string or null | yes |   |   |
| `items[].status` | `"open"`, `"won"`, `"lost"` | yes |   |   |
| `items[].stepSince` | string or null | yes |   |   |
| `items[].ownerId` | string or null | yes |   |   |
| `items[].about` | object | yes |   |   |
| `items[].about.object` | string | yes |   |   |
| `items[].about.id` | string | yes |   |   |
| `now` | string | yes |   |   |

### cardAdd

Adds an enquiry: puts a person on a pipeline's step. Give an existing person's id, or a new person's first name with one way to reach them (a mobile, an email or an Instagram name); an email someone already holds is that person, and someone who may already be on file (same name, same phone) is refused with the people it may be until confirmNew is true. With no step, the source's starting step, else the pipeline's first. A person already on that pipeline keeps their one card, which moves to the step. Starts the step's follow-ups. Returns the card and the person.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | An existing person |
| `person` | object |   |   | A new person, when personId is not given |
| `person.firstName` | string | yes | min length 1, max length 100 | Their first name |
| `person.lastName` | string |   | max length 100 | Their last name, if known |
| `person.mobile` | string |   | max length 50 |   |
| `person.email` | string |   | max length 320 |   |
| `person.instagram` | string |   | max length 100 | Their Instagram name, with or without the @ |
| `pipelineId` | string |   | min length 1, max length 100 |   |
| `stepId` | string |   | min length 1, max length 100 |   |
| `sourceId` | string |   | min length 1, max length 100 | A pipelines.source id |
| `note` | string |   | max length 2000 |   |
| `confirmNew` | boolean |   | default `false` | True once a person has checked the possible duplicates and this is someone new |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `cardId` | string or null | yes |   |   |
| `personId` | string | yes |   |   |
| `personCreated` | boolean | yes |   |   |
| `cardCreated` | boolean | yes |   |   |
| `stepId` | string or null | yes |   |   |
| `step` | string or null | yes |   |   |

### cardMove

Moves a card to another step or ending of its pipeline, by hand. What was still due from the step it leaves is stopped and the new step's follow-ups are lined up; an ending closes the card. Returns the step it came from, so the move can be undone by moving it back.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `cardId` | string | yes | min length 1, max length 100 |   |
| `stepId` | string | yes | min length 1, max length 100 | A step or ending of the card's pipeline |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `cardId` | string | yes |   |   |
| `from` | string or null | yes |   |   |
| `to` | string | yes |   |   |
| `step` | string | yes |   |   |
| `moved` | boolean | yes |   |   |

### cardUpdate

Changes who looks after a card, or adds a note to it. A note becomes the card's last note and a line in the card's and the person's history.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `cardId` | string | yes | min length 1, max length 100 |   |
| `ownerId` | string or null |   |   | A staff user, or null |
| `note` | string |   | min length 1, max length 2000 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `cardId` | string | yes |   |   |

### contactLog

Records that a staff member contacted the person on a card by a call, an email or an Instagram message: a line in the card's history, and the card is no longer quiet. A text is not logged here: texts are sent from the conversation and kept there.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `cardId` | string | yes | min length 1, max length 100 |   |
| `kind` | `"call"`, `"email"`, `"message"` | yes |   |   |
| `words` | string |   | max length 500 | What was said, in a few words |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `cardId` | string | yes |   |   |
| `at` | string | yes |   |   |

### pipelineSave

Saves a pipeline as a whole: its name, its steps in order and where a card ends, each with what moves a card there (and, for a step, after how many days without contact a card is quiet), and who new cards go to. With no id, a new pipeline. A step left out is removed, which is refused while cards are on it (a person removes one with stepRemove, which does not wait for approval). Returns the pipeline with its steps' ids.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string |   | min length 1, max length 100 |   |
| `name` | string | yes | min length 1, max length 100 |   |
| `steps` | array of object | yes | at least 1, at most 12 |   |
| `steps[].id` | string |   | min length 1, max length 100 | An existing step; left out, a new one |
| `steps[].name` | string | yes | min length 1, max length 100 |   |
| `steps[].movesOn` | string or null |   | default `null` | What moves a card here by itself (a move's id); null: when someone moves it |
| `steps[].quietDays` | integer |   | ≥ -9007199254740991, ≤ 9007199254740991, default `0` |   |
| `ends` | array of object | yes | at least 1, at most 6 |   |
| `ends[].id` | string |   | min length 1, max length 100 | An existing step; left out, a new one |
| `ends[].name` | string | yes | min length 1, max length 100 |   |
| `ends[].movesOn` | string or null |   | default `null` | What moves a card here by itself (a move's id); null: when someone moves it |
| `ends[].type` | `"won"`, `"lost"` |   | default `"lost"` |   |
| `newCardsGoTo` | string or null |   |   |   |
| `oneCardFor` | `"person"`, `"record"` |   |   | A new pipeline only: a card for each person, or for each record (a quote) |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |
| `name` | string | yes |   |   |
| `newCardsGoTo` | string or null | yes |   |   |
| `oneCardFor` | `"person"`, `"record"` | yes |   |   |
| `steps` | array of object | yes |   |   |
| `steps[].id` | string | yes |   |   |
| `steps[].name` | string | yes |   |   |
| `steps[].type` | `"open"`, `"won"`, `"lost"` | yes |   |   |
| `steps[].position` | number | yes |   |   |
| `steps[].movesOn` | string or null | yes |   |   |
| `steps[].quietDays` | number | yes |   |   |

### stepRemove

Removes a step or an ending from its pipeline. Cards on it move to moveCardsTo, another step of that pipeline (for an ending, another ending); without it, refused while cards are on it. Its follow-ups stop with it.

|  |  |
| --- | --- |
| Risk | `destructive` |
| Audiences | `staff` |
| Permission | `pipelines:setup` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `stepId` | string | yes | min length 1, max length 100 |   |
| `moveCardsTo` | string |   | min length 1, max length 100 | The step its cards move to, when it has any |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `removed` | boolean | yes |   |   |
| `moved` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |

### sources

Lists the sources people arrive from (a website form, a walk-in, a phone call), each with whether staff add people from it or they arrive by themselves, the step a new person starts on, and how many cards came from it in the last 30 days. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].how` | `"staff"`, `"itself"` | yes |   |   |
| `items[].startStepId` | string or null | yes |   |   |
| `items[].thisMonth` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |

### sourceSave

Adds a source staff pick when they add a person, or changes a source's name or the step a new person from it starts on (null: not on a pipeline).

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string |   | min length 1, max length 100 |   |
| `name` | string |   | min length 1, max length 100 |   |
| `startStepId` | string or null |   |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

### moves

Lists what moves a card to a step by itself, in the business's words (“when they accept a quote”), each with the signals that count as it. A signal is something an installed pack says happens to a person (journey.signals lists them). Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].key` | string or null | yes |   |   |
| `items[].signals` | array of string | yes |   |   |

### moveSave

Adds something that moves a card by itself, or changes its name or the signals that count as it (each &lt;pack&gt;.&lt;name&gt;, from journey.signals; any one of them moves the card). Steps that use it follow the change.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string |   | min length 1, max length 100 |   |
| `name` | string | yes | min length 1, max length 100 |   |
| `signals` | array of string | yes | at least 1, at most 12 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes |   |   |

### moveRemove

Removes something that moves a card by itself. Refused while a step uses it: choose another for that step first.

|  |  |
| --- | --- |
| Risk | `destructive` |
| Audiences | `staff` |
| Permission | `pipelines:setup` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 100 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `removed` | boolean | yes |   |   |

### templates

Lists the templates a pipeline can be started from: each one's steps and endings, the key of what moves a card to each (a move's key) and the follow-ups offered with a step. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].oneCardFor` | `"person"`, `"record"` | yes | default `"person"` |   |
| `items[].steps` | array of object | yes |   |   |
| `items[].steps[].name` | string | yes |   |   |
| `items[].steps[].move` | string |   |   |   |
| `items[].steps[].quietDays` | number |   |   |   |
| `items[].steps[].ownMatter` | boolean |   |   |   |
| `items[].steps[].followUps` | array of object |   |   |   |
| `items[].steps[].followUps[].after` | number | yes |   |   |
| `items[].steps[].followUps[].kind` | `"text"`, `"task"` | yes |   |   |
| `items[].steps[].followUps[].words` | string | yes |   |   |
| `items[].ends` | array of object | yes |   |   |
| `items[].ends[].name` | string | yes |   |   |
| `items[].ends[].move` | string |   |   |   |
| `items[].ends[].type` | `"won"`, `"lost"` | yes |   |   |

### audience

Works out who a campaign would go to: the people with an open card on a pipeline (and, if given, on one step of it), narrowed to one source if given. Each comes with what they are on (“Enquiries: New”). It only lists people: the host decides, person by person, who may be sent to. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `pipelineId` | string |   | min length 1, max length 100 |   |
| `stepId` | string |   | min length 1, max length 100 |   |
| `sourceId` | string |   | min length 1, max length 100 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of object | yes |   |   |
| `people[].id` | string | yes |   |   |
| `people[].name` | string | yes |   |   |
| `people[].firstName` | string or null | yes |   |   |
| `people[].mobile` | string or null | yes |   |   |
| `people[].email` | string or null | yes |   |   |
| `people[].instagram` | string or null | yes |   |   |
| `people[].about` | string | yes |   |   |
| `more` | boolean | yes |   |   |

## Automations

### cardAdded

**Start a new card's follow-ups.** When a card is made, by a person, an enquiry form or a booking, lines up the follow-ups of the step it starts on.

|  |  |
| --- | --- |
| Trigger | record on pipelines.card (created) |
| Steps | `follow` Line up the step's follow-ups |

### cardMoved

**Change a moved card's follow-ups.** When a card moves to another step, stops what was still due from the step it left and lines up the new step's follow-ups. An ending stops them.

|  |  |
| --- | --- |
| Trigger | fieldChanged on pipelines.card, field step |
| Steps | `follow` Stop the old follow-ups and line up the new |

### cardRemoved

**Stop a deleted card's follow-ups.** When a card is deleted, stops everything still lined up for it, so nobody is texted or chased about a card that is gone.

|  |  |
| --- | --- |
| Trigger | record on pipelines.card (deleted) |
| Steps | `stop` Stop what was lined up for the card |

### signalled

**Move a card when something happens to its person.** When something an installed pack names happens to a person (a booking made, a quote accepted), moves their card to the next step that waits for it, or starts one on a pipeline whose first step does.

|  |  |
| --- | --- |
| Trigger | signal |
| Steps | `move` Move the person's card |

## Core operations it may call

The operations its code may call through `ctx.ops`, as its manifest asks for them.

- [`activity.log`](/reference/operations/activity/#activitylog)
- [`activity.listForRecord`](/reference/operations/activity/#activitylistforrecord)
- [`followUp.start`](/reference/operations/followup/#followupstart)
- [`followUp.stop`](/reference/operations/followup/#followupstop)
- [`followUp.forGroups`](/reference/operations/followup/#followupforgroups)
- [`journey.signals`](/reference/operations/journey/#journeysignals)

Host modules it asks for: `ops`, `log`.
