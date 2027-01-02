---
title: "Bookings: operations and tools"
sidebar:
  label: "Operations and tools"
  order: 2
editUrl: false
---

Each tool is called as `x.bookings.<tool>`. Its description is the one a model reads. Input and output are the tool's schemas.

## Tools

### timetable

The business's timetable: its classes between two times (default: the next 7 days), soonest first, each with its name, class type, start and end in its own time zone, staff member, room, notes for customers, how many places are left of how many, how many wait and until when its waitlist moves people in, and until when a place booked now is cancelled in time. A class that is over is left out; one on now stays until it ends (running). A cancelled one stays too (state cancelled), with what the business wrote for customers and the next of its kind. A stand-in names who usually takes it (standsInFor). Filter by class type, staff member, location, part of the day, label or online: a filter is of every class in the window, total says how many match, and choices what there is to filter by. Only what the public may read: never who is booked, nor an online class's link (joinLink). Each class says when booking opens for the person asking, or for the child they book for (forPersonId). The other booking rules are the host's: book answers with them. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer`, `public` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `from` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` | From this time (ISO 8601). Default: now |
| `to` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` | Until this time. Default: 7 days after from |
| `classType` | string |   | min length 1, max length 64 |   |
| `staffMember` | string |   | min length 1, max length 64 |   |
| `location` | string |   | min length 1, max length 64 | Only what is at this location; left out, every location's |
| `limit` | integer |   | ≥ 1, ≤ 100, default `50` |   |
| `forPersonId` | string |   | min length 1, max length 64 | A child of theirs to book for instead (a dependant the business linked to them; see family). The child's own membership or pass pays, never the parent's. |
| `classTypes` | array of string |   | at most 50 | Any of these class types |
| `staffMembers` | array of string |   | at most 50 | Taken by any of these staff members |
| `times` | array of `"morning"`, `"midday"`, `"evening"` |   | at most 3 | Any of these parts of the day: morning before 11 am, midday until 4 pm, evening |
| `labels` | array of string |   | at most 50 | With any of these labels, its own or its class type's |
| `online` | boolean |   |   | True: only classes joined online, too or only |
| `skip` | integer |   | ≥ 0, ≤ 2000, default `0` | Matching classes to pass over: the last answer's next, for the rest |
| `day` | string (date) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))$` | From this date (YYYY-MM-DD) by each class's own clock, in place of from and to |
| `days` | integer |   | ≥ 1, ≤ 62 | With day: how many days. Default 1 |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classes` | array of object | yes |   |   |
| `classes[].id` | string | yes |   |   |
| `classes[].title` | string or null | yes |   | The class's name (its class type's, unless renamed) |
| `classes[].classType` | string or null | yes |   |   |
| `classes[].stream` | object or null | yes |   | The stream the class's class type is in; null when it is in none |
| `classes[].stream.id` | string | yes |   |   |
| `classes[].stream.name` | string or null | yes |   |   |
| `classes[].stream.colour` | string or null | yes |   | The stream's colour, by its key (teal, orange) |
| `classes[].stream.icon` | string or null | yes |   | The stream's icon, by its key (dumbbell, flame) |
| `classes[].startsAt` | string or null | yes |   | When it starts (ISO 8601, UTC) |
| `classes[].endsAt` | string or null | yes |   |   |
| `classes[].timeZone` | string or null | yes |   | The class's IANA time zone: show its times in this zone. |
| `classes[].location` | object or null | yes |   | The location it is at; null when the business has one |
| `classes[].location.id` | string | yes |   |   |
| `classes[].location.name` | string or null | yes |   |   |
| `classes[].room` | object or null | yes |   |   |
| `classes[].room.id` | string | yes |   |   |
| `classes[].room.name` | string or null | yes |   |   |
| `classes[].staffMember` | object or null and object or null | yes |   |   |
| `classes[].notes` | string or null | yes |   |   |
| `classes[].places` | object | yes |   |   |
| `classes[].places.status` | `"available"`, `"low"`, `"sold_out"` | yes |   |   |
| `classes[].places.available` | number or null |   |   | Places left; null when unlimited |
| `classes[].places.places` | number or null |   |   | How many places the class has; null when unlimited |
| `classes[].waitlist` | object or null | yes |   | The class's waitlist, as the host tells anyone; null when the host gave none |
| `classes[].waitlist.waiting` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many wait for a place (never who) |
| `classes[].waitlist.closesAt` | string or null | yes |   | When the waitlist stops moving people in (ISO 8601); null when not known |
| `classes[].waitlist.way` | `"next"`, `"ask"`, `"all"` |   |   | What happens to a place that comes free before then. next: the next person is booked in. ask: they are asked, and it is kept while they decide. all: everyone waiting is told, and the first to say yes has it |
| `classes[].waitlist.answerMinutes` | number or null |   |   | With ask: how many minutes someone asked has to say yes |
| `classes[].waitlist.most` | number or null |   |   | The most who may wait; null for no limit |
| `classes[].waitlist.freeMinutes` | number or null |   |   | Moved in late, for how many minutes they may still cancel for free, if set |
| `classes[].ages` | string or null | yes |   | Who it is for by age: "Ages 6 to 12", "16 and over"; null when for everyone |
| `classes[].adult` | object | yes |   | What it asks of an adult with a child, and what is ticked before booking |
| `classes[].adult.under` | integer or null | yes |   | Under this age an adult is with them; null: none |
| `classes[].adult.most` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many children one adult can bring |
| `classes[].adult.place` | boolean | yes |   | The adult needs a place too, booked with the child's |
| `classes[].adult.tick` | string or null | yes |   | The business's own words, ticked before booking |
| `classes[].watching` | string or null | yes |   | Anyone may come and watch, in the business's words; null when nothing is said |
| `classes[].needs` | object or null | yes |   | What somebody needs before they can book it; null when nothing |
| `classes[].needs.words` | string | yes |   | What it needs: "Needs Reformer Intro" |
| `classes[].needs.met` | boolean or null | yes |   | Whether the person asking, or the child they book for, has it; null when not known: nobody is signed in, or it depends on an age and no date of birth is held |
| `classes[].needs.message` | string or null | yes |   | When they do not have it: why, and what to do |
| `classes[].needs.from` | array of object | yes |   | Where they get it. Empty: they ask the business |
| `classes[].needs.from[].object` | string | yes |   | bookings.classtype, bookings.service |
| `classes[].needs.from[].id` | string | yes |   |   |
| `classes[].needs.from[].title` | string | yes |   |   |
| `classes[].askFirst` | boolean | yes |   | Nobody books it themselves: they ask for a place (askPlace) and staff say yes or no |
| `classes[].asked` | object or null | yes |   | Their ask for a place in it, or their child's; null when there is none to show |
| `classes[].asked.id` | string | yes |   |   |
| `classes[].asked.state` | `"asked"`, `"no"` | yes |   | asked: staff have not answered. no: they said no |
| `classes[].turnUp` | boolean | yes |   | Nobody books it: whoever comes is ticked in when they arrive (stage 173) |
| `classes[].cancelBy` | string or null | yes |   | Until when a place booked now may be cancelled in time, giving the class back (ISO 8601, as the host works it out); null when not known. Later a cancel is late. |
| `classes[].state` | `"scheduled"`, `"cancelled"` | yes |   | Cancelled: it is off, and is not booked |
| `classes[].running` | boolean | yes |   | It has started and not ended: it can no longer be booked |
| `classes[].cancelled` | object or null | yes |   | Only of a cancelled class |
| `classes[].cancelled.reason` | string or null | yes |   | What the business wrote for customers |
| `classes[].cancelled.next` | object or null | yes |   | The next class of its kind after it; null when none is on the timetable |
| `classes[].cancelled.next.id` | string | yes |   |   |
| `classes[].cancelled.next.startsAt` | string | yes |   |   |
| `classes[].cancelled.next.timeZone` | string or null | yes |   | The class's IANA time zone: show its times in this zone. |
| `classes[].standsInFor` | object or null | yes |   | Who usually takes it, when its staff member is standing in |
| `classes[].standsInFor.id` | string | yes |   |   |
| `classes[].standsInFor.name` | string or null | yes |   |   |
| `classes[].labels` | array of object | yes |   | The business's words |
| `classes[].labels[].id` | string | yes |   |   |
| `classes[].labels[].name` | string | yes |   |   |
| `classes[].online` | object or null | yes |   | Joined online; the link itself is joinLink's, for whoever is booked |
| `classes[].online.only` | boolean | yes |   | Online only; otherwise in the room or online |
| `classes[].online.opensAt` | string or null | yes |   | From when whoever is booked is given the link |
| `classes[].online.closesAt` | string or null | yes |   |   |
| `classes[].wetPlace` | string or null | yes |   | Where it moves in wet weather |
| `classes[].opensAt` | string or null | yes |   | When booking opens for the person asking, by the class's rules and the plan or pass they hold (ISO 8601); in the past once it is open, null when not known. |
| `total` | number | yes |   | Classes in the window that match, cancelled ones too |
| `next` | number or null | yes |   | Pass back as skip for the rest; null: that is all |
| `dates` | array of object | yes |   | Each date (YYYY-MM-DD) in the window with a class that matches, and how many |
| `dates[].date` | string | yes |   |   |
| `dates[].classes` | number | yes |   |   |
| `choices` | object | yes |   | What the window's classes can be filtered by, whatever the filter now |
| `choices.classTypes` | array of object | yes |   |   |
| `choices.classTypes[].id` | string | yes |   |   |
| `choices.classTypes[].name` | string | yes |   |   |
| `choices.staffMembers` | array of object | yes |   |   |
| `choices.staffMembers[].id` | string | yes |   |   |
| `choices.staffMembers[].name` | string | yes |   |   |
| `choices.labels` | array of object | yes |   |   |
| `choices.labels[].id` | string | yes |   |   |
| `choices.labels[].name` | string | yes |   |   |
| `choices.online` | boolean | yes |   | Some class is joined online |

### classGet

One class of the timetable: its name, class type, start and end in its own time zone, staff member, room, notes for customers, how many places are left of how many, how many wait and until when its waitlist moves people in, and until when a place booked now is cancelled in time; whether it is cancelled, with what the business wrote for customers and the next of its kind; who it is standing in for; its labels; whether it is joined online and from when; and where it moves in the wet. Never who is booked, nor the online link (joinLink). Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer`, `public` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `class` | object | yes |   |   |
| `class.id` | string | yes |   |   |
| `class.title` | string or null | yes |   | The class's name (its class type's, unless renamed) |
| `class.classType` | string or null | yes |   |   |
| `class.stream` | object or null | yes |   | The stream the class's class type is in; null when it is in none |
| `class.stream.id` | string | yes |   |   |
| `class.stream.name` | string or null | yes |   |   |
| `class.stream.colour` | string or null | yes |   | The stream's colour, by its key (teal, orange) |
| `class.stream.icon` | string or null | yes |   | The stream's icon, by its key (dumbbell, flame) |
| `class.startsAt` | string or null | yes |   | When it starts (ISO 8601, UTC) |
| `class.endsAt` | string or null | yes |   |   |
| `class.timeZone` | string or null | yes |   | The class's IANA time zone: show its times in this zone. |
| `class.location` | object or null | yes |   | The location it is at; null when the business has one |
| `class.location.id` | string | yes |   |   |
| `class.location.name` | string or null | yes |   |   |
| `class.room` | object or null | yes |   |   |
| `class.room.id` | string | yes |   |   |
| `class.room.name` | string or null | yes |   |   |
| `class.staffMember` | object or null and object or null | yes |   |   |
| `class.notes` | string or null | yes |   |   |
| `class.places` | object | yes |   |   |
| `class.places.status` | `"available"`, `"low"`, `"sold_out"` | yes |   |   |
| `class.places.available` | number or null |   |   | Places left; null when unlimited |
| `class.places.places` | number or null |   |   | How many places the class has; null when unlimited |
| `class.waitlist` | object or null | yes |   | The class's waitlist, as the host tells anyone; null when the host gave none |
| `class.waitlist.waiting` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many wait for a place (never who) |
| `class.waitlist.closesAt` | string or null | yes |   | When the waitlist stops moving people in (ISO 8601); null when not known |
| `class.waitlist.way` | `"next"`, `"ask"`, `"all"` |   |   | What happens to a place that comes free before then. next: the next person is booked in. ask: they are asked, and it is kept while they decide. all: everyone waiting is told, and the first to say yes has it |
| `class.waitlist.answerMinutes` | number or null |   |   | With ask: how many minutes someone asked has to say yes |
| `class.waitlist.most` | number or null |   |   | The most who may wait; null for no limit |
| `class.waitlist.freeMinutes` | number or null |   |   | Moved in late, for how many minutes they may still cancel for free, if set |
| `class.ages` | string or null | yes |   | Who it is for by age: "Ages 6 to 12", "16 and over"; null when for everyone |
| `class.adult` | object | yes |   | What it asks of an adult with a child, and what is ticked before booking |
| `class.adult.under` | integer or null | yes |   | Under this age an adult is with them; null: none |
| `class.adult.most` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many children one adult can bring |
| `class.adult.place` | boolean | yes |   | The adult needs a place too, booked with the child's |
| `class.adult.tick` | string or null | yes |   | The business's own words, ticked before booking |
| `class.watching` | string or null | yes |   | Anyone may come and watch, in the business's words; null when nothing is said |
| `class.needs` | object or null | yes |   | What somebody needs before they can book it; null when nothing |
| `class.needs.words` | string | yes |   | What it needs: "Needs Reformer Intro" |
| `class.needs.met` | boolean or null | yes |   | Whether the person asking, or the child they book for, has it; null when not known: nobody is signed in, or it depends on an age and no date of birth is held |
| `class.needs.message` | string or null | yes |   | When they do not have it: why, and what to do |
| `class.needs.from` | array of object | yes |   | Where they get it. Empty: they ask the business |
| `class.needs.from[].object` | string | yes |   | bookings.classtype, bookings.service |
| `class.needs.from[].id` | string | yes |   |   |
| `class.needs.from[].title` | string | yes |   |   |
| `class.askFirst` | boolean | yes |   | Nobody books it themselves: they ask for a place (askPlace) and staff say yes or no |
| `class.asked` | object or null | yes |   | Their ask for a place in it, or their child's; null when there is none to show |
| `class.asked.id` | string | yes |   |   |
| `class.asked.state` | `"asked"`, `"no"` | yes |   | asked: staff have not answered. no: they said no |
| `class.turnUp` | boolean | yes |   | Nobody books it: whoever comes is ticked in when they arrive (stage 173) |
| `class.cancelBy` | string or null | yes |   | Until when a place booked now may be cancelled in time, giving the class back (ISO 8601, as the host works it out); null when not known. Later a cancel is late. |
| `class.state` | `"scheduled"`, `"cancelled"` | yes |   | Cancelled: it is off, and is not booked |
| `class.running` | boolean | yes |   | It has started and not ended: it can no longer be booked |
| `class.cancelled` | object or null | yes |   | Only of a cancelled class |
| `class.cancelled.reason` | string or null | yes |   | What the business wrote for customers |
| `class.cancelled.next` | object or null | yes |   | The next class of its kind after it; null when none is on the timetable |
| `class.cancelled.next.id` | string | yes |   |   |
| `class.cancelled.next.startsAt` | string | yes |   |   |
| `class.cancelled.next.timeZone` | string or null | yes |   | The class's IANA time zone: show its times in this zone. |
| `class.standsInFor` | object or null | yes |   | Who usually takes it, when its staff member is standing in |
| `class.standsInFor.id` | string | yes |   |   |
| `class.standsInFor.name` | string or null | yes |   |   |
| `class.labels` | array of object | yes |   | The business's words |
| `class.labels[].id` | string | yes |   |   |
| `class.labels[].name` | string | yes |   |   |
| `class.online` | object or null | yes |   | Joined online; the link itself is joinLink's, for whoever is booked |
| `class.online.only` | boolean | yes |   | Online only; otherwise in the room or online |
| `class.online.opensAt` | string or null | yes |   | From when whoever is booked is given the link |
| `class.online.closesAt` | string or null | yes |   |   |
| `class.wetPlace` | string or null | yes |   | Where it moves in wet weather |
| `class.opensAt` | string or null | yes |   | When booking opens for the person asking, by the class's rules and the plan or pass they hold (ISO 8601); in the past once it is open, null when not known. |

### streams

Staff's set-up view of classes: every stream in its order with its colour and icon and the classes (class types) in it, each with its ages and the weekly times it is on (days, start, minutes, room, class capacity), its labels, whether it is joined online and with what link, and whether the website hides it; then the classes in no stream; the rooms a new class can be put in; and every label. A class whose stream was deleted is among those in no stream. A weekly time whose last date has passed is left out. With a location, only the weekly times and rooms there. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:timetable` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string |   | min length 1, max length 64 | Only what is at this location; left out, every location's |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `streams` | array of object | yes |   |   |
| `streams[].id` | string | yes |   |   |
| `streams[].name` | string or null | yes |   |   |
| `streams[].colour` | string or null | yes |   |   |
| `streams[].icon` | string or null | yes |   |   |
| `streams[].classes` | array of object | yes |   |   |
| `streams[].classes[].id` | string | yes |   | The class type |
| `streams[].classes[].name` | string or null | yes |   |   |
| `streams[].classes[].ages` | object or null | yes |   | Who it is for; null for everyone |
| `streams[].classes[].ages.from` | integer or null | yes |   |   |
| `streams[].classes[].ages.to` | integer or null | yes |   |   |
| `streams[].classes[].ages.in` | `"years"`, `"months"` | yes |   |   |
| `streams[].classes[].adultUnder` | number or null | yes |   | Its own: under this age an adult must be with them; 0 nobody, null the usual age |
| `streams[].classes[].times` | array of object | yes |   | Its weekly classes that are still on, earliest first |
| `streams[].classes[].times[].id` | string | yes |   | The weekly class (series) this time is |
| `streams[].classes[].times[].weekdays` | array of string | yes |   | The days it is on: mon to sun |
| `streams[].classes[].times[].time` | string or null | yes |   | When it starts, HH:MM in its own zone |
| `streams[].classes[].times[].length` | number or null | yes |   | In minutes |
| `streams[].classes[].times[].room` | string or null | yes |   | Where it is on, by name |
| `streams[].classes[].times[].roomId` | string or null | yes |   | Where it is on (the room) |
| `streams[].classes[].times[].places` | number or null | yes |   | Its class capacity |
| `streams[].classes[].times[].until` | string or null | yes |   | The last date it is on, when it is ending |
| `streams[].classes[].labels` | array of string | yes |   | Its labels, by id |
| `streams[].classes[].online` | `"in_person"`, `"also"`, `"only"` | yes |   | Whether its classes are joined online |
| `streams[].classes[].onlineLink` | string or null | yes |   | The link they are joined with |
| `streams[].classes[].offWebsite` | boolean | yes |   | Visitors to the website do not see its classes |
| `unstreamed` | array of object | yes |   | The classes in no stream |
| `unstreamed[].id` | string | yes |   | The class type |
| `unstreamed[].name` | string or null | yes |   |   |
| `unstreamed[].ages` | object or null | yes |   | Who it is for; null for everyone |
| `unstreamed[].ages.from` | integer or null | yes |   |   |
| `unstreamed[].ages.to` | integer or null | yes |   |   |
| `unstreamed[].ages.in` | `"years"`, `"months"` | yes |   |   |
| `unstreamed[].adultUnder` | number or null | yes |   | Its own: under this age an adult must be with them; 0 nobody, null the usual age |
| `unstreamed[].times` | array of object | yes |   | Its weekly classes that are still on, earliest first |
| `unstreamed[].times[].id` | string | yes |   | The weekly class (series) this time is |
| `unstreamed[].times[].weekdays` | array of string | yes |   | The days it is on: mon to sun |
| `unstreamed[].times[].time` | string or null | yes |   | When it starts, HH:MM in its own zone |
| `unstreamed[].times[].length` | number or null | yes |   | In minutes |
| `unstreamed[].times[].room` | string or null | yes |   | Where it is on, by name |
| `unstreamed[].times[].roomId` | string or null | yes |   | Where it is on (the room) |
| `unstreamed[].times[].places` | number or null | yes |   | Its class capacity |
| `unstreamed[].times[].until` | string or null | yes |   | The last date it is on, when it is ending |
| `unstreamed[].labels` | array of string | yes |   | Its labels, by id |
| `unstreamed[].online` | `"in_person"`, `"also"`, `"only"` | yes |   | Whether its classes are joined online |
| `unstreamed[].onlineLink` | string or null | yes |   | The link they are joined with |
| `unstreamed[].offWebsite` | boolean | yes |   | Visitors to the website do not see its classes |
| `rooms` | array of object | yes |   |   |
| `rooms[].id` | string | yes |   |   |
| `rooms[].name` | string or null | yes |   |   |
| `labels` | array of object | yes |   |   |
| `labels[].id` | string | yes |   |   |
| `labels[].name` | string or null | yes |   |   |

### classAdd

Add a class to the timetable: makes the class (a class type of this name, in the stream given, or in none) and one weekly class for each time, each time with its own days, start and minutes; all the times or none. The host then makes its dated classes ahead. Refused, with nothing made, when a class of that name is already on there (name_taken) or when two of the times are the same day and start (same_time). No staff member is set here: each dated class gets its staff member on the timetable.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:timetable` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `name` | string | yes | min length 1, max length 80 | The class's name: Ring skills |
| `streamId` | string |   | min length 1, max length 64 | The stream it is added in |
| `times` | array of object | yes | at least 1, at most 14 | One for each time of day it is on, with the days of that time |
| `times[].weekdays` | array of `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes | at least 1 |   |
| `times[].time` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | When it starts, HH:MM local time |
| `times[].length` | integer | yes | ≥ 5, ≤ 1440 | In minutes |
| `roomId` | string |   | min length 1, max length 64 | Where it is on |
| `location` | string |   | min length 1, max length 64 | The location (loc_…) it is on at; left out, its room's, else the main one |
| `places` | integer | yes | ≥ 0, ≤ 10000 | Its class capacity |
| `ages` | object |   |   | Who it is for; leave out for everyone |
| `ages.from` | integer or null | yes |   |   |
| `ages.to` | integer or null | yes |   |   |
| `ages.in` | `"years"`, `"months"` | yes |   |   |
| `firstDate` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` | The local date it is first on, YYYY-MM-DD |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"added"` | yes |   |   |
| `classTypeId` | string | yes |   |   |
| `seriesIds` | array of string | yes |   |   |

### classOnce

Add one dated class outside the weekly timetable: of a class type there is, or of a new one by its name (in the stream given, or in none). Its date and start are local times of the time zone given. Refused, with nothing made, when that time has passed (past), or when a new class's name is one there is already (name_taken: give its classTypeId).

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:timetable` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classTypeId` | string |   | min length 1, max length 64 | The class it is one of |
| `name` | string |   | min length 1, max length 80 | Or a new class's name |
| `streamId` | string |   | min length 1, max length 64 | The stream a new class is in |
| `date` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` | The local date it is on, YYYY-MM-DD |
| `time` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | When it starts, HH:MM local time |
| `length` | integer | yes | ≥ 5, ≤ 1440 | In minutes |
| `timeZone` | string | yes | min length 1, max length 64 | The zone its times are in: Australia/Sydney |
| `places` | integer | yes | ≥ 0, ≤ 10000 | Its class capacity |
| `roomId` | string |   | min length 1, max length 64 | Where it is on |
| `staffMemberId` | string |   | min length 1, max length 64 | Who takes it |
| `notes` | string |   | max length 2000 | A note customers read |
| `wetPlace` | string |   | max length 200 | Where it moves in wet weather |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"added"` | yes |   |   |
| `classId` | string | yes |   |   |
| `classTypeId` | string | yes |   |   |

### classMove

Move a scheduled class that has not started to another day or time, or make it longer or shorter: this one class (every false), or its weekly class from this date on (every true: that weekday's class every week takes the new day, start and minutes, and each week's class keeps its bookings; when the weekly class is on other days too and the time or minutes change, this weekday becomes a weekly class of its own and its classes from the date go with it, bookings kept). When people are booked or waiting, nothing is changed and the answer is confirm with how many classes and bookings move and are cancelled: call again with confirm set to that number of classes. They are then emailed the new time, or that the class is cancelled. A person's act: called by anyone else it waits for a person to approve it. Refused for a class that is not scheduled or has started (not_scheduled, started), and for every on a class that is not weekly (not_weekly).

|  |  |
| --- | --- |
| Risk | `destructive` |
| Audiences | `staff` |
| Permission | `bookings:timetable` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |
| `date` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` | The local date it moves to, YYYY-MM-DD, in the class's own zone |
| `time` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | When it starts, HH:MM local time |
| `length` | integer | yes | ≥ 5, ≤ 1440 | In minutes |
| `every` | boolean | yes |   | Every week from this class's date on, not this class alone |
| `confirm` | integer |   | ≥ 1, ≤ 9007199254740991 | How many booked classes move or are cancelled, as the confirm answer said |

#### Output

No fields.

### classTimes

Change when a class is on, from a date: give every weekly time it is to have from then (each with its days, start and minutes; one it has now by its id, a new one without). A time left out ends the day before the date; a time changed moves its classes from the date, a day swapped for another moves each week's class to the new day with its bookings, and days taken off one time and given as a new time of their own take their classes and bookings to it; earlier classes stay as they were. roomId and places, when given, are set on every time. When classes with people booked or waiting would move or be cancelled, nothing is changed and the answer is confirm with how many classes and bookings move and how many are cancelled: call again with confirm set to that total of classes. The people booked are then emailed the new time, or that their class is cancelled, as when one class is changed. A person's act: called by anyone else it waits for a person to approve it. With a location, only the times there are changed; those at other locations stay as they are. Refused when two times share a day and start (same_time) or a time is not this class's (not_found).

|  |  |
| --- | --- |
| Risk | `destructive` |
| Audiences | `staff` |
| Permission | `bookings:timetable` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classTypeId` | string | yes | min length 1, max length 64 | The class |
| `from` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` | The local date the change applies from, YYYY-MM-DD |
| `times` | array of object | yes | at most 14 | Every time it is on from the date; none ends the class |
| `times[].id` | string |   | min length 1, max length 64 | The weekly class it is now |
| `times[].weekdays` | array of `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes | at least 1 |   |
| `times[].time` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$` | When it starts, HH:MM local time |
| `times[].length` | integer | yes | ≥ 5, ≤ 1440 | In minutes |
| `roomId` | string or null |   |   | Where it is on; null: nowhere |
| `places` | integer |   | ≥ 0, ≤ 10000 | Its class capacity |
| `location` | string |   | min length 1, max length 64 | Only what is at this location; left out, every location's |
| `confirm` | integer |   | ≥ 1, ≤ 9007199254740991 | How many booked classes move or are cancelled, as the confirm answer said |

#### Output

No fields.

### closeGym

Close the business for a day or a run of days (a holiday): no class is held or made on them, and every class already on them is cancelled. When classes with people booked or waiting would be cancelled, nothing is changed and the answer is confirm with how many classes and bookings: call again with confirm set to that number of classes. The people booked are then emailed that their class is cancelled, as when one class is cancelled. A person's act: called by anyone else it waits for a person to approve it. Refused when until is before from (dates) or the last day has passed (past).

|  |  |
| --- | --- |
| Risk | `destructive` |
| Audiences | `staff` |
| Permission | `bookings:timetable` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `from` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` | The first day closed, YYYY-MM-DD |
| `until` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` | The last day closed, YYYY-MM-DD; the same as from for one day |
| `reason` | string |   | max length 120 | Why, as staff read it |
| `locations` | array of string |   | at most 100 | Only these locations close; left out, every one |
| `membersReason` | string |   | max length 200 | Why, as customers read it: on each class it cancels, and in their email |
| `today` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` | Today's local date, YYYY-MM-DD |
| `confirm` | integer |   | ≥ 1, ≤ 9007199254740991 | The classes count a confirm answered |

#### Output

No fields.

### openGym

Open the business again on days it was closed: the closure is removed, and the weekly classes of its days that were never made are made by the next run. A class the closure cancelled stays cancelled. A person's act: called by anyone else it waits for a person to approve it. Refused when the closure is not found (not_found).

|  |  |
| --- | --- |
| Risk | `destructive` |
| Audiences | `staff` |
| Permission | `bookings:timetable` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `closureId` | string | yes | min length 1, max length 64 | The closure |

#### Output

No fields.

### book

Book the signed-in customer into a class with what they already hold (a membership or a pass): the host spends one use of the one whose use would lapse first, or of `holderId` when they name one. No money moves. When the class is full they join its waitlist (unless `waitlist` is false): that spends nothing until they have a place. What happens to a place that comes free is the class's `waitlist.way` (see timetable): the next person is booked in, or asked (see answerFreePlace), or everyone waiting is told. Asked again by a customer already waiting, it books them if a place is free to them (never one held for the queue), else says where they stand. Answers booked, waiting (with their position), or refused with the reason the host gave: booking not open yet (with when it opens), closed, booked by the business only, nothing to pay with, already booked or waiting, full, or too close to the start to wait. A parent books a child the business linked to them with forPersonId (see family): the same rules, and the child's own membership or pass pays. A child under the age the class wants an adult at is booked with adult; where the adult needs a place, both are booked together or neither is. With payNow, in the phone app, it is paid for by card on its own instead: pending, with the order to pay.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |
| `forPersonId` | string |   | min length 1, max length 64 | A child of theirs to book for instead (a dependant the business linked to them; see family). The child's own membership or pass pays, never the parent's. |
| `holderId` | string |   | min length 1, max length 64 | A membership or pass of theirs to spend, when they hold several |
| `waitlist` | boolean |   | default `true` | When the class is full, join its waitlist (default) rather than be refused |
| `online` | boolean |   | default `false` | Join online, taking no place in the room: only for a class that is here or online (its online, not only). Everyone in an online-only class joins online, with it or without. |
| `adult` | object |   |   | The adult coming with a child who is under the age one is needed at |
| `adult.personId` | string |   | min length 1, max length 64 | The adult on file: the caller, or another adult linked to that child |
| `adult.name` | string |   | min length 1, max length 80 | An adult not on file, by name |
| `adult.gear` | array of object |   | at most 20 | How the adult has each thing they need, where they need a place of their own |
| `adult.gear[].item` | string | yes | min length 1, max length 64 |   |
| `adult.gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   |   |
| `ticked` | string |   | max length 300 | The business's own words they ticked, exactly as given (tick) |
| `gear` | array of object |   | at most 20 | How they have each thing it needs (see whatToBring). Nobody books themselves without saying so for each must-have; `own` is always enough. |
| `gear[].item` | string | yes | min length 1, max length 64 | The thing's id (see whatToBring) |
| `gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   | own (they have some), borrow, buy, or none (go without, only for nice to have) |
| `payNow` | boolean |   | default `false` | Pay by card in the phone app: the place is held for a few minutes (the business's number) and booked once the payment has gone through. Answers pending, with the order to pay. |

#### Output

No fields.

### buy

Pay for one class (a drop-in), on the website: for a visitor, or a customer with nothing to spend on it. The host makes the booking held while it is paid for (a place kept), prices it from the class's drop-in price, and starts its order; nothing is paid here. The buyer then calls order.checkout with the order's id (and a guest's token) to pay on the provider's page: the verified payment books them; an order left unpaid expires after a few minutes and the place goes back. The same rules as booking hold (when booking opens and closes, booked by the business only, one booking per person per class); a full class is refused (only customers with a membership or pass wait for a place). A signed-in customer buys as themselves, or for a child the business linked to them (forPersonId; they pay, it is the child's booking); a guest gives their email address. Cancelled in time, or by the business, the money goes back to the card once a member of staff approves the refund; cancelled late, it is kept. A child with an adult who needs a place is one order for two places. What they borrow or buy for it (gear) is added to the one price. Amounts in the currency's minor unit.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer`, `public` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |
| `forPersonId` | string |   | min length 1, max length 64 | A child of theirs to book for instead (a dependant the business linked to them; see family). The child's own membership or pass pays, never the parent's. |
| `email` | string |   | max length 320 | A guest's email address |
| `agreements` | array of map of any |   | at most 20 | A guest only: their acceptances of what is due, passed on to the host as they are (each { versionId, typedName, signature?, answers? }); the host checks and records them. A signed-in customer agrees first. |
| `online` | boolean |   | default `false` | Join online, taking no place in the room: only for a class that is here or online (its online, not only). Everyone in an online-only class joins online, with it or without. |
| `adult` | object |   |   | The adult coming with a child who is under the age one is needed at |
| `adult.personId` | string |   | min length 1, max length 64 | The adult on file: the caller, or another adult linked to that child |
| `adult.name` | string |   | min length 1, max length 80 | An adult not on file, by name |
| `adult.gear` | array of object |   | at most 20 | How the adult has each thing they need, where they need a place of their own |
| `adult.gear[].item` | string | yes | min length 1, max length 64 |   |
| `adult.gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   |   |
| `ticked` | string |   | max length 300 | The business's own words they ticked, exactly as given (tick) |
| `gear` | array of object |   | at most 20 | How they have each thing it needs (see whatToBring). Nobody books themselves without saying so for each must-have; `own` is always enough. |
| `gear[].item` | string | yes | min length 1, max length 64 | The thing's id (see whatToBring) |
| `gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   | own (they have some), borrow, buy, or none (go without, only for nice to have) |

#### Output

No fields.

### cancel

Cancel one of the signed-in customer's bookings. First without `confirm`: the host says whether a cancel now is in time (`cancelled`, the class's use given back) or late (`late_cancelled`, the use kept), by its clock. Then with `confirm: true` and `expect` set to that answer: cancelled as said, or refused if it has become late meanwhile, so a customer never loses a use they were told they would keep. A late cancel may also cost an amount (`cost`, `fee`): send the fee they were told as `expectFee`, and a larger one is refused. After the class starts, or once the business lets nobody cancel, it cannot be cancelled. An adult children are there with is refused (adult_has_children) unless withChildren cancels theirs too; a child's takes the place their adult has for them, at no fee of its own.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `bookingId` | string | yes | min length 1, max length 64 |   |
| `confirm` | boolean |   | default `false` |   |
| `expect` | `"cancelled"`, `"late_cancelled"` |   |   | What the preview said; with confirm, cancel only into this state |
| `withChildren` | boolean |   | default `false` | Cancel the children there with them too (adult_has_children) |
| `expectFee` | integer |   | ≥ 0, ≤ 9007199254740991 | The fee the preview said, in minor units; with confirm, never charge more |
| `expectMakeUp` | boolean |   |   | The preview said they get a make-up class; with confirm, refused if they don't now |

#### Output

No fields.

### leaveWaitlist

Take the signed-in customer off a class's waitlist (one of their bookings that is waiting). Nothing was spent, so nothing is given back. Refused when it is no longer waiting (they were moved in meanwhile: cancel that booking instead).

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `bookingId` | string | yes | min length 1, max length 64 |   |

#### Output

No fields.

### answerFreePlace

Answer for a place that came free in a class the signed-in customer waits for (one of their bookings, or a linked child's, that mine shows with a place). With yes they are booked, and a use of what they hold is spent; tell them freeUntil when it is given. Without, the place goes to the next person and they stay on the waitlist (passed). Refused as gone when somebody else has it (they stay on the waitlist), not_running when the class was cancelled, not_waiting when they left the waitlist, and with the reason when they cannot be booked. Safe to call again.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `bookingId` | string | yes | min length 1, max length 64 |   |
| `yes` | boolean | yes |   | true: they want the place. false: no thanks |
| `gear` | array of object |   | at most 20 | How they have each thing it needs (see whatToBring). Nobody books themselves without saying so for each must-have; `own` is always enough. |
| `gear[].item` | string | yes | min length 1, max length 64 | The thing's id (see whatToBring) |
| `gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   | own (they have some), borrow, buy, or none (go without, only for nice to have) |

#### Output

No fields.

### tellMeIfPlaceOpens

Turn on or off a message to the signed-in customer (or a linked child's parents, with forPersonId) when a place opens in a full class. They do not join its waitlist and are never booked in: people waiting are given a place first. Refused when the class has places now (changed: book it), or was cancelled or has started (not_running).

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |
| `on` | boolean | yes |   |   |
| `forPersonId` | string |   | min length 1, max length 64 | A child of theirs (see family); left out, themselves |

#### Output

No fields.

### mine

The signed-in customer's own bookings, soonest class first: each with its state (booked, waiting, cancelled, cancelled late…), for one waiting its place on the waitlist, the membership or pass it spent from, and its class (name, start and end in its own time zone, staff member, room, the stream it is in, whether it still runs), when it was booked and, while cancelling is in time, until when (cancelBy; later a cancel is late), and until when it can be changed to another time (changeBy). With personId, a child's the business linked to them instead (see family). Only their own and their children's bookings exist here. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | A child of theirs (see family); left out, their own |
| `state` | `"booked"`, `"pending"`, `"waiting"`, `"cancelled"`, `"late_cancelled"`, `"left"` |   |   |   |
| `upcoming` | boolean |   | default `true` | Only classes that have not started, and one joined online until it ends |
| `limit` | integer |   | ≥ 1, ≤ 100, default `50` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `bookings` | array of object | yes |   |   |
| `bookings[].id` | string | yes |   |   |
| `bookings[].personId` | string or null | yes |   | Whose booking it is: theirs, or their child's |
| `bookings[].state` | string or null | yes |   |   |
| `bookings[].position` | number or null | yes |   | While waiting: their place on the waitlist (1 is next); otherwise null |
| `bookings[].place` | `"asked"`, `"open"`, `"gone"` or null | yes |   | While waiting: asked, a place is kept for them until answerBy and they are asked if they want it; open, they were told a place is free to whoever takes it first. Either way, answer with answerFreePlace. gone: somebody else has the place they were asked or told about. null when there is nothing to say |
| `bookings[].answerBy` | string or null | yes |   | With place asked: say yes by (ISO 8601) |
| `bookings[].fromWaitlist` | boolean | yes |   | While booked: the place came from the waitlist, without them booking it |
| `bookings[].holderId` | string or null | yes |   |   |
| `bookings[].bookedAt` | string or null | yes |   | When the booking was made (ISO 8601) |
| `bookings[].cancelBy` | string or null | yes |   | While booked: until when a cancel is in time and gives the class back (ISO 8601), as the host says; null once a cancel would be late. With a place to answer, the same for the place if they take it. null for any other |
| `bookings[].freeMinutes` | number or null | yes |   | With a place to answer that cancelBy is too late for: for how many minutes after saying yes they may still cancel for free. Otherwise null |
| `bookings[].freeEnded` | string or null | yes |   | While booked and a cancel would be late: when free cancelling ended |
| `bookings[].cannotCancel` | boolean | yes |   | While booked: it can't be cancelled any more; staff may still |
| `bookings[].changeBy` | string or null | yes |   | While booked: until when they may change it to another time for free (ISO 8601; see changeOptions); null once it is too late, or where the business has it turned off |
| `bookings[].dropInOrderId` | string or null | yes |   | A drop-in's order (pending: pay it with order.checkout, or order.payInApp in the app); null otherwise |
| `bookings[].classId` | string or null | yes |   |   |
| `bookings[].title` | string or null | yes |   |   |
| `bookings[].startsAt` | string or null | yes |   |   |
| `bookings[].endsAt` | string or null | yes |   |   |
| `bookings[].timeZone` | string or null | yes |   | The class's IANA time zone: show its times in this zone. |
| `bookings[].classState` | string or null | yes |   | scheduled, cancelled or done |
| `bookings[].staffMember` | string or null | yes |   |   |
| `bookings[].room` | string or null | yes |   |   |
| `bookings[].location` | object or null | yes |   | The location it is at; null when the business has one |
| `bookings[].location.id` | string | yes |   |   |
| `bookings[].location.name` | string or null | yes |   |   |
| `bookings[].stream` | object or null | yes |   | The stream the class's class type is in; null when it is in none |
| `bookings[].stream.id` | string | yes |   |   |
| `bookings[].stream.name` | string or null | yes |   |   |
| `bookings[].stream.colour` | string or null | yes |   | The stream's colour, by its key (teal, orange) |
| `bookings[].stream.icon` | string or null | yes |   | The stream's icon, by its key (dumbbell, flame) |
| `bookings[].cancelledReason` | string or null | yes |   | What the business wrote for customers when it cancelled the class |
| `bookings[].standsInFor` | string or null | yes |   | Who usually takes it, when the staff member is standing in |
| `bookings[].online` | object or null | yes |   | While booked into, or marked as come to, a class that is joined online |
| `bookings[].online.joining` | boolean | yes |   | They join online; otherwise they have a place in the room |
| `bookings[].online.opensAt` | string or null | yes |   | From when joinLink gives them the link |
| `bookings[].online.closesAt` | string or null | yes |   |   |
| `bookings[].adult` | object or null | yes |   | The adult coming with them, by first name; null when nobody is needed |
| `bookings[].adult.personId` | string or null | yes |   |   |
| `bookings[].adult.name` | string | yes |   |   |
| `bookings[].withChild` | boolean | yes |   | Their own place, there with a child |
| `bookings[].asked` | object | yes |   | What it asks of an adult with a child, and what is ticked before booking |
| `bookings[].asked.under` | integer or null | yes |   | Under this age an adult is with them; null: none |
| `bookings[].asked.most` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many children one adult can bring |
| `bookings[].asked.place` | boolean | yes |   | The adult needs a place too, booked with the child's |
| `bookings[].asked.tick` | string or null | yes |   | The business's own words, ticked before booking |
| `placeAlerts` | array of object | yes |   | The full classes still to come that they asked to be told about if a place opens (see tellMeIfPlaceOpens) |
| `placeAlerts[].id` | string | yes |   |   |
| `placeAlerts[].classId` | string | yes |   |   |
| `placeAlerts[].startsAt` | string | yes |   |   |
| `placeAlerts[].timeZone` | string or null | yes |   | The class's IANA time zone: show its times in this zone. |
| `placeAlerts[].location` | string or null | yes |   | The id of the location it is at |

### going

For the signed-in customer: who is going to a class, of those who chose to be shown on class lists: how many, and up to five by picture and first name. Null when this person may not see it, or the business has it off. It is never everyone booked, and never a child: do not take the count for how full a class is. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `going` | object or null | yes |   |   |
| `going.count` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `going.people` | array of object | yes |   |   |
| `going.people[].name` | string | yes |   |   |
| `going.people[].picture` | string or null | yes |   |   |

### joinLink

The online link of a class the signed-in customer (or a child linked to them) is booked into: `open` with the link, from the business's minutes before it starts (15 to begin with) until it ends; `wait` with when it opens; `no_link` when it is open and the business has not added one; `over` once the class has ended. Refused for a booking that is not theirs, is cancelled, or is of a class that is not joined online. Nobody else is ever given the link. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `bookingId` | string | yes | min length 1, max length 64 |   |

#### Output

No fields.

### findPeople

Staff look a person up before booking them: People on file whose name or email contains the text, at most 10, with their email. Use it at the desk before adding a walk-in, so a customer is booked as themselves. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:desk`, `bookings:staffmember` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `query` | string | yes | min length 2, max length 100 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of object | yes |   |   |
| `people[].id` | string | yes |   |   |
| `people[].name` | string or null | yes |   |   |
| `people[].email` | string or null | yes |   |   |

### bookFor

Staff book a person into a class: someone on file (`personId`; look them up with findPeople first), or a walk-in not on file yet (`newPerson`). A walk-in and their booking are made in one batch, so a refused booking leaves nobody behind; the platform's duplicate check runs first, and a match is answered (person_exists or possible_duplicates, with who) rather than made twice: book them, or pass confirmNew when you checked it is someone else. Staff are not bound by the booking windows, the limits on how much one person books or 'booked by staff only': when someone on file would pass a window or a limit the answer is confirm with each rule in words and nothing is booked; a person on the staff books them by asking again with those codes in anyway.rules (and a reason, if given). A class that was cancelled or is over, the places, one booking per person per class and the use it spends still hold. With `paidAtDesk` it spends no use (they paid at the desk). With `waitlist`, a person on file is put on a full class's waitlist instead of being refused (it spends nothing until the host moves them in). Someone outside the class's ages, or with no date of birth where it has ages, or without the level or skill it needs, is refused; `anyway` books them all the same, for a person on the staff only, kept on the booking. So is a child under the age an adult must be with them at, booked with no adult: where the adult needs a place, both are booked or neither. Audited.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk`, `bookings:staffmember` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |
| `personId` | string |   | min length 1, max length 64 |   |
| `newPerson` | object |   |   | A walk-in who is not on file yet |
| `newPerson.givenName` | string | yes | min length 1, max length 100 |   |
| `newPerson.familyName` | string |   | max length 100 |   |
| `newPerson.email` | string (email) |   | max length 320, pattern `^(?:[A-Za-z0-9_'+\-]+\.)*[A-Za-z0-9_'+\-]*[A-Za-z0-9_+-]@(?:[A-Za-z0-9][A-Za-z0-9\-]*\.)+[A-Za-z]{2,}$` |   |
| `newPerson.phone` | string |   | min length 5, max length 40 |   |
| `walkIn` | boolean |   | default `false` | They are here now: tick them in as well, where the business takes walk-ins |
| `confirmNew` | boolean |   | default `false` | The possible duplicates were checked: this is someone new |
| `holderId` | string |   | min length 1, max length 64 |   |
| `paidAtDesk` | boolean |   | default `false` |   |
| `waitlist` | boolean |   | default `false` | A person on file, a full class: put them on its waitlist instead |
| `note` | string |   | max length 2000 |   |
| `anyway` | object |   |   | Go ahead although a rule says no (their age, no date of birth, no adult with a child, without what it needs first, on hold, outside what they can book, not who it is for, before booking opens or after it closes, or past a limit on how much one person books or how many one booking has: on hold and outside what they can book need a reason). Only a person on the staff, after being shown the rule; kept with the reason. |
| `anyway.rules` | array of `"ages"`, `"birth_date_needed"`, `"adult_needed"`, `"adult_full"`, `"adult_place"`, `"tick_needed"`, `"needs"`, `"person_on_hold"`, `"person_limited"`, `"who_can"`, `"not_open"`, `"closed"`, `"overlap"`, `"in_row"`, `"most_in_day"`, `"most_at_once"`, `"people_limit"` | yes | at least 1, at most 17 | The rules you were shown: each refusal's code. Any other rule still refuses |
| `anyway.reason` | string |   | max length 300 | Why, in your words |
| `online` | boolean |   | default `false` | Join online, taking no place in the room: only for a class that is here or online (its online, not only). Everyone in an online-only class joins online, with it or without. |
| `adult` | object |   |   | The adult coming with a child who is under the age one is needed at |
| `adult.personId` | string |   | min length 1, max length 64 | The adult on file: the caller, or another adult linked to that child |
| `adult.name` | string |   | min length 1, max length 80 | An adult not on file, by name |
| `adult.gear` | array of object |   | at most 20 | How the adult has each thing they need, where they need a place of their own |
| `adult.gear[].item` | string | yes | min length 1, max length 64 |   |
| `adult.gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   |   |
| `ticked` | string |   | max length 300 | The business's own words they ticked, exactly as given (tick) |
| `gear` | array of object |   | at most 20 | How they have each thing it needs (see whatToBring). Nobody books themselves without saying so for each must-have; `own` is always enough. |
| `gear[].item` | string | yes | min length 1, max length 64 | The thing's id (see whatToBring) |
| `gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   | own (they have some), borrow, buy, or none (go without, only for nice to have) |

#### Output

No fields.

### cancelFor

Staff cancel a booking, decided by the host's clock as a customer's own cancel is: in time (`cancelled`, the use given back) until the class type's late-cancel time, late (`late_cancelled`, the use kept) after it, not at all once the class has started. With `keepUse` it is cancelled late whatever the time. To give a use back after the late point, a person uses returnUse. The place is given back either way. Only a booked booking can be cancelled; one that has moved on is reported as changed. An adult children are there with is refused (adult_has_children) unless withChildren cancels theirs too.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `bookingId` | string | yes | min length 1, max length 64 |   |
| `keepUse` | boolean |   | default `false` |   |
| `note` | string |   | max length 2000 |   |
| `withChildren` | boolean |   | default `false` | Cancel the children there with them too (adult_has_children) |

#### Output

No fields.

### returnUse

A person on the staff cancels a booking and gives its use back whatever the time: after the late-cancel point, or after the class (a customer who was ill, a class the staff member missed). A person's own act: the assistant, MCP clients, automations and other code cannot call it. The reason is kept on the booking and in the audit log. Only a booked booking.

|  |  |
| --- | --- |
| Risk | `destructive` |
| Audiences | `staff` |
| Permission | `bookings:desk` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `bookingId` | string | yes | min length 1, max length 64 |   |
| `reason` | string | yes | min length 3, max length 2000 |   |

#### Output

No fields.

### missed

The late cancels and no-shows of the last days, the newest first: who, which class, and what it came to (charged, a free one, the class used, or nothing and why). With personId, one person's; with classId, one class's, however long ago. Staff let someone off with letOff. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:desk` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 |   |
| `classId` | string |   | min length 1, max length 64 |   |
| `days` | integer |   | ≥ 1, ≤ 365, default `7` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `currency` | string or null | yes |   |   |
| `items` | array of object | yes |   |   |
| `items[].bookingId` | string | yes |   |   |
| `items[].personId` | string or null | yes |   |   |
| `items[].name` | string or null | yes |   |   |
| `items[].classId` | string or null | yes |   |   |
| `items[].classTitle` | string or null | yes |   |   |
| `items[].startsAt` | string or null | yes |   |   |
| `items[].timeZone` | string or null | yes |   |   |
| `items[].miss` | object or null | yes |   | Only of a late cancel or a no-show |
| `items[].miss.kind` | `"late"`, `"no_show"` | yes |   |   |
| `items[].miss.at` | string | yes |   | When it was cancelled late, or marked as a no-show |
| `items[].miss.outcome` | `"due"`, `"used"`, `"fee"`, `"free"`, `"none"`, `"let_off"` | yes |   | due: settled when the class starts (a no-show, half an hour after it ends). used: the class is used. fee: `fee` was charged too. free: one of the year's free ones. none: it doesn't count (`why`). let_off: staff let them off |
| `items[].miss.fee` | number or null | yes |   | In the business's currency: charged, or, while due, what it is to cost |
| `items[].miss.credit` | number or null | yes |   | Came back as credit, of one paid for on its own |
| `items[].miss.why` | `"waitlist"`, `"taken"`, `"changed"`, `"rebooked"` or null | yes |   |   |
| `items[].miss.reason` | string or null | yes |   | Why staff let them off |
| `more` | boolean | yes |   | There are more than the newest shown here |

### letOff

A person on the staff lets someone off a late cancel or a no-show, with a reason. The fee comes off their next payment, or comes back as credit when it was already paid; the class goes back on their membership or pass; it stops counting; and a stop on booking ahead it led to ends. A person's own act: the assistant, MCP clients, automations and other code cannot call it. It can't be undone.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `bookingId` | string | yes | min length 1, max length 64 |   |
| `reason` | string | yes | min length 1, max length 300 |   |

#### Output

No fields.

### myMisses

How many of the year's free late cancels the signed-in customer has used, and, where the business stops people booking ahead after too many missed classes, how many they have now. With personId, a child's (see family). Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `late` | object or null | yes |   | Null when the business has no free ones |
| `late.allowed` | number | yes |   |   |
| `late.used` | number | yes |   |   |
| `late.year` | string | yes |   |   |
| `missed` | object or null | yes |   | Free no-shows, where the business counts them apart |
| `missed.allowed` | number | yes |   |   |
| `missed.used` | number | yes |   |   |
| `missed.year` | string | yes |   |   |
| `tooMany` | object or null | yes |   | This many in this many days stops them booking ahead; null when nothing does |
| `tooMany.most` | number | yes |   |   |
| `tooMany.days` | number | yes |   |   |
| `tooMany.stopDays` | number | yes |   |   |
| `tooMany.count` | number | yes |   |   |

### day

Staff's day view: every class on one local date (scheduled, cancelled or done), in start order, with its class type, staff member, room, places, how many are booked and held, and whether its class type is booked by staff only. For the front desk and whoever takes the class. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:staffmember`, `bookings:desk` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `date` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` | The local date, YYYY-MM-DD |
| `timeZone` | string |   | min length 1, max length 64, default `"UTC"` | The zone the date is in (the location's, e.g. Australia/Sydney) |
| `location` | string |   | min length 1, max length 64 | Only what is at this location; left out, every location's |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `date` | string | yes |   |   |
| `classes` | array of object | yes |   |   |
| `classes[].id` | string | yes |   |   |
| `classes[].title` | string or null | yes |   |   |
| `classes[].classType` | object or null | yes |   |   |
| `classes[].classType.id` | string | yes |   |   |
| `classes[].classType.name` | string or null | yes |   |   |
| `classes[].stream` | object or null | yes |   | The stream the class's class type is in; null when it is in none |
| `classes[].stream.id` | string | yes |   |   |
| `classes[].stream.name` | string or null | yes |   |   |
| `classes[].stream.colour` | string or null | yes |   | The stream's colour, by its key (teal, orange) |
| `classes[].stream.icon` | string or null | yes |   | The stream's icon, by its key (dumbbell, flame) |
| `classes[].startsAt` | string or null | yes |   |   |
| `classes[].endsAt` | string or null | yes |   |   |
| `classes[].timeZone` | string or null | yes |   | The class's IANA time zone: show its times in this zone. |
| `classes[].location` | object or null | yes |   | The location it is at; null when the business has one |
| `classes[].location.id` | string | yes |   |   |
| `classes[].location.name` | string or null | yes |   |   |
| `classes[].staffMember` | string or null | yes |   |   |
| `classes[].staffMemberId` | string or null | yes |   | The staff member's record; null when it has no staff member |
| `classes[].room` | string or null | yes |   |   |
| `classes[].places` | number or null | yes |   |   |
| `classes[].booked` | number | yes |   | Places taken |
| `classes[].held` | number | yes |   |   |
| `classes[].available` | number or null | yes |   |   |
| `classes[].state` | string or null | yes |   |   |
| `classes[].ages` | string or null | yes |   | Who it is for: "Ages 6 to 12"; null for everyone |
| `classes[].staffOnly` | boolean | yes |   | Its class type is booked by staff only |
| `classes[].needsFirst` | boolean | yes |   | Its class type needs a level or a skill first |
| `classes[].askFirst` | boolean | yes |   | Its class type's places are asked for, and staff say yes or no |
| `classes[].weekly` | boolean | yes |   | Made by a weekly class: it can be moved for every week |
| `classes[].standsInFor` | string or null | yes |   | Who usually takes it, when its staff member is standing in |
| `classes[].membersReason` | string or null | yes |   | What customers read of why it was cancelled |
| `classes[].notes` | string or null | yes |   | The note customers read |
| `classes[].wetPlace` | string or null | yes |   | Where it moves in wet weather |
| `classes[].labels` | array of string | yes |   | This class's own labels, by id |
| `classes[].online` | object | yes |   | Whether it is joined online |
| `classes[].online.own` | `"in_person"`, `"also"`, `"only"` or null | yes |   | Null: as its class type |
| `classes[].online.mode` | `"in_person"`, `"also"`, `"only"` | yes |   | What it comes to |
| `classes[].online.link` | string or null | yes |   | This class's own link; null: its class type's |
| `classes[].day` | object | yes |   |   |
| `classes[].day.turnUp` | boolean | yes |   | Nobody books it: people just turn up, and staff tick them in |
| `classes[].day.limit` | number or null | yes |   | The most it takes now: fewer than its places while its staff members take fewer |
| `classes[].day.over` | number | yes |   | How many more have a place than it takes now. Nobody loses theirs |
| `classes[].day.unstaffed` | boolean | yes |   | Places are counted for each staff member and nobody gives it yet: it takes nobody |
| `classes[].day.forStaff` | number | yes |   | Places only staff can give out now |
| `classes[].day.also` | array of object | yes |   | Who else gives it, beside its staff member |
| `classes[].day.also[].id` | string | yes |   | The record that puts them on this class |
| `classes[].day.also[].staffMemberId` | string or null | yes |   |   |
| `classes[].day.also[].name` | string or null | yes |   |   |
| `classes[].day.also[].everyWeek` | boolean | yes |   |   |
| `classes[].day.short` | object or null | yes |   | While it has fewer people than it needs; null once it has enough, or is kept on |
| `classes[].day.short.at` | string | yes |   | When it is looked at |
| `classes[].day.short.needs` | number | yes |   |   |
| `classes[].day.short.has` | number | yes |   |   |
| `classes[].day.short.byItself` | boolean | yes |   | True: it is called off then. False: staff are asked |
| `closed` | object or null | yes |   | The closure the date is in, when the business is closed that day |
| `closed.id` | string | yes |   | The closure |
| `closed.reason` | string or null | yes |   |   |
| `closed.from` | string | yes |   |   |
| `closed.until` | string | yes |   |   |
| `special` | object or null | yes |   | The special day set on Settings, Opening hours, when its hours differ and its classes are on |
| `special.name` | string | yes |   |   |
| `special.shut` | boolean | yes |   | Nobody can come in that day |
| `special.staffed` | boolean | yes |   | Whether anyone is on that day |

### dayLocations

The open locations a timetable or a day's classes can be narrowed to (day's `location`), each with its name and time zone. Empty while the business has one: there is nothing to pick. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:staffmember`, `bookings:desk` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].id` | string | yes |   |   |
| `items[].name` | string | yes |   |   |
| `items[].timezone` | string | yes |   |   |

### classList

A class's list for staff: the class (as on the day view) and every booking of it with the person's name, its state (booked, waiting, cancelled, cancelled late…), whether they paid at the desk, the membership or pass it spent from, who booked it, until when a booked one's cancel is in time (cancelBy, as mine gives it), and for the waitlist when they were moved in, whether they were asked about a place and what they said, or why they were passed over. Waiters are last, the next one first. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:desk` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `class` | object | yes |   |   |
| `class.id` | string | yes |   |   |
| `class.title` | string or null | yes |   |   |
| `class.classType` | object or null | yes |   |   |
| `class.classType.id` | string | yes |   |   |
| `class.classType.name` | string or null | yes |   |   |
| `class.stream` | object or null | yes |   | The stream the class's class type is in; null when it is in none |
| `class.stream.id` | string | yes |   |   |
| `class.stream.name` | string or null | yes |   |   |
| `class.stream.colour` | string or null | yes |   | The stream's colour, by its key (teal, orange) |
| `class.stream.icon` | string or null | yes |   | The stream's icon, by its key (dumbbell, flame) |
| `class.startsAt` | string or null | yes |   |   |
| `class.endsAt` | string or null | yes |   |   |
| `class.timeZone` | string or null | yes |   | The class's IANA time zone: show its times in this zone. |
| `class.location` | object or null | yes |   | The location it is at; null when the business has one |
| `class.location.id` | string | yes |   |   |
| `class.location.name` | string or null | yes |   |   |
| `class.staffMember` | string or null | yes |   |   |
| `class.staffMemberId` | string or null | yes |   | The staff member's record; null when it has no staff member |
| `class.room` | string or null | yes |   |   |
| `class.places` | number or null | yes |   |   |
| `class.booked` | number | yes |   | Places taken |
| `class.held` | number | yes |   |   |
| `class.available` | number or null | yes |   |   |
| `class.state` | string or null | yes |   |   |
| `class.ages` | string or null | yes |   | Who it is for: "Ages 6 to 12"; null for everyone |
| `class.staffOnly` | boolean | yes |   | Its class type is booked by staff only |
| `class.needsFirst` | boolean | yes |   | Its class type needs a level or a skill first |
| `class.askFirst` | boolean | yes |   | Its class type's places are asked for, and staff say yes or no |
| `class.weekly` | boolean | yes |   | Made by a weekly class: it can be moved for every week |
| `class.standsInFor` | string or null | yes |   | Who usually takes it, when its staff member is standing in |
| `class.membersReason` | string or null | yes |   | What customers read of why it was cancelled |
| `class.notes` | string or null | yes |   | The note customers read |
| `class.wetPlace` | string or null | yes |   | Where it moves in wet weather |
| `class.labels` | array of string | yes |   | This class's own labels, by id |
| `class.online` | object | yes |   | Whether it is joined online |
| `class.online.own` | `"in_person"`, `"also"`, `"only"` or null | yes |   | Null: as its class type |
| `class.online.mode` | `"in_person"`, `"also"`, `"only"` | yes |   | What it comes to |
| `class.online.link` | string or null | yes |   | This class's own link; null: its class type's |
| `class.day` | object | yes |   |   |
| `class.day.turnUp` | boolean | yes |   | Nobody books it: people just turn up, and staff tick them in |
| `class.day.limit` | number or null | yes |   | The most it takes now: fewer than its places while its staff members take fewer |
| `class.day.over` | number | yes |   | How many more have a place than it takes now. Nobody loses theirs |
| `class.day.unstaffed` | boolean | yes |   | Places are counted for each staff member and nobody gives it yet: it takes nobody |
| `class.day.forStaff` | number | yes |   | Places only staff can give out now |
| `class.day.also` | array of object | yes |   | Who else gives it, beside its staff member |
| `class.day.also[].id` | string | yes |   | The record that puts them on this class |
| `class.day.also[].staffMemberId` | string or null | yes |   |   |
| `class.day.also[].name` | string or null | yes |   |   |
| `class.day.also[].everyWeek` | boolean | yes |   |   |
| `class.day.short` | object or null | yes |   | While it has fewer people than it needs; null once it has enough, or is kept on |
| `class.day.short.at` | string | yes |   | When it is looked at |
| `class.day.short.needs` | number | yes |   |   |
| `class.day.short.has` | number | yes |   |   |
| `class.day.short.byItself` | boolean | yes |   | True: it is called off then. False: staff are asked |
| `needs` | string or null | yes |   | What its class type needs first: "Needs Reformer Intro"; null for nothing |
| `bookings` | array of object | yes |   |   |
| `bookings[].id` | string | yes |   |   |
| `bookings[].person` | object or null | yes |   |   |
| `bookings[].person.id` | string | yes |   |   |
| `bookings[].person.name` | string or null | yes |   |   |
| `bookings[].state` | string or null | yes |   |   |
| `bookings[].missing` | boolean | yes |   | They do not have what the class needs now: it ran out, or staff booked them |
| `bookings[].paidAtDesk` | boolean | yes |   |   |
| `bookings[].holderId` | string or null | yes |   |   |
| `bookings[].bookedBy` | string or null | yes |   |   |
| `bookings[].promotedAt` | string or null | yes |   | When they were moved in from the waitlist |
| `bookings[].cancelBy` | string or null | yes |   | While booked: until when a cancel is in time and gives the use back (ISO 8601), as the host says (as on mine); null once a cancel would be late, or when not booked |
| `bookings[].healthNote` | boolean or null | yes |   | A yes on their current health form: a mark only (staff who may read health answers open it from the Person page). Null when not shown. |
| `bookings[].healthLine` | string or null | yes |   | What the staff who read health answers wrote for a staff member (stage 177), such as "No jumping until 1 May". Null when there is none or it is not shown. |
| `bookings[].care` | object or null | yes |   | Photos, signing, whether there is somebody to call, and who brings a guest: marks only. Null when not shown |
| `bookings[].care.photos` | object or null | yes |   | Whether photos of them may be used; null: not answered, or not asked here |
| `bookings[].care.photos.app` | boolean or null | yes |   |   |
| `bookings[].care.photos.ads` | boolean or null | yes |   |   |
| `bookings[].care.sign` | `"due"`, `"witness"` or null | yes |   | What a signature still waits for |
| `bookings[].care.care` | boolean | yes |   | There is somebody to call, or a child's care details (careOf) |
| `bookings[].care.guestOf` | string or null | yes |   | Who brings them, for a customer's guest |
| `bookings[].care.checkId` | boolean | yes |   | No photo is held of a guest, or of who said no to one |
| `bookings[].onHold` | boolean or null | yes |   | They are on hold: a mark only, never why. Null when not shown. |
| `bookings[].passedOver` | string or null | yes |   | While waiting: why a free place could not be theirs (what they hold) |
| `bookings[].waitlist` | object or null | yes |   | Asked about a place, or told of one; null when neither |
| `bookings[].waitlist.askedAt` | string or null | yes |   | When they were last asked if they want a place |
| `bookings[].waitlist.answerBy` | string or null | yes |   | Until when they may say yes, or could |
| `bookings[].waitlist.answer` | `"yes"`, `"no"`, `"no_answer"` or null | yes |   | What they said; null while they are being asked |
| `bookings[].waitlist.answeredAt` | string or null | yes |   |   |
| `bookings[].waitlist.toldAt` | string or null | yes |   | When they were last told that a place was free to whoever took it first |
| `bookings[].online` | boolean | yes |   | They join online, and take no place in the room |
| `bookings[].adult` | object or null | yes |   | The adult coming with them, by first name; null when nobody is needed |
| `bookings[].adult.personId` | string or null | yes |   |   |
| `bookings[].adult.name` | string | yes |   |   |
| `bookings[].withChild` | boolean | yes |   | There with a child, whose booking theirs goes with |
| `bookings[].miss` | object or null | yes |   | Only of a late cancel or a no-show |
| `bookings[].miss.kind` | `"late"`, `"no_show"` | yes |   |   |
| `bookings[].miss.at` | string | yes |   | When it was cancelled late, or marked as a no-show |
| `bookings[].miss.outcome` | `"due"`, `"used"`, `"fee"`, `"free"`, `"none"`, `"let_off"` | yes |   | due: settled when the class starts (a no-show, half an hour after it ends). used: the class is used. fee: `fee` was charged too. free: one of the year's free ones. none: it doesn't count (`why`). let_off: staff let them off |
| `bookings[].miss.fee` | number or null | yes |   | In the business's currency: charged, or, while due, what it is to cost |
| `bookings[].miss.credit` | number or null | yes |   | Came back as credit, of one paid for on its own |
| `bookings[].miss.why` | `"waitlist"`, `"taken"`, `"changed"`, `"rebooked"` or null | yes |   |   |
| `bookings[].miss.reason` | string or null | yes |   | Why staff let them off |
| `bookings[].lateSays` | string or null | yes |   | While booked and a cancel would be late: what it costs them, in words |
| `bookings[].makeUpIfCancelled` | boolean | yes |   | Cancelled now they get a make-up class, in place of the class back |
| `bookings[].gear` | array of object | yes |   |   |
| `bookings[].gear[].item` | string | yes |   |   |
| `bookings[].gear[].name` | string | yes |   |   |
| `bookings[].gear[].must` | boolean | yes |   |   |
| `bookings[].gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` or null | yes |   | Null: they have not said |
| `bookings[].gear[].price` | number | yes |   |   |
| `bookings[].gearDue` | number | yes |   | What the gear comes to, in the currency's major unit |
| `bookings[].gearPaid` | `"with_booking"`, `"at_desk"` or null | yes |   |   |
| `bookings[].marks` | object | yes |   | What staff want to know as somebody walks in |
| `bookings[].marks.firstTime` | boolean | yes |   | They have not been before |
| `bookings[].marks.birthday` | boolean | yes |   | It is their birthday; never said of a child |
| `bookings[].marks.owes` | boolean | yes |   | They owe the business money |
| `bookings[].marks.visits` | number or null | yes |   | The milestone this visit is: their 100th; null: none |
| `bookings[].group` | string or null | yes |   | The group or lane staff put them in, for this class only |
| `gearLine` | string or null | yes |   | What the class needs handed over: 3 to borrow, 1 to buy. Null: nothing |

### roster

A class's list for its staff member: the class (as on the day view) and every booking of it with the person's name and its state (booked, ticked, not come, waiting with the next one first, cancelled…), whether they were asked about a place and what they said, or that a free place could not be theirs (never why, but for on hold), who marked it and when. Nothing about what anyone paid with or holds. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:staffmember` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `class` | object | yes |   |   |
| `class.id` | string | yes |   |   |
| `class.title` | string or null | yes |   |   |
| `class.classType` | object or null | yes |   |   |
| `class.classType.id` | string | yes |   |   |
| `class.classType.name` | string or null | yes |   |   |
| `class.stream` | object or null | yes |   | The stream the class's class type is in; null when it is in none |
| `class.stream.id` | string | yes |   |   |
| `class.stream.name` | string or null | yes |   |   |
| `class.stream.colour` | string or null | yes |   | The stream's colour, by its key (teal, orange) |
| `class.stream.icon` | string or null | yes |   | The stream's icon, by its key (dumbbell, flame) |
| `class.startsAt` | string or null | yes |   |   |
| `class.endsAt` | string or null | yes |   |   |
| `class.timeZone` | string or null | yes |   | The class's IANA time zone: show its times in this zone. |
| `class.location` | object or null | yes |   | The location it is at; null when the business has one |
| `class.location.id` | string | yes |   |   |
| `class.location.name` | string or null | yes |   |   |
| `class.staffMember` | string or null | yes |   |   |
| `class.staffMemberId` | string or null | yes |   | The staff member's record; null when it has no staff member |
| `class.room` | string or null | yes |   |   |
| `class.places` | number or null | yes |   |   |
| `class.booked` | number | yes |   | Places taken |
| `class.held` | number | yes |   |   |
| `class.available` | number or null | yes |   |   |
| `class.state` | string or null | yes |   |   |
| `class.ages` | string or null | yes |   | Who it is for: "Ages 6 to 12"; null for everyone |
| `class.staffOnly` | boolean | yes |   | Its class type is booked by staff only |
| `class.needsFirst` | boolean | yes |   | Its class type needs a level or a skill first |
| `class.askFirst` | boolean | yes |   | Its class type's places are asked for, and staff say yes or no |
| `class.weekly` | boolean | yes |   | Made by a weekly class: it can be moved for every week |
| `class.standsInFor` | string or null | yes |   | Who usually takes it, when its staff member is standing in |
| `class.membersReason` | string or null | yes |   | What customers read of why it was cancelled |
| `class.notes` | string or null | yes |   | The note customers read |
| `class.wetPlace` | string or null | yes |   | Where it moves in wet weather |
| `class.labels` | array of string | yes |   | This class's own labels, by id |
| `class.online` | object | yes |   | Whether it is joined online |
| `class.online.own` | `"in_person"`, `"also"`, `"only"` or null | yes |   | Null: as its class type |
| `class.online.mode` | `"in_person"`, `"also"`, `"only"` | yes |   | What it comes to |
| `class.online.link` | string or null | yes |   | This class's own link; null: its class type's |
| `class.day` | object | yes |   |   |
| `class.day.turnUp` | boolean | yes |   | Nobody books it: people just turn up, and staff tick them in |
| `class.day.limit` | number or null | yes |   | The most it takes now: fewer than its places while its staff members take fewer |
| `class.day.over` | number | yes |   | How many more have a place than it takes now. Nobody loses theirs |
| `class.day.unstaffed` | boolean | yes |   | Places are counted for each staff member and nobody gives it yet: it takes nobody |
| `class.day.forStaff` | number | yes |   | Places only staff can give out now |
| `class.day.also` | array of object | yes |   | Who else gives it, beside its staff member |
| `class.day.also[].id` | string | yes |   | The record that puts them on this class |
| `class.day.also[].staffMemberId` | string or null | yes |   |   |
| `class.day.also[].name` | string or null | yes |   |   |
| `class.day.also[].everyWeek` | boolean | yes |   |   |
| `class.day.short` | object or null | yes |   | While it has fewer people than it needs; null once it has enough, or is kept on |
| `class.day.short.at` | string | yes |   | When it is looked at |
| `class.day.short.needs` | number | yes |   |   |
| `class.day.short.has` | number | yes |   |   |
| `class.day.short.byItself` | boolean | yes |   | True: it is called off then. False: staff are asked |
| `needs` | string or null | yes |   | What its class type needs first: "Needs Reformer Intro"; null for nothing |
| `bookings` | array of object | yes |   |   |
| `bookings[].id` | string | yes |   |   |
| `bookings[].person` | object or null | yes |   |   |
| `bookings[].person.id` | string | yes |   |   |
| `bookings[].person.name` | string or null | yes |   |   |
| `bookings[].state` | string or null | yes |   |   |
| `bookings[].markedAt` | string or null | yes |   |   |
| `bookings[].markedBy` | string or null | yes |   | The name of who marked it |
| `bookings[].promotedAt` | string or null | yes |   | When they were moved in from the waitlist |
| `bookings[].passedOver` | `"on_hold"`, `"other"` or null | yes |   | While waiting: a free place could not be theirs. on_hold as onHold says it; any other reason is the front desk's to read (see classList) |
| `bookings[].waitlist` | object or null | yes |   | Asked about a place, or told of one; null when neither |
| `bookings[].waitlist.askedAt` | string or null | yes |   | When they were last asked if they want a place |
| `bookings[].waitlist.answerBy` | string or null | yes |   | Until when they may say yes, or could |
| `bookings[].waitlist.answer` | `"yes"`, `"no"`, `"no_answer"` or null | yes |   | What they said; null while they are being asked |
| `bookings[].waitlist.answeredAt` | string or null | yes |   |   |
| `bookings[].waitlist.toldAt` | string or null | yes |   | When they were last told that a place was free to whoever took it first |
| `bookings[].healthNote` | boolean or null | yes |   | A yes on their current health form: a mark only (staff who may read health answers open it from the Person page). Null when not shown. |
| `bookings[].healthLine` | string or null | yes |   | What the staff who read health answers wrote for a staff member (stage 177), such as "No jumping until 1 May". Null when there is none or it is not shown. |
| `bookings[].care` | object or null | yes |   | Photos, signing, whether there is somebody to call, and who brings a guest: marks only. Null when not shown |
| `bookings[].care.photos` | object or null | yes |   | Whether photos of them may be used; null: not answered, or not asked here |
| `bookings[].care.photos.app` | boolean or null | yes |   |   |
| `bookings[].care.photos.ads` | boolean or null | yes |   |   |
| `bookings[].care.sign` | `"due"`, `"witness"` or null | yes |   | What a signature still waits for |
| `bookings[].care.care` | boolean | yes |   | There is somebody to call, or a child's care details (careOf) |
| `bookings[].care.guestOf` | string or null | yes |   | Who brings them, for a customer's guest |
| `bookings[].care.checkId` | boolean | yes |   | No photo is held of a guest, or of who said no to one |
| `bookings[].online` | boolean | yes |   | They join online, and take no place in the room |
| `bookings[].onHold` | boolean or null | yes |   | They are on hold: a mark only, never why. Null when not shown. |
| `bookings[].adult` | object or null | yes |   | The adult coming with them, by first name; null when nobody is needed |
| `bookings[].adult.personId` | string or null | yes |   |   |
| `bookings[].adult.name` | string | yes |   |   |
| `bookings[].gear` | array of object | yes |   |   |
| `bookings[].gear[].item` | string | yes |   |   |
| `bookings[].gear[].name` | string | yes |   |   |
| `bookings[].gear[].must` | boolean | yes |   |   |
| `bookings[].gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` or null | yes |   | Null: they have not said |
| `bookings[].missing` | boolean | yes |   | They do not have what the class needs now: it ran out, or staff booked them |
| `bookings[].marks` | object | yes |   | What staff want to know as somebody walks in |
| `bookings[].marks.firstTime` | boolean | yes |   | They have not been before |
| `bookings[].marks.birthday` | boolean | yes |   | It is their birthday; never said of a child |
| `bookings[].marks.owes` | boolean | yes |   | They owe the business money |
| `bookings[].marks.visits` | number or null | yes |   | The milestone this visit is: their 100th; null: none |
| `bookings[].group` | string or null | yes |   | The group or lane staff put them in, for this class only |
| `bookings[].goneAt` | string or null | yes |   | Of one whose place was given away because they had not come: when it went |
| `gearLine` | string or null | yes |   | What the class needs handed over: 3 to borrow, 1 to buy. Null: nothing |
| `reader` | string or null | yes |   | The account reading it: ticks a device keeps until there is a signal are theirs |
| `walkIns` | boolean | yes |   | Whether somebody not booked may be added as they walk in |

### offerPlace

Offer a free place in a class to one person on its waitlist, before those ahead of them: they are asked in the app and by email, and it is kept for them until answerBy. Works at any hour, whichever way the business gives its places. Refused when no place is free (full), when they are being asked already, once the waitlist has stopped, and with the reason when they could not be booked.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `bookingId` | string | yes | min length 1, max length 64 | Their waiting booking (see roster) |

#### Output

No fields.

### moveUpWaitlist

Put one person first on a class's waitlist: the next place that comes free is theirs, or theirs to say yes to. Everyone else keeps their order behind them. Refused when they are no longer waiting.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `bookingId` | string | yes | min length 1, max length 64 | Their waiting booking (see roster) |

#### Output

No fields.

### careOf

Whom to call in an emergency for one person on a class's list, and for a child what they are allergic to, their medicine and who can collect them. For the staff on that class: a staff member's own login opens it on the class's day only. The host records who read whose. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:staffmember` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |
| `personId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `contact` | object or null | yes |   | Whom to call |
| `contact.name` | string | yes |   |   |
| `contact.relation` | string or null | yes |   |   |
| `contact.phone` | string | yes |   |   |
| `details` | object or null | yes |   | A child's care details, in their parent's words |
| `details.allergies` | string or null | yes |   |   |
| `details.medicine` | string or null | yes |   |   |
| `details.collect` | string or null | yes |   |   |

### markAttended

Tick a booking on a class's list: they came. From an hour before the class, and any time after it (a late correction: a no-show ticked becomes attended). Of two staff members ticking one name at once, one tick is made and the other is told who was first. A booking that is cancelled, waiting or moved cannot be ticked. The use it spent stays spent.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:staffmember` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `bookingId` | string | yes | min length 1, max length 64 |   |
| `at` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` | When they were ticked, on a phone that had no signal then; left out: now |

#### Output

No fields.

### undoAttended

Untick a booking ticked by mistake: it is booked again (and, once the class is 30 minutes over with others ticked, the host makes it a no-show). Who ticked it and when are cleared.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:staffmember` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `bookingId` | string | yes | min length 1, max length 64 |   |
| `markedAt` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` | Undo only the tick made at this moment; one made since is left as it is |

#### Output

No fields.

### markNoShow

Mark a booked booking as not come (a no-show), once the class has started. The class stays used (no money, nothing else follows). The host does this itself for everyone still booked 30 minutes after the class ends, if anyone on the list was marked.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:staffmember` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `bookingId` | string | yes | min length 1, max length 64 |   |

#### Output

No fields.

### markAll

Tick everyone still booked on a class's list at once (from an hour before the class). Each name is ticked from where it is or not at all, so a name another staff member ticked meanwhile is counted as already ticked, not twice.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:staffmember` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |

#### Output

No fields.

### smallClasses

Classes with fewer people booked than they need, that staff are asked about now: the time to decide has come and the class has not started. Say keepClass to run it, or cancelClass to call it off and tell whoever is booked. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:cancelClasses` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classes` | array of object | yes |   |   |
| `classes[].id` | string | yes |   |   |
| `classes[].title` | string or null | yes |   |   |
| `classes[].startsAt` | string or null | yes |   |   |
| `classes[].timeZone` | string or null | yes |   |   |
| `classes[].has` | number | yes |   |   |
| `classes[].needs` | number | yes |   |   |

### keepClass

Run a class however few are booked: it is not called off for having too few people, and nobody is asked about it again. `keep` false puts it back under the business's rule.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:cancelClasses` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |
| `keep` | boolean |   | default `true` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"kept"`, `"as_usual"` | yes |   |   |
| `classId` | string | yes |   |   |

### classCoachAdd

Put another staff member on a class beside the one who takes it, for this class or (with everyWeek) for every later class of the same weekly class too. Where the business counts places for each staff member, the class takes more people. Refused when they are on something else then; with everyWeek, `skipped` says how many later classes that was.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:timetable` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |
| `staffMemberId` | string | yes | min length 1, max length 64 |   |
| `everyWeek` | boolean |   | default `false` |   |

#### Output

No fields.

### classCoachRemove

Take a staff member off a class they give beside the one who takes it (also's id on the class), or with everyWeek off every later class of the same weekly class too. Nobody booked loses their place: the class says how many it is over by.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:timetable` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `id` | string | yes | min length 1, max length 64 |   |
| `everyWeek` | boolean |   | default `false` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"removed"`, `"already"` | yes |   |   |
| `classes` | number | yes |   | How many classes they are off by this |

### letBackIn

Let in somebody whose place was given away because they had not come by the business's time: they get a place again if there is one, spending the class as any booking does, and are ticked. Refused when the class is full now, or when what they paid for it is already being refunded: add them as a walk-in and take the payment again. It asks everything a booking asks: somebody on hold or suspended, or with something to sign first, is not let in.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk`, `bookings:staffmember` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `bookingId` | string | yes | min length 1, max length 64 |   |

#### Output

No fields.

### setGroup

Put people on a class's list into a group or a lane, for this class only (null: out of any group). Bookings of another class are refused.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:staffmember` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |
| `bookingIds` | array of string | yes | at least 1, at most 100 |   |
| `group` | string or null | yes |   | Such as "Lane 2" |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes |   |   |
| `group` | string or null | yes |   |   |
| `changed` | number | yes |   |   |

### stoppedComing

Who has a plan and has not been in for as many days as the business set (Class settings, On the day), longest away first. Each is said until staff mark it dealt with, or they come in. Someone on hold, or already leaving, is left out. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:desk` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `days` | number or null | yes |   | The business's number of days; null: it is off |
| `people` | array of object | yes |   |   |
| `people[].personId` | string | yes |   |   |
| `people[].name` | string | yes |   |   |
| `people[].days` | number | yes |   | Whole days since they were last in |
| `people[].since` | string | yes |   | When they last came, or when their plan began |
| `people[].never` | boolean | yes |   | They have not been in since their plan began |
| `people[].plan` | string | yes |   |   |

### stoppedDone

Mark somebody who stopped coming as dealt with: Today says nothing more of them until they have been in and stopped again. `since` is the one stoppedComing gave.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 |   |
| `since` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z\|([+-](?:[01]\d\|2[0-3]):[0-5]\d)))$` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"done"` | yes |   |   |
| `personId` | string | yes |   |   |

### nextClasses

The next class each of these people is booked into: when it is, who takes it and where, and whether it is their free first class. Someone with nothing booked is left out, and a class that was cancelled or has ended is not said. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:desk` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personIds` | array of string | yes | at least 1, at most 100 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `items` | array of object | yes |   |   |
| `items[].personId` | string | yes |   |   |
| `items[].classId` | string | yes |   |   |
| `items[].title` | string or null | yes |   | The class's name |
| `items[].startsAt` | string | yes |   | When it starts (ISO 8601, UTC) |
| `items[].endsAt` | string or null | yes |   |   |
| `items[].timeZone` | string or null | yes |   | The class's IANA time zone: show its times in this zone. |
| `items[].coach` | string or null | yes |   | Who takes it |
| `items[].room` | string or null | yes |   |   |
| `items[].location` | object or null | yes |   | The location it is at; null when the business has one |
| `items[].location.id` | string | yes |   |   |
| `items[].location.name` | string or null | yes |   |   |
| `items[].free` | boolean | yes |   | It is their free first class |

### move

Staff move a customer's booking to another class, with the use it spent, in one batch: the old booking is moved (its place given back, to the waitlist first before its cut-off), a new booking is made on the other class, and the use is spent again on it from the same membership or pass. Refused whole, with nothing changed, when the other class is full (places held for its waitlist included: raise its places first), was cancelled or is over, they are already booked on it, or the use cannot be spent in that class's week or period. Only a booked booking, before its class starts. A booking paid at the desk moves paid at the desk. When it passes a booking window or a limit on how much one person books, the answer is confirm with each rule in words and nothing moves: a person on the staff asks again with those codes in anyway.rules. Audited.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `bookingId` | string | yes | min length 1, max length 64 |   |
| `toClassId` | string | yes | min length 1, max length 64 |   |
| `note` | string |   | max length 2000 |   |
| `anyway` | object |   |   | Go ahead although a rule says no (their age, no date of birth, no adult with a child, without what it needs first, on hold, outside what they can book, not who it is for, before booking opens or after it closes, or past a limit on how much one person books or how many one booking has: on hold and outside what they can book need a reason). Only a person on the staff, after being shown the rule; kept with the reason. |
| `anyway.rules` | array of `"ages"`, `"birth_date_needed"`, `"adult_needed"`, `"adult_full"`, `"adult_place"`, `"tick_needed"`, `"needs"`, `"person_on_hold"`, `"person_limited"`, `"who_can"`, `"not_open"`, `"closed"`, `"overlap"`, `"in_row"`, `"most_in_day"`, `"most_at_once"`, `"people_limit"` | yes | at least 1, at most 17 | The rules you were shown: each refusal's code. Any other rule still refuses |
| `anyway.reason` | string |   | max length 300 | Why, in your words |

#### Output

No fields.

### cancelClass

Cancel a scheduled class that has not ended, with a reason for staff and one for customers, who still find it on the timetable, crossed out: in the same batch every booking of it holding a place or a use (booked, waiting, held while paying, ticked as come, marked not come, cancelled late) is cancelled by the business, each place given back and each use returned once. A person's act: the assistant, MCP clients and automations may ask, and it waits for a person to approve it. When it cannot be done (no such class, not scheduled, already ended, or it changed twice while being done) it fails with the reason, so an approved request shows it did not apply. (Emails to the customers, and refunds of paid drop-ins, come in a later release.)

|  |  |
| --- | --- |
| Risk | `destructive` |
| Audiences | `staff` |
| Permission | `bookings:cancelClasses` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |
| `reason` | string | yes | min length 3, max length 2000 | Why, as staff read it: never shown |
| `membersReason` | string |   | max length 200 | Why, as customers read it, on the timetable and in the email: Mia is away today. Left out, they read only that it is cancelled. |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"cancelled"` | yes |   |   |
| `classId` | string | yes |   |   |
| `bookingsCancelled` | number | yes |   | Bookings cancelled with the class |

### family

Who the signed-in customer may book for: themselves, and the children (dependants) the business has linked to them, each with their name and id. Pass a child's id as book's forPersonId and mine's personId. Only the business's staff link a parent to a child. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of object | yes |   |   |
| `people[].personId` | string | yes |   |   |
| `people[].name` | string | yes |   |   |
| `people[].self` | boolean | yes |   |   |

### bookAppointment

Staff book a one-to-one session (an appointment) for a client: a service, a start time, a staff member (or none: the first qualified staff member free then), and the client (personId; look them up with findPeople). It ends after the service's length, or the length lengthId names. The host refuses it when the staff member is on anything else then (a class, a duty or another session, the service's buffer included), when no room the service needs is free, when the staff member has no staff account, or when nothing the client holds pays for the service; staff may book any time, outside the booking windows and the staff member's open hours, and are told what it was made with (warnings: the staff member away, not qualified, outside open hours, the client busy). It spends one session of a pass or membership covering the service, unless paidAtDesk. The room is the first of the service's rooms free then unless roomId names one. Audited.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk`, `bookings:appointments` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `serviceId` | string | yes | min length 1, max length 64 |   |
| `lengthId` | string |   | min length 1, max length 64 | One of the service's other lengths (oneToOneSetup); left out, its own |
| `startsAt` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` | When it starts (ISO 8601) |
| `personId` | string | yes | min length 1, max length 64 | The client |
| `staffMemberId` | string |   | min length 1, max length 64 | Left out: any staff member free then |
| `roomId` | string |   | min length 1, max length 64 |   |
| `location` | string |   | min length 1, max length 64 | Where it is; left out, its room's location, else the main one |
| `holderId` | string |   | min length 1, max length 64 | A pass or membership to spend |
| `paidAtDesk` | boolean |   | default `false` | Paid at the desk: it spends no session |
| `note` | string |   | max length 2000 | A staff note, never shown to the client |
| `secondPersonId` | string |   | min length 1, max length 64 | Who comes with them, where the service is for two |
| `secondName` | string |   | min length 1, max length 80 | Or their name alone |
| `anyway` | object |   |   | Go ahead although a rule says no (their age, no date of birth, no adult with a child, without what it needs first, on hold, outside what they can book, not who it is for, before booking opens or after it closes, or past a limit on how much one person books or how many one booking has: on hold and outside what they can book need a reason). Only a person on the staff, after being shown the rule; kept with the reason. |
| `anyway.rules` | array of `"ages"`, `"birth_date_needed"`, `"adult_needed"`, `"adult_full"`, `"adult_place"`, `"tick_needed"`, `"needs"`, `"person_on_hold"`, `"person_limited"`, `"who_can"`, `"not_open"`, `"closed"`, `"overlap"`, `"in_row"`, `"most_in_day"`, `"most_at_once"`, `"people_limit"` | yes | at least 1, at most 17 | The rules you were shown: each refusal's code. Any other rule still refuses |
| `anyway.reason` | string |   | max length 300 | Why, in your words |

#### Output

No fields.

### moveAppointment

Staff move a booked appointment to another start time, or another staff member, or both, in one batch: a new appointment is made at the new time and the old one is moved, the session it spent moving with it (a session paid at the desk stays paid). It stays as long, and uses as many sessions, as when it was booked, though the service has changed since. The host refuses it whole, nothing changed, when the staff member is on anything else then, no room is free, or it has started. Same warnings as booking. Only a booked appointment, before it starts.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk`, `bookings:appointments` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `appointmentId` | string | yes | min length 1, max length 64 |   |
| `startsAt` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` | The new start (ISO 8601) |
| `staffMemberId` | string |   | min length 1, max length 64 | Left out: the same staff member |
| `note` | string |   | max length 2000 |   |
| `anyway` | object |   |   | Go ahead although a rule says no (their age, no date of birth, no adult with a child, without what it needs first, on hold, outside what they can book, not who it is for, before booking opens or after it closes, or past a limit on how much one person books or how many one booking has: on hold and outside what they can book need a reason). Only a person on the staff, after being shown the rule; kept with the reason. |
| `anyway.rules` | array of `"ages"`, `"birth_date_needed"`, `"adult_needed"`, `"adult_full"`, `"adult_place"`, `"tick_needed"`, `"needs"`, `"person_on_hold"`, `"person_limited"`, `"who_can"`, `"not_open"`, `"closed"`, `"overlap"`, `"in_row"`, `"most_in_day"`, `"most_at_once"`, `"people_limit"` | yes | at least 1, at most 17 | The rules you were shown: each refusal's code. Any other rule still refuses |
| `anyway.reason` | string |   | max length 300 | Why, in your words |

#### Output

No fields.

### cancelAppointment

Staff cancel a booked appointment, in time or late by the host's clock: before the service's late-cancel point (24 hours before unless the service sets its own) it is cancelled and its session given back; from then until it starts it is cancelled late and costs what the service says: the session, or an amount in place of it. With keepUse it is cancelled late whatever the time. After it starts it cannot be cancelled. To give a session back after the late point a person excuses it (excuseAppointment); the business cancelling its own appointment is cancelAppointmentByUs. Without confirm it only says which it would be, and what it costs.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk`, `bookings:appointments` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `appointmentId` | string | yes | min length 1, max length 64 |   |
| `confirm` | boolean |   | default `false` |   |
| `keepUse` | boolean |   | default `false` |   |
| `note` | string |   | max length 2000 |   |

#### Output

No fields.

### cancelAppointmentByUs

The business cancels an appointment that is booked, held while paying or not paid yet (the staff member is ill, the room is closed): it is cancelled by the business and the session it spent is given back, whatever the time, with the reason kept. Where the service says so, one cancelled once it was too late for the client to cancel it for free gives them a free one too (free says otherwise). A person's act: the assistant, MCP clients and automations may ask, and it waits for a person to approve it. Fails with the reason when it cannot be done, so an approved request shows it did not apply. The client is emailed when the business's One to one emails are on.

|  |  |
| --- | --- |
| Risk | `destructive` |
| Audiences | `staff` |
| Permission | `bookings:appointments` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `appointmentId` | string | yes | min length 1, max length 64 |   |
| `reason` | string | yes | min length 3, max length 2000 |   |
| `free` | boolean |   |   | Give them a free one as well, or not; left out, as the service says |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"cancelled_by_us"` | yes |   |   |
| `appointmentId` | string | yes |   |   |
| `freeSessionId` | string or null | yes |   | The free one they were given; null for none |

### freeSessionTakeOff

A person on the staff takes back a free session a client has not used. A person's own act: the assistant, MCP clients and automations cannot call it.

|  |  |
| --- | --- |
| Risk | `destructive` |
| Audiences | `staff` |
| Permission | `bookings:appointments` |
| Who may call it | a person only (`humanOnly`) |
| Button on | `bookings.freesession` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `freeSessionId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"taken_off"` | yes |   |   |
| `freeSessionId` | string | yes |   |   |

### markAppointment

Mark an appointment once it has started: attended (they came) or no_show (they did not; the session is used, with no fee). Either may be corrected into the other for 7 days after it ends. The host marks one nobody marked as attended 30 minutes after it ends. Who marked it and when are kept. To give a no-show's session back a person excuses it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk`, `bookings:appointments` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `appointmentId` | string | yes | min length 1, max length 64 |   |
| `mark` | `"attended"`, `"no_show"` | yes |   |   |

#### Output

No fields.

### excuseAppointment

A person on the staff gives the session back for a late cancel or a no-show (a client who was ill): it becomes excused and the pass or membership gets its session back, and an amount a late cancel cost is taken back. A person's own act: the assistant, MCP clients, automations and other code cannot call it. The reason is kept on the appointment and in the audit log.

|  |  |
| --- | --- |
| Risk | `destructive` |
| Audiences | `staff` |
| Permission | `bookings:desk`, `bookings:appointments` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `appointmentId` | string | yes | min length 1, max length 64 |   |
| `reason` | string | yes | min length 3, max length 2000 |   |

#### Output

No fields.

### reassignAppointment

Give an appointment still to come to another staff member (decision 7: the staff member is off or away), keeping its time, room and how it was paid. The host refuses it when that staff member is on anything else then (buffers included) or has no staff account, and says what it was made with (warnings: not qualified for the service, away, outside their open hours). (The client's email comes in a later release.)

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:appointments` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `appointmentId` | string | yes | min length 1, max length 64 |   |
| `staffMemberId` | string | yes | min length 1, max length 64 |   |

#### Output

No fields.

### staffMemberDay

Each staff member's day, for the desk: for each staff member (or one, with staffMemberId), their classes, appointments (service, client, room, state) and other shifts (duties) on one local date of the organisation, in start order. Classes and appointments cancelled, moved or done are left out but for attended and no-show sessions. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:desk`, `bookings:appointments` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `date` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` | The local date, YYYY-MM-DD |
| `staffMemberId` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `date` | string | yes |   |   |
| `timeZone` | string | yes |   |   |
| `staffMembers` | array of object | yes |   |   |
| `staffMembers[].staffMemberId` | string | yes |   |   |
| `staffMembers[].name` | string or null | yes |   |   |
| `staffMembers[].items` | array of object | yes |   |   |
| `staffMembers[].items[].kind` | `"class"`, `"appointment"`, `"shift"` | yes |   |   |
| `staffMembers[].items[].object` | string | yes |   |   |
| `staffMembers[].items[].id` | string | yes |   |   |
| `staffMembers[].items[].title` | string or null | yes |   |   |
| `staffMembers[].items[].startsAt` | string or null | yes |   |   |
| `staffMembers[].items[].endsAt` | string or null | yes |   |   |
| `staffMembers[].items[].room` | string or null | yes |   |   |
| `staffMembers[].items[].state` | string or null | yes |   |   |
| `staffMembers[].items[].service` | string or null | yes |   | An appointment's service |
| `staffMembers[].items[].client` | object or null | yes |   | An appointment's client |
| `staffMembers[].items[].client.id` | string | yes |   |   |
| `staffMembers[].items[].client.name` | string or null | yes |   |   |

### oneToOnes

The one to ones a customer can book themselves (personal training, an assessment, a massage): each with its words, photo, lengths and prices, whether it is by video and whether it can be paid for at the business. Only those a person has opened to customers, at the location asked about, with what they cost there. Who gives one, and when, is oneToOneTimes. Each says what somebody needs first (a level or a skill) and whether the person asking, or the child they book for (personId), has it. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer`, `public` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string |   | min length 1, max length 64 | The location it is at; left out, the customer's own, else the main one |
| `personId` | string |   | min length 1, max length 64 | A child of theirs (see family); left out, themselves |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `currency` | string or null | yes |   | The currency prices are in (ISO 4217); null until the business has set it |
| `services` | array of object | yes |   |   |
| `services[].id` | string | yes |   |   |
| `services[].title` | string | yes |   |   |
| `services[].description` | string or null | yes |   |   |
| `services[].photo` | map of any or null | yes |   | Its photo, as the host gives it |
| `services[].photo.media` | string | yes |   |   |
| `services[].video` | boolean | yes |   | Held over a video call |
| `services[].membersOnly` | boolean | yes |   | Only a pass or membership that covers it pays |
| `services[].payThere` | boolean | yes |   | Can be booked now and paid for at the business |
| `services[].lengths` | array of object | yes |   | Shortest first |
| `services[].lengths[].id` | string or null | yes |   | Pass it as lengthId; null is the first length |
| `services[].lengths[].minutes` | number | yes |   |   |
| `services[].lengths[].price` | number or null | yes |   | Paid on its own, in the major unit of `currency`: this person's price; null: not sold alone |
| `services[].lengths[].usual` | number or null | yes |   | What everybody else pays, when this person's price is another; else null |
| `services[].lengths[].uses` | number | yes |   | How many sessions of a pass or membership it uses |
| `services[].lengths[].each` | number or null | yes |   | What each of two people pays, where two can come: one price for everybody, on a plan or not |
| `services[].forTwo` | `"no"`, `"may"`, `"only"` | yes |   | may: they can bring a second person. only: it is for two people, both named |
| `services[].split` | boolean | yes |   | For two: each can pay their own half, the second when they come |
| `services[].needs` | object or null | yes |   | What somebody needs before they can book it; null when nothing |
| `services[].needs.words` | string | yes |   | What it needs: "Needs Reformer Intro" |
| `services[].needs.met` | boolean or null | yes |   | Whether the person asking, or the child they book for, has it; null when not known: nobody is signed in, or it depends on an age and no date of birth is held |
| `services[].needs.message` | string or null | yes |   | When they do not have it: why, and what to do |
| `services[].needs.from` | array of object | yes |   | Where they get it. Empty: they ask the business |
| `services[].needs.from[].object` | string | yes |   | bookings.classtype, bookings.service |
| `services[].needs.from[].id` | string | yes |   |   |
| `services[].needs.from[].title` | string | yes |   |   |

### oneToOneTimes

When a one to one can be booked: its free start times for the next 28 days (or from a time), by day in the business's time zone, each with who is free, and who gives it with what they cost on top. The host works them out from open hours, time off, everything else each person is on, rooms and closures, for the length chosen; nothing outside the booking window and nothing over the customer's own. Days without a time are left out, so the first day after one asked for is the next that has one. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer`, `public` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `serviceId` | string | yes | min length 1, max length 64 |   |
| `lengthId` | string |   | min length 1, max length 64 | Which of its other lengths (lengths[].id); left out, its first length |
| `staffMemberId` | string |   | min length 1, max length 64 | Only this person's; left out, anyone's |
| `from` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` | From this time (ISO 8601). Default: now |
| `personId` | string |   | min length 1, max length 64 | A child of theirs (see family); left out, themselves |
| `appointmentId` | string |   | min length 1, max length 64 | One of theirs being moved: times as long as it was booked for, at its own location (lengthId and location are not read) |
| `location` | string |   | min length 1, max length 64 | The location it is at; left out, the customer's own, else the main one |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `timeZone` | string | yes |   |   |
| `staffMembers` | array of object | yes |   | Who has a time, by name |
| `staffMembers[].id` | string | yes |   |   |
| `staffMembers[].name` | string or null | yes |   |   |
| `staffMembers[].photo` | string or null | yes |   |   |
| `staffMembers[].extra` | number | yes |   | On top of the price with them, in the major unit; 0 for none |
| `staffMembers[].direct` | boolean | yes |   | Clients pay them directly: no pass, and nothing paid to the business |
| `staffMembers[].yours` | boolean | yes |   | The one staff set as this person's own |
| `days` | array of object | yes |   |   |
| `days[].date` | string | yes |   |   |
| `days[].times` | array of object | yes |   |   |
| `days[].times[].startsAt` | string | yes |   |   |
| `days[].times[].endsAt` | string | yes |   |   |
| `days[].times[].staffMemberIds` | array of string | yes |   | Who is free then |

### oneToOneCheck

What a customer is shown before they book a one to one: what they hold that pays for it (each pass or membership with how many sessions are left now and after), whether it can be paid for at the business and how much, how many sessions it uses, and until when it can be cancelled or moved for free. The first way to pay is the one the host would use. Nothing is held: another person may still take the time. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `serviceId` | string | yes | min length 1, max length 64 |   |
| `lengthId` | string |   | min length 1, max length 64 | Which of its other lengths (lengths[].id); left out, its first length |
| `startsAt` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` |   |
| `staffMemberId` | string |   | min length 1, max length 64 | Left out: anyone free then |
| `personId` | string |   | min length 1, max length 64 | A child of theirs (see family); left out, themselves |
| `location` | string |   | min length 1, max length 64 | The location it is at; left out, the customer's own, else the main one |
| `two` | boolean |   | default `false` | A second person comes too |
| `split` | boolean |   | default `false` | With two: each pays their own half |

#### Output

No fields.

### bookOneToOne

Book a one to one for the signed-in customer, or a child the business linked to them (personId): what it is, how long, when, and who with (left out: someone free then). It is paid for by a pass or membership they hold that covers it (holderId, or the one whose session would end first), or, with payThere, at the business when they come, where the business allows that, or, with payNow, by card in the phone app. The host refuses a time that is taken, off shift, away or outside the booking window, and says what is left that day. Of two people booking the same time at once one gets it. No money moves here.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `serviceId` | string | yes | min length 1, max length 64 |   |
| `lengthId` | string |   | min length 1, max length 64 | Which of its other lengths (lengths[].id); left out, its first length |
| `startsAt` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` |   |
| `staffMemberId` | string |   | min length 1, max length 64 | Left out: anyone free then |
| `personId` | string |   | min length 1, max length 64 | A child of theirs (see family); left out, themselves |
| `location` | string |   | min length 1, max length 64 | The location it is at; left out, the customer's own, else the main one |
| `holderId` | string |   | min length 1, max length 64 | A pass or membership of theirs (oneToOneCheck's holders) |
| `payThere` | boolean |   | default `false` | Pay at the business when they come |
| `payNow` | boolean |   | default `false` | Pay by card in the phone app: the place is held for a few minutes (the business's number) and booked once the payment has gone through. Answers pending, with the order to pay. |
| `amount` | number |   | ≥ 0 | Paid on its own: what they were told it costs; refused when it has changed |
| `second` | object |   |   | Who else comes, where it is for two |
| `second.personId` | string |   | min length 1, max length 64 | One of their family (see family) |
| `second.name` | string |   | min length 1, max length 80 | Anybody else, by name |
| `second.split` | boolean |   | default `false` | Each pays their own half, where the service allows it |
| `gear` | array of object |   | at most 20 | How they have each thing it needs (see whatToBring). Nobody books themselves without saying so for each must-have; `own` is always enough. |
| `gear[].item` | string | yes | min length 1, max length 64 | The thing's id (see whatToBring) |
| `gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   | own (they have some), borrow, buy, or none (go without, only for nice to have) |

#### Output

No fields.

### myOneToOnes

The signed-in customer's own one to ones, soonest first (or, with upcoming false, the latest first): what, when, who with, the room, what it used or what is still to pay, until when it can be cancelled or moved for free, and where to meet when it is by video. With personId, a child's the business linked to them; with everyone, theirs and their children's together. Nobody else's exist here. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | A child of theirs (see family); left out, themselves |
| `everyone` | boolean |   | default `false` | Theirs and their children's, in one list |
| `appointmentId` | string |   | min length 1, max length 64 | Only this one |
| `upcoming` | boolean |   | default `true` | Only those booked, or held while they are paid for, and not over yet |
| `limit` | integer |   | ≥ 1, ≤ 50, default `30` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `currency` | string or null | yes |   | The currency prices are in (ISO 4217); null until the business has set it |
| `oneToOnes` | array of object | yes |   |   |
| `oneToOnes[].id` | string | yes |   |   |
| `oneToOnes[].personId` | string or null | yes |   |   |
| `oneToOnes[].state` | `"booked"`, `"pending"`, `"unpaid"`, `"cancelled"`, `"late_cancelled"`, `"excused"`, `"attended"`, `"no_show"`, `"cancelled_by_us"`, `"moved"`, `"expired"` or null | yes |   |   |
| `oneToOnes[].serviceId` | string or null | yes |   |   |
| `oneToOnes[].lengthId` | string or null | yes |   |   |
| `oneToOnes[].title` | string or null | yes |   |   |
| `oneToOnes[].minutes` | number | yes |   |   |
| `oneToOnes[].startsAt` | string | yes |   |   |
| `oneToOnes[].endsAt` | string | yes |   |   |
| `oneToOnes[].timeZone` | string or null | yes |   |   |
| `oneToOnes[].staffMember` | object or null | yes |   |   |
| `oneToOnes[].staffMember.id` | string | yes |   |   |
| `oneToOnes[].staffMember.name` | string or null | yes |   |   |
| `oneToOnes[].staffMember.photo` | string or null | yes |   |   |
| `oneToOnes[].room` | string or null | yes |   |   |
| `oneToOnes[].location` | object or null | yes |   | The location it is at; null when the business has one |
| `oneToOnes[].location.id` | string | yes |   |   |
| `oneToOnes[].location.name` | string or null | yes |   |   |
| `oneToOnes[].uses` | number or null | yes |   | Sessions of a pass or membership it used; null: none |
| `oneToOnes[].owes` | number or null | yes |   | Still to pay when they come: at the business, or, `direct`, to who gives it |
| `oneToOnes[].direct` | boolean | yes |   | Paid straight to who gives it, not to the business |
| `oneToOnes[].second` | object or null | yes |   | Who comes with them, where it is for two |
| `oneToOnes[].second.name` | string or null | yes |   |   |
| `oneToOnes[].second.owes` | number or null | yes |   | Their half, still to pay when they come; null for nothing |
| `oneToOnes[].weekly` | string or null | yes |   | The weekly time that booked it (see myWeeklyTimes) |
| `oneToOnes[].cover` | object or null | yes |   | stand_in: someone else takes it now. asked: nobody can. Either way they may cancel it for nothing until it starts |
| `oneToOnes[].cover.kind` | `"stand_in"`, `"asked"` | yes |   |   |
| `oneToOnes[].cover.away` | string or null | yes |   | Who is away |
| `oneToOnes[].paid` | number or null | yes |   | Paid by card in the app: goes back to the card when cancelled in time |
| `oneToOnes[].orderId` | string or null | yes |   | While it is held to be paid for (pending): its order; null otherwise |
| `oneToOnes[].freeUntil` | string or null | yes |   | While booked: until when cancelling it is free; null once it is not |
| `oneToOnes[].moveUntil` | string or null | yes |   | While booked: until when it can be moved; else null |
| `oneToOnes[].video` | boolean | yes |   |   |
| `oneToOnes[].videoLink` | string or null | yes |   | Where to meet, for one by video that is booked: from 15 minutes before |
| `oneToOnes[].linkFrom` | string or null | yes |   | When that link shows; null when there is none to show |

### cancelOneToOne

Cancel one of the signed-in customer's own one to ones, or a child's of theirs. First without `confirm`: what a cancel costs now, by the host's rule and clock: nothing, the session, or an amount in place of it, and until when moving it is free. Then with `confirm: true`, `expect` and `charge` set to that answer: cancelled as said, or refused when it costs something else by now, so nobody pays what they were not told. Where someone else is to take it, or nobody can, it costs nothing until it starts. Once it has started it cannot be cancelled.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `appointmentId` | string | yes | min length 1, max length 64 |   |
| `confirm` | boolean |   | default `false` |   |
| `expect` | `"free"`, `"late"` |   |   | What the preview said (`late`) |
| `charge` | number or null |   |   | What the preview said it costs (`now.charge`) |

#### Output

No fields.

### moveOneToOne

Move one of the signed-in customer's own one to ones, or a child's of theirs, to another free time, as long as it was booked for though the business has changed its lengths since, with the same person or another who is free (staffMemberId). Free for as long as a cancel is, or as the business says, and refused after it. What paid, and how many sessions it uses, move with it, it stays at the same location, and when it stops being free to cancel stays counted from the first time it was booked for. All in one step: refused whole, the booking as it was, when the time is taken.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `appointmentId` | string | yes | min length 1, max length 64 |   |
| `startsAt` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` |   |
| `staffMemberId` | string |   | min length 1, max length 64 | Left out: the same person |

#### Output

No fields.

### coachOneToOnes

The signed-in staff member's own one to ones on one local date (default today): who, what, when and where, with those marked done or not come. Never another's. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:staffmember` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `date` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The local date, YYYY-MM-DD; left out, today |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `date` | string | yes |   |   |
| `timeZone` | string | yes |   |   |
| `profile` | boolean | yes |   | Whether their staff account is set up to give one to ones and classes |
| `sessions` | array of object | yes |   |   |
| `sessions[].second` | string or null | yes |   | Who comes with them, for two |
| `sessions[].weekly` | boolean | yes |   | Booked by a time kept every week |
| `sessions[].id` | string | yes |   |   |
| `sessions[].startsAt` | string | yes |   |   |
| `sessions[].endsAt` | string | yes |   |   |
| `sessions[].minutes` | number | yes |   |   |
| `sessions[].state` | `"booked"`, `"pending"`, `"unpaid"`, `"cancelled"`, `"late_cancelled"`, `"excused"`, `"attended"`, `"no_show"`, `"cancelled_by_us"`, `"moved"`, `"expired"` or null | yes |   |   |
| `sessions[].title` | string or null | yes |   |   |
| `sessions[].client` | object or null | yes |   |   |
| `sessions[].client.id` | string | yes |   |   |
| `sessions[].client.name` | string or null | yes |   |   |
| `sessions[].room` | string or null | yes |   |   |
| `sessions[].video` | boolean | yes |   |   |

### coachOneToOne

One of the signed-in staff member's own one to ones: who it is for, when and where, the staff note, what pays for it with how many sessions are left, and when they last came to one of theirs. Another's is not found. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:staffmember` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `appointmentId` | string | yes | min length 1, max length 64 |   |

#### Output

No fields.

### coachMark

The signed-in staff member marks one of their own one to ones on its day, once it has started: done (they came) or no_show (they did not; the session stays used). One may be changed into the other the same day. Another's is not found. After the day, the desk changes it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:staffmember` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `appointmentId` | string | yes | min length 1, max length 64 |   |
| `mark` | `"done"`, `"no_show"` | yes |   |   |

#### Output

No fields.

### coachTimes

When the signed-in staff member is free for another one to one like one of their own (the same client, service and length), by day for the next 28 days. Another's is not found. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:staffmember` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `appointmentId` | string | yes | min length 1, max length 64 |   |

#### Output

No fields.

### coachBookNext

The signed-in staff member books the same client's next one to one like one of their own: the same service, length and staff member, at a start time. It is paid for by what the client holds that covers it, else, where the business allows it, at the business when they come. Refused when the staff member is on anything else then or nothing pays. Another's client is not found.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:staffmember` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `appointmentId` | string | yes | min length 1, max length 64 | The one it follows: one of their own |
| `startsAt` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` | When (coachOneToOne gives nextWeek, the same time a week later) |

#### Output

No fields.

### coachHoldWeekly

The signed-in staff member keeps a client the same day and time every week, like one of their own one to ones: from a first time (default a week after it), until a date or with no end. Nobody else can book the time. Each week is booked as its booking opens, from the client's pass or membership; a week the staff member is away or the business is closed is left out, and the client is told. Refused when nothing the client holds pays, when the time is somebody else's, or where the business does not let staff members do it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:staffmember` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `appointmentId` | string | yes | min length 1, max length 64 | The one it is like: one of their own |
| `startsAt` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` | The first one; left out, the same time a week later |
| `until` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The last local date it may be on; left out, no end |
| `keepPaused` | boolean |   | default `false` | Keep the time for them while their membership is paused; off, it stops then |

#### Output

No fields.

### coachWeeklyTimes

The times the signed-in staff member keeps every week, and for whom, with the weeks to come that were left out and why. Never another's. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:staffmember` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `times` | array of object | yes |   |   |
| `times[].id` | string | yes |   |   |
| `times[].person` | object or null | yes |   |   |
| `times[].person.id` | string | yes |   |   |
| `times[].person.name` | string or null | yes |   |   |
| `times[].service` | string or null | yes |   |   |
| `times[].staffMember` | object | yes |   |   |
| `times[].staffMember.id` | string | yes |   |   |
| `times[].staffMember.name` | string or null | yes |   |   |
| `times[].weekday` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | 1 is Monday |
| `times[].minute` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Local start time, in minutes after midnight |
| `times[].minutes` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `times[].from` | string | yes |   |   |
| `times[].until` | string or null | yes |   |   |
| `times[].keepPaused` | boolean | yes |   |   |
| `times[].holding` | boolean | yes |   | Nobody else can book it now; false: nothing they hold pays |
| `times[].missed` | array of object | yes |   | Weeks to come that were left out, and why |
| `times[].missed[].date` | string | yes |   | The local date |
| `times[].missed[].reason` | `"away"`, `"closed"`, `"busy"`, `"nothing_pays"`, `"on_hold"`, `"other"` | yes |   |   |

### coachStopWeekly

Stops a time the signed-in staff member keeps every week. Nothing more is booked and others can book the time; what is already booked stays booked. The client is told.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:staffmember` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `weeklyId` | string | yes | min length 1, max length 64 |   |

#### Output

No fields.

### weeklyTimesFor

The times kept every week for one client (personId) or by one staff member (staffMemberId), with the weeks to come that were left out and why. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:desk`, `bookings:appointments` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 |   |
| `staffMemberId` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `times` | array of object | yes |   |   |
| `times[].id` | string | yes |   |   |
| `times[].person` | object or null | yes |   |   |
| `times[].person.id` | string | yes |   |   |
| `times[].person.name` | string or null | yes |   |   |
| `times[].service` | string or null | yes |   |   |
| `times[].staffMember` | object | yes |   |   |
| `times[].staffMember.id` | string | yes |   |   |
| `times[].staffMember.name` | string or null | yes |   |   |
| `times[].weekday` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | 1 is Monday |
| `times[].minute` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Local start time, in minutes after midnight |
| `times[].minutes` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `times[].from` | string | yes |   |   |
| `times[].until` | string or null | yes |   |   |
| `times[].keepPaused` | boolean | yes |   |   |
| `times[].holding` | boolean | yes |   | Nobody else can book it now; false: nothing they hold pays |
| `times[].missed` | array of object | yes |   | Weeks to come that were left out, and why |
| `times[].missed[].date` | string | yes |   | The local date |
| `times[].missed[].reason` | `"away"`, `"closed"`, `"busy"`, `"nothing_pays"`, `"on_hold"`, `"other"` | yes |   |   |

### weeklyTimeStop

Stops a time any staff member keeps every week for a client. Nothing more is booked and others can book the time; what is already booked stays booked. The client is told.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk`, `bookings:appointments` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `weeklyId` | string | yes | min length 1, max length 64 |   |

#### Output

No fields.

### myWeeklyTimes

The times a staff member keeps every week for the signed-in customer and their children, with the weeks to come that were left out and why. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `times` | array of object | yes |   |   |
| `times[].id` | string | yes |   |   |
| `times[].person` | object or null | yes |   |   |
| `times[].person.id` | string | yes |   |   |
| `times[].person.name` | string or null | yes |   |   |
| `times[].service` | string or null | yes |   |   |
| `times[].staffMember` | object | yes |   |   |
| `times[].staffMember.id` | string | yes |   |   |
| `times[].staffMember.name` | string or null | yes |   |   |
| `times[].weekday` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | 1 is Monday |
| `times[].minute` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Local start time, in minutes after midnight |
| `times[].minutes` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `times[].from` | string | yes |   |   |
| `times[].until` | string or null | yes |   |   |
| `times[].keepPaused` | boolean | yes |   |   |
| `times[].holding` | boolean | yes |   | Nobody else can book it now; false: nothing they hold pays |
| `times[].missed` | array of object | yes |   | Weeks to come that were left out, and why |
| `times[].missed[].date` | string | yes |   | The local date |
| `times[].missed[].reason` | `"away"`, `"closed"`, `"busy"`, `"nothing_pays"`, `"on_hold"`, `"other"` | yes |   |   |

### stopWeeklyTime

Stops a time kept every week for the signed-in customer or their child. Nothing more is booked and others can book the time; what is already booked stays booked.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `weeklyId` | string | yes | min length 1, max length 64 |   |

#### Output

No fields.

### coverNeeded

Which staff members are away in the next 60 days while people are booked with them for a one to one, with how many bookings nobody has taken yet and the first and last date. Only somebody who may read time off is told who is away: timeOff false, for anyone else, who picks the staff member and the dates themselves (coverBookings). Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:appointments` |
| Who may call it | a person only (`humanOnly`) |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `timeOff` | boolean | yes |   |   |
| `staffMembers` | array of object | yes |   |   |
| `staffMembers[].id` | string | yes |   |   |
| `staffMembers[].name` | string or null | yes |   |   |
| `staffMembers[].bookings` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `staffMembers[].from` | string | yes |   | The local date of the first |
| `staffMembers[].to` | string | yes |   | The local date of the last |

### coverBookings

The one to ones booked with one staff member between two local dates, each with who else is free at that time and gives that service. Nobody who is busy, away or does not give it is in the list. Hand them over with coverSave. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:appointments` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `staffMemberId` | string | yes | min length 1, max length 64 |   |
| `from` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `to` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `staffMember` | object | yes |   |   |
| `staffMember.id` | string | yes |   |   |
| `staffMember.name` | string or null | yes |   |   |
| `bookings` | array of object | yes |   |   |
| `bookings[].id` | string | yes |   |   |
| `bookings[].startsAt` | string | yes |   |   |
| `bookings[].endsAt` | string | yes |   |   |
| `bookings[].timeZone` | string or null | yes |   |   |
| `bookings[].service` | string or null | yes |   |   |
| `bookings[].person` | object or null | yes |   |   |
| `bookings[].person.id` | string | yes |   |   |
| `bookings[].person.name` | string or null | yes |   |   |
| `bookings[].free` | array of object | yes |   | Who is free then and gives it |
| `bookings[].free[].id` | string | yes |   |   |
| `bookings[].free[].name` | string or null | yes |   |   |
| `bookings[].free[].extra` | number | yes |   | What they cost on top, to other clients |
| `bookings[].asked` | boolean | yes |   | They were asked to pick another time |
| `more` | boolean | yes |   | There are more than are listed: hand these over, then look again |

### coverSave

Hands one to ones to a stand-in, or asks the client to pick another time (staffMemberId null). Each stand-in is checked again as it is handed over: one who is not free then, or does not give that service, is refused and the booking stays as it was. The time and what was paid stay the same. Each client is told once, and each stand-in once, with all of theirs. A client may then cancel for free, whatever the time, and gets the session back.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:appointments` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `bookings` | array of object | yes | at least 1, at most 40 |   |
| `bookings[].appointmentId` | string | yes | min length 1, max length 64 |   |
| `bookings[].staffMemberId` | string or null | yes |   | Who takes it; null: ask the client |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `covered` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `asked` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `left` | array of object | yes |   |   |
| `left[].appointmentId` | string | yes |   |   |
| `left[].message` | string | yes |   | Why it was left |
| `message` | string | yes |   |   |

### myCoach

Who staff set as the staff member of the signed-in customer and of each of their children, what they have asked about one that nobody has answered yet, and when each is due their next regular review. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of object | yes |   |   |
| `people[].personId` | string | yes |   |   |
| `people[].name` | string or null | yes |   |   |
| `people[].coach` | object or null | yes |   |   |
| `people[].coach.id` | string | yes |   |   |
| `people[].coach.name` | string or null | yes |   |   |
| `people[].asks` | array of object | yes |   |   |
| `people[].asks[].id` | string | yes |   |   |
| `people[].asks[].kind` | `"different"`, `"mine"` | yes |   |   |
| `people[].asks[].appointmentId` | string or null | yes |   |   |
| `people[].asks[].staffMember` | object or null | yes |   | Who they would like; null: anyone else |
| `people[].asks[].staffMember.id` | string | yes |   |   |
| `people[].asks[].staffMember.name` | string or null | yes |   |   |
| `people[].reviews` | array of object | yes |   | Reviews that come with their plan |
| `people[].reviews[].serviceId` | string | yes |   |   |
| `people[].reviews[].service` | string or null | yes |   |   |
| `people[].reviews[].weekOf` | string | yes |   | The Monday of the week it is due, YYYY-MM-DD |
| `people[].reviews[].bookedFor` | string or null | yes |   | When the next is booked (ISO 8601) |

### askAboutCoach

The signed-in customer asks, for themselves or their child, for a different staff member (kind different, on a booking or in general), or for one to be theirs (kind mine). No reason is asked for. It goes to whoever manages the staff members, never to the staff member. One of each kind can be waiting at a time.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kind` | `"different"`, `"mine"` | yes |   |   |
| `staffMemberId` | string |   | min length 1, max length 64 | Who they would like. With different, left out: anyone else |
| `appointmentId` | string |   | min length 1, max length 64 | With different: the booking they ask it on |
| `personId` | string |   | min length 1, max length 64 | A child of theirs; left out, themselves |

#### Output

No fields.

### takeBackCoachAsk

The signed-in customer takes back what they asked about a staff member, before it is answered.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `askId` | string | yes | min length 1, max length 64 |   |

#### Output

No fields.

### coachAsks

What people have asked about their staff member that nobody has answered: a different one, or one to be theirs. One that asks for somebody other than whoever is reading is not shown to them, only counted (hidden). Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:appointments` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `asks` | array of object | yes |   |   |
| `asks[].id` | string | yes |   |   |
| `asks[].kind` | `"different"`, `"mine"` | yes |   |   |
| `asks[].staffMember` | object or null | yes |   | Who they would like; null: anyone else |
| `asks[].staffMember.id` | string | yes |   |   |
| `asks[].staffMember.name` | string or null | yes |   |   |
| `asks[].person` | object or null | yes |   |   |
| `asks[].person.id` | string | yes |   |   |
| `asks[].person.name` | string or null | yes |   |   |
| `asks[].now` | object or null | yes |   | Who they have now: on that booking, else as theirs |
| `asks[].now.id` | string | yes |   |   |
| `asks[].now.name` | string or null | yes |   |   |
| `asks[].startsAt` | string or null | yes |   | The booking they asked it on |
| `asks[].timeZone` | string or null | yes |   |   |
| `asks[].askedAt` | string or null | yes |   |   |
| `hidden` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |

### answerCoachAsk

Staff answer what somebody asked about their staff member. Yes to one asked for as theirs, or to a different one with staffMemberId, makes that staff member theirs. A booking already made is changed apart, with a stand-in (coverSave), so nobody busy is put on it. Whoever they asked not to have can't answer it.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:appointments` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `askId` | string | yes | min length 1, max length 64 |   |
| `yes` | boolean | yes |   |   |
| `staffMemberId` | string |   | min length 1, max length 64 | Who it is now; left out, who they asked for |

#### Output

No fields.

### personCoach

Who somebody's staff member is, as staff set it, and who could be. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:desk`, `bookings:appointments` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `coach` | object or null | yes |   |   |
| `coach.id` | string | yes |   |   |
| `coach.name` | string or null | yes |   |   |
| `choices` | array of object | yes |   | Every staff member who has not left |
| `choices[].id` | string | yes |   |   |
| `choices[].name` | string or null | yes |   |   |

### personCoachSave

Staff say who somebody's staff member is, or that nobody is (null). The person sees it as "Your staff member". It gives the staff member nothing more to see.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk`, `bookings:appointments` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 |   |
| `staffMemberId` | string or null | yes |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"saved"` | yes |   |   |
| `personId` | string | yes |   |   |

### coachReviews

Who the signed-in staff member should see for a regular review: due within a week or overdue, and not booked. Theirs, else those they gave the last one to. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:staffmember` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `reviews` | array of object | yes |   |   |
| `reviews[].id` | string | yes |   |   |
| `reviews[].person` | object | yes |   |   |
| `reviews[].person.id` | string | yes |   |   |
| `reviews[].person.name` | string or null | yes |   |   |
| `reviews[].service` | string or null | yes |   |   |
| `reviews[].weekOf` | string | yes |   |   |
| `reviews[].overdue` | boolean | yes |   |   |

### oneToOnePaid

The desk takes the money for a one to one its client booked to pay for when they came, or, with paid false, puts that right. It records that it was paid and when; it charges nothing itself. Only one booked to be paid for at the business.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk`, `bookings:appointments` |
| Button on | `bookings.appointment` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `appointmentId` | string | yes | min length 1, max length 64 |   |
| `paid` | boolean |   | default `true` |   |
| `second` | boolean |   | default `false` | For two, each paying their own half: the second person's half |

#### Output

No fields.

### oneToOneSetup

Everything the One to ones set-up screen shows: each one to one with its lengths and prices, who gives it and what they cost on top, its booking and cancelling times, whether customers book it themselves and what pays; who could give one, and whether they have set the hours they take them; and the business's own times that apply where one sets none. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:appointments` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `services` | array of object | yes |   |   |
| `services[].id` | string | yes |   |   |
| `services[].title` | string | yes |   |   |
| `services[].description` | string or null | yes |   |   |
| `services[].online` | boolean | yes |   | Customers can book it themselves |
| `services[].offered` | boolean | yes |   |   |
| `services[].lengths` | array of object | yes |   | The first is the service's own |
| `services[].lengths[].id` | string or null | yes |   |   |
| `services[].lengths[].minutes` | number | yes |   |   |
| `services[].lengths[].price` | number or null | yes |   |   |
| `services[].lengths[].memberPrice` | number or null | yes |   | What someone on a plan pays; null: the same price |
| `services[].lengths[].uses` | number | yes |   |   |
| `services[].lengths[].each` | number or null | yes |   | What each of two people pays; null: the same as for one |
| `services[].staff` | array of object | yes |   |   |
| `services[].staff[].staffMemberId` | string | yes |   |   |
| `services[].staff[].extra` | number | yes |   |   |
| `services[].roomIds` | array of string | yes |   |   |
| `services[].gapAfter` | number | yes |   |   |
| `services[].opensDays` | number or null | yes |   | Null: the business's setting |
| `services[].closesMinutes` | number or null | yes |   |   |
| `services[].lateMinutes` | number or null | yes |   |   |
| `services[].whoBooks` | `"members_visitors"`, `"members"`, `"staff"` | yes |   |   |
| `services[].payThere` | boolean | yes |   |   |
| `services[].video` | boolean | yes |   |   |
| `services[].videoLink` | string or null | yes |   |   |
| `services[].needs` | object or null | yes |   | A level or a skill somebody has first; null: nothing |
| `services[].needs.match` | `"all"`, `"any"` | yes |   |   |
| `services[].needs.under` | number or null | yes |   |   |
| `services[].needs.items` | array of object | yes |   |   |
| `services[].needs.items[].of` | string | yes |   |   |
| `services[].needs.items[].id` | string | yes |   |   |
| `services[].needs.items[].upTo` | string |   |   |   |
| `services[].cancel` | object | yes |   |   |
| `services[].cancel.at` | integer or null | yes | default `null` | Free until a clock time (minutes after midnight) in place of lateMinutes |
| `services[].cancel.days` | integer or null | yes | default `null` | With at: how many days before; 1 is the day before |
| `services[].cancel.costs` | `"uses"`, `"share"`, `"amount"`, `"no"` | yes |   | uses the session; a share of the price; a set amount; no: it can only be moved |
| `services[].cancel.share` | integer or null | yes | default `null` | With share: percent |
| `services[].cancel.amount` | number or null | yes | default `null` | With amount: what it costs |
| `services[].cancel.steps` | array of object | yes | at most 2, default `[]` | Later steps, each closer to the start than the one before |
| `services[].cancel.steps[].minutes` | integer or null | yes | default `null` |   |
| `services[].cancel.steps[].at` | integer or null | yes | default `null` |   |
| `services[].cancel.steps[].days` | integer or null | yes | default `null` |   |
| `services[].cancel.steps[].costs` | `"uses"`, `"share"`, `"amount"`, `"no"` | yes |   | uses the session; a share of the price; a set amount; no: it can only be moved |
| `services[].cancel.steps[].share` | integer or null | yes | default `null` | With share: percent |
| `services[].cancel.steps[].amount` | number or null | yes | default `null` | With amount: what it costs |
| `services[].cancel.moveMinutes` | integer or null | yes | default `null` | Moving is free until so long before; null: for as long as cancelling is |
| `services[].freeOnUs` | boolean | yes |   | Add a free one when the business cancels late |
| `services[].forTwo` | `"no"`, `"may"`, `"only"` | yes |   |   |
| `services[].pairSplit` | boolean | yes |   | Each of two can pay their own half |
| `services[].coachWeekly` | boolean | yes |   | Staff members can keep a client the same time every week |
| `services[].reviewWeeks` | integer or null | yes |   |   |
| `services[].reviewPlans` | array of string | yes | at most 50 | The plans a regular review comes with |
| `staffMembers` | array of object | yes |   |   |
| `staffMembers[].id` | string | yes |   |   |
| `staffMembers[].name` | string | yes |   |   |
| `staffMembers[].account` | boolean | yes |   | Has a staff account, which giving one to ones needs |
| `staffMembers[].hours` | boolean | yes |   | Has hours set that they take one to ones |
| `staffMembers[].direct` | boolean | yes |   | Their clients pay them directly |
| `plans` | array of object or null | yes |   | Plans a regular review can come with; null: this business sells none |
| `plans.id` | string | yes |   |   |
| `plans.name` | string | yes |   |   |
| `rooms` | array of object | yes |   |   |
| `rooms[].id` | string | yes |   |   |
| `rooms[].name` | string | yes |   |   |
| `defaults` | object | yes |   |   |
| `defaults.opensDays` | number | yes |   |   |
| `defaults.closesMinutes` | number | yes |   |   |
| `defaults.lateMinutes` | number | yes |   |   |

### oneToOneSave

Save a one to one from its set-up screen, or make a new one (no serviceId): its name, words, lengths with prices, who gives it and what each costs on top, room, gap, when it is booked and until when it is free to cancel, what pays, by video, and whether customers book it themselves (`online`). What is already booked keeps the length, price and sessions it was booked with. A person at the screen only: prices, booking rules and who is qualified are never set by the assistant or other code.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:appointments` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `serviceId` | string |   | min length 1, max length 64 |   |
| `title` | string | yes | min length 1, max length 120 |   |
| `description` | string or null |   | default `null` |   |
| `lengths` | array of object | yes | at least 1, at most 8 | The first is the service's own |
| `lengths[].id` | string or null |   | default `null` | One of its other lengths; null for the first or a new one |
| `lengths[].minutes` | integer | yes | ≥ 5, ≤ 480 |   |
| `lengths[].price` | number or null | yes |   |   |
| `lengths[].memberPrice` | number or null |   |   | What someone on a plan pays; null: the same price. Left out, it stays |
| `lengths[].uses` | integer |   | ≥ 1, ≤ 20, default `1` |   |
| `lengths[].each` | number or null |   |   | What each of two pays; null: the same as for one. Left out, it stays |
| `staff` | array of object |   | at most 50, default `[]` |   |
| `staff[].staffMemberId` | string | yes | min length 1, max length 64 |   |
| `staff[].extra` | number |   | ≥ 0, default `0` |   |
| `roomIds` | array of string |   | at most 20, default `[]` |   |
| `gapAfter` | integer |   | ≥ 0, ≤ 240, default `0` |   |
| `opensDays` | integer or null |   | default `null` |   |
| `closesMinutes` | integer or null |   | default `null` |   |
| `lateMinutes` | integer or null |   | default `null` |   |
| `whoBooks` | `"members_visitors"`, `"members"` |   | default `"members_visitors"` |   |
| `payThere` | boolean |   | default `false` |   |
| `video` | boolean |   | default `false` |   |
| `videoLink` | string (starts_with) or null |   | default `null` |   |
| `online` | boolean | yes |   | Customers can book it themselves |
| `needs` | object or null |   |   | A level or a skill somebody has first; null: nothing. Left out, it stays |
| `needs.match` | `"all"`, `"any"` |   | default `"all"` | All of the items, or any one |
| `needs.under` | integer or null |   | default `null` | Only people under this age need it; null: everyone |
| `needs.since` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | Only people who had not been here before this day need it; left out: everyone |
| `needs.items` | array of object | yes | at least 1, at most 10 |   |
| `needs.items[].of` | string | yes | min length 1, max length 81 | The object: levels.level, levels.skill |
| `needs.items[].id` | string | yes | min length 1, max length 64 |   |
| `needs.items[].upTo` | string |   | min length 1, max length 64 | For a level: no higher than this one |
| `cancel` | object |   |   |   |
| `cancel.at` | integer or null |   | default `null` | Free until a clock time (minutes after midnight) in place of lateMinutes |
| `cancel.days` | integer or null |   | default `null` | With at: how many days before; 1 is the day before |
| `cancel.costs` | `"uses"`, `"share"`, `"amount"`, `"no"` | yes |   | uses the session; a share of the price; a set amount; no: it can only be moved |
| `cancel.share` | integer or null |   | default `null` | With share: percent |
| `cancel.amount` | number or null |   | default `null` | With amount: what it costs |
| `cancel.steps` | array of object |   | at most 2, default `[]` | Later steps, each closer to the start than the one before |
| `cancel.steps[].minutes` | integer or null |   | default `null` |   |
| `cancel.steps[].at` | integer or null |   | default `null` |   |
| `cancel.steps[].days` | integer or null |   | default `null` |   |
| `cancel.steps[].costs` | `"uses"`, `"share"`, `"amount"`, `"no"` | yes |   | uses the session; a share of the price; a set amount; no: it can only be moved |
| `cancel.steps[].share` | integer or null |   | default `null` | With share: percent |
| `cancel.steps[].amount` | number or null |   | default `null` | With amount: what it costs |
| `cancel.moveMinutes` | integer or null |   | default `null` | Moving is free until so long before; null: for as long as cancelling is |
| `freeOnUs` | boolean |   |   | Add a free one when the business cancels late |
| `forTwo` | `"no"`, `"may"`, `"only"` |   |   |   |
| `pairSplit` | boolean |   |   | Each of two can pay their own half |
| `coachWeekly` | boolean |   |   | Staff members can keep a client the same time every week |
| `reviewWeeks` | integer or null |   |   |   |
| `reviewPlans` | array of string |   | at most 50 | The plans a regular review comes with |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"saved"` | yes |   |   |
| `serviceId` | string | yes |   |   |
| `online` | boolean | yes |   |   |
| `lengthIds` | array of string or null | yes |   | Each length's id, in the order given: null for the first, the service's own |

### coaches

The staff members with a page of their own, by name, each with their photo. Empty when the business does not show these pages. One's page is coachPage. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer`, `public` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `coaches` | array of object | yes |   |   |
| `coaches[].id` | string | yes |   |   |
| `coaches[].name` | string | yes |   |   |
| `coaches[].photo` | string or null | yes |   |   |

### coachPage

One staff member's page: their photo and words, the certificates they chose to show (names only), what they teach and when, their next classes, and what can be booked with them one to one. Not found when the business does not show these pages, or they no longer work there. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer`, `public` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `staffMemberId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `page` | object or null | yes |   | Null: there is no such page |
| `page.id` | string | yes |   |   |
| `page.name` | string | yes |   |   |
| `page.photo` | string or null | yes |   |   |
| `page.words` | string or null | yes |   | What they say about themselves |
| `page.certificates` | array of string | yes |   | The names of the certificates they chose to show, checked and in date |
| `page.teaches` | array of object | yes |   | Each kind of class they take in the next two weeks, when, and the next of it |
| `page.teaches[].title` | string | yes |   |   |
| `page.teaches[].slots` | array of object | yes |   |   |
| `page.teaches[].slots[].weekdays` | array of integer | yes |   | 1 is Monday, 7 is Sunday |
| `page.teaches[].slots[].time` | string | yes |   | The local time it starts, HH:MM |
| `page.teaches[].next` | object | yes |   |   |
| `page.teaches[].next.id` | string | yes |   |   |
| `page.teaches[].next.title` | string | yes |   |   |
| `page.teaches[].next.startsAt` | string | yes |   |   |
| `page.teaches[].next.timeZone` | string or null | yes |   |   |
| `page.next` | array of object | yes |   | Their next classes, soonest first |
| `page.next[].id` | string | yes |   |   |
| `page.next[].title` | string | yes |   |   |
| `page.next[].startsAt` | string | yes |   |   |
| `page.next[].timeZone` | string or null | yes |   |   |
| `page.oneToOnes` | array of object | yes |   | What can be booked with them one to one, and their first free time for it |
| `page.oneToOnes[].serviceId` | string | yes |   |   |
| `page.oneToOnes[].title` | string | yes |   |   |
| `page.oneToOnes[].firstAt` | string | yes |   |   |

### myCoachPage

The signed-in staff member's own page: the words customers read, any they wrote that wait to be checked, and the certificates shown on it. Never another's. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:staffmember` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `page` | object or null | yes |   | Null: their staff account has no profile |
| `page.id` | string | yes |   |   |
| `page.name` | string | yes |   |   |
| `page.photo` | string or null | yes |   |   |
| `page.words` | string or null | yes |   | What customers read now |
| `page.waiting` | string or null | yes |   | Words they wrote that nobody has checked yet |
| `page.certificates` | array of string | yes |   | The names of the certificates shown on the page |
| `page.shown` | boolean | yes |   | Customers can open this page |
| `checked` | boolean | yes |   | Somebody at the business checks their words before they show |

### myCoachPageSave

The signed-in staff member changes what their own page says about them. It shows at once, or waits for somebody at the business to check it, as the business chose; the words customers read stay until then. Never another's.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:staffmember` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `words` | string | yes | max length 1000 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"shown"`, `"waiting"`, `"no_profile"` | yes |   |   |

### coachWords

One staff member's page as the business sees it: the words customers read, and any the staff member wrote that wait to be checked. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `staffMemberId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `page` | object | yes |   |   |
| `page.id` | string | yes |   |   |
| `page.name` | string | yes |   |   |
| `page.photo` | string or null | yes |   |   |
| `page.words` | string or null | yes |   | What customers read now |
| `page.waiting` | string or null | yes |   | Words they wrote that nobody has checked yet |
| `page.certificates` | array of string | yes |   | The names of the certificates shown on the page |
| `page.shown` | boolean | yes |   | Customers can open this page |

### coachWordsCheck

Somebody at the business answers the words a staff member wrote for their page: show them to customers, or keep the ones that show now. `seen` is what they read: words changed since are not shown.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `staffMemberId` | string | yes | min length 1, max length 64 |   |
| `show` | boolean | yes |   | True shows them; false keeps the page as it is |
| `seen` | string | yes | max length 1000 | The waiting words, as they were read |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"shown"`, `"kept"`, `"changed"` | yes |   |   |

### whatToBring

What a class, a one to one or a room booked for itself needs, before it is booked (classId, serviceId or roomId) or once it is (bookingId, appointmentId or roomBookingId): the gear, must-haves first, each with the ways to have it (their own, borrow, buy), what each costs this person, free with a plan they hold included, and what they said, or said last time; what is good to know; and the house rules for that room or class type. Prices are in the major unit of `currency`. A customer asks for themselves or a child the business linked to them (forPersonId). Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff`, `customer`, `public` |
| Permission | `bookings:desk`, `bookings:staffmember` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string |   | min length 1, max length 64 |   |
| `serviceId` | string |   | min length 1, max length 64 |   |
| `roomId` | string |   | min length 1, max length 64 |   |
| `bookingId` | string |   | min length 1, max length 64 |   |
| `appointmentId` | string |   | min length 1, max length 64 |   |
| `roomBookingId` | string |   | min length 1, max length 64 |   |
| `forPersonId` | string |   | min length 1, max length 64 | A child of theirs (see family); left out, themselves |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `gear` | array of object | yes |   |   |
| `gear[].id` | string | yes |   |   |
| `gear[].name` | string | yes |   |   |
| `gear[].must` | boolean | yes |   |   |
| `gear[].ways` | array of object | yes |   |   |
| `gear[].ways[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   | own (they have some), borrow, buy, or none (go without, only for nice to have) |
| `gear[].ways[].price` | number | yes |   |   |
| `gear[].ways[].free` | boolean | yes |   |   |
| `gear[].gone` | array of `"own"`, `"borrow"`, `"buy"`, `"none"` |   |   | Ways usually offered that there are none left for: all lent, or sold out |
| `gear[].said` | `"own"`, `"borrow"`, `"buy"`, `"none"` or null | yes |   |   |
| `gear[].start` | `"own"`, `"borrow"`, `"buy"`, `"none"` or null | yes |   |   |
| `gear[].last` | boolean | yes |   | The start is what they said last time |
| `know` | array of string | yes |   |   |
| `rules` | array of object | yes |   |   |
| `rules[].id` | string | yes |   |   |
| `rules[].rule` | string | yes |   |   |
| `rules[].more` | string or null | yes |   | A sentence more |
| `currency` | string or null | yes |   |   |
| `due` | number or null | yes |   | Null: a pack role alone is told no money |
| `paid` | `"with_booking"`, `"at_desk"` or null | yes |   |   |

### houseRules

The business's house rules, as its customers read them in Account: the ones for everywhere, then the ones for one room and for one class type, each under its name. The numbers in them are the business's settings now. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer`, `public` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `groups` | array of object | yes |   |   |
| `groups[].where` | string or null | yes |   | The room or class type; null: everywhere |
| `groups[].rules` | array of object | yes |   |   |
| `groups[].rules[].id` | string | yes |   |   |
| `groups[].rules[].rule` | string | yes |   |   |
| `groups[].rules[].more` | string or null | yes |   | A sentence more |

### changeGear

Change how somebody has the things their booking needs: their own, borrow or buy (see whatToBring). A customer changes their own booking, or a child's the business linked to them, until it starts and while nothing is paid; staff change anyone's. The host prices it. No money moves.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff`, `customer` |
| Permission | `bookings:desk`, `bookings:staffmember` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `bookingId` | string |   | min length 1, max length 64 | A booking of a class |
| `appointmentId` | string |   | min length 1, max length 64 | Or a one to one |
| `roomBookingId` | string |   | min length 1, max length 64 | Or a room booked for itself |
| `gear` | array of object | yes | at most 20 |   |
| `gear[].item` | string | yes | min length 1, max length 64 | The thing's id (see whatToBring) |
| `gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   | own (they have some), borrow, buy, or none (go without, only for nice to have) |

#### Output

No fields.

### gearPaid

The desk takes the money for the gear somebody borrows or buys with a booking, or, with paid false, puts that right. It records that it was paid; it charges nothing itself. Gear paid for with the booking online is refused.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `bookingId` | string |   | min length 1, max length 64 | A booking of a class |
| `appointmentId` | string |   | min length 1, max length 64 | Or a one to one |
| `roomBookingId` | string |   | min length 1, max length 64 | Or a room booked for itself |
| `paid` | boolean |   | default `true` |   |

#### Output

No fields.

### bringSetup

Everything the House rules and gear screen shows: the house rules and where each shows; the gear, whether it is a must-have, and how it can be borrowed or bought; what each class type, one to one and room needs and what is good to know before it; the shop products and plans gear can be tied to (null where that pack is not installed); and the numbers of the business's settings its words may state, each as {name}. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `rules` | array of object | yes |   |   |
| `rules[].id` | string | yes |   |   |
| `rules[].rule` | string | yes |   |   |
| `rules[].more` | string or null | yes |   |   |
| `rules[].roomId` | string or null | yes |   |   |
| `rules[].classTypeId` | string or null | yes |   |   |
| `gear` | array of object | yes |   |   |
| `gear[].id` | string | yes |   |   |
| `gear[].name` | string | yes |   |   |
| `gear[].must` | boolean | yes |   |   |
| `gear[].borrow` | boolean | yes |   |   |
| `gear[].borrowPrice` | number or null | yes |   | Null: free |
| `gear[].start` | `"none"`, `"borrow"`, `"buy"` | yes |   | What everybody starts on until they say |
| `gear[].buyId` | string or null | yes |   | The shop product they can buy |
| `gear[].freeWith` | array of string | yes |   | The plans it is free with |
| `gear[].lendId` | string or null | yes | default `null` | The shop's hire it is borrowed from, so none is offered once they are all out |
| `places` | array of object | yes |   |   |
| `places[].kind` | `"classType"`, `"service"`, `"room"` | yes |   |   |
| `places[].id` | string | yes |   |   |
| `places[].name` | string | yes |   |   |
| `places[].gearIds` | array of string | yes |   |   |
| `places[].know` | array of object | yes |   |   |
| `places[].know[].text` | string | yes |   |   |
| `places[].know[].when` | `"before"`, `"early"` |   |   |   |
| `places[].know[].amount` | number |   |   |   |
| `places[].know[].unit` | `"minutes"`, `"hours"`, `"days"`, `"weeks"` |   |   |   |
| `products` | array of object or null | yes |   |   |
| `products.id` | string | yes |   |   |
| `products.name` | string | yes |   |   |
| `products.price` | number or null | yes |   |   |
| `hires` | array of object or null | yes |   | What the shop lends, which borrowed gear can be taken from |
| `hires.id` | string | yes |   |   |
| `hires.name` | string | yes |   |   |
| `plans` | array of object or null | yes |   |   |
| `plans.id` | string | yes |   |   |
| `plans.name` | string | yes |   |   |
| `numbers` | array of object | yes |   |   |
| `numbers[].name` | string | yes |   |   |
| `numbers[].words` | string | yes |   |   |
| `numbers[].label` | string | yes |   |   |

### houseRulesSave

Save house rules: new ones (no id) and changed ones. Each is one line, with a sentence more when it needs one, shown everywhere, or only in one room (roomId) or on one class type (classTypeId). A number of the business's settings is written as its name in braces (see bringSetup's numbers), so it changes with the setting. Customers read them at once.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `rules` | array of object | yes | at least 1, at most 40 |   |
| `rules[].id` | string |   | min length 1, max length 64 |   |
| `rules[].rule` | string | yes | min length 1, max length 140 |   |
| `rules[].more` | string or null |   | default `null` |   |
| `rules[].roomId` | string or null |   | default `null` |   |
| `rules[].classTypeId` | string or null |   | default `null` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ids` | array of string | yes |   | Each rule's id, in the order given |

### gearSave

Save a thing people need (grip socks), or make a new one (no gearId): whether they must have it, whether it can be borrowed and for how much, what they can buy from the shop, the plans it is free with, and what everybody starts on until they say. What is already booked keeps the price it was booked at. A person only: prices are never set by the assistant.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:gear` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `name` | string | yes | min length 1, max length 60 |   |
| `must` | boolean | yes |   |   |
| `borrow` | boolean | yes |   |   |
| `borrowPrice` | number or null |   | default `null` |   |
| `start` | `"none"`, `"borrow"`, `"buy"` |   | default `"none"` |   |
| `buyId` | string or null |   | default `null` |   |
| `freeWith` | array of string |   | at most 50, default `[]` |   |
| `lendId` | string or null |   | default `null` | The shop's hire it is borrowed from, so none is offered once they are all out |
| `gearId` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `gearId` | string | yes |   |   |

### bringSave

Save what a class type, a one to one or a room needs (gearIds, in the order asked) and what is good to know before it: short lines, some with a time ('No shaving', before, 12 hours; 'Arrive', early, 10 minutes). People read them before they book, on their booking and in the reminder.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kind` | `"classType"`, `"service"`, `"room"` | yes |   |   |
| `id` | string | yes | min length 1, max length 64 |   |
| `gearIds` | array of string | yes | at most 20 |   |
| `know` | object | yes |   | Good to know, as it is kept: whole, in order |
| `know.lines` | array of object | yes | at most 20 |   |
| `know.lines[].text` | string | yes | min length 1, max length 140 |   |
| `know.lines[].when` | `"before"`, `"early"` |   |   | before: 'in the 12 hours before'. early: '10 minutes early' |
| `know.lines[].amount` | integer |   | ≥ 1, ≤ 999 |   |
| `know.lines[].unit` | `"minutes"`, `"hours"`, `"days"`, `"weeks"` |   |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"saved"` | yes |   |   |

### bringRemove

Remove a house rule (ruleId), or a thing people need (gearId): nobody is asked for it any more. What is already booked keeps what was said. It goes to Trash.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `ruleId` | string |   | min length 1, max length 64 |   |
| `gearId` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"removed"` | yes |   |   |

### askPlace

Ask for a place in a class nobody books themselves (its askFirst is true), for the signed-in customer or a child the business linked to them (forPersonId). Nothing is booked or spent: staff say yes, which books them, or no, and they are told. Refused for what would refuse a booking: the class's ages, what it needs first, booking closed, a class that is off, their bookings on hold. Asked again while one waits, it answers the one that waits.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |
| `forPersonId` | string |   | min length 1, max length 64 | A child of theirs (see family); left out, themselves |

#### Output

No fields.

### takeBackAsk

Take back an ask for a place that staff have not answered: the signed-in customer's own, or a child's the business linked to them.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `askId` | string | yes | min length 1, max length 64 |   |

#### Output

No fields.

### placeAsks

Who has asked for a place in a class nobody books themselves, and has not been answered: the person, the class, when it is and how many places are left, soonest class first. Someone staff have booked in since is left out. Answer with answerPlace. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:desk` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `asks` | array of object | yes |   |   |
| `asks[].id` | string | yes |   |   |
| `asks[].person` | object | yes |   |   |
| `asks[].person.id` | string | yes |   |   |
| `asks[].person.name` | string or null | yes |   |   |
| `asks[].classId` | string | yes |   |   |
| `asks[].title` | string or null | yes |   |   |
| `asks[].startsAt` | string or null | yes |   |   |
| `asks[].timeZone` | string or null | yes |   |   |
| `asks[].places` | object or null | yes |   | Its places left; null when it has no number of them |
| `asks[].places.status` | `"available"`, `"sold_out"` | yes |   |   |
| `asks[].places.available` | number | yes |   |   |
| `asks[].askedAt` | string or null | yes |   |   |

### answerPlace

Staff answer somebody who asked for a place: yes books them, as bookFor does and with all that stops it (the places, nothing to pay with, something they need first, rules to confirm), and the ask stays unanswered until it does; no tells them by email. With paidAtDesk it spends no use; with waitlist a full class's waitlist takes them. Audited.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `askId` | string | yes | min length 1, max length 64 |   |
| `answer` | `"yes"`, `"no"` | yes |   |   |
| `paidAtDesk` | boolean |   | default `false` |   |
| `waitlist` | boolean |   | default `false` | The class is full: put them on its waitlist |
| `anyway` | object |   |   | Go ahead although a rule says no (their age, no date of birth, no adult with a child, without what it needs first, on hold, outside what they can book, not who it is for, before booking opens or after it closes, or past a limit on how much one person books or how many one booking has: on hold and outside what they can book need a reason). Only a person on the staff, after being shown the rule; kept with the reason. |
| `anyway.rules` | array of `"ages"`, `"birth_date_needed"`, `"adult_needed"`, `"adult_full"`, `"adult_place"`, `"tick_needed"`, `"needs"`, `"person_on_hold"`, `"person_limited"`, `"who_can"`, `"not_open"`, `"closed"`, `"overlap"`, `"in_row"`, `"most_in_day"`, `"most_at_once"`, `"people_limit"` | yes | at least 1, at most 17 | The rules you were shown: each refusal's code. Any other rule still refuses |
| `anyway.reason` | string |   | max length 300 | Why, in your words |

#### Output

No fields.

### rooms

The rooms a customer can book for themselves (a sauna, a recovery room, a studio, a court): each with its words, photo, how many it fits, whether it is theirs alone or shared by the place, its lengths, whether a plan of theirs includes it, else what it costs from, and the next time it is free. Only those a person has opened to customers. Every free time is roomTimes. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer`, `public` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | A child of theirs (see family); left out, themselves |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `currency` | string or null | yes |   | The currency prices are in (ISO 4217); null until the business has set it |
| `timeZone` | string or null | yes |   |   |
| `rooms` | array of object | yes |   |   |
| `rooms[].id` | string | yes |   |   |
| `rooms[].name` | string | yes |   |   |
| `rooms[].about` | string or null | yes |   |   |
| `rooms[].location` | object or null | yes |   | Where it is; null while there is one location |
| `rooms[].location.id` | string | yes |   |   |
| `rooms[].location.name` | string or null | yes |   |   |
| `rooms[].photo` | map of any or null | yes |   | Its photo, as the host gives it |
| `rooms[].photo.media` | string | yes |   |   |
| `rooms[].byPlace` | boolean | yes |   | Shared with others, by the place; false: theirs alone |
| `rooms[].most` | number or null | yes |   | The most people: in it at once, or in one booking |
| `rooms[].ages` | object | yes |   |   |
| `rooms[].ages.from` | number or null | yes |   |   |
| `rooms[].ages.to` | number or null | yes |   |   |
| `rooms[].ages.in` | `"years"`, `"months"` | yes |   |   |
| `rooms[].lengths` | array of object | yes |   | Shortest first |
| `rooms[].lengths[].id` | string | yes |   | Pass it as lengthId |
| `rooms[].lengths[].minutes` | number | yes |   |   |
| `rooms[].included` | boolean | yes |   | A plan of theirs includes it |
| `rooms[].from` | number or null | yes |   | The lowest it costs them for one person; null: not sold to them |
| `rooms[].next` | string or null | yes |   | The next time they can start; null: none soon |
| `rooms[].needs` | object or null | yes |   | What somebody needs before they can book it; null when nothing |
| `rooms[].needs.words` | string | yes |   | What it needs: "Needs Reformer Intro" |
| `rooms[].needs.met` | boolean or null | yes |   | Whether the person asking, or the child they book for, has it; null when not known: nobody is signed in, or it depends on an age and no date of birth is held |
| `rooms[].needs.message` | string or null | yes |   | When they do not have it: why, and what to do |
| `rooms[].needs.from` | array of object | yes |   | Where they get it. Empty: they ask the business |
| `rooms[].needs.from[].object` | string | yes |   | bookings.classtype, bookings.service |
| `rooms[].needs.from[].id` | string | yes |   |   |
| `rooms[].needs.from[].title` | string | yes |   |   |

### roomTimes

When a room can be booked: its free start times for the next 28 days (or from a time), by day in the business's time zone, for a length and so many people, each with what it costs and, when it is shared, the places left. The host works them out from the room's hours, closed days and everything else in it, the minutes kept free after a booking included. A time that would pass one of the room's limits is given with passes, so they can be told why. Days without a time are left out. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer`, `public` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `roomId` | string | yes | min length 1, max length 64 |   |
| `lengthId` | string |   | min length 1, max length 64 | One of the room's lengths; left out, its shortest |
| `people` | integer |   | ≥ 1, ≤ 1000, default `1` | How many come, them included |
| `from` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` | From this time (ISO 8601). Default: now |
| `personId` | string |   | min length 1, max length 64 | A child of theirs (see family); left out, themselves |
| `roomBookingId` | string |   | min length 1, max length 64 | One of theirs being moved: times as long as it is, for the people it is for |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `timeZone` | string | yes |   |   |
| `currency` | string or null | yes |   | The currency prices are in (ISO 4217); null until the business has set it |
| `room` | object | yes |   |   |
| `room.id` | string | yes |   |   |
| `room.name` | string | yes |   |   |
| `room.about` | string or null | yes |   |   |
| `room.location` | object or null | yes |   | Where it is; null while there is one location |
| `room.location.id` | string | yes |   |   |
| `room.location.name` | string or null | yes |   |   |
| `room.photo` | map of any or null | yes |   | Its photo, as the host gives it |
| `room.photo.media` | string | yes |   |   |
| `room.byPlace` | boolean | yes |   | Shared with others, by the place; false: theirs alone |
| `room.most` | number or null | yes |   | The most people: in it at once, or in one booking |
| `room.ages` | object | yes |   |   |
| `room.ages.from` | number or null | yes |   |   |
| `room.ages.to` | number or null | yes |   |   |
| `room.ages.in` | `"years"`, `"months"` | yes |   |   |
| `room.included` | boolean | yes |   | A plan of theirs includes it |
| `room.lengths` | array of object | yes |   |   |
| `room.lengths[].id` | string | yes |   | Pass it as lengthId |
| `room.lengths[].minutes` | number | yes |   |   |
| `room.lengths[].extra` | number or null | yes |   | What each person after the first adds; null for nothing said |
| `room.payThere` | boolean | yes |   | Can be booked now and paid for at the business |
| `room.changeMinutes` | number | yes |   | Free to cancel or move until this long before |
| `days` | array of object | yes |   |   |
| `days[].date` | string | yes |   |   |
| `days[].times` | array of object | yes |   |   |
| `days[].times[].startsAt` | string | yes |   |   |
| `days[].times[].endsAt` | string | yes |   |   |
| `days[].times[].left` | number or null | yes |   | Places left then, when it is shared by the place |
| `days[].times[].price` | number or null | yes |   | What it costs them paid for on its own then; null: not sold to them |
| `days[].times[].passes` | `"overlap"`, `"in_row"`, `"in_day"`, `"in_week"` or null | yes |   | The limit they would pass, so it cannot be booked: they have a room at that time already (overlap), two in a row, or the most in a day or a week |

### roomCheck

What a customer is shown before they book a room: which membership of theirs includes it, with how many room bookings are left on it that week now and after, what the extra people add, or what it costs paid for on its own and whether that can be at the business, and until when it can be cancelled or moved. Nothing is held: another person may still take the time. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `roomId` | string | yes | min length 1, max length 64 |   |
| `lengthId` | string |   | min length 1, max length 64 | Left out, its shortest |
| `startsAt` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` |   |
| `people` | integer |   | ≥ 1, ≤ 1000, default `1` | How many come, them included |
| `personId` | string |   | min length 1, max length 64 | A child of theirs (see family); left out, themselves |

#### Output

No fields.

### bookRoom

Book a room for the signed-in customer, or a child the business linked to them (personId): which, how long, when and for how many. A membership of theirs whose plan includes it covers the first person (holderId, or the one the host picks), and any extra people are paid for at the business; or, with payThere, all of it is, where the business allows that. With payNow, in the phone app, what there is to pay is paid by card instead. The host refuses a time that is taken or outside the room's hours, more people than fit, too far ahead, too many in a day or a week, and an age it is not for, and says what is left that day. Of two people booking the last place at once one gets it. No money moves here.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `roomId` | string | yes | min length 1, max length 64 |   |
| `lengthId` | string |   | min length 1, max length 64 | Left out, its shortest |
| `startsAt` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` |   |
| `people` | integer |   | ≥ 1, ≤ 1000, default `1` | How many come, them included |
| `personId` | string |   | min length 1, max length 64 | A child of theirs (see family); left out, themselves |
| `holderId` | string |   | min length 1, max length 64 | A membership of theirs (roomCheck's holders) |
| `payThere` | boolean |   | default `false` | Pay for all of it at the business |
| `payNow` | boolean |   | default `false` | Pay by card in the phone app: with holderId only what the extra people add, else all of it. The room is held for a few minutes and booked once the payment has gone through. Answers pending, with the order to pay |
| `amount` | number |   | ≥ 0 | What they were told there is to pay; refused when it has changed |
| `adult` | object |   |   | The adult coming with a child who is under the age one is needed at |
| `adult.personId` | string |   | min length 1, max length 64 | The adult on file: the caller, or another adult linked to that child |
| `adult.name` | string |   | min length 1, max length 80 | An adult not on file, by name |
| `adult.gear` | array of object |   | at most 20 | How the adult has each thing they need, where they need a place of their own |
| `adult.gear[].item` | string | yes | min length 1, max length 64 |   |
| `adult.gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   |   |
| `ticked` | string |   | max length 300 | The business's own words they ticked, exactly as given (tick) |
| `gear` | array of object |   | at most 20 | How they have each thing it needs (see whatToBring). Nobody books themselves without saying so for each must-have; `own` is always enough. |
| `gear[].item` | string | yes | min length 1, max length 64 | The thing's id (see whatToBring) |
| `gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   | own (they have some), borrow, buy, or none (go without, only for nice to have) |

#### Output

No fields.

### myRooms

The signed-in customer's own room bookings, soonest first (or, with upcoming false, the latest first): which room, when, for how many, what is still to pay and until when it can be cancelled or moved. With personId, a child's the business linked to them; with everyone, theirs and their children's together. Nobody else's exist here. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | A child of theirs (see family); left out, themselves |
| `everyone` | boolean |   | default `false` | Theirs and their children's, in one list |
| `roomBookingId` | string |   | min length 1, max length 64 | Only this one |
| `upcoming` | boolean |   | default `true` | Only those booked, or held while they are paid for, and not over yet |
| `limit` | integer |   | ≥ 1, ≤ 50, default `30` |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `currency` | string or null | yes |   | The currency prices are in (ISO 4217); null until the business has set it |
| `rooms` | array of object | yes |   |   |
| `rooms[].id` | string | yes |   |   |
| `rooms[].personId` | string or null | yes |   |   |
| `rooms[].state` | `"pending"`, `"booked"`, `"attended"`, `"cancelled"`, `"cancelled_by_us"`, `"moved"`, `"expired"` or null | yes |   |   |
| `rooms[].roomId` | string or null | yes |   |   |
| `rooms[].room` | string or null | yes |   |   |
| `rooms[].location` | object or null | yes |   | Where it is; null while there is one location |
| `rooms[].location.id` | string | yes |   |   |
| `rooms[].location.name` | string or null | yes |   |   |
| `rooms[].about` | string or null | yes |   |   |
| `rooms[].photo` | map of any or null | yes |   | Its photo, as the host gives it |
| `rooms[].photo.media` | string | yes |   |   |
| `rooms[].lengthId` | string or null | yes |   |   |
| `rooms[].minutes` | number | yes |   |   |
| `rooms[].startsAt` | string | yes |   |   |
| `rooms[].endsAt` | string | yes |   |   |
| `rooms[].timeZone` | string or null | yes |   |   |
| `rooms[].people` | number | yes |   |   |
| `rooms[].byPlace` | boolean | yes |   |   |
| `rooms[].included` | boolean | yes |   | A plan of theirs includes it |
| `rooms[].owes` | number or null | yes |   | Still to pay at the business; null for nothing |
| `rooms[].paid` | number or null | yes |   | Paid by card in the app: goes back to the card when cancelled in time |
| `rooms[].orderId` | string or null | yes |   | While it is held to be paid for (pending): its order; null otherwise |
| `rooms[].freeUntil` | string or null | yes |   | While booked: until when it can be cancelled or moved; null once it cannot be |
| `rooms[].adult` | object or null | yes |   | The adult coming with them, by first name; null when nobody is needed |
| `rooms[].adult.personId` | string or null | yes |   |   |
| `rooms[].adult.name` | string | yes |   |   |
| `rooms[].guests` | array of string | yes |   | The first names of the guests they bring to it, whose places go when it is changed |
| `rooms[].open` | boolean | yes |   | The room is still booked by customers, so it can be moved |

### cancelRoom

Cancel one of the signed-in customer's own room bookings, or a child's of theirs, while it is free to (myRooms' freeUntil): the time is open again, a plan's booking goes back, and there is nothing to pay; what was paid by card goes back to it once a staff member approves the refund. After that it is refused, and they can still come.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `roomBookingId` | string | yes | min length 1, max length 64 |   |

#### Output

No fields.

### moveRoom

Move one of the signed-in customer's own room bookings, or a child's of theirs, to another free time of the same room, as long and for as many people as it is, while it is free to (myRooms' freeUntil). What paid moves with it; what is still to pay is what the new time costs. All in one step: refused whole, the booking as it was, when the time is taken or it is too late.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `roomBookingId` | string | yes | min length 1, max length 64 |   |
| `startsAt` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` |   |
| `amount` | number |   | ≥ 0 | What they were told there is to pay then; refused when it has changed |

#### Output

No fields.

### roomDay

Rooms at the desk: every room with what it is (booked whole or by the place, how many it fits), and what is in it on one local date (default today): each booking with who it is for, how many and what is still to pay, each time it is kept for something else and why, and each class and one to one. With roomId, only that room. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:desk` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `date` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The local date, YYYY-MM-DD; left out, today |
| `roomId` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `date` | string | yes |   |   |
| `today` | string | yes |   |   |
| `timeZone` | string | yes |   |   |
| `currency` | string or null | yes |   |   |
| `rooms` | array of object | yes |   |   |
| `rooms[].id` | string | yes |   |   |
| `rooms[].name` | string | yes |   |   |
| `rooms[].location` | object or null | yes |   | Where it is; null while there is one location |
| `rooms[].location.id` | string | yes |   |   |
| `rooms[].location.name` | string or null | yes |   |   |
| `rooms[].bookable` | boolean | yes |   | Customers book it themselves |
| `rooms[].byPlace` | boolean | yes |   |   |
| `rooms[].most` | number or null | yes |   |   |
| `rooms[].hours` | string or null | yes |   |   |
| `rooms[].lengths` | array of object | yes |   |   |
| `rooms[].lengths[].id` | string | yes |   |   |
| `rooms[].lengths[].minutes` | number | yes |   |   |
| `rooms[].items` | array of object | yes |   |   |
| `rooms[].items[].kind` | `"booking"`, `"block"`, `"class"`, `"other"` | yes |   |   |
| `rooms[].items[].id` | string or null | yes |   |   |
| `rooms[].items[].title` | string or null | yes |   | Who booked it, what it is kept for, or the class |
| `rooms[].items[].startsAt` | string | yes |   |   |
| `rooms[].items[].endsAt` | string | yes |   |   |
| `rooms[].items[].freeAt` | string | yes |   | When the room is free again, the minutes kept free after it added |
| `rooms[].items[].people` | number or null | yes |   | A booking's; null for anything else |
| `rooms[].items[].personId` | string or null | yes |   |   |
| `rooms[].items[].included` | boolean | yes |   | A plan includes it |
| `rooms[].items[].owes` | number or null | yes |   | Still to pay at the desk |
| `rooms[].items[].paid` | boolean | yes |   |   |
| `rooms[].items[].byCard` | boolean | yes |   | Paid by card in the app, so not the desk's to give back or undo |
| `rooms[].items[].paying` | boolean | yes |   | Held for a few minutes while they pay for it in the app |
| `rooms[].items[].lengthId` | string or null | yes |   |   |
| `rooms[].items[].note` | string or null | yes |   |   |
| `rooms[].items[].gear` | array of object | yes |   | What they said about each thing the room needs |
| `rooms[].items[].gear[].item` | string | yes |   |   |
| `rooms[].items[].gear[].name` | string | yes |   |   |
| `rooms[].items[].gear[].must` | boolean | yes |   |   |
| `rooms[].items[].gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` or null | yes |   | Null: they have not said |
| `rooms[].items[].gear[].price` | number | yes |   |   |
| `rooms[].items[].gearDue` | number | yes |   |   |
| `rooms[].items[].gearPaid` | `"with_booking"`, `"at_desk"` or null | yes |   |   |

### roomSlots

Staff pick a time for someone: a room's free start times over the next 28 days (or from a time) for one of its lengths and so many people, by day, with what each costs them. With roomBookingId, for moving that one. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:desk` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `roomId` | string | yes | min length 1, max length 64 |   |
| `lengthId` | string |   | min length 1, max length 64 |   |
| `people` | integer |   | ≥ 1, ≤ 1000, default `1` |   |
| `personId` | string |   | min length 1, max length 64 |   |
| `from` | string (date-time) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` |   |
| `roomBookingId` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `timeZone` | string | yes |   |   |
| `included` | boolean | yes |   | A plan of theirs includes it |
| `days` | array of object | yes |   |   |
| `days[].date` | string | yes |   |   |
| `days[].times` | array of object | yes |   |   |
| `days[].times[].startsAt` | string | yes |   |   |
| `days[].times[].endsAt` | string | yes |   |   |
| `days[].times[].left` | number or null | yes |   | Places left then, when it is shared by the place |
| `days[].times[].price` | number or null | yes |   | What it costs them paid for on its own then; null: not sold to them |
| `days[].times[].passes` | `"overlap"`, `"in_row"`, `"in_day"`, `"in_week"` or null | yes |   | The limit they would pass, so it cannot be booked: they have a room at that time already (overlap), two in a row, or the most in a day or a week |

### roomFor

Staff book a room for someone on file: how long (one of its lengths, or any minutes), when and for how many. `pays` is what pays: plan, a membership of theirs that includes the room (extra people are paid for at the desk); there, they pay the room's price when they come; paid, the desk has taken it. Outside the room's hours, further ahead than customers may book, or more often than one person can, it answers ask with what it passes: call again with sure. The room being taken and more people than it fits are refused. So are its ages, what it needs first (a level or a skill), and a person on hold or limited in what they can book: a person on the staff goes on by naming the refusal's code in anyway.rules (a hold or a limit needs a reason). Charges nothing itself.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `roomId` | string | yes | min length 1, max length 64 |   |
| `personId` | string | yes | min length 1, max length 64 |   |
| `startsAt` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` |   |
| `lengthId` | string |   | min length 1, max length 64 |   |
| `minutes` | integer |   | ≥ 5, ≤ 1440 | With no lengthId |
| `people` | integer |   | ≥ 1, ≤ 1000, default `1` |   |
| `pays` | `"plan"`, `"there"`, `"paid"` |   | default `"plan"` |   |
| `amount` | number |   | ≥ 0, ≤ 100000 | Left out, the room's price |
| `note` | string |   | max length 2000 |   |
| `sure` | boolean |   | default `false` |   |
| `anyway` | object |   |   | Go ahead although a rule says no (their age, no date of birth, no adult with a child, without what it needs first, on hold, outside what they can book, not who it is for, before booking opens or after it closes, or past a limit on how much one person books or how many one booking has: on hold and outside what they can book need a reason). Only a person on the staff, after being shown the rule; kept with the reason. |
| `anyway.rules` | array of `"ages"`, `"birth_date_needed"`, `"adult_needed"`, `"adult_full"`, `"adult_place"`, `"tick_needed"`, `"needs"`, `"person_on_hold"`, `"person_limited"`, `"who_can"`, `"not_open"`, `"closed"`, `"overlap"`, `"in_row"`, `"most_in_day"`, `"most_at_once"`, `"people_limit"` | yes | at least 1, at most 17 | The rules you were shown: each refusal's code. Any other rule still refuses |
| `anyway.reason` | string |   | max length 300 | Why, in your words |
| `adult` | object |   |   | The adult coming with a child who is under the age one is needed at |
| `adult.personId` | string |   | min length 1, max length 64 | The adult on file: the caller, or another adult linked to that child |
| `adult.name` | string |   | min length 1, max length 80 | An adult not on file, by name |
| `adult.gear` | array of object |   | at most 20 | How the adult has each thing they need, where they need a place of their own |
| `adult.gear[].item` | string | yes | min length 1, max length 64 |   |
| `adult.gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   |   |
| `ticked` | string |   | max length 300 | The business's own words they ticked, exactly as given (tick) |

#### Output

No fields.

### roomMoveFor

Staff move someone's room booking to another time of the same room, as long and for as many people as it is, before it starts. What paid moves with it. Answers ask with what the new time passes, as roomFor does; refused when the room is taken then, or for the person, whom anyway lets past as in roomFor.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk` |
| Button on | `bookings.roombooking` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `roomBookingId` | string | yes | min length 1, max length 64 |   |
| `startsAt` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` |   |
| `sure` | boolean |   | default `false` |   |
| `anyway` | object |   |   | Go ahead although a rule says no (their age, no date of birth, no adult with a child, without what it needs first, on hold, outside what they can book, not who it is for, before booking opens or after it closes, or past a limit on how much one person books or how many one booking has: on hold and outside what they can book need a reason). Only a person on the staff, after being shown the rule; kept with the reason. |
| `anyway.rules` | array of `"ages"`, `"birth_date_needed"`, `"adult_needed"`, `"adult_full"`, `"adult_place"`, `"tick_needed"`, `"needs"`, `"person_on_hold"`, `"person_limited"`, `"who_can"`, `"not_open"`, `"closed"`, `"overlap"`, `"in_row"`, `"most_in_day"`, `"most_at_once"`, `"people_limit"` | yes | at least 1, at most 17 | The rules you were shown: each refusal's code. Any other rule still refuses |
| `anyway.reason` | string |   | max length 300 | Why, in your words |

#### Output

No fields.

### roomCancelFor

Staff cancel someone's room booking: the time is open again and a plan's booking goes back. They are told it is cancelled; the reason is for staff. Money taken at the desk is for the desk to give back; what was paid by card goes back to it once a person approves the refund.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk` |
| Button on | `bookings.roombooking` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `roomBookingId` | string | yes | min length 1, max length 64 |   |
| `reason` | string |   | max length 500 |   |

#### Output

No fields.

### roomPaid

The desk takes the money for a room booking that has something to pay, or, with paid false, puts that right. It records that it was paid and when; it charges nothing itself. Refused for one paid for by card in the app, or being paid for there now.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk` |
| Button on | `bookings.roombooking` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `roomBookingId` | string | yes | min length 1, max length 64 |   |
| `paid` | boolean |   | default `true` |   |

#### Output

No fields.

### roomBlock

Keep a room for something else for a time (cleaning, a party, a repair), so nobody can book it, or close it for some days. When people have it booked then, nothing is changed and the answer is affected with who they are: call again with cancel set to their roomBookingIds, and each is cancelled by the business and told, then the time is blocked. If someone else has booked since, nothing is changed and the answer is affected again. While someone is paying for one in the app, nothing is changed and it says who and until when. A class or a one to one in the room then is refused, and named: move it first.

|  |  |
| --- | --- |
| Risk | `destructive` |
| Audiences | `staff` |
| Permission | `bookings:desk` |
| Approval | a person approves anyone else's call (`personApproves`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `roomId` | string | yes | min length 1, max length 64 |   |
| `startsAt` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` |   |
| `endsAt` | string (date-time) | yes | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))T(?:(?:[01]\d\|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d+)?(?:Z))$` |   |
| `reason` | string | yes | min length 1, max length 200 | What for: Cleaning, a private party |
| `cancel` | array of string |   | at least 1, at most 1000 | The bookings to cancel: every roomBookingId of the affected answer |

#### Output

No fields.

### roomUnblock

Open a blocked time of a room again, so it can be booked. Bookings cancelled for it stay cancelled.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `blockId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"open"` | yes |   |   |
| `blockId` | string | yes |   |   |

### roomSetup

Everything the Rooms set-up screen shows: each room with whether customers book it, whole or by the place, how many it fits, when it is open, its lengths and prices, the prices at chosen times, its limits and until when a booking is free to change; and how many bookings it has this week. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:timetable` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `currency` | string or null | yes |   |   |
| `locations` | array of object | yes |   | The open locations, the main one first; none while there is one |
| `locations[].id` | string | yes |   |   |
| `locations[].name` | string | yes |   |   |
| `rooms` | array of object | yes |   |   |
| `rooms[].id` | string | yes |   |   |
| `rooms[].location` | string or null | yes |   | Where it is; null while there is one |
| `rooms[].name` | string | yes | min length 1, max length 120 |   |
| `rooms[].about` | string or null | yes | default `null` |   |
| `rooms[].bookable` | boolean | yes |   | Customers can book it |
| `rooms[].byPlace` | boolean | yes | default `false` | Shared by the place; false: booked whole |
| `rooms[].most` | integer | yes | ≥ 1, ≤ 1000, default `2` | The most people |
| `rooms[].hours` | `"business"`, `"staffed"`, `"own"` | yes | default `"business"` |   |
| `rooms[].step` | `15` or `30` or `60` | yes | default `30` |   |
| `rooms[].keepFree` | integer | yes | ≥ 0, ≤ 240, default `0` |   |
| `rooms[].aheadDays` | integer | yes | ≥ 0, ≤ 365, default `14` |   |
| `rooms[].mostDay` | integer or null | yes | default `1` |   |
| `rooms[].mostWeek` | integer or null | yes | default `null` |   |
| `rooms[].backToBack` | boolean | yes | default `false` |   |
| `rooms[].changeMinutes` | integer | yes | ≥ 0, ≤ 10080, default `240` |   |
| `rooms[].payThere` | boolean | yes | default `true` |   |
| `rooms[].agesFrom` | integer or null | yes | default `null` |   |
| `rooms[].agesTo` | integer or null | yes | default `null` |   |
| `rooms[].agesIn` | `"years"`, `"months"` | yes | default `"years"` |   |
| `rooms[].adultUnder` | integer or null | yes | default `null` | Under this age an adult must be with them. 0: nobody; null: the usual setting |
| `rooms[].adultMost` | integer or null | yes | default `null` |   |
| `rooms[].adultPlace` | `"stays"`, `"place"` or null | yes | default `null` |   |
| `rooms[].bookingTick` | string or null | yes | default `null` | Words ticked before it is booked |
| `rooms[].needs` | object or null | yes |   | A level or a skill somebody has first; null: nothing |
| `rooms[].needs.match` | `"all"`, `"any"` | yes |   |   |
| `rooms[].needs.under` | number or null | yes |   |   |
| `rooms[].needs.items` | array of object | yes |   |   |
| `rooms[].needs.items[].of` | string | yes |   |   |
| `rooms[].needs.items[].id` | string | yes |   |   |
| `rooms[].needs.items[].upTo` | string |   |   |   |
| `rooms[].photo` | map of any or null | yes |   |   |
| `rooms[].photo.media` | string | yes |   |   |
| `rooms[].exclusive` | boolean | yes |   | One booking at a time, for classes |
| `rooms[].lengths` | array of object | yes |   |   |
| `rooms[].lengths[].id` | string | yes |   |   |
| `rooms[].lengths[].minutes` | integer | yes | ≥ 5, ≤ 1440 |   |
| `rooms[].lengths[].price` | number or null | yes | default `null` | With a membership; 0 is free, null is not for sale |
| `rooms[].lengths[].otherPrice` | number or null | yes | default `null` | With none; 0 is free, null is not for sale |
| `rooms[].lengths[].extraPrice` | number or null | yes | default `null` | Each person after the first |
| `rooms[].times` | array of object | yes |   |   |
| `rooms[].times[].weekdays` | array of `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes | at most 7 | None: every day |
| `rooms[].times[].from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$\|^24:00$` |   |
| `rooms[].times[].until` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$\|^24:00$` | The first start it does not cover; before `from`: past midnight |
| `rooms[].times[].prices` | array of object | yes | at most 8 | For each length, by its minutes; null keeps the length's own |
| `rooms[].times[].prices[].minutes` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `rooms[].times[].prices[].price` | number or null | yes |   |   |
| `rooms[].times[].prices[].otherPrice` | number or null | yes |   |   |
| `rooms[].soon` | number | yes |   | Bookings over the next 7 days |

### roomSave

Save a room from its set-up screen, or make a new one (no roomId): its name and words, whether customers book it, whole or by the place, for how many, when it is open, its lengths and prices, its limits, its ages, what somebody needs first, and until when a booking is free to change. What is booked already keeps its time and price. Refused when what is booked already does not fit the change. A person at the screen only: prices and booking rules are never set by the assistant or other code.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:timetable` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `roomId` | string |   | min length 1, max length 64 |   |
| `location` | string or null |   | default `null` | Where it is; left out, as it is, or the only location there is |
| `name` | string | yes | min length 1, max length 120 |   |
| `about` | string or null |   | default `null` |   |
| `bookable` | boolean | yes |   | Customers can book it |
| `byPlace` | boolean |   | default `false` | Shared by the place; false: booked whole |
| `most` | integer |   | ≥ 1, ≤ 1000, default `2` | The most people |
| `hours` | `"business"`, `"staffed"`, `"own"` |   | default `"business"` |   |
| `step` | `15` or `30` or `60` |   | default `30` |   |
| `keepFree` | integer |   | ≥ 0, ≤ 240, default `0` |   |
| `aheadDays` | integer |   | ≥ 0, ≤ 365, default `14` |   |
| `mostDay` | integer or null |   | default `1` |   |
| `mostWeek` | integer or null |   | default `null` |   |
| `backToBack` | boolean |   | default `false` |   |
| `changeMinutes` | integer |   | ≥ 0, ≤ 10080, default `240` |   |
| `payThere` | boolean |   | default `true` |   |
| `agesFrom` | integer or null |   | default `null` |   |
| `agesTo` | integer or null |   | default `null` |   |
| `agesIn` | `"years"`, `"months"` |   | default `"years"` |   |
| `adultUnder` | integer or null |   | default `null` | Under this age an adult must be with them. 0: nobody; null: the usual setting |
| `adultMost` | integer or null |   | default `null` |   |
| `adultPlace` | `"stays"`, `"place"` or null |   | default `null` |   |
| `bookingTick` | string or null |   | default `null` | Words ticked before it is booked |
| `needs` | object or null |   |   | A level or a skill somebody has first; null: nothing; left out, as it is |
| `needs.match` | `"all"`, `"any"` |   | default `"all"` | All of the items, or any one |
| `needs.under` | integer or null |   | default `null` | Only people under this age need it; null: everyone |
| `needs.since` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | Only people who had not been here before this day need it; left out: everyone |
| `needs.items` | array of object | yes | at least 1, at most 10 |   |
| `needs.items[].of` | string | yes | min length 1, max length 81 | The object: levels.level, levels.skill |
| `needs.items[].id` | string | yes | min length 1, max length 64 |   |
| `needs.items[].upTo` | string |   | min length 1, max length 64 | For a level: no higher than this one |
| `photo` | string or null |   |   | A media id; left out, as it is |
| `lengths` | array of object | yes | at most 8 |   |
| `lengths[].id` | string or null |   | default `null` | One it has; null for a new one |
| `lengths[].minutes` | integer | yes | ≥ 5, ≤ 1440 |   |
| `lengths[].price` | number or null |   | default `null` | With a membership; 0 is free, null is not for sale |
| `lengths[].otherPrice` | number or null |   | default `null` | With none; 0 is free, null is not for sale |
| `lengths[].extraPrice` | number or null |   | default `null` | Each person after the first |
| `times` | array of object |   | at most 12, default `[]` |   |
| `times[].weekdays` | array of `"mon"`, `"tue"`, `"wed"`, `"thu"`, `"fri"`, `"sat"`, `"sun"` | yes | at most 7 | None: every day |
| `times[].from` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$\|^24:00$` |   |
| `times[].until` | string | yes | pattern `^([01]\d\|2[0-3]):[0-5]\d$\|^24:00$` | The first start it does not cover; before `from`: past midnight |
| `times[].prices` | array of object | yes | at most 8 | For each length, by its minutes; null keeps the length's own |
| `times[].prices[].minutes` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 |   |
| `times[].prices[].price` | number or null | yes |   |   |
| `times[].prices[].otherPrice` | number or null | yes |   |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `result` | `"saved"` | yes |   |   |
| `roomId` | string | yes |   |   |
| `bookable` | boolean | yes |   |   |
| `lengthIds` | array of string | yes |   | Each length's id, in the order given |

### screenClasses

Today's classes on a screen on the wall, from the booking system's timetable as last loaded from a file (the outside connection, not this pack's classes): each one's start and end, its name, its type, its location and its staff member's first name. Never who is booked, nor places left. Called by a screen showing it.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `device` |
| Permission | `bookings:screen` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `date` | string | yes |   |   |
| `zone` | string | yes |   |   |
| `loaded` | boolean | yes |   | A timetable is loaded and the connection is on |
| `classes` | array of object | yes |   |   |
| `classes[].startsAt` | string | yes |   |   |
| `classes[].endsAt` | string | yes |   |   |
| `classes[].title` | string | yes |   |   |
| `classes[].classType` | string or null | yes |   |   |
| `classes[].location` | string or null | yes |   |   |
| `classes[].coach` | string or null | yes |   |   |

### repeats

The classes booked every week for the signed-in customer and the children they act for (or one of them, with personId): each with its day and time, whether it is on or waits for an answer because the class moved, and its next weeks, booked, waited for, skipped, or booking itself on the day booking opens for them. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string |   | min length 1, max length 64 | One person only: themselves, or a child (see family) |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `repeats` | array of object | yes |   |   |
| `repeats[].weekday` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | 1 Monday to 7 Sunday |
| `repeats[].minute` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Minutes after midnight, by the class's own clock |
| `repeats[].id` | string | yes |   |   |
| `repeats[].personId` | string or null | yes |   |   |
| `repeats[].state` | `"active"`, `"asking"` | yes |   | asking: the class is no longer at this time, and nothing is booked until answered |
| `repeats[].classType` | string or null | yes |   |   |
| `repeats[].title` | string or null | yes |   | The class type's name |
| `repeats[].timeZone` | string or null | yes |   |   |
| `repeats[].until` | string or null | yes |   |   |
| `repeats[].waitlist` | boolean | yes |   | Joins the waitlist of a full class |
| `repeats[].newTime` | object or null | yes |   | While asking: the time the class seems to have moved to; null when it is over |
| `repeats[].newTime.weekday` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | 1 Monday to 7 Sunday |
| `repeats[].newTime.minute` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Minutes after midnight, by the class's own clock |
| `repeats[].notBooked` | object or null | yes |   | Why the last one was not booked; null when it was |
| `repeats[].notBooked.classId` | string or null | yes |   |   |
| `repeats[].notBooked.reason` | string | yes |   |   |
| `repeats[].notBooked.at` | string or null | yes |   |   |
| `repeats[].held` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many still to come are booked or waited for already |
| `repeats[].weeks` | array of object | yes |   |   |
| `repeats[].weeks[].date` | string | yes |   | The class's local day |
| `repeats[].weeks[].classId` | string | yes |   |   |
| `repeats[].weeks[].startsAt` | string | yes |   |   |
| `repeats[].weeks[].endsAt` | string or null | yes |   |   |
| `repeats[].weeks[].staffMember` | string or null | yes |   |   |
| `repeats[].weeks[].room` | string or null | yes |   |   |
| `repeats[].weeks[].location` | object or null | yes |   | The location it is at; null when the business has one |
| `repeats[].weeks[].location.id` | string | yes |   |   |
| `repeats[].weeks[].location.name` | string or null | yes |   |   |
| `repeats[].weeks[].bookingId` | string or null | yes |   |   |
| `repeats[].weeks[].state` | `"booked"`, `"waiting"`, `"skipped"`, `"opens"`, `"not_booked"` | yes |   | opens: it books itself when booking opens for them (opensAt). not_booked: it could not be booked, or they cancelled it. |
| `repeats[].weeks[].opensAt` | string or null | yes |   |   |

### repeatFor

What the signed-in customer (or a child, forPersonId) can do with a class beyond booking it once: whether they may have it booked every week at its day and time, the weekly booking they have there already, and the coming dates open for them to book now in one go. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |
| `forPersonId` | string |   | min length 1, max length 64 | A child of theirs to book for instead (a dependant the business linked to them; see family). The child's own membership or pass pays, never the parent's. |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `weekday` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | 1 Monday to 7 Sunday |
| `minute` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Minutes after midnight, by the class's own clock |
| `may` | boolean | yes |   |   |
| `repeatId` | string or null | yes |   |   |
| `held` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many of its dates are booked or waited for already |
| `dates` | array of object | yes |   | The dates of the same class open to book now, first first |
| `dates[].classId` | string | yes |   |   |
| `dates[].startsAt` | string | yes |   |   |

### repeatSet

Book a class every week for the signed-in customer (or a child, forPersonId): the class named, the same class on the coming weeks whose booking is open to them now, and from then on each week as booking opens for them, before anyone else, in the order people set theirs. Each is booked by the same rules as pressing Book and paid from what they hold; one that cannot be is told with the reason and the next week is tried again. Asked for one they have already, it books the dates open now that a first try did not get to. Refused, with nothing set, when this class cannot be booked for a reason that will not pass by next week. What they need (gear) is asked once and kept for each week; something bought is bought once.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |
| `forPersonId` | string |   | min length 1, max length 64 | A child of theirs to book for instead (a dependant the business linked to them; see family). The child's own membership or pass pays, never the parent's. |
| `gear` | array of object |   | at most 20 | How they have each thing it needs (see whatToBring). Nobody books themselves without saying so for each must-have; `own` is always enough. |
| `gear[].item` | string | yes | min length 1, max length 64 | The thing's id (see whatToBring) |
| `gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   | own (they have some), borrow, buy, or none (go without, only for nice to have) |
| `waitlist` | boolean |   | default `true` | Join the waitlist in a week it is full |
| `until` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` | The last day; left out, until they stop it |
| `adult` | object |   |   | The adult coming with a child who is under the age one is needed at |
| `adult.personId` | string |   | min length 1, max length 64 | The adult on file: the caller, or another adult linked to that child |
| `adult.name` | string |   | min length 1, max length 80 | An adult not on file, by name |
| `adult.gear` | array of object |   | at most 20 | How the adult has each thing they need, where they need a place of their own |
| `adult.gear[].item` | string | yes | min length 1, max length 64 |   |
| `adult.gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   |   |
| `ticked` | string |   | max length 300 | The business's own words they ticked, exactly as given (tick) |

#### Output

No fields.

### bookDates

Book the signed-in customer (or a child, forPersonId) into several classes in one go: the next dates of the same class (repeatFor lists them), at most 12. Each is booked by the same rules as pressing Book; one that cannot be is answered with the reason and the others are booked all the same. What they need (gear) is said once for them all; something bought is bought with the first.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classIds` | array of string | yes | at least 1, at most 12 |   |
| `forPersonId` | string |   | min length 1, max length 64 | A child of theirs to book for instead (a dependant the business linked to them; see family). The child's own membership or pass pays, never the parent's. |
| `holderId` | string |   | min length 1, max length 64 | A membership or pass of theirs to spend |
| `waitlist` | boolean |   | default `false` | Join the waitlist of a full one |
| `adult` | object |   |   | The adult coming with a child who is under the age one is needed at |
| `adult.personId` | string |   | min length 1, max length 64 | The adult on file: the caller, or another adult linked to that child |
| `adult.name` | string |   | min length 1, max length 80 | An adult not on file, by name |
| `adult.gear` | array of object |   | at most 20 | How the adult has each thing they need, where they need a place of their own |
| `adult.gear[].item` | string | yes | min length 1, max length 64 |   |
| `adult.gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   |   |
| `ticked` | string |   | max length 300 | The business's own words they ticked, exactly as given (tick) |
| `gear` | array of object |   | at most 20 | How they have each thing it needs (see whatToBring). Nobody books themselves without saying so for each must-have; `own` is always enough. |
| `gear[].item` | string | yes | min length 1, max length 64 | The thing's id (see whatToBring) |
| `gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   | own (they have some), borrow, buy, or none (go without, only for nice to have) |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `dates` | array of object | yes |   |   |
| `dates[].classId` | string | yes |   |   |
| `dates[].startsAt` | string or null | yes |   |   |
| `dates[].result` | `"booked"`, `"waiting"`, `"refused"` | yes |   |   |
| `dates[].message` | string or null | yes |   | Why it was refused, in words |

### repeatSkip

Leave one week out of a weekly booking of the signed-in customer's (or a child's): its place is given back if it is booked already, and it is not booked again. Refused once giving the place back would be a late cancel. With skip false the week is put back, and booked now if its booking is open.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `repeatId` | string | yes | min length 1, max length 64 |   |
| `date` | string | yes | pattern `^\d{4}-\d{2}-\d{2}$` | The class's local day (from repeats) |
| `skip` | boolean |   | default `true` |   |

#### Output

No fields.

### repeatStop

Stop a weekly booking of the signed-in customer's (or a child's). Those already booked stay booked with keep true; with keep false each is cancelled while that is free, and one whose cancel would be late stays booked (kept says how many).

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `repeatId` | string | yes | min length 1, max length 64 |   |
| `keep` | boolean | yes |   |   |

#### Output

No fields.

### repeatFollow

Follow a class the business moved: a weekly booking that is asking (its class is no longer at its time) goes on at the new time, keeping its place in the order people set theirs. To say no, stop it (repeatStop).

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `repeatId` | string | yes | min length 1, max length 64 |   |

#### Output

No fields.

### changeOptions

The other times one of the signed-in customer's booked classes can be changed to: classes of the same class type, open for them to book now, with a place free and theirs not already, at the locations where what paid for it works, soonest first. Refused once changing is no longer free, or where the business has it turned off. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `bookingId` | string | yes | min length 1, max length 64 |   |

#### Output

No fields.

### change

Change one of the signed-in customer's booked classes (or a child's) to another time, in one step: the old place is given up only as the new one is held, and what paid for the old one pays for the new. Refused with nothing changed when the other is full, not open to them, or costs more than they paid, and once changing is no longer free.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `bookingId` | string | yes | min length 1, max length 64 |   |
| `toClassId` | string | yes | min length 1, max length 64 |   |

#### Output

No fields.

### repeatsFor

Staff: who has a class booked every week. With classId, the people who repeat at that class's day and time, in the order they set it (the order the host books them in); with personId, everything one person repeats. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:desk` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string |   | min length 1, max length 64 |   |
| `personId` | string |   | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `at` | object or null | yes |   | With classId: the class's day and time, while it can repeat |
| `at.weekday` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | 1 Monday to 7 Sunday |
| `at.minute` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Minutes after midnight, by the class's own clock |
| `repeats` | array of object | yes |   |   |
| `repeats[].weekday` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | 1 Monday to 7 Sunday |
| `repeats[].minute` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | Minutes after midnight, by the class's own clock |
| `repeats[].id` | string | yes |   |   |
| `repeats[].personId` | string or null | yes |   |   |
| `repeats[].name` | string or null | yes |   |   |
| `repeats[].classType` | string or null | yes |   |   |
| `repeats[].title` | string or null | yes |   |   |
| `repeats[].state` | string or null | yes |   |   |
| `repeats[].setAt` | string or null | yes |   |   |
| `repeats[].until` | string or null | yes |   |   |
| `repeats[].waitlist` | boolean | yes |   |   |
| `repeats[].byStaff` | boolean | yes |   | Set by staff for them |
| `repeats[].held` | integer or null | yes |   | With personId: how many are booked already |
| `repeats[].notBooked` | string or null | yes |   | The host's reason the last was not booked |

### repeatSetFor

Staff book a class every week for someone on file, from the class named on. The host books each week by the rules the person's own booking would meet, and those open now within a minute; one it cannot book is told to them with the reason. Staff may set one whoever the Class settings let repeat a class.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |
| `personId` | string | yes | min length 1, max length 64 |   |
| `waitlist` | boolean |   | default `true` |   |
| `until` | string |   | pattern `^\d{4}-\d{2}-\d{2}$` |   |
| `adult` | object |   |   | The adult coming with a child who is under the age one is needed at |
| `adult.personId` | string |   | min length 1, max length 64 | The adult on file: the caller, or another adult linked to that child |
| `adult.name` | string |   | min length 1, max length 80 | An adult not on file, by name |
| `adult.gear` | array of object |   | at most 20 | How the adult has each thing they need, where they need a place of their own |
| `adult.gear[].item` | string | yes | min length 1, max length 64 |   |
| `adult.gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   |   |
| `ticked` | string |   | max length 300 | The business's own words they ticked, exactly as given (tick) |

#### Output

No fields.

### repeatStopFor

Staff stop someone's weekly booking. Those already booked stay booked with keep true; with keep false each is cancelled while that is in time, and one whose cancel would be late stays booked (kept says how many).

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `repeatId` | string | yes | min length 1, max length 64 |   |
| `keep` | boolean | yes |   |   |

#### Output

No fields.

### makeUps

The make-up classes the signed-in customer, and each child linked to them, still has to use: whose each is, its last day, the class types it can be used in, and the class it was for missing. A make-up is used by booking a class it is for (`book`, naming it as holderId, or left to the host), and only for the person whose it is, never a brother or sister. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

No fields.

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `people` | array of object | yes |   | Only those with one still to use |
| `people[].personId` | string | yes |   |   |
| `people[].name` | string | yes |   |   |
| `people[].self` | boolean | yes |   |   |
| `people[].makeUps` | array of object | yes |   |   |
| `people[].makeUps[].id` | string | yes |   |   |
| `people[].makeUps[].until` | string or null | yes |   | The end of its last day; null: no last day |
| `people[].makeUps[].lastDay` | string or null | yes |   | Its last day, YYYY-MM-DD where the business is |
| `people[].makeUps[].withinHours` | number or null | yes |   | A class can be booked with it only this many hours before; null: at any time |
| `people[].makeUps[].classTypes` | array of object | yes |   |   |
| `people[].makeUps[].classTypes[].id` | string | yes |   |   |
| `people[].makeUps[].classTypes[].name` | string | yes |   |   |
| `people[].makeUps[].missed` | object or null | yes |   | The class it is for missing; null when staff added it |
| `people[].makeUps[].missed.title` | string or null | yes |   |   |
| `people[].makeUps[].missed.startsAt` | string or null | yes |   |   |

### makeUpClasses

The classes that take one of the signed-in customer's make-ups (or a child's): of its class types, with room, up to its last day, soonest first. `takesFrom` is when each can be booked with it, where that is only shortly before. Booking one is `book` with the make-up as holderId; the host decides. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `makeUpId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classes` | array of object | yes |   |   |
| `classes[].id` | string | yes |   |   |
| `classes[].title` | string or null | yes |   | The class's name (its class type's, unless renamed) |
| `classes[].classType` | string or null | yes |   |   |
| `classes[].stream` | object or null | yes |   | The stream the class's class type is in; null when it is in none |
| `classes[].stream.id` | string | yes |   |   |
| `classes[].stream.name` | string or null | yes |   |   |
| `classes[].stream.colour` | string or null | yes |   | The stream's colour, by its key (teal, orange) |
| `classes[].stream.icon` | string or null | yes |   | The stream's icon, by its key (dumbbell, flame) |
| `classes[].startsAt` | string or null | yes |   | When it starts (ISO 8601, UTC) |
| `classes[].endsAt` | string or null | yes |   |   |
| `classes[].timeZone` | string or null | yes |   | The class's IANA time zone: show its times in this zone. |
| `classes[].location` | object or null | yes |   | The location it is at; null when the business has one |
| `classes[].location.id` | string | yes |   |   |
| `classes[].location.name` | string or null | yes |   |   |
| `classes[].room` | object or null | yes |   |   |
| `classes[].room.id` | string | yes |   |   |
| `classes[].room.name` | string or null | yes |   |   |
| `classes[].staffMember` | object or null and object or null | yes |   |   |
| `classes[].notes` | string or null | yes |   |   |
| `classes[].places` | object | yes |   |   |
| `classes[].places.status` | `"available"`, `"low"`, `"sold_out"` | yes |   |   |
| `classes[].places.available` | number or null |   |   | Places left; null when unlimited |
| `classes[].places.places` | number or null |   |   | How many places the class has; null when unlimited |
| `classes[].waitlist` | object or null | yes |   | The class's waitlist, as the host tells anyone; null when the host gave none |
| `classes[].waitlist.waiting` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many wait for a place (never who) |
| `classes[].waitlist.closesAt` | string or null | yes |   | When the waitlist stops moving people in (ISO 8601); null when not known |
| `classes[].waitlist.way` | `"next"`, `"ask"`, `"all"` |   |   | What happens to a place that comes free before then. next: the next person is booked in. ask: they are asked, and it is kept while they decide. all: everyone waiting is told, and the first to say yes has it |
| `classes[].waitlist.answerMinutes` | number or null |   |   | With ask: how many minutes someone asked has to say yes |
| `classes[].waitlist.most` | number or null |   |   | The most who may wait; null for no limit |
| `classes[].waitlist.freeMinutes` | number or null |   |   | Moved in late, for how many minutes they may still cancel for free, if set |
| `classes[].ages` | string or null | yes |   | Who it is for by age: "Ages 6 to 12", "16 and over"; null when for everyone |
| `classes[].adult` | object | yes |   | What it asks of an adult with a child, and what is ticked before booking |
| `classes[].adult.under` | integer or null | yes |   | Under this age an adult is with them; null: none |
| `classes[].adult.most` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many children one adult can bring |
| `classes[].adult.place` | boolean | yes |   | The adult needs a place too, booked with the child's |
| `classes[].adult.tick` | string or null | yes |   | The business's own words, ticked before booking |
| `classes[].watching` | string or null | yes |   | Anyone may come and watch, in the business's words; null when nothing is said |
| `classes[].needs` | object or null | yes |   | What somebody needs before they can book it; null when nothing |
| `classes[].needs.words` | string | yes |   | What it needs: "Needs Reformer Intro" |
| `classes[].needs.met` | boolean or null | yes |   | Whether the person asking, or the child they book for, has it; null when not known: nobody is signed in, or it depends on an age and no date of birth is held |
| `classes[].needs.message` | string or null | yes |   | When they do not have it: why, and what to do |
| `classes[].needs.from` | array of object | yes |   | Where they get it. Empty: they ask the business |
| `classes[].needs.from[].object` | string | yes |   | bookings.classtype, bookings.service |
| `classes[].needs.from[].id` | string | yes |   |   |
| `classes[].needs.from[].title` | string | yes |   |   |
| `classes[].askFirst` | boolean | yes |   | Nobody books it themselves: they ask for a place (askPlace) and staff say yes or no |
| `classes[].asked` | object or null | yes |   | Their ask for a place in it, or their child's; null when there is none to show |
| `classes[].asked.id` | string | yes |   |   |
| `classes[].asked.state` | `"asked"`, `"no"` | yes |   | asked: staff have not answered. no: they said no |
| `classes[].turnUp` | boolean | yes |   | Nobody books it: whoever comes is ticked in when they arrive (stage 173) |
| `classes[].cancelBy` | string or null | yes |   | Until when a place booked now may be cancelled in time, giving the class back (ISO 8601, as the host works it out); null when not known. Later a cancel is late. |
| `classes[].state` | `"scheduled"`, `"cancelled"` | yes |   | Cancelled: it is off, and is not booked |
| `classes[].running` | boolean | yes |   | It has started and not ended: it can no longer be booked |
| `classes[].cancelled` | object or null | yes |   | Only of a cancelled class |
| `classes[].cancelled.reason` | string or null | yes |   | What the business wrote for customers |
| `classes[].cancelled.next` | object or null | yes |   | The next class of its kind after it; null when none is on the timetable |
| `classes[].cancelled.next.id` | string | yes |   |   |
| `classes[].cancelled.next.startsAt` | string | yes |   |   |
| `classes[].cancelled.next.timeZone` | string or null | yes |   | The class's IANA time zone: show its times in this zone. |
| `classes[].standsInFor` | object or null | yes |   | Who usually takes it, when its staff member is standing in |
| `classes[].standsInFor.id` | string | yes |   |   |
| `classes[].standsInFor.name` | string or null | yes |   |   |
| `classes[].labels` | array of object | yes |   | The business's words |
| `classes[].labels[].id` | string | yes |   |   |
| `classes[].labels[].name` | string | yes |   |   |
| `classes[].online` | object or null | yes |   | Joined online; the link itself is joinLink's, for whoever is booked |
| `classes[].online.only` | boolean | yes |   | Online only; otherwise in the room or online |
| `classes[].online.opensAt` | string or null | yes |   | From when whoever is booked is given the link |
| `classes[].online.closesAt` | string or null | yes |   |   |
| `classes[].wetPlace` | string or null | yes |   | Where it moves in wet weather |
| `classes[].opensAt` | string or null | yes |   | When booking opens for the person asking, by the class's rules and the plan or pass they hold (ISO 8601); in the past once it is open, null when not known. |
| `classes[].takesFrom` | string or null | yes |   | When it can be booked with a make-up; null: once booking is open |

### makeUpsFor

For staff: one person's make-up classes still to use, each with its last day, what it can be used in, the class it was for missing, and why staff added it. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff` |
| Permission | `bookings:desk` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `makeUps` | array of object | yes |   |   |
| `makeUps[].id` | string | yes |   |   |
| `makeUps[].until` | string or null | yes |   | The end of its last day; null: no last day |
| `makeUps[].lastDay` | string or null | yes |   | Its last day, YYYY-MM-DD where the business is |
| `makeUps[].withinHours` | number or null | yes |   | A class can be booked with it only this many hours before; null: at any time |
| `makeUps[].classTypes` | array of object | yes |   |   |
| `makeUps[].classTypes[].id` | string | yes |   |   |
| `makeUps[].classTypes[].name` | string | yes |   |   |
| `makeUps[].missed` | object or null | yes |   | The class it is for missing; null when staff added it |
| `makeUps[].missed.title` | string or null | yes |   |   |
| `makeUps[].missed.startsAt` | string or null | yes |   |   |
| `makeUps[].reason` | string or null | yes |   |   |
| `on` | boolean | yes |   | Whether the business gives make-ups by itself |
| `classTypes` | array of object | yes |   | Every class type; `has`: its missed classes can be made up |
| `classTypes[].id` | string | yes |   |   |
| `classTypes[].name` | string | yes |   |   |
| `classTypes[].has` | boolean | yes |   |   |

### makeUpGive

Give a person a make-up class by hand, with the reason: one class of the class types named, until the end of `lastDay`. Not counted against the most one person gets by themselves. A person on the staff only, with the bookings:desk permission. Returns the make-up.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `personId` | string | yes | min length 1, max length 64 |   |
| `classTypeIds` | array of string | yes | at least 1, at most 50 |   |
| `lastDay` | string or null | yes |   | YYYY-MM-DD, that day included; null: no last day |
| `reason` | string | yes | min length 3, max length 500 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `makeUpId` | string | yes |   |   |
| `until` | string or null | yes |   |   |

### makeUpTakeOff

Take a make-up class off a person, with the reason: it pays for nothing more. A class already booked with it stays booked. A person on the staff only, with the bookings:desk permission.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff` |
| Permission | `bookings:desk` |
| Who may call it | a person only (`humanOnly`) |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `makeUpId` | string | yes | min length 1, max length 64 |   |
| `reason` | string | yes | min length 3, max length 500 |   |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `makeUpId` | string | yes |   |   |

### freeClasses

The classes somebody who has never been can book free: in the next 14 days, open to book, with a free place left. `on` is whether the business offers a free class, and `mine` whether a signed-in customer can still have theirs. `asks` says what the form asks besides a name, an email and a mobile, and `offers` is the question about offers by text, to show as it is. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer`, `public` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `location` | string |   | min length 1, max length 64 | Only classes at this location |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `on` | boolean | yes |   |   |
| `mine` | boolean | yes |   |   |
| `classes` | array of object | yes |   |   |
| `classes[].id` | string | yes |   |   |
| `classes[].title` | string or null | yes |   | The class's name (its class type's, unless renamed) |
| `classes[].classType` | string or null | yes |   |   |
| `classes[].stream` | object or null | yes |   | The stream the class's class type is in; null when it is in none |
| `classes[].stream.id` | string | yes |   |   |
| `classes[].stream.name` | string or null | yes |   |   |
| `classes[].stream.colour` | string or null | yes |   | The stream's colour, by its key (teal, orange) |
| `classes[].stream.icon` | string or null | yes |   | The stream's icon, by its key (dumbbell, flame) |
| `classes[].startsAt` | string or null | yes |   | When it starts (ISO 8601, UTC) |
| `classes[].endsAt` | string or null | yes |   |   |
| `classes[].timeZone` | string or null | yes |   | The class's IANA time zone: show its times in this zone. |
| `classes[].location` | object or null | yes |   | The location it is at; null when the business has one |
| `classes[].location.id` | string | yes |   |   |
| `classes[].location.name` | string or null | yes |   |   |
| `classes[].room` | object or null | yes |   |   |
| `classes[].room.id` | string | yes |   |   |
| `classes[].room.name` | string or null | yes |   |   |
| `classes[].staffMember` | object or null and object or null | yes |   |   |
| `classes[].notes` | string or null | yes |   |   |
| `classes[].places` | object | yes |   |   |
| `classes[].places.status` | `"available"`, `"low"`, `"sold_out"` | yes |   |   |
| `classes[].places.available` | number or null |   |   | Places left; null when unlimited |
| `classes[].places.places` | number or null |   |   | How many places the class has; null when unlimited |
| `classes[].waitlist` | object or null | yes |   | The class's waitlist, as the host tells anyone; null when the host gave none |
| `classes[].waitlist.waiting` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many wait for a place (never who) |
| `classes[].waitlist.closesAt` | string or null | yes |   | When the waitlist stops moving people in (ISO 8601); null when not known |
| `classes[].waitlist.way` | `"next"`, `"ask"`, `"all"` |   |   | What happens to a place that comes free before then. next: the next person is booked in. ask: they are asked, and it is kept while they decide. all: everyone waiting is told, and the first to say yes has it |
| `classes[].waitlist.answerMinutes` | number or null |   |   | With ask: how many minutes someone asked has to say yes |
| `classes[].waitlist.most` | number or null |   |   | The most who may wait; null for no limit |
| `classes[].waitlist.freeMinutes` | number or null |   |   | Moved in late, for how many minutes they may still cancel for free, if set |
| `classes[].ages` | string or null | yes |   | Who it is for by age: "Ages 6 to 12", "16 and over"; null when for everyone |
| `classes[].adult` | object | yes |   | What it asks of an adult with a child, and what is ticked before booking |
| `classes[].adult.under` | integer or null | yes |   | Under this age an adult is with them; null: none |
| `classes[].adult.most` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many children one adult can bring |
| `classes[].adult.place` | boolean | yes |   | The adult needs a place too, booked with the child's |
| `classes[].adult.tick` | string or null | yes |   | The business's own words, ticked before booking |
| `classes[].watching` | string or null | yes |   | Anyone may come and watch, in the business's words; null when nothing is said |
| `classes[].needs` | object or null | yes |   | What somebody needs before they can book it; null when nothing |
| `classes[].needs.words` | string | yes |   | What it needs: "Needs Reformer Intro" |
| `classes[].needs.met` | boolean or null | yes |   | Whether the person asking, or the child they book for, has it; null when not known: nobody is signed in, or it depends on an age and no date of birth is held |
| `classes[].needs.message` | string or null | yes |   | When they do not have it: why, and what to do |
| `classes[].needs.from` | array of object | yes |   | Where they get it. Empty: they ask the business |
| `classes[].needs.from[].object` | string | yes |   | bookings.classtype, bookings.service |
| `classes[].needs.from[].id` | string | yes |   |   |
| `classes[].needs.from[].title` | string | yes |   |   |
| `classes[].askFirst` | boolean | yes |   | Nobody books it themselves: they ask for a place (askPlace) and staff say yes or no |
| `classes[].asked` | object or null | yes |   | Their ask for a place in it, or their child's; null when there is none to show |
| `classes[].asked.id` | string | yes |   |   |
| `classes[].asked.state` | `"asked"`, `"no"` | yes |   | asked: staff have not answered. no: they said no |
| `classes[].turnUp` | boolean | yes |   | Nobody books it: whoever comes is ticked in when they arrive (stage 173) |
| `classes[].cancelBy` | string or null | yes |   | Until when a place booked now may be cancelled in time, giving the class back (ISO 8601, as the host works it out); null when not known. Later a cancel is late. |
| `classes[].state` | `"scheduled"`, `"cancelled"` | yes |   | Cancelled: it is off, and is not booked |
| `classes[].running` | boolean | yes |   | It has started and not ended: it can no longer be booked |
| `classes[].cancelled` | object or null | yes |   | Only of a cancelled class |
| `classes[].cancelled.reason` | string or null | yes |   | What the business wrote for customers |
| `classes[].cancelled.next` | object or null | yes |   | The next class of its kind after it; null when none is on the timetable |
| `classes[].cancelled.next.id` | string | yes |   |   |
| `classes[].cancelled.next.startsAt` | string | yes |   |   |
| `classes[].cancelled.next.timeZone` | string or null | yes |   | The class's IANA time zone: show its times in this zone. |
| `classes[].standsInFor` | object or null | yes |   | Who usually takes it, when its staff member is standing in |
| `classes[].standsInFor.id` | string | yes |   |   |
| `classes[].standsInFor.name` | string or null | yes |   |   |
| `classes[].labels` | array of object | yes |   | The business's words |
| `classes[].labels[].id` | string | yes |   |   |
| `classes[].labels[].name` | string | yes |   |   |
| `classes[].online` | object or null | yes |   | Joined online; the link itself is joinLink's, for whoever is booked |
| `classes[].online.only` | boolean | yes |   | Online only; otherwise in the room or online |
| `classes[].online.opensAt` | string or null | yes |   | From when whoever is booked is given the link |
| `classes[].online.closesAt` | string or null | yes |   |   |
| `classes[].wetPlace` | string or null | yes |   | Where it moves in wet weather |
| `classes[].opensAt` | string or null | yes |   | When booking opens for the person asking, by the class's rules and the plan or pass they hold (ISO 8601); in the past once it is open, null when not known. |
| `asks` | object | yes |   |   |
| `asks.postcode` | boolean | yes |   |   |
| `asks.birthDate` | boolean | yes |   |   |
| `offers` | string | yes |   |   |
| `turnstile` | boolean | yes |   | Whether bookFree needs a Turnstile token |
| `shown` | string or null | yes |   | Pass back to bookFree |

### bookFree

Books somebody who has never been into one class, free: no card, nothing owed. A visitor gives their name, email, mobile and date of birth, and their yes or no to offers by text; a signed-in customer books as themselves. Refused (rule free_first) for someone who has been or has had theirs, and with a parent or guardian to book for anyone under 18.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `customer`, `public` |
| Kept from the audit log | `name`, `email`, `mobile`, `birthDate`, `postcode`, `turnstileToken`, `shown`, `website` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |
| `name` | string |   | max length 200 |   |
| `email` | string |   | max length 320 |   |
| `mobile` | string |   | max length 50 |   |
| `birthDate` | string (date) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))$` |   |
| `postcode` | string |   | max length 20 |   |
| `offers` | boolean |   |   | Their answer to `offers`; left out, not asked |
| `turnstileToken` | string |   | max length 4096 |   |
| `shown` | string |   | max length 200 | From freeClasses |
| `website` | string |   | max length 1000 | The hidden field a person leaves empty |

#### Output

No fields.

### payWith

What the signed-in customer, or a child linked to them, holds that can pay for a class: the one the host would use first, then the others, each with the classes left on it and when it ends. Pass the one they pick to `book` as holderId. Empty when nothing they hold pays for it: booking it says why. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string | yes | min length 1, max length 64 |   |
| `forPersonId` | string |   | min length 1, max length 64 | A child linked to them |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `options` | array of object | yes |   |   |
| `options[].id` | string | yes |   |   |
| `options[].title` | string or null | yes |   |   |
| `options[].left` | number or null | yes |   | Classes left on it; null is unlimited |
| `options[].until` | string or null | yes |   | When it ends; null: it goes on |

### withAdult

Whether somebody needs an adult with them in a class or a room, by the age set on it, and who can come: the adults linked to them (self: the caller), or anyone else by name. Ask before booking a child: the answer goes to book, buy, bookFor, bookRoom or roomFor as `adult`. needed is null when no date of birth is held. A customer asks about themselves or a child linked to them; staff about anyone they see. Read-only.

|  |  |
| --- | --- |
| Risk | `read` |
| Audiences | `staff`, `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `classId` | string |   | min length 1, max length 64 |   |
| `roomId` | string |   | min length 1, max length 64 | A room, with the day it is for |
| `day` | string (date) |   | pattern `^(?:(?:\d\d[2468][048]\|\d\d[13579][26]\|\d\d0[48]\|[02468][048]00\|[13579][26]00)-02-29\|\d{4}-(?:(?:0[13578]\|1[02])-(?:0[1-9]\|[12]\d\|3[01])\|(?:0[469]\|11)-(?:0[1-9]\|[12]\d\|30)\|(?:02)-(?:0[1-9]\|1\d\|2[0-8])))$` | With roomId, YYYY-MM-DD |
| `personId` | string |   | min length 1, max length 64 | Who it is for; a customer leaves it out for themselves |

#### Output

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `under` | integer or null | yes |   | Under this age an adult is with them; null: none |
| `most` | integer | yes | ≥ -9007199254740991, ≤ 9007199254740991 | How many children one adult can bring |
| `place` | boolean | yes |   | The adult needs a place too, booked with the child's |
| `tick` | string or null | yes |   | The business's own words, ticked before booking |
| `needed` | boolean or null | yes |   |   |
| `adults` | array of object | yes |   | The adults linked to them, the caller first |
| `adults[].personId` | string | yes |   |   |
| `adults[].name` | string | yes |   |   |
| `adults[].self` | boolean | yes |   |   |

### setAdult

Change which adult comes with a child on a booking made already: a class (kind class), one they have every week (weekly, with the classes already booked from it) or a room. adult is a linked adult's personId, or someone else's name. Where the adult needs a place, the new one's is booked and the other's given back, together. A customer changes their own and their children's; staff anyone's, and may pass a rule with anyway. `kept` are the weekly ones that stay as they were, because the new adult can't come to them.

|  |  |
| --- | --- |
| Risk | `write` |
| Audiences | `staff`, `customer` |

#### Input

| Field | Type | Required | Limits | Description |
| --- | --- | --- | --- | --- |
| `kind` | `"class"`, `"weekly"`, `"room"` |   | default `"class"` |   |
| `bookingId` | string | yes | min length 1, max length 64 | The booking, the weekly booking or the room booking |
| `adult` | object | yes |   | The adult coming with a child who is under the age one is needed at |
| `adult.personId` | string |   | min length 1, max length 64 | The adult on file: the caller, or another adult linked to that child |
| `adult.name` | string |   | min length 1, max length 80 | An adult not on file, by name |
| `adult.gear` | array of object |   | at most 20 | How the adult has each thing they need, where they need a place of their own |
| `adult.gear[].item` | string | yes | min length 1, max length 64 |   |
| `adult.gear[].way` | `"own"`, `"borrow"`, `"buy"`, `"none"` | yes |   |   |
| `anyway` | object |   |   | Go ahead although a rule says no (their age, no date of birth, no adult with a child, without what it needs first, on hold, outside what they can book, not who it is for, before booking opens or after it closes, or past a limit on how much one person books or how many one booking has: on hold and outside what they can book need a reason). Only a person on the staff, after being shown the rule; kept with the reason. |
| `anyway.rules` | array of `"ages"`, `"birth_date_needed"`, `"adult_needed"`, `"adult_full"`, `"adult_place"`, `"tick_needed"`, `"needs"`, `"person_on_hold"`, `"person_limited"`, `"who_can"`, `"not_open"`, `"closed"`, `"overlap"`, `"in_row"`, `"most_in_day"`, `"most_at_once"`, `"people_limit"` | yes | at least 1, at most 17 | The rules you were shown: each refusal's code. Any other rule still refuses |
| `anyway.reason` | string |   | max length 300 | Why, in your words |

#### Output

No fields.

## Automations

### roomBooked

**Room booked or moved.** When a room is booked or moved (by the customer, a parent or staff), emails the customer and their parents or guardians which and when, with an add-to-calendar file. Routine email: Room booking confirmations.

|  |  |
| --- | --- |
| Trigger | record on bookings.roombooking (created, updated) |
| Steps | `compose` Check it is still booked; `send` Email the customer (and their guardians) |
| Gatekeepers | `email-send` |

### roomCancelled

**Room booking cancelled by the business.** When the business cancels a room someone booked, emails the customer and their parents or guardians, and says what they get back. One the customer cancelled themselves sends nothing. Routine email: Room booking cancellations.

|  |  |
| --- | --- |
| Trigger | fieldChanged on bookings.roombooking, field state |
| Steps | `compose` Read what was cancelled; `send` Email the customer (and their guardians) |
| Gatekeepers | `email-send` |

### oneToOneBooked

**One to one booked or moved.** When a one to one is booked or moved (by the customer, a parent or staff), emails the customer and their parents or guardians what, when, where and who with, with an add-to-calendar file. Routine email: One to one confirmations.

|  |  |
| --- | --- |
| Trigger | record on bookings.appointment (created, updated) |
| Steps | `compose` Check it is still booked; `send` Email the customer (and their guardians) |
| Gatekeepers | `email-send` |

### oneToOneChanged

**One to one changed by the business.** When staff change who gives a booked one to one, emails the customer and their parents or guardians what it is now. Routine email: One to one changes.

|  |  |
| --- | --- |
| Trigger | fieldChanged on bookings.appointment, field staffMember |
| Steps | `compose` Check it is still booked; `send` Email the customer (and their guardians) |
| Gatekeepers | `email-send` |

### oneToOneAsked

**One to one with nobody to take it.** When the staff member of a booked one to one is away and staff ask the customer to pick another time, emails them and their parents or guardians. Routine email: One to one changes.

|  |  |
| --- | --- |
| Trigger | fieldChanged on bookings.appointment, field cover |
| Steps | `compose` Check it is still booked; `send` Email the customer (and their guardians) |
| Gatekeepers | `email-send` |

### oneToOneCancelled

**One to one cancelled by the business.** When the business cancels a one to one, emails the customer and their parents or guardians, and says what they get back. One the customer cancelled themselves sends nothing. Routine email: One to one cancellations.

|  |  |
| --- | --- |
| Trigger | fieldChanged on bookings.appointment, field state |
| Steps | `compose` Read what was cancelled; `send` Email the customer (and their guardians) |
| Gatekeepers | `email-send` |

### oneToOneReminder

**One to one reminder.** Before each booked one to one (24 hours by default), emails the customer and their parents or guardians a reminder. Routine email: One to one reminders.

|  |  |
| --- | --- |
| Trigger | dateRelative on bookings.appointment, field startsAt |
| Steps | `compose` Check it is still booked; `send` Email the customer (and their guardians) |
| Gatekeepers | `email-send` |

### bookingConfirmed

**Booking confirmed.** When a booking becomes booked (made by the customer, a parent or staff; a drop-in paid for; moved in from the waitlist; or moved to another class), emails the customer and their parents or guardians the class, its time and room, with an add-to-calendar file (a move also takes the old class off the calendar). Routine email: Booking confirmations.

|  |  |
| --- | --- |
| Trigger | record on bookings.booking (created, updated) |
| Steps | `compose` Check the booking is still booked; `send` Email the customer (and their guardians) |
| Gatekeepers | `email-send` |

### waitlistAsked

**Asked about a place.** When a place comes free and the next person on the waitlist is asked if they want it (or staff offer them one), tells them until when they can say yes. Only where the business has people asked. Routine email: Asked about a place.

|  |  |
| --- | --- |
| Trigger | fieldChanged on bookings.booking, field askedAt |
| Steps | `compose` Check they have not answered yet; `send` Tell the customer (and their guardians) |
| Gatekeepers | `email-send` |

### placeRefused

**A place asked for and not given.** When staff say no to someone who asked for a place in a class, emails the customer and their parents or guardians. A yes books them, and Booking confirmed tells them. Routine email: Answers to asking for a place.

|  |  |
| --- | --- |
| Trigger | fieldChanged on bookings.ask, field state |
| Steps | `compose` Check the answer is still no; `send` Email the customer (and their guardians) |
| Gatekeepers | `email-send` |

### waitlistPassedOver

**Passed over on the waitlist.** When a place came free but the next person could not be booked (nothing they hold could pay for it, their bookings are on hold, their age), emails them why; and when somebody asked did not say yes in time, that the place went on. They stay on the waitlist. Routine email: Waitlist news.

|  |  |
| --- | --- |
| Trigger | fieldChanged on bookings.booking, field passedOverReason |
| Steps | `compose` Read why they were passed over; `send` Email the customer (and their guardians) |
| Gatekeepers | `email-send` |

### weeklyBooking

**Weekly booking not booked, or nearly out of classes.** When a class someone has every week could not be booked, went on its waiting list or was at another time this week, emails them why (once, not every week, while nothing they hold covers it or they are without what it needs); and when it was booked with a pass that has two classes left, says so. Routine email: Weekly bookings.

|  |  |
| --- | --- |
| Trigger | fieldChanged on bookings.repeat, field lastAt |
| Steps | `compose` Read what came of it; `send` Email the customer (and their guardians) |
| Gatekeepers | `email-send` |

### weeklyClassMoved

**Weekly booking's class moved.** When a class someone has every week is no longer on at its time, asks them whether to book the new time every week, or tells them it has finished. Nothing is booked until they say. Routine email: Weekly bookings.

|  |  |
| --- | --- |
| Trigger | fieldChanged on bookings.repeat, field state |
| Steps | `compose` Read the new time; `send` Email the customer (and their guardians) |
| Gatekeepers | `email-send` |

### placeFree

**A place free to whoever takes it first.** When a place comes free that is kept for nobody, tells everyone still waiting: whoever says yes first gets it. That is every place once a class's waitlist has stopped (2 hours before by default), and before then where the business tells everyone at once. Routine email: Waitlist news.

|  |  |
| --- | --- |
| Trigger | fieldChanged on bookings.booking, field toldAt |
| Steps | `compose` Check the place is still free; `send` Email the customer (and their guardians) |
| Gatekeepers | `email-send` |

### placeAlert

**A place opened in a full class.** Tells whoever turned on the bell on a full class that a place is free. They are not on the waitlist and are not booked in. Routine email: Place alerts.

|  |  |
| --- | --- |
| Trigger | fieldChanged on bookings.placebell, field toldAt |
| Steps | `compose` Check the place is still free; `send` Email the customer (and their guardians) |
| Gatekeepers | `email-send` |

### classChanged

**Class time or room changed.** When staff change a scheduled class's time, day, end or room (one class, or a series from a date), emails everyone booked or waiting what it is now, with an updated add-to-calendar file; several changes within two minutes make one email. A change of staff member is told by its own automation, when the business chose to. Routine email: Class changes.

|  |  |
| --- | --- |
| Trigger | record on bookings.class (updated) |
| Steps | `note` Note what changed; `settle` ; `compose` Read who is booked or waiting; `send` Email each customer (and their guardians); `release` Give up the class's turn |
| Gatekeepers | `email-send` |

### coachChanged

**Staff member of a class changed.** When somebody else takes a scheduled class, emails everyone booked who takes it now, only when the business chose to tell them (Tell people booked when the staff member changes: off to begin with). Several changes within two minutes make one email, and one changed back makes none. Routine email: Staff member changes.

|  |  |
| --- | --- |
| Trigger | record on bookings.class (updated) |
| Steps | `note` Note who took it before, if people are told; `settle` ; `compose` Read who is booked; `send` Email each customer (and their guardians); `release` Give up the class's turn |
| Gatekeepers | `email-send` |

### classCancelled

**Class cancelled by the business.** When the business cancels a class (staff, a closure, or a series ended), emails everyone whose booking it cancelled: the class, the reason, that nothing was used from their membership or pass, and for a paid drop-in that the money goes back to their card once approved. Routine email: Class cancellations.

|  |  |
| --- | --- |
| Trigger | fieldChanged on bookings.class, field state |
| Steps | `compose` Read the bookings the cancel cancelled, and the next class like it; `send` Email each customer (and their guardians) |
| Gatekeepers | `email-send` |

### missSettled

**Late cancel or no-show.** Once a class has started (a no-show, half an hour after it ends), emails whoever cancelled late or did not come what it cost: a fee, one of their free ones, or, where too many stop people booking ahead, the class it used. Nothing for one that doesn't count, and nothing when the business has set none of these. Routine email: Late cancels and no-shows.

|  |  |
| --- | --- |
| Trigger | fieldChanged on bookings.booking, field missOutcome |
| Steps | `compose` Read what it came to; `send` Email the customer (and their guardians) |
| Gatekeepers | `email-send` |

### classReminder

**Class reminder.** Before each scheduled class (3 hours by default: the class type's reminder, else the organisation's), emails everyone booked into it a reminder of the time and room, and a visitor who paid for a place that staff have not yet confirmed. Routine email: Class reminders.

|  |  |
| --- | --- |
| Trigger | dateRelative on bookings.class, field startsAt |
| Steps | `compose` Read who is booked, and when a place nobody checks in to is given away; `send` Email each customer (and their guardians) |
| Gatekeepers | `email-send` |

### placeGivenAway

**Place given away.** When somebody has not checked in by the time the business gives places away, tells them and their parents or guardians that theirs has gone, and whether it counts as a no-show. Routine email: Places given away.

|  |  |
| --- | --- |
| Trigger | fieldChanged on bookings.booking, field state |
| Steps | `compose` Check the place is still given away; `send` Email the customer (and their guardians) |
| Gatekeepers | `email-send` |

### smallClassAsked

**Too few people on a class.** At the time the business looks at how many are booked, when a class has fewer than it needs and staff are asked, tells the admins in the app, so someone calls it off or keeps it. Nothing where such a class is cancelled by itself.

|  |  |
| --- | --- |
| Trigger | dateRelative on bookings.class, field startsAt |
| Steps | `check` Count who is booked; `notify` Tell the admins |

### dropInOrder

**Drop-in paid or refunded.** When a visitor pays for a class that staff still have to confirm (their address matches several people on file), emails them at the order's address that their place is held; when the refund of a paid drop-in has been made, emails the person who paid that their money is back. Routine email: Drop-in payments and refunds.

|  |  |
| --- | --- |
| Trigger | fieldChanged on order, field state |
| Steps | `compose` Find the drop-in the order paid for; `send` Email the person who paid |
| Gatekeepers | `email-send` |

### noAttendanceTaken

**No attendance taken.** An hour after a class ends, when people were booked but nobody on it was ticked as come or marked as not come, tells the admins in the app, so someone takes the list (no-shows are only written for a class whose list was taken).

|  |  |
| --- | --- |
| Trigger | dateRelative on bookings.class, field endsAt |
| Steps | `check` Count who was booked and who was marked; `notify` Tell the admins |

### coachWordsWaiting

**Staff member wrote words to check.** When a staff member writes what their page says about them and the business checks those first, tells the admins in the app, so somebody reads them. Customers read the page as it was until then.

|  |  |
| --- | --- |
| Trigger | fieldChanged on bookings.staffmember, field bioWaiting |
| Steps | `notify` Tell the admins |

### feedbackAfterClass

**Feedback after a class.** A few hours after a customer is ticked as come (the feedback setting, 3 hours by default), when a feedback form is chosen, emails them (or a child's parents or guardians) a link to it that works once and for a week. The host makes the link, sends it at most once a month to a customer, and never to someone who stopped these emails. Routine email: Feedback after a class.

|  |  |
| --- | --- |
| Trigger | dateRelative on bookings.booking, field markedAt |
| Steps | `compose` Check a feedback form is chosen and they came; `send` Email the customer (or their guardians) the form's link |
| Gatekeepers | `email-send` |

### makeUpEnding

**Tell people their make-up class is running out.** Every morning, emails each customer (and their parents or guardians) who has a make-up class they haven't used: one that ends in 3 days, with a link to book, and one that ended yesterday, to say it is gone. Routine email: Make-up classes running out.

|  |  |
| --- | --- |
| Trigger | schedule, 0 9 * * * |
| Steps | `decide` Find the unused make-ups that end in 3 days, or ended yesterday; `send` Email each customer (and their guardians) |
| Gatekeepers | `email-send` |

### weeklyTimesBooked

**Book one to ones kept every week.** Each hour, books the weeks whose booking has opened for every client a staff member keeps the same time for, from their pass or membership. A week the staff member is away or the business is closed is left out.

|  |  |
| --- | --- |
| Trigger | schedule, 7 * * * * |
| Steps | `find` Find the times kept; `book1` Book each week that has opened, part 1 of 10; `book2` Book each week that has opened, part 2 of 10; `book3` Book each week that has opened, part 3 of 10; `book4` Book each week that has opened, part 4 of 10; `book5` Book each week that has opened, part 5 of 10; `book6` Book each week that has opened, part 6 of 10; `book7` Book each week that has opened, part 7 of 10; `book8` Book each week that has opened, part 8 of 10; `book9` Book each week that has opened, part 9 of 10; `book10` Book each week that has opened, part 10 of 10 |

### weeklyTimeSaid

**One to one kept every week, or stopped.** When a staff member keeps a client the same time every week, or it is stopped by the business or because they paused, emails them. One the customer stopped themselves sends nothing. Routine email: One to ones every week.

|  |  |
| --- | --- |
| Trigger | record on bookings.weeklytime (created, updated) |
| Steps | `compose` Read what was kept or stopped; `send` Email the customer (and their guardians) |
| Gatekeepers | `email-send` |

### weeklyWeekMissed

**One to one week not booked.** When a week of a time kept for somebody could not be booked, emails them why, once: the staff member is away, the business is closed, the time was not free, or nothing they hold pays. Routine email: One to one weeks not booked.

|  |  |
| --- | --- |
| Trigger | record on bookings.weeklymiss (created) |
| Steps | `compose` Read which week and why; `send` Email the customer (and their guardians) |
| Gatekeepers | `email-send` |

### coachAsked

**Asked about a staff member.** When somebody asks for a different staff member, or for one to be theirs, tells the admins in the app that there is something to answer. The notice names nobody, so a staff member who is an admin does not learn it is about them.

|  |  |
| --- | --- |
| Trigger | record on bookings.coachask (created) |
| Steps | `notify` Tell the admins |

### reviewsDue

**Regular reviews worked out.** Each morning, works out when everybody on a plan with a regular review is due their next one.

|  |  |
| --- | --- |
| Trigger | schedule, 20 4 * * * |
| Steps | `refresh` Work out each review |

### reviewBooked

**Regular review booked or done.** When a one to one that is a regular review is booked, moved, cancelled or done, works out when that person's next is due.

|  |  |
| --- | --- |
| Trigger | record on bookings.appointment (created, updated) |
| Steps | `refresh` Work out their next review |

## Regular reviews with a plan

A one to one that people on the plans chosen are due every few weeks. On only while [memberships](/packs/memberships/) is installed and on.

## Gear from the shop

Gear a class needs can be bought with the booking, at the shop's price, or borrowed while there is one left. On only while [shop](/packs/shop/) is installed and on.

## Prices for some plans

Says which plans a class's or a service's price for people on a plan is for. On only while [memberships](/packs/memberships/) is installed and on.

## Gear that comes with a plan

Gear is free to borrow or buy for whoever holds one of the plans chosen. On only while [memberships](/packs/memberships/) is installed and on.

## Dashboards

| Dashboard | Label | Widgets |
| --- | --- | --- |
| `bookings` |   | 11 |

## Core operations it may call

The operations its code may call through `ctx.ops`, as its manifest asks for them.

- [`order.onPlan`](/reference/operations/order/#orderonplan)
- [`order.startHeld`](/reference/operations/order/#orderstartheld)
- [`order.letGo`](/reference/operations/order/#orderletgo)
- [`public.list`](/reference/operations/public/#publiclist)
- [`public.get`](/reference/operations/public/#publicget)
- [`capacity.get`](/reference/operations/capacity/#capacityget)
- [`capacity.entry`](/reference/operations/capacity/#capacityentry)
- [`capacity.clashes`](/reference/operations/capacity/#capacityclashes)
- [`circle.going`](/reference/operations/circle/#circlegoing)
- [`repeat.may`](/reference/operations/repeat/#repeatmay)
- [`repeat.left`](/reference/operations/repeat/#repeatleft)
- [`duplicate.check`](/reference/operations/duplicate/#duplicatecheck)
- [`waitlist.position`](/reference/operations/waitlist/#waitlistposition)
- [`waitlist.answer`](/reference/operations/waitlist/#waitlistanswer)
- [`waitlist.offer`](/reference/operations/waitlist/#waitlistoffer)
- [`waitlist.moveUp`](/reference/operations/waitlist/#waitlistmoveup)
- [`me.family`](/reference/operations/me/#mefamily)
- [`person.link.list`](/reference/operations/person/#personlinklist)
- [`order.get`](/reference/operations/order/#orderget)
- [`extensionSettings.list`](/reference/operations/extensionsettings/#extensionsettingslist)
- [`notification.send`](/reference/operations/notification/#notificationsend)
- [`agreement.listHealthNotes`](/reference/operations/agreement/#agreementlisthealthnotes)
- [`capacity.kept`](/reference/operations/capacity/#capacitykept)
- [`state.ahead`](/reference/operations/state/#stateahead)
- [`person.listMarks`](/reference/operations/person/#personlistmarks)
- [`visit.stopped`](/reference/operations/visit/#visitstopped)
- [`care.listMarks`](/reference/operations/care/#carelistmarks)
- [`person.careOnList`](/reference/operations/person/#personcareonlist)
- [`person.may`](/reference/operations/person/#personmay)
- [`ages.adults`](/reference/operations/ages/#agesadults)
- [`staffing.free`](/reference/operations/staffing/#staffingfree)
- [`staffing.week`](/reference/operations/staffing/#staffingweek)
- [`staffing.awayList`](/reference/operations/staffing/#staffingawaylist)
- [`allowance.options`](/reference/operations/allowance/#allowanceoptions)
- [`allowance.makeUp`](/reference/operations/allowance/#allowancemakeup)
- [`intake.firstOpen`](/reference/operations/intake/#intakefirstopen)
- [`intake.firstBook`](/reference/operations/intake/#intakefirstbook)
- [`allowance.list`](/reference/operations/allowance/#allowancelist)
- [`settings.timezone`](/reference/operations/settings/#settingstimezone)
- [`staffing.qualify`](/reference/operations/staffing/#staffingqualify)
- [`staffing.qualifications`](/reference/operations/staffing/#staffingqualifications)
- [`staffing.hours.list`](/reference/operations/staffing/#staffinghourslist)
- [`outside.classes`](/reference/operations/outside/#outsideclasses)
- [`openingHours.day.get`](/reference/operations/openinghours/#openinghoursdayget)
- [`location.list`](/reference/operations/location/#locationlist)
- [`location.values.at`](/reference/operations/location/#locationvaluesat)
- [`staffing.certificates.shown`](/reference/operations/staffing/#staffingcertificatesshown)
- [`extensionSettings.mine`](/reference/operations/extensionsettings/#extensionsettingsmine)
- [`bring.options`](/reference/operations/bring/#bringoptions)
- [`wording.numbers`](/reference/operations/wording/#wordingnumbers)
- [`needs.choices`](/reference/operations/needs/#needschoices)
- [`needs.check`](/reference/operations/needs/#needscheck)
- [`rooms.free`](/reference/operations/rooms/#roomsfree)
- [`rooms.passes`](/reference/operations/rooms/#roomspasses)
- [`rooms.week`](/reference/operations/rooms/#roomsweek)
- [`rooms.check`](/reference/operations/rooms/#roomscheck)
- [`misses.preview`](/reference/operations/misses/#missespreview)
- [`misses.terms`](/reference/operations/misses/#missesterms)
- [`misses.mine`](/reference/operations/misses/#missesmine)
- [`misses.letOff`](/reference/operations/misses/#missesletoff)
- [`order.settings.get`](/reference/operations/order/#ordersettingsget)

Host modules it asks for: `ops`, `routine-mail`, `email-send`, `storage`.
