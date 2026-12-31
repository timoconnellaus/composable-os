---
title: "Bookings: data model"
sidebar:
  label: "Data model"
  order: 1
editUrl: false
---

A general pack: a business of another kind installs it unchanged. It requires no domain pack.

It requires no other pack.

## Class type (`bookings.classtype`)

A kind of class (Strength, Yoga, Kids): what a series and its classes are of, with its booking rules when they differ from the organisation's.

|  |  |
| --- | --- |
| Plural | Class types |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `bookings` |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`public`](/reference/behaviours/#public), [`customerVia`](/reference/behaviours/#customervia), [`ages`](/reference/behaviours/#ages), [`bring`](/reference/behaviours/#bring), [`needs`](/reference/behaviours/#needs) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `order` | `number` | Order |   |   |   |
| `stream` | `relation` | Stream |   | to `bookings.stream` |   |
| `labels` | `relation` | Labels |   | to `bookings.label`, many | Your own words for it (Beginner, Low impact): customers filter by them. |
| `online` | `select` | Where |   | one of `in_person`, `also`, `only` | Whether its classes are joined online too, or only. Empty: here. |
| `onlineLink` | `url` | Online link |   | a person's to change | The link its classes are joined with. Only customers booked into a class are given it, shortly before the class starts. |
| `offWebsite` | `boolean` | Hide from the website |   | a person's to change | Visitors to the website do not see its classes. Signed-in customers still do. |
| `colour` | `text` | Colour |   |   | How its classes show on the timetable, e.g. #2f6fed. |
| `opensDays` | `number` | Booking opens (days before) |   | min 0; max 365; a person's to change | Customers may book this many days before a class. Empty: the organisation's setting. |
| `opensMinute` | `number` | Booking opens at |   | min 0; max 1439; a person's to change | The time of day booking opens, in minutes after local midnight (480 is 8:00 am). Empty: the organisation's setting; empty there too, the time the class starts. |
| `closesMinutes` | `number` | Booking closes (minutes before) |   | min 0; max 10080; a person's to change | Customers may book until this many minutes before a class starts (0: until it starts). Empty: the organisation's setting. |
| `lateMinutes` | `number` | Late cancel from (minutes before) |   | min 0; max 10080; a person's to change | A cancel this close to the start or closer is late and keeps the class it used. Empty: the organisation's setting. |
| `nightBeforeMinute` | `number` | Night before: classes starting before |   | min 0; max 1439; a person's to change | Its classes starting before this time are free to cancel until a time the night before. In minutes after midnight (600 is 10:00 am). Empty: the organisation's setting. |
| `nightCutoffMinute` | `number` | Night before: free until |   | min 0; max 1439; a person's to change | The time the night before, in minutes after midnight (1,260 is 9:00 pm). Empty: the organisation's setting. |
| `afterFree` | `select` | Cancelling after that |   | one of `uses`, `no`; a person's to change | Whether customers may still cancel its classes late. Staff always can. Empty: the organisation's setting. |
| `lateFee` | `number` | Late cancel fee |   | min 0; max 1000; a person's to change | What a late cancel costs on top of the class, on the next payment. Empty: the organisation's setting; 0: nothing. |
| `noShowFee` | `number` | No-show fee |   | min 0; max 1000; a person's to change | What not turning up costs on top of the class, on the next payment. Empty: the organisation's setting; 0: nothing. |
| `promotionMinutes` | `number` | Waitlist stops (minutes before) |   | min 0; max 10080; a person's to change | Nobody is moved in from the waitlist after this: a place freed later goes to whoever books first. Empty: the organisation's setting. |
| `waitlistWay` | `select` | When a place comes free, it |   | one of `next`, `ask`, `all`; a person's to change | Before the waitlist stops. The next person is booked in without being asked; or is asked, and the place is kept for them while they decide; or everyone waiting is told, and the first to say yes has it. Empty: the organisation's setting. |
| `answerMinutes` | `number` | Time to say yes (minutes) |   | min 5; max 2880; a person's to change | How long someone asked about a place has to say yes, before the next person is asked. It is never longer than the waitlist itself runs. Empty: the organisation's setting. |
| `waitlistMost` | `number` | Most on the waitlist |   | min 1; max 200; a person's to change | Once this many are waiting for a class, customers cannot join its waitlist. Staff still can add someone. Empty: the organisation's setting. |
| `checkInOpensMinutes` | `number` | Check-in opens (minutes before) |   | min 0; max 1440; a person's to change | How long before the start people can check in, and a list can be ticked. Empty: the organisation's setting. |
| `checkInClosesMinutes` | `number` | Check-in closes (minutes after the start) |   | min 0; max 1440; a person's to change | How long after the start people can still check themselves in. After it they are sent to the desk. Staff can always tick somebody. Empty: the organisation's setting. |
| `giveAwayMinutes` | `number` | Give the place away (minutes before) |   | min 0; max 120; a person's to change | The place of somebody who has not checked in by this long before the start goes to the waitlist by its own rule, and to anyone at the desk. The reminder says so. Never before check-in has been open for 5 minutes. Empty: the organisation's setting. 0: never. |
| `smallClassFewer` | `number` | Too few people: fewer than |   | min 0; max 100; a person's to change | A class with fewer people booked than this is called off, or staff are asked. Empty: the organisation's setting. 0: never. |
| `smallClassMinutes` | `number` | Too few people: looked at (minutes before) |   | min 0; max 10080; a person's to change | How long before the start that is looked at. People are told then, never later. Empty: the organisation's setting. |
| `smallClassThen` | `select` | Too few people: then |   | one of `ask`, `cancel`; a person's to change | Whether the host cancels it by itself, or asks staff on Today. Empty: the organisation's setting. |
| `coachPlaces` | `number` | Places for each staff member |   | min 0; max 500; a person's to change | The most people for each staff member on a class. Another staff member on it adds as many. A class takes no more than its own places, and nobody books one that no staff member gives yet. Empty: the organisation's setting. 0: only the class's own places count. |
| `youngUnder` | `number` | Younger children: under (years) |   | min 0; max 17; a person's to change | Children under this age have a number of their own for each staff member. Empty: everyone counts the same. |
| `youngCoachPlaces` | `number` | Younger children for each staff member |   | min 1; max 100; a person's to change | How many children under that age one staff member can look after. A child whose age is not known counts as one of them. |
| `staffPlaces` | `number` | Places kept for staff |   | min 0; max 500; a person's to change | Places only staff can book, until they are let go. Empty: the organisation's setting. 0: none. |
| `staffPlacesMinutes` | `number` | Places kept for staff: let go (minutes before) |   | min 0; max 10080; a person's to change | How long before the start places kept for staff are open to everyone. Empty: the organisation's setting. |
| `turnUp` | `boolean` | Just turn up |   | a person's to change | Nobody books its classes. They are on the timetable without a button, and staff tick in whoever comes. |
| `reminderMinutes` | `number` | Reminder (minutes before) |   | min 0; max 2880; a person's to change | When customers booked into a class are emailed a reminder, at most two days before. Empty: the organisation's setting. |
| `dropInPrice` | `number` | Drop-in price |   | min 0; max 100000; a person's to change | What one class costs someone paying for it on the website, in the organisation's currency. Empty: the organisation's setting; empty there too, no drop-ins. |
| `memberPrice` | `currency` | Price for people on a plan |   | min 0; a person's to change | What one class costs someone on a plan that doesn't cover it. 0 is free for them. Empty: the same price. |
| `staffOnly` | `boolean` | Booked by staff only |   | a person's to change | Customers cannot book its classes themselves; staff book them in. |
| `askFirst` | `boolean` | Ask first |   | a person's to change | Customers ask for a place in its classes, and staff say yes or no on Today. |
| `makeUps` | `boolean` | Missed classes can be made up |   | a person's to change | When Class settings gives make-ups for chosen class types only. |
| `makeUpIn` | `relation` | Make-ups can also be used in |   | to `bookings.classtype`, many; a person's to change | Other class types a make-up for one of these may be used in, of the same level. Empty: this class type only. |
| `freeFirst` | `boolean` | Free for a first visit |   | a person's to change | Someone who has never been can book one of its classes free, when Class settings gives a free class for chosen class types only. |
| `agesFrom` | `number` | Ages from |   | min 0; max 120; a person's to change | The youngest it is for. Empty: no youngest. |
| `agesTo` | `number` | Ages to |   | min 0; max 120; a person's to change | The oldest it is for, included. Empty: no oldest. |
| `agesIn` | `select` | Ages in |   | one of `years`, `months`; a person's to change | Years, or months for little ones. Empty: years. |
| `adultUnder` | `number` | An adult with them under |   | min 0; max 18; a person's to change | Under this age an adult must be with them. 0: nobody needs one. Empty: the organisation's setting (Settings, Ages and families). |
| `adultMost` | `number` | Children for each adult |   | min 1; max 20; a person's to change | The most children one adult can bring. Empty: the organisation's setting. |
| `adultPlace` | `select` | The adult |   | one of `stays`, `place`; a person's to change | Whether the adult takes a place of their own. Empty: the organisation's setting. |
| `bookingTick` | `text` | A tick when booking |   | a person's to change | Your own words someone ticks before they book (Toilet trained). Empty: nothing to tick. |
| `watchers` | `boolean` | People can come to watch |   |   | Said on the class. Someone watching takes no place and is not booked. |
| `watchersNote` | `text` | What it says about watching |   |   | One adult can watch from the side. Empty: that people can come to watch. |
| `gear` | `relation` | Gear |   | to `bookings.gear`, many | What people need for it. They say how they have each while they book. |
| `goodToKnow` | `document` | Good to know |   |   | Short lines people read before they book and in their reminder. A line may have a time: No shaving in the 12 hours before, Arrive 10 minutes early. |
| `needs` | `document` | Needs |   | a person's to change | What someone must have first: levels (this or higher, or no higher than `upTo`) and skills, all of them or any one (`match`), for everyone or only people under an age (`under`) or new since a day (`since`). needs.choices lists what can be asked for. Empty: nothing. |
| `rosterBeforeMinutes` | `number` | Set-up minutes (pay) |   | min 0; max 240; a person's to change | Minutes before each class counted in its staff member's pay hours (set-up). Empty: none. They never stop a staff member taking the class before. |
| `rosterAfterMinutes` | `number` | Pack-down minutes (pay) |   | min 0; max 240; a person's to change | Minutes after each class counted in its staff member's pay hours (pack-down). Empty: none. They never stop a staff member taking the class after. |

### Relations

- `stream` → `bookings.stream`
- `labels` → `bookings.label` (many)
- `makeUpIn` → `bookings.classtype` (many)
- `gear` → `bookings.gear` (many)

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New class type",
    "fields": [
      "name",
      "colour"
    ]
  },
  "public": {
    "read": [
      "name",
      "order",
      "stream",
      "labels",
      "online",
      "agesFrom",
      "agesTo",
      "agesIn",
      "adultUnder",
      "adultMost",
      "adultPlace",
      "bookingTick",
      "needs",
      "askFirst",
      "turnUp",
      "watchers",
      "watchersNote"
    ],
    "when": [
      {
        "field": "staffOnly",
        "is": false
      },
      {
        "field": "offWebsite",
        "is": false,
        "visitorsOnly": true
      }
    ]
  },
  "customerVia": {
    "from": "bookings.booking",
    "field": "classType",
    "read": [
      "name",
      "order",
      "stream",
      "labels",
      "online",
      "agesFrom",
      "agesTo",
      "agesIn",
      "adultUnder",
      "adultMost",
      "adultPlace",
      "bookingTick",
      "needs",
      "askFirst",
      "turnUp",
      "watchers",
      "watchersNote"
    ]
  },
  "ages": {
    "from": "agesFrom",
    "to": "agesTo",
    "in": "agesIn",
    "adult": {
      "under": "adultUnder",
      "most": "adultMost",
      "place": "adultPlace"
    },
    "tick": "bookingTick"
  },
  "bring": {
    "gear": "gear",
    "know": "goodToKnow"
  },
  "needs": {
    "field": "needs"
  }
}
```

</details>

## Stream (`bookings.stream`)

A group of classes (Strength, Mobility, Gymnastics): its name, and the colour and icon its classes show in on the timetable. A class type is in one stream at most.

|  |  |
| --- | --- |
| Plural | Streams |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `bookings` |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`unique`](/reference/behaviours/#unique), [`public`](/reference/behaviours/#public) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `colour` | `select` | Colour |   | one of `purple`, `indigo`, `blue`, `sky`, `teal`, `green`, `lime`, `yellow`, `orange`, `pink`, `brown`, `grey` |   |
| `icon` | `select` | Icon |   | one of `weight`, `dumbbell`, `arm`, `person`, `flame`, `timer`, `heart`, `bike`, `feet`, `waves`, `flower`, `leaf`, `moon`, `mountain`, … |   |
| `order` | `number` | Order |   | min 0 |   |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New stream",
    "fields": [
      "name",
      "colour",
      "icon"
    ]
  },
  "unique": [
    {
      "fields": [
        "name"
      ]
    }
  ],
  "public": {
    "read": [
      "name",
      "colour",
      "icon"
    ]
  }
}
```

</details>

## Label (`bookings.label`)

Your own word for a class (Beginner, Low impact, Silent). Customers see it on the class and filter the timetable by it.

|  |  |
| --- | --- |
| Plural | Labels |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `bookings` |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`unique`](/reference/behaviours/#unique), [`public`](/reference/behaviours/#public) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New label",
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
  ],
  "public": {
    "read": [
      "name"
    ]
  }
}
```

</details>

## Room (`bookings.room`)

Where classes are held, and what customers book for themselves.

|  |  |
| --- | --- |
| Plural | Rooms |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `bookings` |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`bring`](/reference/behaviours/#bring), [`keepsHours`](/reference/behaviours/#keepshours), [`located`](/reference/behaviours/#located), [`ages`](/reference/behaviours/#ages), [`needs`](/reference/behaviours/#needs), [`public`](/reference/behaviours/#public) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `location` | `relation` | Location | yes | to `location` | The location it is at. |
| `places` | `number` | Places |   | min 0 | The most the room holds: a guide for staff, not a limit on a class. |
| `exclusive` | `boolean` | One booking at a time |   | default `false` | Nothing else can be booked in this room while a class is in it. Turning it on is refused while two classes still to come overlap in it. |
| `hours` | `select` | Open |   | one of `business`, `staffed`, `own` | When people can use the room. Set hours of its own on Settings, Opening hours. |
| `about` | `longText` | About it |   |   |   |
| `photo` | `image` | Photo |   |   |   |
| `bookable` | `boolean` | Customers can book it |   | default `false`; a person's to change | Customers book it themselves in the app and on the website. While it is on, a class or a one to one never shares it with anything else. Turning it on is refused while two things still to come overlap in it. |
| `byPlace` | `boolean` | Booked by the place |   | default `false`; a person's to change | On: people who booked separately share it, up to the most people. Off: one booking has the whole room. |
| `most` | `number` | Most people |   | default `2`; min 1; max 1000; a person's to change | The most in it at once, or in one booking of the whole room. |
| `step` | `number` | Starts every (minutes) |   | default `30`; min 15; max 60 | 15, 30 or 60: on the hour and every this many minutes after it. |
| `keepFree` | `number` | Kept free after (minutes) |   | default `0`; min 0; max 240 | Kept free after each booking, to clean or to change over. |
| `aheadDays` | `number` | Book up to (days ahead) |   | default `14`; min 0; max 365; a person's to change | How far ahead customers book it. |
| `mostDay` | `number` | Most a day |   | default `1`; min 1; max 1000; a person's to change | How many times one person books it in a day. Empty: any number. |
| `mostWeek` | `number` | Most a week |   | min 1; max 1000; a person's to change | How many times one person books it in a week. Empty: any. |
| `backToBack` | `boolean` | Back to back |   | default `false`; a person's to change | Whether one person may book two times straight after each other. |
| `changeMinutes` | `number` | Free to cancel or move until (minutes before) |   | default `240`; min 0; max 10080; a person's to change | After that, customers cannot cancel or move it themselves (240: 4 hours before). |
| `payThere` | `boolean` | Can be paid for at the business |   | default `true`; a person's to change | Someone whose plan does not include it books it and pays its price when they come. Off: only a plan that includes it books it. |
| `owable` | `formula` | Booked now, paid for later |   |   |   |
| `agesFrom` | `number` | Ages from |   | min 0; max 120; a person's to change | The youngest it is for. Empty: no youngest. |
| `agesTo` | `number` | Ages to |   | min 0; max 120; a person's to change | The oldest it is for, included. Empty: no oldest. |
| `agesIn` | `select` | Ages in |   | one of `years`, `months`; a person's to change | Years, or months for little ones. Empty: years. |
| `adultUnder` | `number` | An adult with them under |   | min 0; max 18; a person's to change | Under this age an adult must be with them. 0: nobody needs one. Empty: the organisation's setting (Settings, Ages and families). |
| `adultMost` | `number` | Children for each adult |   | min 1; max 20; a person's to change | The most children one adult can bring. Empty: the organisation's setting. |
| `adultPlace` | `select` | The adult |   | one of `stays`, `place`; a person's to change | Whether the adult takes a place of their own. Empty: the organisation's setting. |
| `bookingTick` | `text` | A tick when booking |   | a person's to change | Your own words someone ticks before they book (Toilet trained). Empty: nothing to tick. |
| `needs` | `document` | Needs |   | a person's to change | What someone must have first: levels (this or higher, or no higher than `upTo`) and skills, all of them or any one (`match`), for everyone or only people under an age (`under`) or new since a day (`since`). needs.choices lists what can be asked for. Empty: nothing. |
| `notes` | `longText` | Notes |   |   |   |
| `gear` | `relation` | Gear |   | to `bookings.gear`, many | What people need for it. They say how they have each while they book. |
| `goodToKnow` | `document` | Good to know |   |   | Short lines people read before they book and in their reminder. A line may have a time: No shaving in the 12 hours before, Arrive 10 minutes early. |

### Relations

- `location` → `location`
- `gear` → `bookings.gear` (many)

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New room",
    "fields": [
      "name",
      "location",
      "places",
      "exclusive",
      "hours"
    ]
  },
  "bring": {
    "gear": "gear",
    "know": "goodToKnow"
  },
  "keepsHours": {
    "field": "hours"
  },
  "located": {
    "field": "location",
    "copied": true
  },
  "ages": {
    "from": "agesFrom",
    "to": "agesTo",
    "in": "agesIn",
    "adult": {
      "under": "adultUnder",
      "most": "adultMost",
      "place": "adultPlace"
    },
    "tick": "bookingTick"
  },
  "needs": {
    "field": "needs"
  },
  "public": {
    "read": [
      "name",
      "location",
      "hours",
      "about",
      "photo",
      "bookable",
      "byPlace",
      "most",
      "changeMinutes",
      "payThere",
      "agesFrom",
      "agesTo",
      "agesIn",
      "adultUnder",
      "adultMost",
      "adultPlace",
      "bookingTick",
      "needs"
    ]
  }
}
```

</details>

## Gear (`bookings.gear`)

A thing people need for a class, a one to one or a room (grip socks, a towel): whether they must have it, and whether they can borrow or buy it.

|  |  |
| --- | --- |
| Plural | Gear |
| Title field | `name` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`gear`](/reference/behaviours/#gear), [`unique`](/reference/behaviours/#unique) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `must` | `boolean` | Must have |   | default `false`; a person's to change | Nobody books without saying how they have it. Off: it is nice to have. |
| `borrow` | `boolean` | Can be borrowed |   | default `false`; a person's to change |   |
| `borrowPrice` | `number` | Borrow price |   | min 0; max 10000; a person's to change | What borrowing it costs, in the organisation's currency. Empty: free. |
| `start` | `select` | Everybody starts on |   | one of `none`, `borrow`, `buy`; default `"none"`; a person's to change | What is picked for them before they say. They can always change it to their own. |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "gear": {
    "must": "must",
    "borrow": "borrow",
    "borrowPrice": "borrowPrice",
    "start": "start",
    "buy": "buy",
    "lend": "lend",
    "freeWith": "freeWith"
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

## House rule (`bookings.houserule`)

One line people keep to (Re-rack your weights), everywhere, in one room or on one class type. Customers read them in Account and on the class.

|  |  |
| --- | --- |
| Plural | House rules |
| Title field | `rule` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`public`](/reference/behaviours/#public) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `rule` | `text` | Rule | yes |   |   |
| `more` | `text` | A sentence more |   |   | Why, or how. Empty: the rule says enough. |
| `room` | `relation` | Only in this room |   | to `bookings.room` | Empty, with no class type: it shows everywhere. |
| `classType` | `relation` | Only on this class type |   | to `bookings.classtype` |   |
| `order` | `number` | Order |   | min 0 |   |

### Relations

- `room` → `bookings.room`
- `classType` → `bookings.classtype`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "public": {
    "read": [
      "rule",
      "more",
      "room",
      "classType",
      "order"
    ]
  }
}
```

</details>

## Room length (`bookings.roomlength`)

One length a room can be booked for, with its prices.

|  |  |
| --- | --- |
| Plural | Room lengths |
| Title field | `title` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`public`](/reference/behaviours/#public), [`customerVia`](/reference/behaviours/#customervia) |
| Indexes | `room, minutes` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `room` | `relation` | Room | yes | to `bookings.room` |   |
| `minutes` | `number` | Length (minutes) | yes | min 5; max 1440 |   |
| `price` | `currency` | Customers pay |   | min 0; a person's to change | What someone with a membership pays when their plan does not include it. 0: free. Empty: they cannot buy it. |
| `otherPrice` | `currency` | Everyone else pays |   | min 0; a person's to change | What someone with no membership pays. 0: free. Empty: they cannot book it. |
| `extraPrice` | `currency` | Each extra person |   | min 0; a person's to change | Added for each person after the first. Empty: nothing more for the whole room, and the same price again for each place when it is booked by the place. |

### Relations

- `room` → `bookings.room`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "public": {
    "read": [
      "title",
      "room",
      "minutes",
      "price",
      "otherPrice",
      "extraPrice"
    ],
    "when": {
      "via": "room",
      "field": "bookable",
      "is": true
    }
  },
  "customerVia": {
    "from": "bookings.roombooking",
    "field": "length",
    "read": [
      "title",
      "room",
      "minutes",
      "price",
      "otherPrice",
      "extraPrice"
    ]
  }
}
```

</details>

## Room price at a time (`bookings.roomprice`)

What a length of a room costs when it starts on these days between these times. Where two cover the same start, the lower price is charged.

|  |  |
| --- | --- |
| Plural | Room prices at times |
| Title field | `title` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`public`](/reference/behaviours/#public) |
| Indexes | `length` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `length` | `relation` | Length | yes | to `bookings.roomlength` |   |
| `weekdays` | `multiSelect` | Days |   | one of `mon`, `tue`, `wed`, `thu`, `fri`, `sat`, `sun` | Empty: every day. |
| `fromMinute` | `number` | From | yes | min 0; max 1439 |   |
| `untilMinute` | `number` | Until | yes | min 0; max 1440 | The first start it no longer covers. Before the start: it runs past midnight. |
| `price` | `currency` | Customers pay |   | min 0; a person's to change | Empty: the length's own price. |
| `otherPrice` | `currency` | Everyone else pays |   | min 0; a person's to change | Empty: the length's own price. |

### Relations

- `length` → `bookings.roomlength`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "public": {
    "read": [
      "length",
      "weekdays",
      "fromMinute",
      "untilMinute",
      "price",
      "otherPrice"
    ],
    "when": {
      "via": "length"
    }
  }
}
```

</details>

## Room booking (`bookings.roombooking`)

A room one person has for a time: who for, how many, and what paid for it.

|  |  |
| --- | --- |
| Plural | Room bookings |
| Title field | `title` |
| Listed in | the menu, in its suggested place |
| Suggested place | `bookings`, position 34 |
| Behaviours | [`located`](/reference/behaviours/#located), [`states`](/reference/behaviours/#states), [`occupies`](/reference/behaviours/#occupies), [`allowance`](/reference/behaviours/#allowance), [`sellable`](/reference/behaviours/#sellable), [`agesOf`](/reference/behaviours/#agesof), [`bringOf`](/reference/behaviours/#bringof), [`guests`](/reference/behaviours/#guests), [`personRules`](/reference/behaviours/#personrules), [`customer`](/reference/behaviours/#customer), [`calendarEntry`](/reference/behaviours/#calendarentry) |
| Indexes | `room, startsAt`; `person, startsAt`; `state, startsAt`; `startsAt`; `endsAt` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `person` | `relation` | For |   | to `person` |   |
| `room` | `relation` | Room | yes | to `bookings.room` |   |
| `length` | `relation` | Length |   | to `bookings.roomlength` | Which of the room's lengths it is. Staff may book any time without one. |
| `startsAt` | `datetime` | Starts at | yes |   |   |
| `endsAt` | `datetime` | Ends at | yes |   |   |
| `timezone` | `timezone` | Time zone |   |   | The time zone its times are read in, set when it is made. |
| `people` | `number` | People |   | default `1`; min 1; max 1000 |   |
| `state` | `select` | State |   | one of `pending`, `booked`, `attended`, `cancelled`, `cancelled_by_us`, `lost`, `moved`, `expired` |   |
| `holder` | `text` | Paid from |   |   | The membership whose plan included it (its id). |
| `roomId` | `text` | Room (for plans) |   | read-only | The room, copied by the host: what a plan's rooms are compared with. |
| `placeId` | `text` | Location (for plans) |   | read-only | Where the room is, copied by the host: what a plan's locations are compared with. |
| `owes` | `boolean` | Not in a plan |   | read-only | Booked without a plan that includes it: they pay its price. |
| `amount` | `currency` | To pay |   | read-only | What it cost when it was booked, extra people included. |
| `paidAt` | `datetime` | Paid on |   | read-only | When it was paid, at the desk or by card in the app. |
| `paidOtherwise` | `boolean` | Paid on its own |   | read-only | Paid by card in the app, all of it: it uses nothing of a plan. |
| `paidOrder` | `text` | Order |   | read-only | The order that pays for it, when it is paid by card in the app. |
| `bookedBy` | `user` | Booked by |   | read-only | The staff account that booked it. |
| `madeBy` | `relation` | Booked by (customer) |   | to `person`; read-only | The customer who booked it, set by the host: the person themselves, or the parent or guardian who booked for them. Empty when staff booked. |
| `movedFrom` | `relation` | Moved from |   | to `bookings.roombooking`; read-only | The booking this one replaced when it was moved to another time. |
| `note` | `longText` | Staff note |   |   |   |
| `cancelledReason` | `longText` | Why it was cancelled |   | read-only | Read by staff only. |
| `adult` | `relation` | Adult with them |   | to `person` | Who is with the child it is for. |
| `adultName` | `text` | Adult with them (name) |   |   | The adult's name, when they are not on file. |
| `ticked` | `text` | Ticked when booking |   |   | The words that were ticked, as they were then. |
| `gear` | `document` | Gear |   |   | What they said about each thing they need: their own, borrow or buy. The host writes the names and prices. |
| `gearDue` | `number` | Gear to pay |   | read-only | What the gear they borrow or buy comes to, worked out by the host. |
| `gearPaid` | `select` | Gear paid |   | one of `with_booking`, `at_desk`; read-only | Paid with the booking, or at the desk. Empty: nothing paid yet. |
| `anywayRules` | `multiSelect` | Let past |   | one of `ages`, `birth_date_needed`, `adult_needed`, `adult_full`, `adult_place`, `tick_needed`, `needs`, `person_on_hold`, `person_limited`, `who_can`, `not_open`, `closed`, `overlap`, `in_row`, …; read-only | What staff let them past when they were booked. |
| `anywayReason` | `text` | Why they were let past |   | read-only | The reason given, if any. |

### Relations

- `person` → `person`
- `room` → `bookings.room`
- `length` → `bookings.roomlength`
- `madeBy` → `person`
- `movedFrom` → `bookings.roombooking`
- `adult` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "located": {
    "path": "room.location"
  },
  "states": {
    "field": "state",
    "initial": "booked",
    "create": {
      "in": {
        "pending": [
          "host"
        ]
      },
      "requires": [
        "person"
      ]
    },
    "requests": {
      "cancel": [
        "cancelled"
      ],
      "change": [
        "moved"
      ]
    },
    "moves": [
      {
        "from": "pending",
        "to": "booked",
        "by": [
          "host"
        ]
      },
      {
        "from": "pending",
        "to": "expired",
        "by": [
          "host"
        ],
        "final": true
      },
      {
        "from": "booked",
        "to": "cancelled",
        "by": [
          "staff",
          "customer"
        ],
        "final": true,
        "customerWindow": {
          "until": {
            "at": "startsAt",
            "minutesBefore": {
              "field": "room.changeMinutes"
            }
          }
        }
      },
      {
        "from": "booked",
        "to": "moved",
        "by": [
          "staff",
          "customer"
        ],
        "final": true,
        "window": {
          "until": "startsAt"
        },
        "bindsStaff": true,
        "customerWindow": {
          "until": {
            "at": "startsAt",
            "minutesBefore": {
              "field": "room.changeMinutes"
            }
          }
        }
      },
      {
        "from": "pending",
        "to": "cancelled_by_us",
        "by": [
          "host"
        ],
        "final": true
      },
      {
        "from": "booked",
        "to": "cancelled_by_us",
        "by": [
          "staff",
          "host"
        ],
        "final": true
      },
      {
        "from": "booked",
        "to": "lost",
        "by": [
          "host"
        ]
      },
      {
        "from": "lost",
        "to": "cancelled_by_us",
        "by": [
          "host"
        ],
        "final": true
      },
      {
        "from": "booked",
        "to": "attended",
        "by": [
          "staff",
          "host"
        ],
        "window": {
          "from": {
            "at": "startsAt",
            "minutesBefore": 15
          }
        },
        "bindsStaff": true
      },
      {
        "from": "attended",
        "to": "booked",
        "by": [
          "staff"
        ]
      }
    ]
  },
  "occupies": {
    "thing": "room",
    "starts": "startsAt",
    "ends": "endsAt",
    "live": [
      "pending",
      "booked",
      "attended"
    ],
    "after": {
      "field": "room.keepFree"
    },
    "people": {
      "field": "people",
      "most": "most",
      "shared": "byPlace"
    },
    "open": {
      "person": "person",
      "when": "bookable",
      "length": {
        "by": "length",
        "field": "minutes",
        "of": "room"
      },
      "step": "step",
      "ahead": "aheadDays",
      "inDay": "mostDay",
      "inWeek": "mostWeek",
      "inRow": "backToBack"
    }
  },
  "allowance": {
    "spends": {
      "person": "person",
      "holder": "holder",
      "spendIn": [
        "pending",
        "booked"
      ],
      "returnIn": [
        "cancelled",
        "cancelled_by_us",
        "moved",
        "expired"
      ],
      "at": "startsAt",
      "copy": {
        "roomId": "room.id",
        "placeId": "room.location"
      },
      "local": {
        "zone": "timezone"
      },
      "movedFrom": {
        "field": "movedFrom",
        "state": "moved",
        "fixed": [
          "startsAt",
          "endsAt",
          "room",
          "length"
        ]
      },
      "paidBy": [
        "memberships.membership",
        "memberships.pass"
      ],
      "came": [
        "attended"
      ],
      "waived": "paidOtherwise",
      "owed": {
        "field": "owes",
        "when": "room.owable"
      },
      "released": "cancelled_by_us"
    }
  },
  "sellable": {
    "price": "amount",
    "usedIn": "in_person",
    "tax": {
      "code": "txcd_20030000"
    },
    "moves": {
      "held": "pending",
      "paid": "booked",
      "expired": "expired",
      "refund": [
        "cancelled",
        "cancelled_by_us"
      ],
      "tool": {
        "price": true
      },
      "title": "room.name",
      "order": "paidOrder",
      "paidAt": "paidAt",
      "hold": {
        "setting": "payHoldMinutes"
      }
    },
    "finance": {
      "category": {
        "key": "rooms",
        "label": "Rooms"
      },
      "earned": "at_date",
      "at": "startsAt"
    }
  },
  "agesOf": {
    "person": "person",
    "of": "room",
    "on": "startsAt",
    "zone": "timezone",
    "enter": [
      "pending",
      "booked"
    ],
    "anyway": "anywayRules",
    "adult": {
      "with": "adult",
      "name": "adultName",
      "states": [
        "booked",
        "attended"
      ],
      "same": "room",
      "starts": "startsAt",
      "ends": "endsAt",
      "people": "people"
    },
    "tick": "ticked"
  },
  "bringOf": {
    "person": "person",
    "of": [
      "room"
    ],
    "at": "startsAt",
    "until": "endsAt",
    "choices": "gear",
    "due": "gearDue",
    "paid": "gearPaid",
    "enter": [
      "pending",
      "booked"
    ],
    "leave": [
      "cancelled",
      "cancelled_by_us",
      "moved",
      "expired"
    ]
  },
  "guests": {
    "place": "inside",
    "people": "people"
  },
  "personRules": {
    "person": "person",
    "enter": [
      "pending",
      "booked"
    ],
    "at": "startsAt",
    "zone": "timezone",
    "what": [
      "room"
    ],
    "cancel": "cancelled_by_us",
    "lose": "lost",
    "again": [
      "person",
      "room",
      "length",
      "startsAt",
      "endsAt",
      "timezone",
      "people",
      "amount",
      "paidAt",
      "owes",
      "madeBy",
      "note",
      "gear",
      "adult",
      "adultName",
      "ticked"
    ],
    "anyway": "anywayRules",
    "came": {
      "state": "attended",
      "ends": "endsAt",
      "paid": {
        "amount": "amount",
        "at": "paidAt"
      }
    }
  },
  "customer": {
    "field": "person",
    "read": [
      "person",
      "room",
      "length",
      "startsAt",
      "endsAt",
      "timezone",
      "people",
      "state",
      "holder",
      "owes",
      "amount",
      "paidAt",
      "adult",
      "adultName",
      "ticked",
      "paidOtherwise",
      "paidOrder",
      "gear",
      "gearDue",
      "gearPaid"
    ],
    "write": [
      "room",
      "length",
      "startsAt",
      "endsAt",
      "people",
      "state",
      "holder",
      "gear",
      "adult",
      "adultName",
      "ticked"
    ],
    "createOnly": [
      "room",
      "length",
      "startsAt",
      "endsAt",
      "people",
      "holder",
      "ticked"
    ],
    "guardians": {
      "write": true,
      "madeBy": "madeBy"
    }
  },
  "calendarEntry": {
    "starts": "startsAt",
    "ends": "endsAt",
    "title": "room.name",
    "live": [
      "booked",
      "attended"
    ],
    "zone": "timezone",
    "says": {
      "pending": "to_pay",
      "attended": "came",
      "cancelled": "cancelled",
      "cancelled_by_us": "called_off",
      "lost": "called_off"
    }
  }
}
```

</details>

## Blocked time (`bookings.roomblock`)

A time a room is kept for something else, so nobody can book it.

|  |  |
| --- | --- |
| Plural | Blocked times |
| Title field | `reason` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`states`](/reference/behaviours/#states), [`occupies`](/reference/behaviours/#occupies) |
| Indexes | `room, startsAt` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `reason` | `text` | What for | yes |   |   |
| `room` | `relation` | Room | yes | to `bookings.room` |   |
| `startsAt` | `datetime` | Starts at | yes |   |   |
| `endsAt` | `datetime` | Ends at | yes |   |   |
| `state` | `select` | State |   | one of `on`, `off` |   |

### Relations

- `room` → `bookings.room`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "on",
    "moves": [
      {
        "from": "on",
        "to": "off",
        "by": [
          "staff"
        ],
        "final": true
      }
    ]
  },
  "occupies": {
    "thing": "room",
    "starts": "startsAt",
    "ends": "endsAt",
    "live": [
      "on"
    ],
    "title": "reason"
  }
}
```

</details>

## Staff member (`bookings.staffmember`)

Who teaches classes. Name, photo and bio are shown on the timetable.

|  |  |
| --- | --- |
| Plural | Staff members |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `bookings` |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`unique`](/reference/behaviours/#unique), [`public`](/reference/behaviours/#public), [`customerVia`](/reference/behaviours/#customervia) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `photo` | `url` | Photo |   |   |   |
| `bio` | `longText` | Short bio |   |   | What their page says about them, in their own words. |
| `bioWaiting` | `longText` | Words waiting to be checked |   |   | What they wrote for their page. Customers read it once it is checked. |
| `user` | `user` | Staff account |   |   | Their staff account, if they have one (a visiting staff member may not). |
| `active` | `boolean` | Active |   | default `true` |   |
| `videoLink` | `url` | Their video link |   |   | Where they meet someone for a one to one by video. Only the person booked sees it, from 15 minutes before. Empty: the one to one's own link. |
| `paysDirect` | `boolean` | Clients pay them directly |   | default `false`; a person's to change | Their one to ones are booked here and paid straight to them: the business takes nothing for them. Rent they pay you is a plan they are on. |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New staff member",
    "fields": [
      "name",
      "user"
    ]
  },
  "unique": [
    {
      "fields": [
        "user"
      ]
    }
  ],
  "public": {
    "read": [
      "name",
      "photo",
      "bio",
      "active",
      "paysDirect"
    ]
  },
  "customerVia": {
    "from": "bookings.appointment",
    "field": "staffMember",
    "read": [
      "name",
      "photo",
      "bio",
      "paysDirect"
    ]
  }
}
```

</details>

## Series (`bookings.series`)

One line of the timetable: a class type on chosen weekdays at a local time, from a date. The host makes its classes ahead.

|  |  |
| --- | --- |
| Plural | Series |
| Title field | `title` |
| Listed in | the menu, in its suggested place |
| Suggested place | `bookings`, position 31 |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`states`](/reference/behaviours/#states), [`located`](/reference/behaviours/#located), [`agree`](/reference/behaviours/#agree), [`recurring`](/reference/behaviours/#recurring), [`signedIn`](/reference/behaviours/#signedin) |
| Indexes | `state`; `classType` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `classType` | `relation` | Class type | yes | to `bookings.classtype` |   |
| `weekdays` | `multiSelect` | Weekdays | yes | one of `mon`, `tue`, `wed`, `thu`, `fri`, `sat`, `sun` |   |
| `time` | `text` | Starts at (local time) | yes |   | In the series' time zone. |
| `length` | `number` | Length (minutes) | yes | min 5; max 1440 |   |
| `location` | `relation` | Location | yes | to `location` | Where it is held. The room's, when it has one. |
| `room` | `relation` | Room |   | to `bookings.room` |   |
| `staffMember` | `relation` | Staff member |   | to `bookings.staffmember`; a person's to change |   |
| `places` | `number` | Places | yes | min 0 |   |
| `firstDate` | `date` | First date | yes |   |   |
| `lastDate` | `date` | Last date |   |   | Empty: ongoing. |
| `timezone` | `timezone` | Time zone |   |   |   |
| `state` | `select` | State |   | one of `active`, `ended` |   |

### Relations

- `classType` → `bookings.classtype`
- `location` → `location`
- `room` → `bookings.room`
- `staffMember` → `bookings.staffmember`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New weekly class",
    "help": "Makes the class on these days every week, eight weeks ahead.",
    "times": {
      "weekdays": "weekdays",
      "time": "time",
      "length": "length"
    },
    "fields": [
      "classType",
      "weekdays",
      "time",
      "length",
      "firstDate",
      "location",
      "room",
      "staffMember",
      "places"
    ]
  },
  "states": {
    "field": "state",
    "initial": "active",
    "moves": [
      {
        "from": "active",
        "to": "ended",
        "by": [
          "staff"
        ],
        "final": true
      }
    ]
  },
  "located": {
    "field": "location"
  },
  "agree": [
    {
      "a": "location",
      "b": "room.location"
    }
  ],
  "recurring": {
    "generates": "class",
    "link": "series",
    "rule": {
      "weekdays": "weekdays",
      "time": "time",
      "length": "length",
      "from": "firstDate",
      "until": "lastDate",
      "zone": "timezone"
    },
    "into": {
      "starts": "startsAt",
      "ends": "endsAt",
      "zone": "timezone",
      "changed": "changed"
    },
    "copy": {
      "title": "title",
      "classType": "classType",
      "location": "location",
      "room": "room",
      "staffMember": "staffMember",
      "usualStaffMember": "staffMember",
      "places": "places"
    },
    "also": {
      "object": "classcoach",
      "on": "class",
      "every": "everyWeek"
    },
    "cancel": "cancelled",
    "ended": {
      "field": "state",
      "in": [
        "ended"
      ]
    },
    "closures": {
      "object": "closure",
      "from": "fromDate",
      "until": "untilDate",
      "at": "locations",
      "copy": {
        "membersReason": "membersReason"
      }
    },
    "horizonDays": 58,
    "horizonAtLeast": {
      "object": "classtype",
      "field": "opensDays"
    }
  },
  "signedIn": {
    "read": [],
    "when": {
      "field": "state",
      "in": [
        "active"
      ]
    }
  }
}
```

</details>

## Class (`bookings.class`)

One dated class: made by a series, or a one-off. Customers book its places; its record page is its list.

|  |  |
| --- | --- |
| Plural | Classes |
| Title field | `title` |
| Listed in | the menu, in its suggested place |
| Suggested place | `bookings`, position 30 |
| Behaviours | [`staffed`](/reference/behaviours/#staffed), [`occupies`](/reference/behaviours/#occupies), [`byHand`](/reference/behaviours/#byhand), [`located`](/reference/behaviours/#located), [`agree`](/reference/behaviours/#agree), [`capacity`](/reference/behaviours/#capacity), [`public`](/reference/behaviours/#public), [`customerVia`](/reference/behaviours/#customervia), [`states`](/reference/behaviours/#states) |
| Indexes | `startsAt`; `state, startsAt`; `series`; `classType, startsAt`; `endsAt`; `location, startsAt` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `series` | `relation` | Series |   | to `bookings.series`; read-only | The series that made it. Empty for a one-off class. |
| `classType` | `relation` | Class type | yes | to `bookings.classtype` |   |
| `startsAt` | `datetime` | Starts | yes |   |   |
| `endsAt` | `datetime` | Ends | yes |   |   |
| `timezone` | `timezone` | Time zone | yes |   |   |
| `location` | `relation` | Location | yes | to `location` | Where it is held. The room's, when it has one. |
| `room` | `relation` | Room |   | to `bookings.room` |   |
| `wetPlace` | `text` | If it's wet |   |   | Where it moves in wet weather, for a class held outside. |
| `staffMember` | `relation` | Staff member |   | to `bookings.staffmember`; a person's to change |   |
| `usualStaffMember` | `relation` | Usual staff member |   | to `bookings.staffmember`; read-only | Who takes it every week, from its series. When somebody else takes this one, the timetable shows them as standing in. |
| `places` | `number` | Places | yes | min 0 |   |
| `online` | `select` | Where |   | one of `in_person`, `also`, `only` | Empty: as its class type. |
| `onlineLink` | `url` | Online link |   | a person's to change | This class's own link. Empty: its class type's. Only customers booked into it are given it, shortly before it starts. |
| `labels` | `relation` | Labels |   | to `bookings.label`, many | Labels of this one class, beside its class type's. |
| `notes` | `longText` | Notes for customers |   |   |   |
| `state` | `select` | State |   | one of `scheduled`, `cancelled`, `done` |   |
| `changed` | `boolean` | Changed from its series |   | read-only | Moved, or its state changed, by hand: its series no longer changes it. A field changed by hand alone (another staff member that day) stays this class's own, and later changes to its series still reach the rest. |
| `membersReason` | `text` | What customers read about the cancel |   |   | Shown on the timetable and in the email when the class is cancelled: Mia is away today. |
| `cancelledReason` | `longText` | Why it was cancelled |   | read-only | The reason staff gave when they cancelled the class, for staff alone: customers read the one above. |
| `keepOn` | `boolean` | On whoever comes |   | a person's to change | Staff said to run it though few are booked: it is never called off for that. |
| `closed` | `formula` | Closed to customers |   |   |   |

### Relations

- `series` → `bookings.series`
- `classType` → `bookings.classtype`
- `location` → `location`
- `room` → `bookings.room`
- `staffMember` → `bookings.staffmember`
- `usualStaffMember` → `bookings.staffmember`
- `labels` → `bookings.label` (many)

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "staffed": {
    "who": {
      "field": "staffMember",
      "account": "user"
    },
    "starts": "startsAt",
    "ends": "endsAt",
    "zone": "timezone",
    "kind": "classType",
    "live": [
      "scheduled",
      "done"
    ],
    "place": "room.name",
    "pattern": {
      "link": "series",
      "who": "staffMember"
    },
    "payBefore": {
      "field": "classType.rosterBeforeMinutes"
    },
    "payAfter": {
      "field": "classType.rosterAfterMinutes"
    },
    "evidence": {
      "object": "booking",
      "link": "class",
      "by": "markedBy"
    }
  },
  "occupies": {
    "thing": "room",
    "starts": "startsAt",
    "ends": "endsAt",
    "live": [
      "scheduled",
      "done"
    ],
    "only": [
      "exclusive",
      "bookable"
    ],
    "title": "title"
  },
  "byHand": {
    "label": "Add a one-off class",
    "help": "A class outside the weekly timetable. Classes every week come from a weekly class.",
    "fields": [
      "classType",
      "startsAt",
      "endsAt",
      "location",
      "room",
      "staffMember",
      "places"
    ]
  },
  "located": {
    "field": "location"
  },
  "agree": [
    {
      "a": "location",
      "b": "room.location"
    }
  ],
  "capacity": {
    "places": "places",
    "show": "exact",
    "showSetting": "placesLeft",
    "lowAt": 3,
    "going": {
      "setting": "whosGoing",
      "until": "endsAt",
      "when": {
        "field": "state",
        "in": [
          "scheduled"
        ]
      }
    },
    "keeps": {
      "each": {
        "number": {
          "field": "classType.coachPlaces",
          "setting": "coachPlaces"
        },
        "first": "staffMember",
        "also": {
          "object": "bookings.classcoach",
          "on": "class",
          "in": [
            "booked"
          ]
        },
        "young": {
          "under": {
            "field": "classType.youngUnder"
          },
          "number": {
            "field": "classType.youngCoachPlaces"
          }
        }
      },
      "staff": {
        "number": {
          "field": "classType.staffPlaces",
          "setting": "staffPlaces"
        },
        "until": {
          "at": "startsAt",
          "minutesBefore": {
            "field": "classType.staffPlacesMinutes",
            "setting": "staffPlacesMinutes"
          }
        },
        "made": "bookedBy"
      }
    }
  },
  "public": {
    "read": [
      "title",
      "classType",
      "startsAt",
      "endsAt",
      "timezone",
      "room",
      "staffMember",
      "notes",
      "state",
      "location",
      "membersReason",
      "usualStaffMember",
      "wetPlace",
      "labels",
      "online"
    ],
    "when": [
      {
        "field": "state",
        "in": [
          "scheduled",
          "cancelled"
        ]
      },
      {
        "via": "classType",
        "field": "offWebsite",
        "is": false,
        "visitorsOnly": true
      },
      {
        "setting": "timetableFor",
        "in": [
          "everyone"
        ],
        "visitorsOnly": true
      }
    ]
  },
  "customerVia": {
    "from": "bookings.booking",
    "field": "class",
    "read": [
      "title",
      "classType",
      "startsAt",
      "endsAt",
      "timezone",
      "room",
      "staffMember",
      "notes",
      "state",
      "location",
      "membersReason",
      "usualStaffMember",
      "wetPlace",
      "labels",
      "online",
      "series"
    ]
  },
  "states": {
    "field": "state",
    "initial": "scheduled",
    "after": [
      {
        "from": "scheduled",
        "to": "cancelled",
        "at": "startsAt",
        "minutesBefore": {
          "field": "classType.smallClassMinutes",
          "setting": "smallClassMinutes"
        },
        "lateBy": 15,
        "when": [
          {
            "field": "classType.smallClassThen",
            "setting": "smallClassThen",
            "in": [
              "cancel"
            ]
          }
        ],
        "unless": [
          "keepOn",
          "classType.turnUp"
        ],
        "ifFewer": {
          "object": "bookings.booking",
          "on": "class",
          "states": [
            "booked",
            "attended",
            "pending"
          ],
          "than": {
            "field": "classType.smallClassFewer",
            "setting": "smallClassFewer"
          }
        },
        "sets": {
          "membersReason": "Too few people booked",
          "cancelledReason": "Fewer people booked than the class needs"
        }
      }
    ],
    "moves": [
      {
        "from": "scheduled",
        "to": "cancelled",
        "by": [
          "host"
        ],
        "tools": [
          "cancelClass"
        ],
        "window": {
          "until": "endsAt"
        },
        "bindsStaff": true,
        "final": true
      },
      {
        "from": "scheduled",
        "to": "done",
        "by": [
          "staff",
          "host"
        ],
        "final": true
      }
    ]
  }
}
```

</details>

## Other staff member on a class (`bookings.classcoach`)

A staff member on a class beside the one who takes it. While each is on it the class may have more places. Cancelled with the class, or when they are taken off it.

|  |  |
| --- | --- |
| Plural | Other staff members on classes |
| Title field | `title` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`states`](/reference/behaviours/#states), [`staffed`](/reference/behaviours/#staffed), [`unique`](/reference/behaviours/#unique) |
| Indexes | `class`; `staffMember, startsAt` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `class` | `relation` | Class | yes | to `bookings.class` |   |
| `staffMember` | `relation` | Staff member | yes | to `bookings.staffmember`; a person's to change |   |
| `classType` | `relation` | Class type |   | to `bookings.classtype`; read-only | The class's, copied by the host. |
| `startsAt` | `datetime` | Starts |   | read-only | The class's, copied by the host. |
| `endsAt` | `datetime` | Ends |   | read-only | The class's, copied by the host. |
| `timezone` | `timezone` | Time zone |   | read-only | The class's, copied by the host. |
| `everyWeek` | `boolean` | Every week |   | a person's to change | On the later classes of the same weekly class too, as each is made. |
| `state` | `select` | State |   | one of `booked`, `cancelled` |   |

### Relations

- `class` → `bookings.class`
- `staffMember` → `bookings.staffmember`
- `classType` → `bookings.classtype`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "booked",
    "moves": [
      {
        "from": "booked",
        "to": "cancelled",
        "by": [
          "host",
          "staff"
        ],
        "final": true
      }
    ],
    "follows": {
      "relation": "class",
      "when": {
        "cancelled": "cancelled"
      },
      "from": [
        "booked"
      ]
    }
  },
  "staffed": {
    "who": {
      "field": "staffMember",
      "account": "user"
    },
    "starts": "startsAt",
    "ends": "endsAt",
    "zone": "timezone",
    "kind": "classType",
    "live": [
      "booked"
    ],
    "timesFrom": "class"
  },
  "unique": [
    {
      "fields": [
        "class",
        "staffMember"
      ],
      "states": [
        "booked"
      ]
    }
  ]
}
```

</details>

## Stopped coming, dealt with (`bookings.stopped`)

That staff have spoken to a customer who had not been in for a while, so Today says nothing more until they have come and stopped again.

|  |  |
| --- | --- |
| Plural | Stopped coming, dealt with |
| Title field | `title` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique) |
| Indexes | `person` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `person` | `relation` | Customer | yes | to `person` |   |
| `since` | `datetime` | Last came | yes |   | When they last came, or when their plan began. |

### Relations

- `person` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "person",
        "since"
      ]
    }
  ]
}
```

</details>

## Closure (`bookings.closure`)

Dates the business is closed (holidays): no classes are made on them, and classes already made are cancelled (a person confirms when any have bookings).

|  |  |
| --- | --- |
| Plural | Closures |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `bookings` |
| Behaviours | [`byHand`](/reference/behaviours/#byhand) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Reason | yes |   |   |
| `fromDate` | `date` | From | yes |   |   |
| `untilDate` | `date` | Until | yes |   |   |
| `locations` | `relation` | Locations |   | to `location`, many | Only these are closed. Empty: every location. |
| `membersReason` | `text` | What customers read |   |   | Shown on the classes it cancels, on the timetable and in the email: Closed for the long weekend. The reason above is for staff. |

### Relations

- `locations` → `location` (many)

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New closure",
    "help": "Days the business is shut: no class is held or booked on them.",
    "fields": [
      "name",
      "fromDate",
      "untilDate",
      "locations",
      "membersReason"
    ]
  }
}
```

</details>

## Booking (`bookings.booking`)

One person's place in one class.

|  |  |
| --- | --- |
| Plural | Bookings |
| Title field | `title` |
| Listed in | the menu, in its suggested place |
| Suggested place | `bookings`, position 32 |
| Behaviours | [`located`](/reference/behaviours/#located), [`states`](/reference/behaviours/#states), [`healthNotes`](/reference/behaviours/#healthnotes), [`joined`](/reference/behaviours/#joined), [`freeFirst`](/reference/behaviours/#freefirst), [`agesOf`](/reference/behaviours/#agesof), [`agreements`](/reference/behaviours/#agreements), [`personRules`](/reference/behaviours/#personrules), [`guests`](/reference/behaviours/#guests), [`claims`](/reference/behaviours/#claims), [`unique`](/reference/behaviours/#unique), [`gives`](/reference/behaviours/#gives), [`limits`](/reference/behaviours/#limits), [`sellable`](/reference/behaviours/#sellable), [`allowance`](/reference/behaviours/#allowance), [`counted`](/reference/behaviours/#counted), [`customer`](/reference/behaviours/#customer), [`calendarEntry`](/reference/behaviours/#calendarentry), [`cancelRule`](/reference/behaviours/#cancelrule), [`bringOf`](/reference/behaviours/#bringof) |
| Indexes | `class, state`; `person, state`; `state` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `class` | `relation` | Class | yes | to `bookings.class` |   |
| `person` | `relation` | Person |   | to `person` |   |
| `state` | `select` | State |   | one of `booked`, `pending`, `waiting`, `left`, `cancelled`, `late_cancelled`, `excused`, `attended`, `no_show`, `no_show_excused`, `cancelled_by_us`, `lost`, `moved`, `expired`, … |   |
| `gear` | `document` | Gear |   |   | What they said about each thing they need: their own, borrow or buy. The host writes the names and prices. |
| `gearDue` | `number` | Gear to pay |   | read-only | What the gear they borrow or buy comes to, worked out by the host. |
| `gearPaid` | `select` | Gear paid |   | one of `with_booking`, `at_desk`; read-only | Paid with the booking, or at the desk. Empty: nothing paid yet. |
| `online` | `boolean` | Joins online |   |   | They join by the class's online link, and take no place in the room. |
| `holder` | `text` | Paid from |   |   | The membership, pass or make-up class the booking spent a use of (its id). Left empty, the host chooses the one whose use would lapse first. |
| `classType` | `relation` | Class type |   | to `bookings.classtype`; read-only | The class's type, copied by the host: what a membership's limits read. |
| `location` | `relation` | Location |   | to `location`; read-only | Where the class is, copied by the host: what a plan's locations read. |
| `weekday` | `number` | Weekday |   | read-only | The class's local weekday (1 Monday to 7 Sunday), set by the host. |
| `minute` | `number` | Local start time |   | read-only | The class's local start, in minutes after midnight, set by the host. |
| `paidOtherwise` | `boolean` | Paid another way |   | read-only | Paid at the desk (a walk-in staff booked) or as a drop-in on the website: it spends no use. Set when it is made. |
| `free` | `boolean` | Free first class |   | read-only | Booked free by someone who had never been (stage 187). Set by the host when it is made. |
| `freeGiven` | `text` | Free first class: who asked |   | read-only | The details it was booked with, as codes nobody can read: the same details get no second one. Set by the host when it is made. |
| `dropInPrice` | `number` | Drop-in paid |   | read-only | What the drop-in cost, set by the host when it was bought. |
| `dropInOrder` | `text` | Drop-in order |   | read-only | The order that pays for this drop-in, set by the host. |
| `bookedBy` | `user` | Booked by |   | read-only | The staff account that booked it. Empty when the customer booked. |
| `madeBy` | `relation` | Booked by (customer) |   | to `person`; read-only | The customer who made it, set by the host: the person themselves, or the parent or guardian who booked for them. Empty when staff booked. Nobody edits it. |
| `movedFrom` | `relation` | Moved from |   | to `bookings.booking`; read-only | The booking this one replaced when it was moved to this class. |
| `repeat` | `relation` | Booked every week by |   | to `bookings.repeat`; read-only | The weekly booking that made this one. Empty when it was booked by hand. |
| `note` | `longText` | Staff note |   |   |   |
| `group` | `text` | Group |   |   | The group or lane staff put them in, for this class only. |
| `adult` | `relation` | Adult with them |   | to `person` | Who is with the child it is for. |
| `adultName` | `text` | Adult with them (name) |   |   | The adult's name, when they are not on file. |
| `ticked` | `text` | Ticked when booking |   |   | The words that were ticked, as they were then. |
| `adultGear` | `document` | Gear for the adult |   |   | What was said about the gear of the adult with them, for the adult's own booking made with this one. Changed on the adult's booking after. |
| `withChild` | `boolean` | There with a child |   | read-only | The place of an adult who comes with a child, made with the child's by the host. |
| `guestOf` | `relation` | Guest of |   | to `person`; read-only | The customer who brings them, set by the host. Empty for everybody else. |
| `anywayRules` | `multiSelect` | Let past |   | one of `ages`, `birth_date_needed`, `adult_needed`, `adult_full`, `adult_place`, `tick_needed`, `needs`, `person_on_hold`, `person_limited`, `who_can`, `not_open`, `closed`, `overlap`, `in_row`, …; read-only | What staff let them past when they were booked. |
| `anywayReason` | `text` | Why they were let past |   | read-only | The reason given, if any. |
| `markedAt` | `datetime` | Attendance marked |   | read-only | When a staff member ticked them as come, or marked them as not come. |
| `markedBy` | `user` | Marked by |   | read-only | The staff account that marked their attendance. |
| `markedByName` | `text` | Marked by |   | read-only | That staff member's name as it was then. |
| `promotedAt` | `datetime` | Moved in from the waitlist |   | read-only | When the host moved them in from the waitlist. |
| `passedOverAt` | `datetime` | Passed over |   | read-only | When a place was free but nothing they hold could pay for it: they stay waiting. |
| `passedOverReason` | `text` | Why passed over |   | read-only | The host's reason (no_uses_left, ended, not_live, not_covered, on_hold…), shown in words. |
| `queuedAt` | `datetime` | Waiting since |   | read-only | Set when staff move them to the front: their turn. Empty, it is when they joined. |
| `askedAt` | `datetime` | Asked about a place |   | read-only | When they were asked if they want a place that came free. |
| `answerBy` | `datetime` | Say yes by |   | read-only | Until when the place is kept for them. |
| `answer` | `select` | Answer |   | one of `yes`, `no`, `no_answer`; read-only | What they said the last time they were asked. |
| `answeredAt` | `datetime` | Answered |   | read-only | When they answered, or their time ran out. |
| `toldAt` | `datetime` | Told of a free place |   | read-only | When they were told a place was free to whoever took it. |
| `freeUntil` | `datetime` | Cancel for free until |   | read-only | They got their place late, so they may still cancel for free until then. |
| `missedAt` | `datetime` | Missed at |   | read-only | When it was cancelled late, or became a no-show. Set by the host. |
| `missOutcome` | `select` | What it cost |   | one of `used`, `fee`, `free`, `none`, `let_off`; read-only | Set by the host once what was booked has started, or is over. |
| `missFee` | `number` | Fee |   | read-only | What was charged for it, in the business's currency. |
| `missCredit` | `number` | Came back |   | read-only | The part of its price that came back, in the business's currency. |
| `missBack` | `boolean` | The visit came back |   | read-only | It cost part of the price in place of the visit, which goes back. |
| `missFree` | `boolean` | Told it was a free one |   | read-only | Whoever cancelled it late read that it was one of the year's free ones. |
| `missWhy` | `select` | Why nothing was counted |   | one of `waitlist`, `taken`, `changed`, `rebooked`; read-only |   |
| `letOffReason` | `text` | Why they were let off |   | read-only |   |
| `letOffAt` | `datetime` | Let off at |   | read-only |   |
| `letOffBy` | `user` | Let off by |   | read-only |   |
| `bookedStart` | `datetime` | Start when booked |   | read-only | When what they booked started then: a time changed since costs nothing. |

### Relations

- `class` → `bookings.class`
- `person` → `person`
- `classType` → `bookings.classtype`
- `location` → `location`
- `madeBy` → `person`
- `movedFrom` → `bookings.booking`
- `repeat` → `bookings.repeat`
- `adult` → `person`
- `guestOf` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "located": {
    "path": "class.location"
  },
  "states": {
    "field": "state",
    "initial": "booked",
    "create": {
      "in": {
        "waiting": [
          "staff",
          "customer",
          "host"
        ],
        "pending": [
          "host"
        ]
      },
      "window": {
        "from": {
          "at": "class.startsAt",
          "daysBefore": {
            "field": "class.classType.opensDays",
            "setting": "opensDays",
            "held": "opensDays",
            "unheld": "payPerClassOpensDays"
          },
          "atMinute": {
            "field": "class.classType.opensMinute",
            "setting": "opensMinute"
          },
          "zone": "class.timezone"
        },
        "until": {
          "at": "class.startsAt",
          "minutesBefore": {
            "field": "class.classType.closesMinutes",
            "setting": "closesMinutes",
            "held": "closesMinutes",
            "unheld": "payPerClassClosesMinutes"
          }
        }
      },
      "staffOnly": [
        "class.classType.staffOnly",
        "class.classType.askFirst",
        "class.classType.turnUp"
      ],
      "closed": "class.closed"
    },
    "follows": {
      "relation": "class",
      "when": {
        "cancelled": "cancelled_by_us"
      },
      "from": [
        "booked",
        "waiting",
        "pending",
        "attended",
        "no_show",
        "late_cancelled",
        "no_show_given",
        "lost"
      ]
    },
    "requests": {
      "cancel": [
        "cancelled",
        "late_cancelled"
      ],
      "change": [
        "moved"
      ]
    },
    "moves": [
      {
        "from": "pending",
        "to": "booked",
        "by": [
          "host"
        ]
      },
      {
        "from": "pending",
        "to": "expired",
        "by": [
          "host"
        ],
        "final": true
      },
      {
        "from": "waiting",
        "to": "booked",
        "by": [
          "host",
          "customer"
        ],
        "window": {
          "from": {
            "at": "class.startsAt",
            "daysBefore": {
              "field": "class.classType.opensDays",
              "setting": "opensDays",
              "held": "opensDays",
              "unheld": "payPerClassOpensDays"
            },
            "atMinute": {
              "field": "class.classType.opensMinute",
              "setting": "opensMinute"
            },
            "zone": "class.timezone"
          },
          "until": {
            "at": "class.startsAt",
            "minutesBefore": {
              "field": "class.classType.closesMinutes",
              "setting": "closesMinutes",
              "held": "closesMinutes",
              "unheld": "payPerClassClosesMinutes"
            }
          }
        },
        "staffOnly": [
          "class.classType.staffOnly",
          "class.classType.askFirst",
          "class.classType.turnUp"
        ]
      },
      {
        "from": "waiting",
        "to": "left",
        "by": [
          "staff",
          "customer"
        ],
        "final": true
      },
      {
        "from": "booked",
        "to": "cancelled",
        "by": [
          "staff",
          "customer"
        ],
        "final": true,
        "window": {
          "until": {
            "at": "class.startsAt",
            "minutesBefore": {
              "field": "class.classType.lateMinutes",
              "setting": "lateMinutes"
            },
            "nightBefore": {
              "startsBefore": {
                "field": "class.classType.nightBeforeMinute",
                "setting": "nightBeforeMinute"
              },
              "at": {
                "field": "class.classType.nightCutoffMinute",
                "setting": "nightCutoffMinute"
              },
              "unless": "class.classType.lateMinutes"
            },
            "zone": "class.timezone",
            "orLater": "freeUntil"
          }
        },
        "bindsStaff": true
      },
      {
        "from": "booked",
        "to": "late_cancelled",
        "by": [
          "staff",
          "customer"
        ],
        "window": {
          "from": {
            "at": "class.startsAt",
            "minutesBefore": {
              "field": "class.classType.lateMinutes",
              "setting": "lateMinutes"
            },
            "nightBefore": {
              "startsBefore": {
                "field": "class.classType.nightBeforeMinute",
                "setting": "nightBeforeMinute"
              },
              "at": {
                "field": "class.classType.nightCutoffMinute",
                "setting": "nightCutoffMinute"
              },
              "unless": "class.classType.lateMinutes"
            },
            "zone": "class.timezone",
            "orLater": "freeUntil"
          },
          "until": "class.startsAt"
        }
      },
      {
        "from": "booked",
        "to": "excused",
        "by": [
          "host"
        ],
        "tools": [
          "returnUse"
        ],
        "final": true
      },
      {
        "from": "booked",
        "to": "attended",
        "by": [
          "staff",
          "host"
        ],
        "window": {
          "from": {
            "at": "class.startsAt",
            "minutesBefore": {
              "field": "class.classType.checkInOpensMinutes",
              "setting": "checkInOpensMinutes"
            }
          }
        },
        "bindsStaff": true
      },
      {
        "from": "attended",
        "to": "booked",
        "by": [
          "staff"
        ]
      },
      {
        "from": "booked",
        "to": "no_show",
        "by": [
          "staff",
          "host"
        ],
        "window": {
          "from": "class.startsAt"
        },
        "bindsStaff": true
      },
      {
        "from": "no_show",
        "to": "attended",
        "by": [
          "staff"
        ]
      },
      {
        "from": "late_cancelled",
        "to": "excused",
        "by": [
          "host"
        ],
        "final": true
      },
      {
        "from": "no_show",
        "to": "no_show_excused",
        "by": [
          "host"
        ],
        "final": true
      },
      {
        "from": "booked",
        "to": "given_away",
        "by": [
          "host"
        ]
      },
      {
        "from": "booked",
        "to": "no_show_given",
        "by": [
          "host"
        ]
      },
      {
        "from": "no_show_given",
        "to": "given_away",
        "by": [
          "host"
        ]
      },
      {
        "from": [
          "given_away",
          "no_show_given"
        ],
        "to": "booked",
        "by": [
          "staff"
        ],
        "window": {
          "from": {
            "at": "class.startsAt",
            "minutesBefore": {
              "field": "class.classType.checkInOpensMinutes",
              "setting": "checkInOpensMinutes"
            }
          },
          "until": "class.endsAt"
        },
        "bindsStaff": true
      },
      {
        "from": [
          "booked",
          "waiting",
          "pending",
          "attended",
          "no_show",
          "late_cancelled",
          "no_show_given",
          "lost"
        ],
        "to": "cancelled_by_us",
        "by": [
          "host"
        ],
        "final": true
      },
      {
        "from": "booked",
        "to": "lost",
        "by": [
          "host"
        ]
      },
      {
        "from": "booked",
        "to": "moved",
        "by": [
          "staff",
          "customer"
        ],
        "final": true,
        "window": {
          "until": "class.startsAt"
        },
        "bindsStaff": true,
        "customerWindow": {
          "until": {
            "at": "class.startsAt",
            "minutesBefore": {
              "field": "class.classType.lateMinutes",
              "setting": "lateMinutes"
            },
            "nightBefore": {
              "startsBefore": {
                "field": "class.classType.nightBeforeMinute",
                "setting": "nightBeforeMinute"
              },
              "at": {
                "field": "class.classType.nightCutoffMinute",
                "setting": "nightCutoffMinute"
              },
              "unless": "class.classType.lateMinutes"
            },
            "zone": "class.timezone",
            "orLater": "freeUntil"
          }
        },
        "customerIf": "changeAllowed"
      }
    ],
    "after": [
      {
        "from": "booked",
        "to": "no_show",
        "at": "class.endsAt",
        "minutesAfter": 30,
        "ifAnyIn": [
          "attended",
          "no_show"
        ]
      },
      {
        "from": "booked",
        "to": "given_away",
        "at": "class.startsAt",
        "minutesBefore": {
          "field": "class.classType.giveAwayMinutes",
          "setting": "giveAwayMinutes",
          "within": {
            "field": "class.classType.checkInOpensMinutes",
            "setting": "checkInOpensMinutes",
            "less": 5
          }
        },
        "lateBy": 15,
        "sinceBefore": true,
        "when": [
          {
            "setting": "giveAwayCounts",
            "in": [
              false
            ]
          }
        ],
        "unless": [
          "withChild"
        ]
      },
      {
        "from": "booked",
        "to": "no_show_given",
        "at": "class.startsAt",
        "minutesBefore": {
          "field": "class.classType.giveAwayMinutes",
          "setting": "giveAwayMinutes",
          "within": {
            "field": "class.classType.checkInOpensMinutes",
            "setting": "checkInOpensMinutes",
            "less": 5
          }
        },
        "lateBy": 15,
        "sinceBefore": true,
        "when": [
          {
            "setting": "giveAwayCounts",
            "in": [
              true
            ]
          }
        ],
        "unless": [
          "withChild"
        ]
      }
    ]
  },
  "healthNotes": {
    "list": "class",
    "person": "person",
    "states": [
      "booked",
      "attended",
      "no_show",
      "no_show_excused",
      "given_away",
      "no_show_given"
    ]
  },
  "joined": {
    "person": "person",
    "states": [
      "attended"
    ],
    "unless": "free"
  },
  "freeFirst": {
    "mark": "free",
    "given": "freeGiven",
    "on": {
      "setting": "freeClass",
      "field": "freeFirst"
    },
    "of": "class",
    "kind": "class.classType",
    "enter": "booked",
    "counts": [
      "booked",
      "attended",
      "late_cancelled",
      "no_show",
      "no_show_given",
      "lost"
    ],
    "most": "freeClassMost",
    "who": "freeClassWho",
    "postcodes": "freeClassPostcodes"
  },
  "agesOf": {
    "person": "person",
    "of": "class.classType",
    "on": "class.startsAt",
    "zone": "class.timezone",
    "enter": [
      "booked",
      "waiting"
    ],
    "anyway": "anywayRules",
    "adult": {
      "with": "adult",
      "name": "adultName",
      "states": [
        "pending",
        "booked",
        "waiting",
        "attended",
        "no_show"
      ],
      "waits": "waiting",
      "same": "class",
      "as": "withChild",
      "copies": [
        "online",
        "paidOtherwise",
        "dropInPrice",
        "dropInOrder",
        "bookedBy"
      ],
      "release": "cancel",
      "gear": "adultGear"
    },
    "tick": "ticked"
  },
  "agreements": {
    "point": "booking",
    "label": "Before a booking",
    "suggests": [
      "waiver",
      "health",
      "guardian"
    ],
    "enter": [
      "booked",
      "waiting"
    ],
    "person": "person",
    "inlineStep": true
  },
  "personRules": {
    "person": "person",
    "enter": [
      "pending",
      "waiting",
      "booked"
    ],
    "at": "class.startsAt",
    "zone": "class.timezone",
    "what": [
      "class.classType"
    ],
    "cancel": "cancelled_by_us",
    "lose": "lost",
    "again": [
      "person",
      "class",
      "online",
      "paidOtherwise",
      "madeBy",
      "note",
      "gear",
      "adult",
      "adultName",
      "adultGear",
      "ticked",
      "withChild"
    ],
    "anyway": "anywayRules",
    "came": {
      "state": "attended",
      "ends": "class.endsAt",
      "at": "markedAt",
      "closes": [
        {
          "until": {
            "at": "class.startsAt",
            "minutesAfter": {
              "field": "class.classType.checkInClosesMinutes",
              "setting": "checkInClosesMinutes"
            }
          }
        },
        {
          "until": {
            "at": "class.startsAt",
            "minutesBefore": {
              "field": "class.classType.giveAwayMinutes",
              "setting": "giveAwayMinutes",
              "within": {
                "field": "class.classType.checkInOpensMinutes",
                "setting": "checkInOpensMinutes",
                "less": 5
              }
            }
          },
          "madeBefore": true
        }
      ]
    }
  },
  "guests": {
    "place": "own",
    "mark": "guestOf"
  },
  "claims": {
    "on": "class",
    "held": [
      "pending"
    ],
    "confirmed": [
      "booked",
      "attended",
      "no_show",
      "no_show_excused"
    ],
    "unless": {
      "field": "online",
      "allowed": {
        "first": [
          "class.online",
          "class.classType.online"
        ],
        "in": [
          "also"
        ]
      }
    },
    "waitlist": {
      "state": "waiting",
      "promote": "booked",
      "until": {
        "at": "class.startsAt",
        "minutesBefore": {
          "field": "class.classType.promotionMinutes",
          "setting": "promotionMinutes"
        }
      },
      "promotedAt": "promotedAt",
      "passedOverAt": "passedOverAt",
      "passedOverReason": "passedOverReason",
      "order": "queuedAt",
      "most": {
        "field": "class.classType.waitlistMost",
        "setting": "waitlistMost"
      },
      "drop": {
        "until": "freeUntil",
        "minutes": {
          "setting": "dropFreeMinutes"
        },
        "late": {
          "at": "class.startsAt",
          "minutesBefore": {
            "field": "class.classType.lateMinutes",
            "setting": "lateMinutes"
          },
          "nightBefore": {
            "startsBefore": {
              "field": "class.classType.nightBeforeMinute",
              "setting": "nightBeforeMinute"
            },
            "at": {
              "field": "class.classType.nightCutoffMinute",
              "setting": "nightCutoffMinute"
            },
            "unless": "class.classType.lateMinutes"
          },
          "zone": "class.timezone"
        }
      },
      "offers": {
        "way": {
          "field": "class.classType.waitlistWay",
          "setting": "waitlistWay"
        },
        "minutes": {
          "field": "class.classType.answerMinutes",
          "setting": "answerMinutes"
        },
        "quiet": {
          "from": "askQuietFrom",
          "until": "askQuietUntil",
          "zone": "class.timezone"
        },
        "askedAt": "askedAt",
        "answerBy": "answerBy",
        "answer": "answer",
        "answeredAt": "answeredAt",
        "toldAt": "toldAt",
        "watch": {
          "object": "placebell",
          "on": "class",
          "person": "person",
          "active": "active",
          "toldAt": "toldAt"
        }
      }
    }
  },
  "unique": [
    {
      "fields": [
        "person",
        "class"
      ],
      "states": [
        "pending",
        "booked",
        "waiting",
        "attended",
        "no_show"
      ]
    }
  ],
  "gives": {
    "onlineLink": {
      "value": [
        "class.onlineLink",
        "class.classType.onlineLink"
      ],
      "live": [
        "booked",
        "attended"
      ],
      "when": {
        "first": [
          "class.online",
          "class.classType.online"
        ],
        "in": [
          "also",
          "only"
        ]
      },
      "opens": {
        "at": "class.startsAt",
        "minutesBefore": {
          "setting": "onlineOpensMinutes"
        }
      },
      "closes": "class.endsAt"
    }
  },
  "limits": {
    "person": "person",
    "states": [
      "pending",
      "booked",
      "waiting",
      "attended",
      "no_show"
    ],
    "starts": "class.startsAt",
    "ends": "class.endsAt",
    "zone": "class.timezone",
    "atOnce": "mostAtOnce",
    "inDay": "mostInDay",
    "inRow": "inRowMinutes",
    "overlap": "overlapAllowed"
  },
  "sellable": {
    "price": "dropInPrice",
    "memberPrice": {
      "price": "class.classType.memberPrice",
      "plans": "class.classType.memberPlans"
    },
    "mayBeFree": "members",
    "usedIn": {
      "online": [
        {
          "first": [
            "online"
          ],
          "in": [
            true
          ]
        },
        {
          "first": [
            "class.online",
            "class.classType.online"
          ],
          "in": [
            "only"
          ]
        }
      ]
    },
    "tax": {
      "code": "txcd_50021003"
    },
    "moves": {
      "held": "pending",
      "paid": "booked",
      "expired": "expired",
      "refund": [
        "cancelled",
        "excused",
        "no_show_excused",
        "cancelled_by_us",
        "given_away"
      ],
      "price": {
        "field": "class.classType.dropInPrice",
        "setting": "dropInPrice"
      },
      "title": "class.title",
      "order": "dropInOrder",
      "guest": true,
      "holdCap": {
        "setting": "dropInHoldPercent"
      },
      "hold": {
        "setting": "payHoldMinutes"
      }
    },
    "finance": {
      "category": {
        "key": "drop_ins",
        "label": "Drop-ins"
      },
      "earned": "at_date",
      "at": "class.startsAt"
    }
  },
  "allowance": {
    "spends": {
      "person": "person",
      "holder": "holder",
      "spendIn": [
        "booked"
      ],
      "returnIn": [
        "cancelled",
        "excused",
        "no_show_excused",
        "cancelled_by_us",
        "moved",
        "given_away"
      ],
      "at": "class.startsAt",
      "copy": {
        "classType": "class.classType",
        "location": "class.location"
      },
      "local": {
        "weekday": "weekday",
        "minute": "minute",
        "zone": "class.timezone"
      },
      "movedFrom": {
        "field": "movedFrom",
        "state": "moved"
      },
      "paidBy": [
        "memberships.membership",
        "memberships.pass",
        "bookings.makeup"
      ],
      "waived": "paidOtherwise",
      "came": [
        "attended"
      ],
      "makeUp": {
        "object": "makeup",
        "source": "missed",
        "kinds": "classTypes",
        "within": {
          "field": "withinHours",
          "setting": "makeUpWithinHours"
        },
        "in": [
          "cancelled",
          "late_cancelled"
        ],
        "kind": "class.classType",
        "also": "makeUpIn",
        "on": {
          "setting": "makeUps",
          "field": "makeUps"
        },
        "notice": "makeUpMinutes",
        "most": {
          "setting": "makeUpMost",
          "over": "makeUpOver"
        },
        "useBy": {
          "setting": "makeUpUseBy",
          "days": "makeUpDays"
        },
        "terms": {
          "object": "term",
          "from": "from",
          "until": "until"
        },
        "held": "makeUps"
      },
      "released": "cancelled_by_us"
    }
  },
  "counted": {
    "as": "class",
    "when": {
      "field": "state",
      "in": [
        "attended"
      ]
    },
    "at": "class.startsAt",
    "once": "class",
    "kind": "classType",
    "title": "classType.name"
  },
  "customer": {
    "field": "person",
    "read": [
      "person",
      "class",
      "state",
      "holder",
      "classType",
      "promotedAt",
      "passedOverAt",
      "passedOverReason",
      "askedAt",
      "answerBy",
      "answer",
      "answeredAt",
      "toldAt",
      "freeUntil",
      "paidOtherwise",
      "free",
      "dropInPrice",
      "dropInOrder",
      "repeat",
      "online",
      "adult",
      "adultName",
      "adultGear",
      "ticked",
      "withChild",
      "missOutcome",
      "missFee",
      "missCredit",
      "missWhy",
      "gear",
      "gearDue",
      "gearPaid"
    ],
    "write": [
      "class",
      "state",
      "holder",
      "online",
      "gear",
      "adult",
      "adultName",
      "adultGear",
      "ticked"
    ],
    "createOnly": [
      "class",
      "holder",
      "online",
      "ticked"
    ],
    "guardians": {
      "write": true,
      "madeBy": "madeBy"
    }
  },
  "calendarEntry": {
    "starts": "class.startsAt",
    "ends": "class.endsAt",
    "title": "classType.name",
    "place": "class.room.name",
    "live": [
      "booked",
      "attended"
    ],
    "zone": "class.timezone",
    "who": "class.staffMember.name",
    "with": "adultName",
    "withPerson": "adult",
    "says": {
      "waiting": "waiting",
      "pending": "to_pay",
      "attended": "came",
      "no_show": "missed",
      "no_show_excused": "missed",
      "given_away": "missed",
      "no_show_given": "missed",
      "cancelled": "cancelled",
      "late_cancelled": "cancelled",
      "excused": "cancelled",
      "cancelled_by_us": "called_off",
      "lost": "called_off"
    }
  },
  "cancelRule": {
    "cancelled": "cancelled",
    "late": "late_cancelled",
    "missed": "no_show",
    "back": {
      "late": "excused",
      "missed": "no_show_excused"
    },
    "gone": {
      "state": "no_show_given",
      "back": "given_away"
    },
    "starts": "class.startsAt",
    "ends": "class.endsAt",
    "zone": "class.timezone",
    "title": "class.title",
    "steps": [
      {
        "from": {
          "at": "class.startsAt",
          "minutesBefore": {
            "field": "class.classType.lateMinutes",
            "setting": "lateMinutes"
          },
          "nightBefore": {
            "startsBefore": {
              "field": "class.classType.nightBeforeMinute",
              "setting": "nightBeforeMinute"
            },
            "at": {
              "field": "class.classType.nightCutoffMinute",
              "setting": "nightCutoffMinute"
            },
            "unless": "class.classType.lateMinutes"
          },
          "zone": "class.timezone",
          "orLater": "freeUntil"
        },
        "costs": {
          "field": "class.classType.afterFree",
          "setting": "afterFree"
        },
        "paidCosts": {
          "setting": "payPerClassAfterFree"
        },
        "fee": {
          "field": "class.classType.lateFee",
          "setting": "lateFee"
        },
        "credit": {
          "setting": "payPerClassCredit"
        }
      }
    ],
    "missedFee": {
      "field": "class.classType.noShowFee",
      "setting": "noShowFee"
    },
    "feeFor": {
      "setting": "feesFor",
      "holders": [
        "memberships.membership"
      ]
    },
    "free": {
      "count": "freeMisses",
      "each": "freeMissesEach",
      "year": "freeYearStarts"
    },
    "tooMany": {
      "most": "missedMost",
      "days": "missedDays",
      "stopDays": "missedHoldDays",
      "cancels": "missedCancels",
      "sameDay": "missedSameDay"
    },
    "givesBack": "exemptGivesBack"
  },
  "bringOf": {
    "person": "person",
    "of": [
      "class.classType",
      "class.room"
    ],
    "at": "class.startsAt",
    "until": "class.endsAt",
    "choices": "gear",
    "due": "gearDue",
    "paid": "gearPaid",
    "enter": [
      "booked",
      "pending"
    ],
    "leave": [
      "cancelled",
      "late_cancelled",
      "excused",
      "cancelled_by_us",
      "moved",
      "expired",
      "given_away"
    ],
    "unless": "online"
  }
}
```

</details>

## Make-up class (`bookings.makeup`)

One class a customer may book in place of one they said in time they couldn't come to: theirs alone, for the class types it names, until its last day.

|  |  |
| --- | --- |
| Plural | Make-up classes |
| Title field | `title` |
| Listed in | the menu, in its suggested place |
| Suggested place | `bookings`, position 36 |
| Behaviours | [`states`](/reference/behaviours/#states), [`allowance`](/reference/behaviours/#allowance), [`customer`](/reference/behaviours/#customer) |
| Indexes | `person, state` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   | default `"Make-up class"`; read-only |   |
| `person` | `relation` | Person |   | to `person`; read-only |   |
| `uses` | `number` | Classes |   | default `1`; read-only |   |
| `classTypes` | `relation` | For |   | to `bookings.classtype`, many; read-only |   |
| `until` | `datetime` | Use by |   | read-only | The end of its last day. Empty: it has none. |
| `withinHours` | `number` | Only this many hours before |   | read-only | Empty: a class can be booked with it as soon as booking opens. |
| `missed` | `relation` | For missing |   | to `bookings.booking`; read-only |   |
| `state` | `select` | State |   | one of `ready`, `taken_off` |   |
| `reason` | `text` | Why it was added or taken off |   | read-only |   |

### Relations

- `person` → `person`
- `classTypes` → `bookings.classtype` (many)
- `missed` → `bookings.booking`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "ready",
    "moves": [
      {
        "from": "ready",
        "to": "taken_off",
        "by": [
          "host"
        ],
        "tools": [
          "makeUpTakeOff"
        ],
        "final": true
      }
    ]
  },
  "allowance": {
    "holds": {
      "person": "person",
      "uses": "uses",
      "per": "total",
      "until": "until",
      "within": "withinHours",
      "live": [
        "ready"
      ],
      "spendsOn": {
        "object": "booking",
        "when": [
          {
            "field": "classType",
            "in": "classTypes",
            "empty": "none"
          }
        ]
      }
    }
  },
  "customer": {
    "field": "person",
    "read": [
      "title",
      "person",
      "classTypes",
      "until",
      "withinHours",
      "missed",
      "state"
    ],
    "write": [],
    "guardians": {}
  }
}
```

</details>

## Term (`bookings.term`)

A term's dates. A make-up class can be used until the end of the term the missed one was in.

|  |  |
| --- | --- |
| Plural | Terms |
| Title field | `name` |
| Listed in | Settings (a set-up list) |
| Suggested place | `bookings` |
| Behaviours | [`byHand`](/reference/behaviours/#byhand) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `name` | `text` | Name | yes |   |   |
| `from` | `date` | First day | yes |   |   |
| `until` | `date` | Last day | yes |   |   |

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New term",
    "fields": [
      "name",
      "from",
      "until"
    ]
  }
}
```

</details>

## Place alert (`bookings.placebell`)

Someone who asked to be told if a place opens in a full class. They are not on its waitlist.

|  |  |
| --- | --- |
| Plural | Place alerts |
| Title field | `title` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `class` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `person` | `relation` | Person | yes | to `person` |   |
| `class` | `relation` | Class | yes | to `bookings.class` |   |
| `active` | `boolean` | Tell them |   |   | On while they want to be told. |
| `toldAt` | `datetime` | Told of a free place |   | read-only | When they were last told that a place was free. |

### Relations

- `person` → `person`
- `class` → `bookings.class`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "person",
        "class"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "person",
      "class",
      "active",
      "toldAt"
    ],
    "write": [
      "class",
      "active"
    ],
    "createOnly": [
      "class"
    ],
    "guardians": {
      "write": true
    }
  }
}
```

</details>

## Weekly booking (`bookings.repeat`)

A customer's class every week at one day and time, which books itself as booking opens for them.

|  |  |
| --- | --- |
| Plural | Weekly bookings |
| Title field | `title` |
| Listed in | the menu, in its suggested place |
| Suggested place | `bookings`, position 33 |
| Behaviours | [`states`](/reference/behaviours/#states), [`repeats`](/reference/behaviours/#repeats), [`located`](/reference/behaviours/#located), [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `person, state`; `state`; `classType, state` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `person` | `relation` | Person | yes | to `person` |   |
| `classType` | `relation` | Class type | yes | to `bookings.classtype` |   |
| `weekday` | `number` | Weekday | yes | min 1; max 7 |   |
| `minute` | `number` | Starts at | yes | min 0; max 1439 | By the class's own clock, in minutes after midnight. |
| `location` | `relation` | Location | yes | to `location` | Where the class is. |
| `from` | `date` | From |   |   | Empty: from when it was set. |
| `until` | `date` | Until |   |   | Empty: until it is stopped. |
| `waits` | `boolean` | Joins the waitlist when full |   | default `true` |   |
| `gear` | `document` | Gear |   |   | What they said about each thing they need, for every week it books. |
| `skips` | `longText` | Weeks skipped |   |   | The dates left out (2027-02-09), separated by spaces. |
| `state` | `select` | State |   | one of `active`, `asking`, `ended` |   |
| `adult` | `relation` | Adult with them |   | to `person` | Who is with the child it is for. |
| `adultName` | `text` | Adult with them (name) |   |   | The adult's name, when they are not on file. |
| `ticked` | `text` | Ticked when booking |   |   | The words that were ticked, as they were then. |
| `adultGear` | `document` | Gear for the adult |   |   | What was said about the gear of the adult with them, for the adult's own booking made with this one. Changed on the adult's booking after. |
| `setAt` | `datetime` | Set |   | read-only | When it was set: the host books them in this order. |
| `setBy` | `user` | Set by |   | read-only | The staff account that set it. Empty when the customer did. |
| `madeBy` | `relation` | Set by (customer) |   | to `person`; read-only | The customer who set it: the person, or their parent or guardian. |
| `series` | `relation` | Weekly class |   | to `bookings.series`; read-only | The weekly class it was set on, by which the host sees that it moved. |
| `newWeekday` | `number` | Moved to weekday |   | read-only |   |
| `newMinute` | `number` | Moved to time |   | read-only |   |
| `through` | `datetime` | Booked up to |   | read-only |   |
| `nextAt` | `datetime` | Looked at next |   | read-only |   |
| `lastClass` | `relation` | Last class |   | to `bookings.class`; read-only |   |
| `lastReason` | `text` | Why the last was not booked |   | read-only |   |
| `lastAt` | `datetime` | Last looked at |   | read-only |   |

### Relations

- `person` → `person`
- `classType` → `bookings.classtype`
- `location` → `location`
- `adult` → `person`
- `madeBy` → `person`
- `series` → `bookings.series`
- `lastClass` → `bookings.class`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "active",
    "moves": [
      {
        "from": "active",
        "to": "asking",
        "by": [
          "host"
        ]
      },
      {
        "from": [
          "active",
          "asking"
        ],
        "to": "ended",
        "by": [
          "staff",
          "customer"
        ],
        "final": true
      }
    ]
  },
  "repeats": {
    "makes": "booking",
    "link": "repeat",
    "person": "person",
    "madeBy": "madeBy",
    "of": "classType",
    "weekday": "weekday",
    "minute": "minute",
    "on": {
      "starts": "startsAt",
      "zone": "timezone",
      "of": "classType",
      "series": "series"
    },
    "from": "from",
    "until": "until",
    "skips": "skips",
    "waits": "waits",
    "gear": "gear",
    "setAt": "setAt",
    "series": "series",
    "suggests": {
      "weekday": "newWeekday",
      "minute": "newMinute"
    },
    "state": "active",
    "asks": "asking",
    "through": "through",
    "nextAt": "nextAt",
    "last": {
      "on": "lastClass",
      "reason": "lastReason",
      "at": "lastAt"
    },
    "copies": [
      "adult",
      "adultName",
      "adultGear",
      "ticked"
    ],
    "kept": "repeatPlaces",
    "allowed": {
      "setting": "repeatAllowed",
      "held": "repeats"
    }
  },
  "located": {
    "field": "location"
  },
  "unique": [
    {
      "fields": [
        "person",
        "classType",
        "weekday",
        "minute",
        "location"
      ],
      "states": [
        "active",
        "asking"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "person",
      "classType",
      "weekday",
      "minute",
      "location",
      "from",
      "until",
      "waits",
      "gear",
      "skips",
      "state",
      "setAt",
      "newWeekday",
      "newMinute",
      "lastClass",
      "lastReason",
      "lastAt",
      "adult",
      "adultName",
      "adultGear",
      "ticked"
    ],
    "write": [
      "classType",
      "weekday",
      "minute",
      "location",
      "from",
      "until",
      "waits",
      "gear",
      "skips",
      "state",
      "adult",
      "adultName",
      "adultGear",
      "ticked"
    ],
    "createOnly": [
      "classType",
      "weekday",
      "minute",
      "location",
      "from",
      "gear"
    ],
    "guardians": {
      "write": true,
      "madeBy": "madeBy"
    }
  }
}
```

</details>

## Ask for a place (`bookings.ask`)

One person asking for a place in one class of a class type that is asked for first. Staff answer it on Today.

|  |  |
| --- | --- |
| Plural | Asks for a place |
| Title field | `title` |
| Listed in | the menu, in its suggested place |
| Suggested place | `bookings`, position 34 |
| Behaviours | [`states`](/reference/behaviours/#states), [`agesOf`](/reference/behaviours/#agesof), [`personRules`](/reference/behaviours/#personrules), [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `class, state`; `person, state`; `state` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `class` | `relation` | Class | yes | to `bookings.class` |   |
| `person` | `relation` | Person | yes | to `person` |   |
| `state` | `select` | Answer |   | one of `asked`, `yes`, `no`, `withdrawn`, `ended` |   |
| `madeBy` | `relation` | Asked by (customer) |   | to `person`; read-only | The customer who asked, set by the host: the person themselves, or the parent or guardian who asked for them. |
| `answeredAt` | `datetime` | Answered |   | read-only |   |
| `answeredBy` | `user` | Answered by |   | read-only | The staff account that said yes or no. |

### Relations

- `class` → `bookings.class`
- `person` → `person`
- `madeBy` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "asked",
    "create": {
      "window": {
        "until": {
          "at": "class.startsAt",
          "minutesBefore": {
            "field": "class.classType.closesMinutes",
            "setting": "closesMinutes"
          }
        }
      },
      "closed": "class.closed"
    },
    "follows": {
      "relation": "class",
      "when": {
        "cancelled": "ended"
      },
      "from": [
        "asked"
      ]
    },
    "moves": [
      {
        "from": "asked",
        "to": "yes",
        "by": [
          "staff"
        ]
      },
      {
        "from": "asked",
        "to": "no",
        "by": [
          "staff"
        ]
      },
      {
        "from": "asked",
        "to": "withdrawn",
        "by": [
          "staff",
          "customer"
        ],
        "final": true
      },
      {
        "from": "asked",
        "to": "ended",
        "by": [
          "host"
        ],
        "final": true
      }
    ],
    "after": [
      {
        "from": "asked",
        "to": "ended",
        "at": "class.startsAt",
        "minutesAfter": 0
      }
    ]
  },
  "agesOf": {
    "person": "person",
    "of": "class.classType",
    "on": "class.startsAt",
    "zone": "class.timezone",
    "enter": [
      "asked"
    ]
  },
  "personRules": {
    "person": "person",
    "enter": [
      "asked"
    ],
    "at": "class.startsAt",
    "zone": "class.timezone",
    "what": [
      "class.classType"
    ]
  },
  "unique": [
    {
      "fields": [
        "person",
        "class"
      ],
      "states": [
        "asked",
        "no"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "person",
      "class",
      "state"
    ],
    "write": [
      "class",
      "state"
    ],
    "createOnly": [
      "class"
    ],
    "guardians": {
      "write": true,
      "madeBy": "madeBy"
    }
  }
}
```

</details>

## Service (`bookings.service`)

A kind of one-to-one session the business offers (personal training, 60 minutes): its length, buffers, the rooms it may use and its booking rules. Who gives it is a qualification, not a list here. More lengths, each with its own price, are records of their own (stage 152).

|  |  |
| --- | --- |
| Plural | Services |
| Title field | `title` |
| Listed in | Settings (a set-up list) |
| Suggested place | `bookings` |
| Behaviours | [`byHand`](/reference/behaviours/#byhand), [`ages`](/reference/behaviours/#ages), [`bring`](/reference/behaviours/#bring), [`needs`](/reference/behaviours/#needs), [`public`](/reference/behaviours/#public), [`customerVia`](/reference/behaviours/#customervia) |
| Indexes | `active` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title | yes |   |   |
| `description` | `longText` | Description |   |   |   |
| `length` | `number` | Length (minutes) | yes | min 5; max 480 |   |
| `bufferBefore` | `number` | Buffer before (minutes) |   | min 0; max 240 | Minutes kept free before each session, for the staff member and the room. |
| `bufferAfter` | `number` | Buffer after (minutes) |   | min 0; max 240 | Minutes kept free after each session, for the staff member and the room. |
| `price` | `currency` | Price per session |   | a person's to change | What one session costs when paid for on its own. Empty: not sold per session. |
| `memberPrice` | `currency` | Price for people on a plan |   | min 0.01; a person's to change | What someone on a plan pays for one. Empty: the same price. |
| `uses` | `number` | Sessions it uses |   | min 1; max 20; a person's to change | How many sessions of a pass or membership one booking uses. Empty: one. |
| `photo` | `image` | Photo |   |   |   |
| `rooms` | `relation` | Rooms it may use |   | to `bookings.room`, many | In the order they are offered: an appointment takes the first one free. Empty: it needs no room. |
| `step` | `number` | Start times every (minutes) |   | min 15; max 60 | 15, 30 or 60: start times on the hour and every this many minutes. Empty: 30. |
| `opensDays` | `number` | Booking opens (days before) |   | min 0; max 365; a person's to change | Clients may book this many days ahead. Empty: the organisation's setting. |
| `closesMinutes` | `number` | Booking closes (minutes before) |   | min 0; max 10080; a person's to change | Clients may book until this many minutes before a session. Empty: the organisation's setting. |
| `lateMinutes` | `number` | Late cancel from (minutes before) |   | min 0; max 10080; a person's to change | A cancel this close to the start or closer is late and keeps the session it used. Empty: the organisation's setting. |
| `lateDays` | `number` | Free to cancel until: days before, with a clock time |   | min 0; max 7; a person's to change | 1 is the day before. Read only with a clock time; empty then, 1. |
| `lateAt` | `number` | Free to cancel until: a clock time |   | min 0; max 1439; a person's to change | In place of so long before: 1,020 is 5:00 pm the day before. In minutes after midnight. |
| `lateCosts` | `select` | Cancelling after that |   | one of `uses`, `share`, `amount`, `no`; a person's to change | What a cancel costs once it is not free. Empty: it uses the session. |
| `lateShare` | `number` | Cancelling after that: share of the price (percent) |   | min 1; max 100; a person's to change |   |
| `lateAmount` | `currency` | Cancelling after that: set amount |   | a person's to change |   |
| `step2Minutes` | `number` | Cancelling, second step: from (minutes before) |   | min 0; max 10080; a person's to change | Empty, with no clock time either: there is no such step. |
| `step2Days` | `number` | Cancelling, second step: days before, with a clock time |   | min 0; max 7; a person's to change |   |
| `step2At` | `number` | Cancelling, second step: from a clock time |   | min 0; max 1439; a person's to change | In place of so long before: 1,020 is 5:00 pm. In minutes after midnight. |
| `step2Costs` | `select` | Cancelling, second step: what it costs |   | one of `uses`, `share`, `amount`, `no`; a person's to change |   |
| `step2Share` | `number` | Cancelling, second step: share of the price (percent) |   | min 1; max 100; a person's to change |   |
| `step2Amount` | `currency` | Cancelling, second step: set amount |   | a person's to change |   |
| `step2DaysNow` | `formula` | Cancelling, second step: days |   |   |   |
| `step2MinutesNow` | `formula` | Cancelling, second step: minutes |   |   |   |
| `step3Minutes` | `number` | Cancelling, third step: from (minutes before) |   | min 0; max 10080; a person's to change | Empty, with no clock time either: there is no such step. |
| `step3Days` | `number` | Cancelling, third step: days before, with a clock time |   | min 0; max 7; a person's to change |   |
| `step3At` | `number` | Cancelling, third step: from a clock time |   | min 0; max 1439; a person's to change | In place of so long before: 1,020 is 5:00 pm. In minutes after midnight. |
| `step3Costs` | `select` | Cancelling, third step: what it costs |   | one of `uses`, `share`, `amount`, `no`; a person's to change |   |
| `step3Share` | `number` | Cancelling, third step: share of the price (percent) |   | min 1; max 100; a person's to change |   |
| `step3Amount` | `currency` | Cancelling, third step: set amount |   | a person's to change |   |
| `step3DaysNow` | `formula` | Cancelling, third step: days |   |   |   |
| `step3MinutesNow` | `formula` | Cancelling, third step: minutes |   |   |   |
| `moveMinutes` | `number` | Moving is free until (minutes before) |   | min 0; max 10080; a person's to change | Empty: for as long as cancelling is free. |
| `lateDaysNow` | `formula` | Free to cancel until: days |   |   |   |
| `lateMinutesNow` | `formula` | Free to cancel until: minutes |   |   |   |
| `moveDaysNow` | `formula` | Moving is free until: days |   |   |   |
| `moveAtNow` | `formula` | Moving is free until: clock time |   |   |   |
| `moveMinutesNow` | `formula` | Moving is free until: minutes |   |   |   |
| `freeOnUs` | `boolean` | Add a free one when we cancel late |   | default `false`; a person's to change | When the business cancels one once it was too late to cancel it for free, the client gets a free one as well as the session back. |
| `forTwo` | `select` | For two people |   | one of `no`, `may`, `only`; default `"no"`; a person's to change | Whether somebody may bring a second person, or must. |
| `pairPrice` | `currency` | Price each, for two |   | a person's to change | What each of two people pays when they come together. Empty: the same as for one. |
| `pairSplit` | `boolean` | Each of two can pay half |   | default `false`; a person's to change | The one who books pays their own part, and the other pays when they come. |
| `pairOnly` | `formula` | Only for two people |   |   |   |
| `coachWeekly` | `boolean` | Staff members can hold the same time every week |   | default `true`; a person's to change | A staff member may keep a client the same time every week. |
| `reviewWeeks` | `number` | Regular review: every (weeks) |   | min 1; max 104; a person's to change | People on the plans chosen are due one this often, and see when. Empty: it is not a review. |
| `agesFrom` | `number` | Ages from |   | min 0; max 120; a person's to change | The youngest it is for. Empty: no youngest. |
| `agesTo` | `number` | Ages to |   | min 0; max 120; a person's to change | The oldest it is for, included. Empty: no oldest. |
| `agesIn` | `select` | Ages in |   | one of `years`, `months`; a person's to change | Years, or months for little ones. Empty: years. |
| `gear` | `relation` | Gear |   | to `bookings.gear`, many | What people need for it. They say how they have each while they book. |
| `goodToKnow` | `document` | Good to know |   |   | Short lines people read before they book and in their reminder. A line may have a time: No shaving in the 12 hours before, Arrive 10 minutes early. |
| `needs` | `document` | Needs |   | a person's to change | What someone must have first: levels (this or higher, or no higher than `upTo`) and skills, all of them or any one (`match`), for everyone or only people under an age (`under`) or new since a day (`since`). needs.choices lists what can be asked for. Empty: nothing. |
| `whoBooks` | `select` | Who books it |   | one of `members_visitors`, `members`, `staff`; default `"members_visitors"`; a person's to change |   |
| `active` | `boolean` | Offered |   | default `true` |   |
| `notHere` | `boolean` | Not offered at a location |   |   | Set for one location: nobody books it there, staff included. |
| `bookable` | `select` | Booked in the app and on the website |   | one of `desk`, `online`; default `"desk"`; a person's to change | Whether customers book it themselves. Staff can always book it for them. |
| `payThere` | `boolean` | Can be paid for at the business |   | default `false`; a person's to change | Someone with nothing that covers it books it and pays its price when they come. Off: only a pass or membership that covers it pays. |
| `video` | `boolean` | By video |   | default `false` | It is held over a video call. The person booked is given the link. |
| `videoLink` | `url` | Video link |   |   | Used when the staff member has no link of their own. |
| `staffOnly` | `formula` | Booked by staff only |   |   |   |
| `owable` | `formula` | Booked now, paid for later |   |   |   |
| `closed` | `formula` | Not offered |   |   |   |

### Relations

- `rooms` → `bookings.room` (many)
- `gear` → `bookings.gear` (many)

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "byHand": {
    "label": "New service",
    "fields": [
      "title",
      "length",
      "price"
    ]
  },
  "ages": {
    "from": "agesFrom",
    "to": "agesTo",
    "in": "agesIn"
  },
  "bring": {
    "gear": "gear",
    "know": "goodToKnow"
  },
  "needs": {
    "field": "needs"
  },
  "public": {
    "read": [
      "title",
      "description",
      "photo",
      "length",
      "price",
      "memberPrice",
      "uses",
      "payThere",
      "whoBooks",
      "video",
      "notHere",
      "forTwo",
      "pairPrice",
      "pairSplit",
      "needs"
    ],
    "when": [
      {
        "field": "bookable",
        "in": [
          "online"
        ]
      },
      {
        "field": "active",
        "is": true
      },
      {
        "field": "whoBooks",
        "in": [
          "members_visitors",
          "members"
        ]
      }
    ]
  },
  "customerVia": {
    "from": "bookings.appointment",
    "field": "service",
    "read": [
      "title",
      "description",
      "photo",
      "length",
      "price",
      "memberPrice",
      "uses",
      "payThere",
      "whoBooks",
      "video",
      "notHere",
      "forTwo",
      "pairPrice",
      "pairSplit",
      "needs"
    ]
  }
}
```

</details>

## Another length (`bookings.servicelength`)

One more length a service can be booked for, with its own price.

|  |  |
| --- | --- |
| Plural | More lengths |
| Title field | `title` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`public`](/reference/behaviours/#public), [`customerVia`](/reference/behaviours/#customervia) |
| Indexes | `service, minutes` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `service` | `relation` | Service | yes | to `bookings.service` |   |
| `minutes` | `number` | Length (minutes) | yes | min 5; max 480 |   |
| `price` | `currency` | Price per session |   | a person's to change | What one session of this length costs when paid for on its own. Empty: not sold on its own. |
| `memberPrice` | `currency` | Price for people on a plan |   | min 0.01; a person's to change | What someone on a plan pays for one. Empty: the same price. |
| `uses` | `number` | Sessions it uses |   | min 1; max 20; a person's to change | How many sessions of a pass or membership this length uses. Empty: one. |
| `pairPrice` | `currency` | Price each, for two |   | a person's to change | What each of two people pays when they come together. Empty: the same as for one. |

### Relations

- `service` → `bookings.service`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "public": {
    "read": [
      "title",
      "service",
      "minutes",
      "price",
      "memberPrice",
      "uses",
      "pairPrice"
    ],
    "when": {
      "via": "service",
      "field": "bookable",
      "in": [
        "online"
      ]
    }
  },
  "customerVia": {
    "from": "bookings.appointment",
    "field": "lengthOption",
    "read": [
      "title",
      "service",
      "minutes",
      "price",
      "uses",
      "pairPrice"
    ]
  }
}
```

</details>

## Extra for a staff member (`bookings.serviceextra`)

What a service costs on top of its price with one staff member.

|  |  |
| --- | --- |
| Plural | Extras for staff members |
| Title field | `title` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`public`](/reference/behaviours/#public) |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `service` | `relation` | Service | yes | to `bookings.service` |   |
| `staffMember` | `relation` | Staff member | yes | to `bookings.staffmember` |   |
| `extra` | `currency` | On top of the price | yes | a person's to change |   |

### Relations

- `service` → `bookings.service`
- `staffMember` → `bookings.staffmember`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "service",
        "staffMember"
      ]
    }
  ],
  "public": {
    "read": [
      "service",
      "staffMember",
      "extra"
    ],
    "when": {
      "via": "service",
      "field": "bookable",
      "in": [
        "online"
      ]
    }
  }
}
```

</details>

## Appointment (`bookings.appointment`)

One booked one-to-one session: a client, a staff member, a service, a start and an end, and the room it takes.

|  |  |
| --- | --- |
| Plural | Appointments |
| Title field | `title` |
| Listed in | the menu, in its suggested place |
| Suggested place | `bookings`, position 33 |
| Behaviours | [`staffed`](/reference/behaviours/#staffed), [`occupies`](/reference/behaviours/#occupies), [`byHand`](/reference/behaviours/#byhand), [`located`](/reference/behaviours/#located), [`agree`](/reference/behaviours/#agree), [`cancelRule`](/reference/behaviours/#cancelrule), [`gives`](/reference/behaviours/#gives), [`allowance`](/reference/behaviours/#allowance), [`sellable`](/reference/behaviours/#sellable), [`personRules`](/reference/behaviours/#personrules), [`joined`](/reference/behaviours/#joined), [`agesOf`](/reference/behaviours/#agesof), [`customer`](/reference/behaviours/#customer), [`bringOf`](/reference/behaviours/#bringof), [`calendarEntry`](/reference/behaviours/#calendarentry), [`agreements`](/reference/behaviours/#agreements), [`states`](/reference/behaviours/#states) |
| Indexes | `startsAt`; `staffMember, startsAt`; `person, startsAt`; `state, startsAt`; `service`; `endsAt` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `service` | `relation` | Service | yes | to `bookings.service` |   |
| `lengthOption` | `relation` | Length |   | to `bookings.servicelength`; read-only | Which of the service's other lengths it is. Empty: the service's own. |
| `person` | `relation` | Client |   | to `person` |   |
| `staffMember` | `relation` | Staff member |   | to `bookings.staffmember` |   |
| `location` | `relation` | Location | yes | to `location` | Where it is held. The room's, when it has one. |
| `room` | `relation` | Room |   | to `bookings.room` | Left empty, the host gives it the first of the service's rooms free then. |
| `startsAt` | `datetime` | Starts | yes |   |   |
| `endsAt` | `datetime` | Ends | yes |   |   |
| `timezone` | `timezone` | Time zone | yes |   |   |
| `lateAnchor` | `datetime` | Late cancel counted from |   | read-only | Set by the host: its start, or, when it was moved, the start of the appointment it replaced. The late-cancel point is counted back from it. |
| `state` | `select` | State |   | one of `booked`, `pending`, `unpaid`, `cancelled`, `late_cancelled`, `excused`, `attended`, `no_show`, `cancelled_by_us`, `lost`, `moved`, `expired` |   |
| `holder` | `text` | Paid from |   |   | The pass or membership the appointment spent a session of (its id). Left empty, the host chooses the one whose session would lapse first. |
| `serviceId` | `text` | Service (for passes) |   | read-only | The service, copied by the host: what a pass's services are compared with. |
| `placeId` | `text` | Location (for passes) |   | read-only | The location, copied by the host. |
| `weekday` | `number` | Weekday |   | read-only | The local weekday (1 Monday to 7 Sunday), set by the host. |
| `minute` | `number` | Local start time |   | read-only | The local start, in minutes after midnight, set by the host. |
| `uses` | `number` | Sessions it uses |   | read-only | How many sessions of the pass or membership it uses, kept by the host when it is made. |
| `paidOtherwise` | `boolean` | Paid at the desk |   | read-only | Paid at the desk or another way: it spends no session. Set when it is made. |
| `owes` | `boolean` | Pays when they come |   | read-only | Booked without a pass or membership: they pay its price at the desk. |
| `amount` | `currency` | To pay |   | read-only | What it cost when it was booked, with any extra for the staff member. |
| `paidAt` | `datetime` | Paid on |   | read-only | When it was paid, at the desk or by card in the app. |
| `paidOrder` | `text` | Order |   | read-only | The order that pays for it, when it is paid by card in the app. |
| `secondPerson` | `relation` | Second person |   | to `person`; read-only | Who comes with them, when it is somebody the business knows. |
| `secondName` | `text` | Second person's name |   | read-only | Who comes with them, when it is somebody else. |
| `secondOwes` | `currency` | Second person to pay |   | read-only | The second person's part, paid when they come. Empty: the first pays for both. |
| `secondPaidAt` | `datetime` | Second person paid on |   | read-only |   |
| `direct` | `boolean` | Paid straight to the staff member |   | read-only | The client pays the staff member, not the business. |
| `weekly` | `relation` | Same time every week |   | to `bookings.weeklytime`; read-only | The weekly time that booked it. |
| `cover` | `select` | Stand-in |   | one of `stand_in`, `asked`; read-only |   |
| `coverFor` | `relation` | Standing in for |   | to `bookings.staffmember`; read-only |   |
| `coverClosed` | `formula` | No stand-in |   |   |   |
| `bookedBy` | `user` | Booked by |   | read-only | The staff account that booked it. |
| `madeBy` | `relation` | Booked by (customer) |   | to `person`; read-only | The customer who booked it, set by the host: the person themselves, or the parent or guardian who booked for them. Empty when staff booked. |
| `movedFrom` | `relation` | Moved from |   | to `bookings.appointment`; read-only | The appointment this one replaced when it was moved to another time. |
| `missedAt` | `datetime` | Missed at |   | read-only | When it was cancelled late, or became a no-show. Set by the host. |
| `missOutcome` | `select` | What it cost |   | one of `used`, `fee`, `free`, `none`, `let_off`; read-only | Set by the host once what was booked has started, or is over. |
| `missFee` | `number` | Fee |   | read-only | What was charged for it, in the business's currency. |
| `missCredit` | `number` | Came back |   | read-only | The part of its price that came back, in the business's currency. |
| `missBack` | `boolean` | The visit came back |   | read-only | It cost part of the price in place of the visit, which goes back. |
| `missFree` | `boolean` | Told it was a free one |   | read-only | Whoever cancelled it late read that it was one of the year's free ones. |
| `missWhy` | `select` | Why nothing was counted |   | one of `waitlist`, `taken`, `changed`, `rebooked`; read-only |   |
| `letOffReason` | `text` | Why they were let off |   | read-only |   |
| `letOffAt` | `datetime` | Let off at |   | read-only |   |
| `letOffBy` | `user` | Let off by |   | read-only |   |
| `bookedStart` | `datetime` | Start when booked |   | read-only | When what they booked started then: a time changed since costs nothing. |
| `gear` | `document` | Gear |   |   | What they said about each thing they need: their own, borrow or buy. The host writes the names and prices. |
| `gearDue` | `number` | Gear to pay |   | read-only | What the gear they borrow or buy comes to, worked out by the host. |
| `gearPaid` | `select` | Gear paid |   | one of `with_booking`, `at_desk`; read-only | Paid with the booking, or at the desk. Empty: nothing paid yet. |
| `note` | `longText` | Staff note |   |   |   |
| `anywayRules` | `multiSelect` | Let past |   | one of `ages`, `birth_date_needed`, `adult_needed`, `adult_full`, `adult_place`, `tick_needed`, `needs`, `person_on_hold`, `person_limited`, `who_can`, `not_open`, `closed`, `overlap`, `in_row`, …; read-only | What staff let them past when they were booked. |
| `anywayReason` | `text` | Why they were let past |   | read-only | The reason given, if any. |
| `markedAt` | `datetime` | Attendance marked |   | read-only | When it was marked attended or not come. |
| `markedBy` | `user` | Marked by |   | read-only | The staff account that marked it. Empty when the host marked it attended. |
| `markedByName` | `text` | Marked by |   | read-only | That staff member's name as it was then. |
| `cancelledReason` | `longText` | Why it was cancelled or given back |   | read-only |   |

### Relations

- `service` → `bookings.service`
- `lengthOption` → `bookings.servicelength`
- `person` → `person`
- `staffMember` → `bookings.staffmember`
- `location` → `location`
- `room` → `bookings.room`
- `secondPerson` → `person`
- `weekly` → `bookings.weeklytime`
- `coverFor` → `bookings.staffmember`
- `madeBy` → `person`
- `movedFrom` → `bookings.appointment`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "staffed": {
    "who": {
      "field": "staffMember",
      "account": "user"
    },
    "starts": "startsAt",
    "ends": "endsAt",
    "zone": "timezone",
    "kind": "service",
    "live": [
      "pending",
      "unpaid",
      "booked",
      "attended",
      "no_show"
    ],
    "place": "room.name",
    "claimBefore": {
      "field": "service.bufferBefore"
    },
    "claimAfter": {
      "field": "service.bufferAfter"
    },
    "account": "required",
    "private": true,
    "open": {
      "length": {
        "field": "service.length",
        "choice": {
          "by": "lengthOption",
          "field": "minutes",
          "of": "service"
        }
      },
      "step": {
        "field": "service.step"
      },
      "rooms": {
        "field": "service.rooms"
      },
      "client": "person",
      "closedBy": {
        "object": "closure",
        "from": "fromDate",
        "until": "untilDate",
        "at": "locations"
      },
      "held": {
        "object": "weeklytime",
        "who": "staffMember",
        "client": "person",
        "weekday": "weekday",
        "minute": "minute",
        "minutes": "minutes",
        "zone": "timezone",
        "from": "from",
        "until": "until",
        "live": [
          "active"
        ],
        "when": "holding"
      },
      "customer": true
    }
  },
  "occupies": {
    "thing": "room",
    "starts": "startsAt",
    "ends": "endsAt",
    "live": [
      "pending",
      "unpaid",
      "booked",
      "attended",
      "no_show"
    ],
    "before": {
      "field": "service.bufferBefore"
    },
    "after": {
      "field": "service.bufferAfter"
    },
    "only": [
      "exclusive",
      "bookable"
    ]
  },
  "byHand": {
    "label": "Book an appointment",
    "help": "One session with a staff member for a client. It uses a session of a pass or membership they hold, unless they paid at the desk.",
    "fields": [
      "person",
      "service",
      "startsAt",
      "staffMember",
      "room",
      "paidOtherwise",
      "note"
    ],
    "tool": {
      "name": "bookAppointment",
      "input": {
        "person": "personId",
        "service": "serviceId",
        "startsAt": "startsAt",
        "staffMember": "staffMemberId",
        "room": "roomId",
        "paidOtherwise": "paidAtDesk",
        "note": "note"
      },
      "made": "appointmentId"
    }
  },
  "located": {
    "field": "location"
  },
  "agree": [
    {
      "a": "location",
      "b": "room.location"
    }
  ],
  "cancelRule": {
    "cancelled": "cancelled",
    "late": "late_cancelled",
    "back": {
      "late": "excused"
    },
    "starts": "startsAt",
    "ends": "endsAt",
    "zone": "timezone",
    "title": "service.title",
    "price": [
      "amount",
      "lengthOption.price",
      "service.price"
    ],
    "returnsTo": "payment",
    "steps": [
      {
        "from": {
          "at": "lateAnchor",
          "daysBefore": {
            "field": "service.lateDaysNow"
          },
          "atMinute": {
            "field": "service.lateAt"
          },
          "minutesBefore": {
            "first": "service.lateMinutesNow",
            "field": "service.lateMinutes",
            "setting": "appointmentLateMinutes"
          },
          "zone": "timezone"
        },
        "costs": {
          "field": "service.lateCosts"
        },
        "share": {
          "field": "service.lateShare"
        },
        "amount": {
          "field": "service.lateAmount"
        }
      },
      {
        "from": {
          "at": "lateAnchor",
          "daysBefore": {
            "field": "service.step2DaysNow"
          },
          "atMinute": {
            "field": "service.step2At"
          },
          "minutesBefore": {
            "field": "service.step2MinutesNow"
          },
          "zone": "timezone"
        },
        "costs": {
          "field": "service.step2Costs"
        },
        "share": {
          "field": "service.step2Share"
        },
        "amount": {
          "field": "service.step2Amount"
        }
      },
      {
        "from": {
          "at": "lateAnchor",
          "daysBefore": {
            "field": "service.step3DaysNow"
          },
          "atMinute": {
            "field": "service.step3At"
          },
          "minutesBefore": {
            "field": "service.step3MinutesNow"
          },
          "zone": "timezone"
        },
        "costs": {
          "field": "service.step3Costs"
        },
        "share": {
          "field": "service.step3Share"
        },
        "amount": {
          "field": "service.step3Amount"
        }
      }
    ]
  },
  "gives": {
    "videoLink": {
      "value": [
        "staffMember.videoLink",
        "service.videoLink"
      ],
      "live": [
        "booked"
      ],
      "opens": {
        "at": "startsAt",
        "minutesBefore": 15
      },
      "closes": "endsAt"
    }
  },
  "allowance": {
    "spends": {
      "person": "person",
      "holder": "holder",
      "spendIn": [
        "booked"
      ],
      "returnIn": [
        "cancelled",
        "excused",
        "cancelled_by_us",
        "moved"
      ],
      "at": "startsAt",
      "copy": {
        "serviceId": "service.id",
        "placeId": "location.id"
      },
      "local": {
        "weekday": "weekday",
        "minute": "minute",
        "zone": "timezone"
      },
      "movedFrom": {
        "field": "movedFrom",
        "state": "moved",
        "fixed": [
          "startsAt",
          "endsAt",
          "service",
          "lengthOption"
        ],
        "anchor": {
          "field": "lateAnchor",
          "from": "startsAt"
        }
      },
      "paidBy": [
        "memberships.membership",
        "memberships.pass",
        "bookings.freesession"
      ],
      "waived": "paidOtherwise",
      "came": [
        "attended"
      ],
      "units": {
        "field": "uses",
        "from": [
          "lengthOption.uses",
          "service.uses"
        ]
      },
      "owed": {
        "field": "owes",
        "when": [
          "service.owable",
          "staffMember.paysDirect"
        ]
      },
      "released": "cancelled_by_us"
    }
  },
  "sellable": {
    "price": "amount",
    "usedIn": {
      "online": [
        {
          "first": [
            "service.video"
          ],
          "in": [
            true
          ]
        }
      ]
    },
    "tax": {
      "code": "txcd_50021003"
    },
    "moves": {
      "held": "pending",
      "paid": "booked",
      "expired": "expired",
      "refund": [
        "cancelled",
        "excused",
        "cancelled_by_us"
      ],
      "tool": {
        "price": true,
        "sets": [
          "lengthOption",
          "location",
          "secondPerson",
          "secondName",
          "secondOwes"
        ]
      },
      "title": "service.title",
      "order": "paidOrder",
      "paidAt": "paidAt",
      "hold": {
        "setting": "payHoldMinutes"
      }
    },
    "finance": {
      "category": {
        "key": "one_to_ones",
        "label": "One to ones"
      },
      "earned": "at_date",
      "at": "startsAt"
    }
  },
  "personRules": {
    "person": "person",
    "enter": [
      "pending",
      "unpaid",
      "booked"
    ],
    "at": "startsAt",
    "zone": "timezone",
    "what": [
      "service"
    ],
    "cancel": "cancelled_by_us",
    "lose": "lost",
    "again": [
      "person",
      "service",
      "lengthOption",
      "staffMember",
      "room",
      "startsAt",
      "endsAt",
      "timezone",
      "paidOtherwise",
      "owes",
      "madeBy",
      "note",
      "gear"
    ],
    "anyway": "anywayRules",
    "came": {
      "state": "attended",
      "ends": "endsAt",
      "at": "markedAt"
    }
  },
  "joined": {
    "person": "person",
    "states": [
      "attended"
    ]
  },
  "agesOf": {
    "person": "person",
    "of": "service",
    "on": "startsAt",
    "zone": "timezone",
    "enter": [
      "pending",
      "booked"
    ],
    "anyway": "anywayRules"
  },
  "customer": {
    "field": "person",
    "read": [
      "person",
      "service",
      "lengthOption",
      "staffMember",
      "location",
      "room",
      "startsAt",
      "endsAt",
      "timezone",
      "state",
      "holder",
      "uses",
      "paidOtherwise",
      "owes",
      "amount",
      "paidAt",
      "paidOrder",
      "secondPerson",
      "secondName",
      "secondOwes",
      "secondPaidAt",
      "direct",
      "weekly",
      "cover",
      "coverFor",
      "missOutcome",
      "missCredit",
      "gear",
      "gearDue",
      "gearPaid"
    ],
    "write": [
      "service",
      "staffMember",
      "startsAt",
      "endsAt",
      "state",
      "holder",
      "gear"
    ],
    "createOnly": [
      "service",
      "staffMember",
      "startsAt",
      "endsAt",
      "holder"
    ],
    "guardians": {
      "write": true,
      "madeBy": "madeBy"
    }
  },
  "bringOf": {
    "person": "person",
    "of": [
      "service",
      "room"
    ],
    "at": "startsAt",
    "until": "endsAt",
    "choices": "gear",
    "due": "gearDue",
    "paid": "gearPaid",
    "enter": [
      "booked",
      "pending"
    ],
    "leave": [
      "cancelled",
      "late_cancelled",
      "excused",
      "cancelled_by_us",
      "moved",
      "expired"
    ]
  },
  "calendarEntry": {
    "starts": "startsAt",
    "ends": "endsAt",
    "title": "service.title",
    "place": "room.name",
    "live": [
      "booked",
      "attended"
    ],
    "zone": "timezone",
    "who": "staffMember.name",
    "says": {
      "pending": "to_pay",
      "unpaid": "to_pay",
      "attended": "came",
      "no_show": "missed",
      "cancelled": "cancelled",
      "late_cancelled": "cancelled",
      "excused": "cancelled",
      "cancelled_by_us": "called_off",
      "lost": "called_off"
    }
  },
  "agreements": {
    "point": "appointment",
    "label": "Before an appointment",
    "suggests": [
      "waiver",
      "health",
      "guardian"
    ],
    "enter": [
      "booked"
    ],
    "person": "person",
    "inlineStep": true
  },
  "states": {
    "field": "state",
    "initial": "booked",
    "create": {
      "in": {
        "pending": [
          "host"
        ],
        "unpaid": [
          "host"
        ]
      },
      "window": {
        "from": {
          "at": "startsAt",
          "daysBefore": {
            "field": "service.opensDays",
            "setting": "appointmentOpensDays"
          },
          "zone": "timezone"
        },
        "until": {
          "at": "startsAt",
          "minutesBefore": {
            "field": "service.closesMinutes",
            "setting": "appointmentClosesMinutes"
          }
        }
      },
      "staffOnly": "service.staffOnly",
      "closed": [
        "service.closed",
        "service.notHere"
      ],
      "requires": [
        "person"
      ],
      "requiresOne": {
        "when": "service.pairOnly",
        "fields": [
          "secondPerson",
          "secondName"
        ]
      }
    },
    "requests": {
      "cancel": [
        "cancelled",
        "late_cancelled"
      ],
      "move": [
        "moved"
      ]
    },
    "after": [
      {
        "from": "booked",
        "to": "attended",
        "at": "endsAt",
        "minutesAfter": 30,
        "ifSet": [
          "staffMember"
        ]
      }
    ],
    "moves": [
      {
        "from": "pending",
        "to": "booked",
        "by": [
          "host"
        ]
      },
      {
        "from": "pending",
        "to": "expired",
        "by": [
          "host"
        ],
        "final": true
      },
      {
        "from": "unpaid",
        "to": "booked",
        "by": [
          "staff"
        ]
      },
      {
        "from": "booked",
        "to": "cancelled",
        "by": [
          "staff",
          "customer"
        ],
        "final": true,
        "window": {
          "until": {
            "at": "lateAnchor",
            "daysBefore": {
              "field": "service.lateDaysNow"
            },
            "atMinute": {
              "field": "service.lateAt"
            },
            "minutesBefore": {
              "first": "service.lateMinutesNow",
              "field": "service.lateMinutes",
              "setting": "appointmentLateMinutes"
            },
            "zone": "timezone"
          }
        },
        "bindsStaff": true
      },
      {
        "from": "booked",
        "to": "late_cancelled",
        "by": [
          "staff",
          "customer"
        ],
        "window": {
          "from": {
            "at": "lateAnchor",
            "daysBefore": {
              "field": "service.lateDaysNow"
            },
            "atMinute": {
              "field": "service.lateAt"
            },
            "minutesBefore": {
              "first": "service.lateMinutesNow",
              "field": "service.lateMinutes",
              "setting": "appointmentLateMinutes"
            },
            "zone": "timezone"
          },
          "until": "startsAt"
        }
      },
      {
        "from": "booked",
        "to": "moved",
        "by": [
          "staff",
          "customer"
        ],
        "final": true,
        "window": {
          "until": "startsAt"
        },
        "bindsStaff": true,
        "customerWindow": {
          "until": {
            "at": "lateAnchor",
            "daysBefore": {
              "field": "service.moveDaysNow"
            },
            "atMinute": {
              "field": "service.moveAtNow"
            },
            "minutesBefore": {
              "first": "service.moveMinutesNow",
              "field": "service.lateMinutes",
              "setting": "appointmentLateMinutes"
            },
            "zone": "timezone"
          }
        }
      },
      {
        "from": "booked",
        "to": "attended",
        "by": [
          "staff",
          "host"
        ],
        "window": {
          "from": "startsAt"
        },
        "bindsStaff": true
      },
      {
        "from": "booked",
        "to": "no_show",
        "by": [
          "staff",
          "host"
        ],
        "window": {
          "from": "startsAt"
        },
        "bindsStaff": true
      },
      {
        "from": "attended",
        "to": "no_show",
        "by": [
          "staff"
        ],
        "window": {
          "until": {
            "at": "endsAt",
            "minutesBefore": -10080
          }
        },
        "bindsStaff": true
      },
      {
        "from": "no_show",
        "to": "attended",
        "by": [
          "staff"
        ],
        "window": {
          "until": {
            "at": "endsAt",
            "minutesBefore": -10080
          }
        },
        "bindsStaff": true
      },
      {
        "from": [
          "late_cancelled",
          "no_show"
        ],
        "to": "excused",
        "by": [
          "host"
        ],
        "tools": [
          "excuseAppointment"
        ],
        "final": true
      },
      {
        "from": "booked",
        "to": "excused",
        "by": [
          "customer"
        ],
        "staffOnly": "coverClosed",
        "window": {
          "until": "startsAt"
        },
        "final": true
      },
      {
        "from": [
          "pending",
          "unpaid",
          "booked"
        ],
        "to": "cancelled_by_us",
        "by": [
          "host"
        ],
        "tools": [
          "cancelAppointmentByUs"
        ],
        "final": true
      },
      {
        "from": "booked",
        "to": "lost",
        "by": [
          "host"
        ]
      },
      {
        "from": "lost",
        "to": "cancelled_by_us",
        "by": [
          "host"
        ],
        "final": true
      }
    ]
  }
}
```

</details>

## Same time every week (`bookings.weeklytime`)

A client's day and time every week with one staff member, from a day, until a day or with no end. Each week is booked as booking opens, from their pass or membership.

|  |  |
| --- | --- |
| Plural | Same time every week |
| Title field | `title` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`states`](/reference/behaviours/#states), [`located`](/reference/behaviours/#located), [`customer`](/reference/behaviours/#customer), [`unique`](/reference/behaviours/#unique) |
| Indexes | `person, state`; `staffMember, state`; `state` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `person` | `relation` | Client |   | to `person` |   |
| `service` | `relation` | Service | yes | to `bookings.service` |   |
| `lengthOption` | `relation` | Length |   | to `bookings.servicelength` |   |
| `staffMember` | `relation` | Staff member | yes | to `bookings.staffmember` |   |
| `location` | `relation` | Location | yes | to `location` | Where it is held. |
| `weekday` | `number` | Weekday | yes |   |   |
| `minute` | `number` | Local start time | yes |   |   |
| `minutes` | `number` | Length (minutes) | yes | min 1; max 1440 |   |
| `timezone` | `timezone` | Time zone |   |   |   |
| `secondPerson` | `relation` | Second person |   | to `person`; read-only |   |
| `secondName` | `text` | Second person's name |   | read-only |   |
| `from` | `date` | From | yes |   |   |
| `until` | `date` | Until |   |   | Empty: no end. |
| `keepPaused` | `boolean` | Kept while they are paused |   | default `false` | While their membership is paused nobody else is given the time. Off: it ends then. |
| `state` | `select` | State |   | one of `active`, `ended` |   |
| `through` | `date` | Looked at up to |   | read-only | The last week booked, or left out and told. |
| `holding` | `boolean` | Kept for them |   | default `true`; read-only | Whether nobody else can book the time: while something they hold pays, or while they are paused and the staff member keeps it. |
| `toldUnpaid` | `boolean` | Told that it is not being booked |   | default `false`; read-only |   |
| `endedFor` | `select` | Why it stopped |   | one of `asked`, `paused`; read-only |   |
| `setBy` | `user` | Set by |   | read-only |   |

### Relations

- `person` → `person`
- `service` → `bookings.service`
- `lengthOption` → `bookings.servicelength`
- `staffMember` → `bookings.staffmember`
- `location` → `location`
- `secondPerson` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "active",
    "create": {
      "requires": [
        "person"
      ]
    },
    "moves": [
      {
        "from": "active",
        "to": "ended",
        "by": [
          "staff",
          "customer",
          "host"
        ],
        "final": true
      }
    ]
  },
  "located": {
    "field": "location"
  },
  "customer": {
    "field": "person",
    "read": [
      "person",
      "service",
      "lengthOption",
      "staffMember",
      "location",
      "weekday",
      "minute",
      "minutes",
      "timezone",
      "from",
      "until",
      "holding",
      "state"
    ],
    "write": [
      "state"
    ],
    "guardians": {
      "write": true
    }
  },
  "unique": [
    {
      "fields": [
        "staffMember",
        "weekday",
        "minute"
      ],
      "states": [
        "active"
      ]
    }
  ]
}
```

</details>

## Week not booked (`bookings.weeklymiss`)

One week of a time kept every week that was not booked, and why.

|  |  |
| --- | --- |
| Plural | Weeks not booked |
| Title field | `title` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `weekly, startsAt` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `weekly` | `relation` | Same time every week | yes | to `bookings.weeklytime` |   |
| `person` | `relation` | Client |   | to `person` |   |
| `service` | `relation` | Service | yes | to `bookings.service` |   |
| `staffMember` | `relation` | Staff member | yes | to `bookings.staffmember` |   |
| `date` | `date` | Date | yes |   |   |
| `startsAt` | `datetime` | Would have started | yes |   |   |
| `reason` | `select` | Why | yes | one of `away`, `closed`, `busy`, `nothing_pays`, `on_hold`, `other` |   |

### Relations

- `weekly` → `bookings.weeklytime`
- `person` → `person`
- `service` → `bookings.service`
- `staffMember` → `bookings.staffmember`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "weekly",
        "date"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "person",
      "weekly",
      "service",
      "staffMember",
      "date",
      "startsAt",
      "reason"
    ],
    "write": [],
    "guardians": {}
  }
}
```

</details>

## Free session (`bookings.freesession`)

One free session a client has because the business cancelled one of theirs late: theirs alone, for the same one to one.

|  |  |
| --- | --- |
| Plural | Free sessions |
| Title field | `title` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`states`](/reference/behaviours/#states), [`unique`](/reference/behaviours/#unique), [`allowance`](/reference/behaviours/#allowance), [`customer`](/reference/behaviours/#customer) |
| Indexes | `person, state` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   | read-only |   |
| `person` | `relation` | Client |   | to `person`; read-only |   |
| `uses` | `number` | Sessions |   | default `1`; read-only |   |
| `services` | `relation` | For |   | to `bookings.service`, many; read-only |   |
| `cancelled` | `relation` | For the one cancelled |   | to `bookings.appointment`; read-only |   |
| `state` | `select` | State |   | one of `ready`, `taken_off` |   |

### Relations

- `person` → `person`
- `services` → `bookings.service` (many)
- `cancelled` → `bookings.appointment`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "ready",
    "moves": [
      {
        "from": "ready",
        "to": "taken_off",
        "by": [
          "host"
        ],
        "tools": [
          "freeSessionTakeOff",
          "cancelAppointmentByUs"
        ],
        "final": true
      }
    ]
  },
  "unique": [
    {
      "fields": [
        "cancelled"
      ],
      "states": [
        "ready"
      ]
    }
  ],
  "allowance": {
    "holds": {
      "person": "person",
      "uses": "uses",
      "per": "total",
      "live": [
        "ready"
      ],
      "spendsOn": {
        "object": "appointment",
        "when": [
          {
            "field": "serviceId",
            "in": "services",
            "empty": "none"
          }
        ]
      }
    }
  },
  "customer": {
    "field": "person",
    "read": [
      "title",
      "person",
      "services",
      "state"
    ],
    "write": [],
    "guardians": {}
  }
}
```

</details>

## Somebody's staff member (`bookings.clientcoach`)

Who somebody's staff member is, set by staff. It says who, and gives nobody more to see.

|  |  |
| --- | --- |
| Plural | Who has which staff member |
| Title field | `title` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `staffMember` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `person` | `relation` | Person |   | to `person` |   |
| `staffMember` | `relation` | Staff member | yes | to `bookings.staffmember` |   |

### Relations

- `person` → `person`
- `staffMember` → `bookings.staffmember`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "unique": [
    {
      "fields": [
        "person"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "person",
      "staffMember"
    ],
    "write": [],
    "guardians": {}
  }
}
```

</details>

## Asked about a staff member (`bookings.coachask`)

Somebody asked for a different staff member, or for one to be theirs. Whoever manages the staff members answers it; the staff member is not told.

|  |  |
| --- | --- |
| Plural | Asked about staff members |
| Title field | `title` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`states`](/reference/behaviours/#states), [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `state`; `person, state` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   | read-only |   |
| `person` | `relation` | Person | yes | to `person` |   |
| `kind` | `select` | What they asked | yes | one of `different`, `mine` |   |
| `appointment` | `relation` | The booking |   | to `bookings.appointment` | The booking they asked it on. Empty: none. |
| `staffMember` | `relation` | Who they would like |   | to `bookings.staffmember` | Empty: anyone else. |
| `state` | `select` | State |   | one of `open`, `done`, `declined`, `withdrawn` |   |
| `answeredAt` | `datetime` | Answered |   | read-only |   |
| `answeredBy` | `user` | Answered by |   | read-only |   |
| `madeBy` | `relation` | Asked by (customer) |   | to `person`; read-only |   |

### Relations

- `person` → `person`
- `appointment` → `bookings.appointment`
- `staffMember` → `bookings.staffmember`
- `madeBy` → `person`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "open",
    "moves": [
      {
        "from": "open",
        "to": "done",
        "by": [
          "staff"
        ],
        "final": true
      },
      {
        "from": "open",
        "to": "declined",
        "by": [
          "staff"
        ],
        "final": true
      },
      {
        "from": "open",
        "to": "withdrawn",
        "by": [
          "customer"
        ],
        "final": true
      }
    ]
  },
  "unique": [
    {
      "fields": [
        "person",
        "kind"
      ],
      "states": [
        "open"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "person",
      "kind",
      "appointment",
      "staffMember",
      "state"
    ],
    "write": [
      "kind",
      "appointment",
      "staffMember",
      "state"
    ],
    "createOnly": [
      "kind",
      "appointment",
      "staffMember"
    ],
    "guardians": {
      "write": true,
      "madeBy": "madeBy"
    }
  }
}
```

</details>

## Regular review (`bookings.review`)

When somebody's next regular review is due, for a one to one that comes with their plan every few weeks. Kept by the pack: it books nothing.

|  |  |
| --- | --- |
| Plural | Regular reviews |
| Title field | `title` |
| Listed in | no menu: reached by links and search |
| Behaviours | [`states`](/reference/behaviours/#states), [`unique`](/reference/behaviours/#unique), [`customer`](/reference/behaviours/#customer) |
| Indexes | `state, dueOn`; `staffMember, state` |

### Fields

| Field | Type | Label | Required | Details | Description |
| --- | --- | --- | --- | --- | --- |
| `title` | `text` | Title |   |   |   |
| `person` | `relation` | Person |   | to `person` |   |
| `service` | `relation` | Service | yes | to `bookings.service` |   |
| `staffMember` | `relation` | Staff member |   | to `bookings.staffmember` | Who is reminded: theirs, else who gave the last one. |
| `dueOn` | `date` | Due on |   |   |   |
| `weekOf` | `date` | Due the week of |   |   |   |
| `bookedFor` | `datetime` | Booked for |   |   |   |
| `state` | `select` | State |   | one of `due`, `ended` |   |

### Relations

- `person` → `person`
- `service` → `bookings.service`
- `staffMember` → `bookings.staffmember`

### Behaviour declarations

<details>
<summary>The declarations as the manifest gives them</summary>

```json
{
  "states": {
    "field": "state",
    "initial": "due",
    "moves": [
      {
        "from": "due",
        "to": "ended",
        "by": [
          "staff",
          "host"
        ]
      },
      {
        "from": "ended",
        "to": "due",
        "by": [
          "staff",
          "host"
        ]
      }
    ]
  },
  "unique": [
    {
      "fields": [
        "person",
        "service"
      ]
    }
  ],
  "customer": {
    "field": "person",
    "read": [
      "person",
      "service",
      "dueOn",
      "weekOf",
      "bookedFor",
      "state"
    ],
    "write": [],
    "guardians": {}
  }
}
```

</details>

## Views

| View | Object | Label |
| --- | --- | --- |
| `todaysClasses` | `bookings.class` | Today's classes |
| `thisWeeksClasses` | `bookings.class` | This week's classes |
| `activeSeries` | `bookings.series` | Timetable |
| `waitlists` | `bookings.booking` | Waiting |
| `lateCancels` | `bookings.booking` | Late cancels |
| `appointmentsToPay` | `bookings.appointment` | To pay |
| `roomsToPay` | `bookings.roombooking` | Rooms to pay |
| `noShowsThisMonth` | `bookings.booking` | No-shows this month |
| `lateCancelsThisMonth` | `bookings.booking` | Late cancels this month |

## On other records' pages

| Kind | Key | On | In the tab | Label |
| --- | --- | --- | --- | --- |
| tab | `classBookings` | `bookings.class` | `bookings` | Bookings |
| tab | `seriesClasses` | `bookings.series` | `classes` | Classes |
| tab | `personBookings` | `person` | `bookings` | Bookings |
| tab | `personAppointments` | `person` | `bookings` | Appointments |
| tab | `serviceAppointments` | `bookings.service` | `appointments` | Appointments |
