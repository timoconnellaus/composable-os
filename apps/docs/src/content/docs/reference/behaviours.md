---
title: "Behaviours"
description: "What an object may declare, enforced by the host in the write's own batch."
editUrl: false
---

A behaviour is a declarative rule set an object opts into in its manifest, enforced by the host in the same batch as the write, for every actor (ADR 0404). A pack composes behaviours; it never hooks writes. This list is read from `ObjectSpec` in `packages/sdk/src/contract.ts`, with the declarations that open records to customers and the public.

## stages

A pipeline-like stage behaviour (see StagesSpec).

Declared as `stages: StagesSpec` on an object. Declared by: [`deals.deal`](/packs/deals/data-model/), [`jobs.job`](/packs/jobs/data-model/), [`pipelines.card`](/packs/pipelines/data-model/).

## capacity

A limited number of places, never given out twice (see CapacitySpec, ADR 0430).

Declared as `capacity: CapacitySpec` on an object. Declared by: [`bookings.class`](/packs/bookings/data-model/), [`ticketing.event`](/packs/ticketing/data-model/), [`ticketing.tickettype`](/packs/ticketing/data-model/).

## sellable

Something that can be bought, and what a paid line grants (see SellableSpec, ADR 0435).

Declared as `sellable: SellableSpec` on an object. Declared by: [`bookings.roombooking`](/packs/bookings/data-model/), [`bookings.booking`](/packs/bookings/data-model/), [`bookings.appointment`](/packs/bookings/data-model/), [`community.entry`](/packs/community/data-model/), [`courses.course`](/packs/courses/data-model/), [`courses.bundle`](/packs/courses/data-model/), [`courses.plan`](/packs/courses/data-model/), [`memberships.plan`](/packs/memberships/data-model/), [`memberships.passtype`](/packs/memberships/data-model/), [`shop.variant`](/packs/shop/data-model/), [`shop.delivery`](/packs/shop/data-model/), [`ticketing.tickettype`](/packs/ticketing/data-model/).

## stock

Things counted on a shelf, sold from a ledger the host keeps (see StockSpec, ADR 0680).

Declared as `stock: StockSpec` on an object. Declared by: [`shop.variant`](/packs/shop/data-model/), [`stockkeeping.part`](/packs/stockkeeping/data-model/).

## stockMoves

A record's state moves stock: received adds, a write-off removes, a count sets (see StockMovesSpec, ADR 0681).

Declared as `stockMoves: StockMovesSpec` on an object. Declared by: [`stockkeeping.use`](/packs/stockkeeping/data-model/), [`stockkeeping.putback`](/packs/stockkeeping/data-model/), [`stockkeeping.countline`](/packs/stockkeeping/data-model/), [`stockkeeping.transferline`](/packs/stockkeeping/data-model/), [`stockkeeping.arrivalline`](/packs/stockkeeping/data-model/), [`stockkeeping.unreceiveline`](/packs/stockkeeping/data-model/).

## allowance

Uses a record holds (a pass, a membership), or a record that spends one (a booking): see AllowanceSpec, ADRs 0493 and 0494. The host counts and refuses a spend past the limit.

Declared as `allowance: AllowanceSpec` on an object. Declared by: [`bookings.roombooking`](/packs/bookings/data-model/), [`bookings.booking`](/packs/bookings/data-model/), [`bookings.makeup`](/packs/bookings/data-model/), [`bookings.appointment`](/packs/bookings/data-model/), [`bookings.freesession`](/packs/bookings/data-model/), [`memberships.membership`](/packs/memberships/data-model/), [`memberships.pass`](/packs/memberships/data-model/).

## discount

Records that are discounts (see DiscountSpec, ADR 0693): a code or a member's price, worked out by the host when it prices an order, one deal per order, limits kept by the database.

Declared as `discount: DiscountSpec` on an object. Declared by: [`offers.discount`](/packs/offers/data-model/).

## agreements

An agreement point (see AgreementsSpec, ADR 0641): where a business may need a person to have agreed to its documents first. The business attaches the documents; the pack names the place. With `record` (ADR 0753), a record point asked for each record: its customer accepts exactly what they were shown, which is then held.

Declared as `agreements: AgreementsSpec` on an object. Declared by: [`bookings.booking`](/packs/bookings/data-model/), [`bookings.appointment`](/packs/bookings/data-model/), [`courses.course`](/packs/courses/data-model/), [`courses.bundle`](/packs/courses/data-model/), [`courses.plan`](/packs/courses/data-model/), [`courses.enrolment`](/packs/courses/data-model/), [`jobs.job`](/packs/jobs/data-model/), [`jobs.variation`](/packs/jobs/data-model/), [`memberships.plan`](/packs/memberships/data-model/), [`memberships.passtype`](/packs/memberships/data-model/), [`memberships.pass`](/packs/memberships/data-model/), [`shop.variant`](/packs/shop/data-model/), [`ticketing.tickettype`](/packs/ticketing/data-model/), [`ticketing.ticket`](/packs/ticketing/data-model/).

## ages

Who it is for by age (see AgesSpec, ADR 2041): the fields that hold its youngest and oldest age. Checked when someone buys it, and on the records that name it with `agesOf`.

Declared as `ages: AgesSpec` on an object. Declared by: [`bookings.classtype`](/packs/bookings/data-model/), [`bookings.room`](/packs/bookings/data-model/), [`bookings.service`](/packs/bookings/data-model/), [`community.challenge`](/packs/community/data-model/), [`memberships.plan`](/packs/memberships/data-model/), [`memberships.passtype`](/packs/memberships/data-model/), [`offers.discount`](/packs/offers/data-model/), [`ticketing.tickettype`](/packs/ticketing/data-model/).

## agesOf

A record checked against the ages of what it is for (see AgesOfSpec, ADR 2041): a booking against its class's type, on the day of the class. The host refuses it for every caller.

Declared as `agesOf: AgesOfSpec` on an object. Declared by: [`bookings.roombooking`](/packs/bookings/data-model/), [`bookings.booking`](/packs/bookings/data-model/), [`bookings.ask`](/packs/bookings/data-model/), [`bookings.appointment`](/packs/bookings/data-model/), [`community.entry`](/packs/community/data-model/), [`memberships.pass`](/packs/memberships/data-model/).

## gear

A thing people need (see GearSpec, ADR 2390): must have or nice to have; own, borrow or buy.

Declared as `gear: GearSpec` on an object. Declared by: [`bookings.gear`](/packs/bookings/data-model/).

## bring

What people should bring and know before it (see BringSpec, ADR 2390).

Declared as `bring: BringSpec` on an object. Declared by: [`bookings.classtype`](/packs/bookings/data-model/), [`bookings.room`](/packs/bookings/data-model/), [`bookings.service`](/packs/bookings/data-model/), [`ticketing.event`](/packs/ticketing/data-model/).

## bringOf

A record that keeps what its person said about the gear (see BringOfSpec, ADR 2390). The host asks before a customer books, works out every price and writes them.

Declared as `bringOf: BringOfSpec` on an object. Declared by: [`bookings.roombooking`](/packs/bookings/data-model/), [`bookings.booking`](/packs/bookings/data-model/), [`bookings.appointment`](/packs/bookings/data-model/).

## guests

Members may bring somebody to it (see GuestsSpec, ADR 2410). Shipped extensions only.

Declared as `guests: GuestsSpec` on an object. Declared by: [`bookings.roombooking`](/packs/bookings/data-model/), [`bookings.booking`](/packs/bookings/data-model/).

## whoCan

Who can have it (see WhoCanSpec, ADR 2300): new people, people coming back, locals, people with proof, families, people on a plan. Asked by the host when someone buys it.

Declared as `whoCan: WhoCanSpec` on an object. Declared by: [`community.challenge`](/packs/community/data-model/), [`memberships.plan`](/packs/memberships/data-model/), [`memberships.price`](/packs/memberships/data-model/), [`memberships.passtype`](/packs/memberships/data-model/), [`offers.discount`](/packs/offers/data-model/), [`ticketing.tickettype`](/packs/ticketing/data-model/).

## joined

A record of it means its person has been here (see JoinedSpec, ADR 2300): a membership, a pass, a class attended. New and coming back are read from it.

Declared as `joined: JoinedSpec` on an object. Declared by: [`bookings.booking`](/packs/bookings/data-model/), [`bookings.appointment`](/packs/bookings/data-model/), [`memberships.membership`](/packs/memberships/data-model/), [`memberships.pass`](/packs/memberships/data-model/).

## freeFirst

Somebody new may book one free, once (see FreeFirstSpec, ADR 2470). Shipped extensions only.

Declared as `freeFirst: FreeFirstSpec` on an object. Declared by: [`bookings.booking`](/packs/bookings/data-model/).

## counted

A record of it is something its person did (see CountedSpec, ADR 2440): a class attended, a workout done, a test's result. A `tally`, of any extension, may count it.

Declared as `counted: CountedSpec` on an object. Declared by: [`bookings.booking`](/packs/bookings/data-model/), [`programs.session`](/packs/programs/data-model/), [`programs.result`](/packs/programs/data-model/).

## tally

A record of it puts its person in something with a start and an end (see TallySpec, ADR 2440): a place in a challenge. The host counts what they did and says who sees whose. Only shipped extensions and an org's own may declare it.

Declared as `tally: TallySpec` on an object. Declared by: [`community.entry`](/packs/community/data-model/).

## needs

What someone must have first (see NeedsSpec, ADR 2170): the field that holds it. Checked when someone buys it, and on the records that name it with `agesOf`.

Declared as `needs: NeedsSpec` on an object. Declared by: [`bookings.classtype`](/packs/bookings/data-model/), [`bookings.room`](/packs/bookings/data-model/), [`bookings.service`](/packs/bookings/data-model/), [`memberships.plan`](/packs/memberships/data-model/), [`memberships.passtype`](/packs/memberships/data-model/), [`ticketing.event`](/packs/ticketing/data-model/), [`ticketing.tickettype`](/packs/ticketing/data-model/).

## needed

A record of it is something a person can have and something else can need (see NeededSpec, ADR 2170): a level, a skill. Names the records that say who has it.

Declared as `needed: NeededSpec` on an object. Declared by: [`levels.level`](/packs/levels/data-model/), [`levels.skill`](/packs/levels/data-model/), [`levels.grading`](/packs/levels/data-model/).

## certificate

A record of it is a certificate its customer can open and save (see CertificateSpec, ADR 2351): a level reached. Drawn from the record each time, and never stored.

Declared as `certificate: CertificateSpec` on an object. Declared by: [`levels.standing`](/packs/levels/data-model/).

## healthNotes

A health-note list (see HealthNotesSpec, ADR 0643): this object's records make a list staff read (a class's bookings), on which the host may mark a yes on someone's health form.

Declared as `healthNotes: HealthNotesSpec` on an object. Declared by: [`bookings.booking`](/packs/bookings/data-model/).

## personRules

Records that book a Person (see PersonRulesSpec, ADR 2060): the host asks whether they may book now (on hold, or limited) before one is made, whoever makes it. Shipped extensions only.

Declared as `personRules: PersonRulesSpec` on an object. Declared by: [`bookings.roombooking`](/packs/bookings/data-model/), [`bookings.booking`](/packs/bookings/data-model/), [`bookings.ask`](/packs/bookings/data-model/), [`bookings.appointment`](/packs/bookings/data-model/).

## states

A fixed state machine (see StatesSpec, ADR 0425). An object has stages or states, not both.

Declared as `states: StatesSpec` on an object. Declared by: [`bookings.roombooking`](/packs/bookings/data-model/), [`bookings.roomblock`](/packs/bookings/data-model/), [`bookings.series`](/packs/bookings/data-model/), [`bookings.class`](/packs/bookings/data-model/), [`bookings.classcoach`](/packs/bookings/data-model/), [`bookings.booking`](/packs/bookings/data-model/), [`bookings.makeup`](/packs/bookings/data-model/), [`bookings.repeat`](/packs/bookings/data-model/), [`bookings.ask`](/packs/bookings/data-model/), [`bookings.appointment`](/packs/bookings/data-model/), [`bookings.weeklytime`](/packs/bookings/data-model/), [`bookings.freesession`](/packs/bookings/data-model/), [`bookings.coachask`](/packs/bookings/data-model/), [`bookings.review`](/packs/bookings/data-model/), [`community.challenge`](/packs/community/data-model/), [`community.entry`](/packs/community/data-model/), [`courses.enrolment`](/packs/courses/data-model/), [`equipment.item`](/packs/equipment/data-model/), [`equipment.fault`](/packs/equipment/data-model/), [`equipment.plan`](/packs/equipment/data-model/), [`equipment.maintenance`](/packs/equipment/data-model/), [`feedback.comment`](/packs/feedback/data-model/), [`forms.form`](/packs/forms/data-model/), [`forms.submission`](/packs/forms/data-model/), [`jobs.visit`](/packs/jobs/data-model/), [`jobs.assignment`](/packs/jobs/data-model/), [`jobs.line`](/packs/jobs/data-model/), [`jobs.variation`](/packs/jobs/data-model/), [`jobs.service`](/packs/jobs/data-model/), [`jobs.labourtime`](/packs/jobs/data-model/), [`levels.standing`](/packs/levels/data-model/), [`levels.done`](/packs/levels/data-model/), [`levels.grading`](/packs/levels/data-model/), [`levels.invitation`](/packs/levels/data-model/), [`levels.result`](/packs/levels/data-model/), [`memberships.membership`](/packs/memberships/data-model/), [`memberships.pass`](/packs/memberships/data-model/), [`offers.discount`](/packs/offers/data-model/), [`programs.assignment`](/packs/programs/data-model/), [`programs.session`](/packs/programs/data-model/), [`programs.updatedue`](/packs/programs/data-model/), [`reviews.ask`](/packs/reviews/data-model/), [`reviews.review`](/packs/reviews/data-model/), [`rostering.dutyseries`](/packs/rostering/data-model/), [`rostering.shift`](/packs/rostering/data-model/), [`shop.variant`](/packs/shop/data-model/), [`shop.shipment`](/packs/shop/data-model/), [`shop.hire`](/packs/shop/data-model/), [`shop.hireunit`](/packs/shop/data-model/), [`shop.loan`](/packs/shop/data-model/), [`shop.wanted`](/packs/shop/data-model/), [`stockkeeping.stocktake`](/packs/stockkeeping/data-model/), [`stockkeeping.use`](/packs/stockkeeping/data-model/), [`stockkeeping.putback`](/packs/stockkeeping/data-model/), [`stockkeeping.transfer`](/packs/stockkeeping/data-model/), [`stockkeeping.arrival`](/packs/stockkeeping/data-model/), [`stockkeeping.unreceive`](/packs/stockkeeping/data-model/), [`ticketing.event`](/packs/ticketing/data-model/), [`ticketing.ask`](/packs/ticketing/data-model/), [`ticketing.ticket`](/packs/ticketing/data-model/).

## claims

A capacity claimant (see ClaimsSpec, ADR 0501): the record's own states hold, take and give back one place on the record its relation `on` points to (a booking on its class).

Declared as `claims: ClaimsSpec` on an object. Declared by: [`bookings.booking`](/packs/bookings/data-model/).

## unique

Uniqueness among live records in some states (see UniqueSpec, ADR 0502): one active booking per Person per class. Refused by the database for every actor.

Declared as `unique: readonly UniqueSpec[]` on an object. Declared by: [`bookings.stream`](/packs/bookings/data-model/), [`bookings.label`](/packs/bookings/data-model/), [`bookings.gear`](/packs/bookings/data-model/), [`bookings.staffmember`](/packs/bookings/data-model/), [`bookings.classcoach`](/packs/bookings/data-model/), [`bookings.stopped`](/packs/bookings/data-model/), [`bookings.booking`](/packs/bookings/data-model/), [`bookings.placebell`](/packs/bookings/data-model/), [`bookings.repeat`](/packs/bookings/data-model/), [`bookings.ask`](/packs/bookings/data-model/), [`bookings.serviceextra`](/packs/bookings/data-model/), [`bookings.weeklytime`](/packs/bookings/data-model/), [`bookings.weeklymiss`](/packs/bookings/data-model/), [`bookings.freesession`](/packs/bookings/data-model/), [`bookings.clientcoach`](/packs/bookings/data-model/), [`bookings.coachask`](/packs/bookings/data-model/), [`bookings.review`](/packs/bookings/data-model/), [`community.member`](/packs/community/data-model/), [`community.like`](/packs/community/data-model/), [`community.message`](/packs/community/data-model/), [`community.messagelike`](/packs/community/data-model/), [`community.chatmark`](/packs/community/data-model/), [`community.report`](/packs/community/data-model/), [`community.block`](/packs/community/data-model/), [`community.profile`](/packs/community/data-model/), [`community.entry`](/packs/community/data-model/), [`courses.review`](/packs/courses/data-model/), [`courses.progress`](/packs/courses/data-model/), [`equipment.item`](/packs/equipment/data-model/), [`equipment.fault`](/packs/equipment/data-model/), [`jobs.job`](/packs/jobs/data-model/), [`jobs.visit`](/packs/jobs/data-model/), [`jobs.assignment`](/packs/jobs/data-model/), [`jobs.photo`](/packs/jobs/data-model/), [`jobs.line`](/packs/jobs/data-model/), [`jobs.variation`](/packs/jobs/data-model/), [`jobs.price`](/packs/jobs/data-model/), [`jobs.order`](/packs/jobs/data-model/), [`jobs.service`](/packs/jobs/data-model/), [`jobs.crewteam`](/packs/jobs/data-model/), [`jobs.crewmember`](/packs/jobs/data-model/), [`jobs.labourtime`](/packs/jobs/data-model/), [`levels.standing`](/packs/levels/data-model/), [`levels.done`](/packs/levels/data-model/), [`levels.grading`](/packs/levels/data-model/), [`levels.invitation`](/packs/levels/data-model/), [`levels.result`](/packs/levels/data-model/), [`pipelines.card`](/packs/pipelines/data-model/), [`pipelines.source`](/packs/pipelines/data-model/), [`programs.exercise`](/packs/programs/data-model/), [`programs.program`](/packs/programs/data-model/), [`programs.keydate`](/packs/programs/data-model/), [`programs.session`](/packs/programs/data-model/), [`programs.position`](/packs/programs/data-model/), [`programs.phase`](/packs/programs/data-model/), [`programs.libraryitem`](/packs/programs/data-model/), [`programs.log`](/packs/programs/data-model/), [`programs.workout`](/packs/programs/data-model/), [`programs.goal`](/packs/programs/data-model/), [`programs.test`](/packs/programs/data-model/), [`programs.result`](/packs/programs/data-model/), [`programs.bodynumber`](/packs/programs/data-model/), [`programs.scan`](/packs/programs/data-model/), [`programs.target`](/packs/programs/data-model/), [`programs.updatedue`](/packs/programs/data-model/), [`programs.updateanswer`](/packs/programs/data-model/), [`reviews.ask`](/packs/reviews/data-model/), [`rostering.dayoff`](/packs/rostering/data-model/), [`shop.loan`](/packs/shop/data-model/), [`shop.wanted`](/packs/shop/data-model/), [`stockkeeping.holder`](/packs/stockkeeping/data-model/), [`stockkeeping.stocktake`](/packs/stockkeeping/data-model/), [`stockkeeping.use`](/packs/stockkeeping/data-model/), [`stockkeeping.putback`](/packs/stockkeeping/data-model/), [`stockkeeping.countline`](/packs/stockkeeping/data-model/), [`stockkeeping.minimum`](/packs/stockkeeping/data-model/), [`stockkeeping.transfer`](/packs/stockkeeping/data-model/), [`stockkeeping.transferline`](/packs/stockkeeping/data-model/), [`stockkeeping.arrival`](/packs/stockkeeping/data-model/), [`stockkeeping.arrivalline`](/packs/stockkeeping/data-model/), [`stockkeeping.unreceive`](/packs/stockkeeping/data-model/), [`stockkeeping.unreceiveline`](/packs/stockkeeping/data-model/), [`ticketing.ask`](/packs/ticketing/data-model/).

## limits

Limits on how many of these one Person holds at once, in a day, at the same time and in a row (see LimitsSpec, ADR 2131). Bind customers, in the database; staff and the host are not bound.

Declared as `limits: LimitsSpec` on an object. Declared by: [`bookings.booking`](/packs/bookings/data-model/).

## cancelRule

What a late cancel and a no-show cost (see CancelRuleSpec, ADR 2240): from which moment, a fee, free ones a year and too many. The host works it out, settles it once and undoes it when staff let someone off. Shipped extensions only.

Declared as `cancelRule: CancelRuleSpec` on an object. Declared by: [`bookings.booking`](/packs/bookings/data-model/), [`bookings.appointment`](/packs/bookings/data-model/).

## repeats

Repeats of a capacity claimant (see RepeatsSpec, ADR 2260): each record of this object is one Person's place at one weekday and time every week, which the host books as booking opens.

Declared as `repeats: RepeatsSpec` on an object. Declared by: [`bookings.repeat`](/packs/bookings/data-model/).

## recurring

A weekly schedule that generates dated records of another object (see RecurringScheduleSpec, ADR 0500): a timetable's series and its classes.

Declared as `recurring: RecurringScheduleSpec` on an object. Declared by: [`bookings.series`](/packs/bookings/data-model/), [`equipment.plan`](/packs/equipment/data-model/), [`rostering.dutyseries`](/packs/rostering/data-model/).

## staffed

A shift (see StaffedSpec, ADR 0621): who works the record, when, and on what kind of work. The host refuses, in the database, one account on two overlapping shifts, and answers each write with its warnings (away, not qualified, no one on it).

Declared as `staffed: StaffedSpec` on an object. Declared by: [`bookings.class`](/packs/bookings/data-model/), [`bookings.classcoach`](/packs/bookings/data-model/), [`bookings.appointment`](/packs/bookings/data-model/), [`jobs.assignment`](/packs/jobs/data-model/), [`rostering.shift`](/packs/rostering/data-model/).

## workedOn

Time can be recorded against the record (see WorkedOnSpec, ADR 0850): a job. Its time is the staff's time entries against it, read through the host; it keeps no hours of its own.

Declared as `workedOn: WorkedOnSpec` on an object. Declared by: [`jobs.job`](/packs/jobs/data-model/), [`jobs.assignment`](/packs/jobs/data-model/).

## billable

Its records are lines an invoice can take, once (see BillableSpec, ADR 0757): a job's lines. The host claims a record when it is put on a draft invoice, bills it when the invoice is issued and gives it back when the invoice is voided.

Declared as `billable: BillableSpec` on an object. Declared by: [`jobs.line`](/packs/jobs/data-model/).

## quoted

A quote about the record changes it when the customer accepts (see QuotedSpec, ADR 1850): a job. The host sets the accepted fact and approves the lines the quote carried, in the acceptance's own batch.

Declared as `quoted: QuotedSpec` on an object. Declared by: [`jobs.job`](/packs/jobs/data-model/).

## team

Who on the staff looks after the Person a record is about (see TeamSpec, ADR 0831): the accounts in its user fields while it is live. A pack role's `looksAfter` reaches records only for those People (ADR 0889). Only shipped extensions and an org's own may declare it.

Declared as `team: TeamSpec` on an object. Declared by: [`programs.assignment`](/packs/programs/data-model/).

## occupies

A claim on a thing (see OccupiesSpec, ADR 0765): while live, the record takes the room (or chair, or hall) it names for its time. The host refuses, in the database, a second live record on the same thing at an overlapping time, whatever object it is.

Declared as `occupies: OccupiesSpec` on an object. Declared by: [`bookings.roombooking`](/packs/bookings/data-model/), [`bookings.roomblock`](/packs/bookings/data-model/), [`bookings.class`](/packs/bookings/data-model/), [`bookings.appointment`](/packs/bookings/data-model/), [`shop.loan`](/packs/shop/data-model/).

## lends

A record that lends one of something people bring back (see LendsSpec, ADR 2453): the host picks a free one, says when it is due and what it costs, and charges it.

Declared as `lends: LendsSpec` on an object. Declared by: [`shop.loan`](/packs/shop/data-model/).

## keepsHours

When a record is open (see KeepsHoursSpec, ADR 2051): a select field saying whether a room keeps the business's hours, only its staffed hours, or its own. The host answers whether it is open now (`openingHours.now`).

Declared as `keepsHours: KeepsHoursSpec` on an object. Declared by: [`bookings.room`](/packs/bookings/data-model/).

## located

Which location each record is at (see LocatedSpec, ADR 0911): a required relation to one location, or `relation.field` reaching one. The host fills it while there is one open location, gives an empty zone the location's, and refuses a new record at a closed one.

Declared as `located: LocatedSpec` on an object. Declared by: [`bookings.room`](/packs/bookings/data-model/), [`bookings.roombooking`](/packs/bookings/data-model/), [`bookings.series`](/packs/bookings/data-model/), [`bookings.class`](/packs/bookings/data-model/), [`bookings.booking`](/packs/bookings/data-model/), [`bookings.repeat`](/packs/bookings/data-model/), [`bookings.appointment`](/packs/bookings/data-model/), [`bookings.weeklytime`](/packs/bookings/data-model/).

## worksAt

Where each record works (see WorksAtSpec, ADR 2281): every location, its person's home location, or chosen ones. A new location asks about each record that is sold.

Declared as `worksAt: WorksAtSpec` on an object. Declared by: [`memberships.plan`](/packs/memberships/data-model/), [`memberships.membership`](/packs/memberships/data-model/), [`memberships.passtype`](/packs/memberships/data-model/), [`memberships.pass`](/packs/memberships/data-model/).

## agree

Relations that must name the same location (see AgreeSpec, ADR 0911): a class's location and its room's. Refused in the database for every writer (`location_mismatch`).

Declared as `agree: readonly AgreeSpec[]` on an object. Declared by: [`bookings.series`](/packs/bookings/data-model/), [`bookings.class`](/packs/bookings/data-model/), [`bookings.appointment`](/packs/bookings/data-model/).

## calendarEntry

Events in the customer's private calendar feed (see CalendarEntrySpec, ADR 0891): the record's start, end, public title and place as paths the customer may read, and the states in which it shows. The host reads them as the customer, through the visibility seam, and shows a live dependant's to their guardian. Only shipped extensions may declare it.

Declared as `calendarEntry: CalendarEntrySpec` on an object. Declared by: [`bookings.roombooking`](/packs/bookings/data-model/), [`bookings.booking`](/packs/bookings/data-model/), [`bookings.appointment`](/packs/bookings/data-model/), [`ticketing.ticket`](/packs/ticketing/data-model/).

## circle

Records people make for each other to read (see CircleSpec, ADR 2090): this object's part in the extension's circle, a post, a reply to it, a report, a block, a pause, a group or who is in one. The host decides at the visibility seam who reads and makes each, whoever asks. Only shipped extensions and an org's own may declare it.

Declared as `circle: CircleSpec` on an object. Declared by: [`community.group`](/packs/community/data-model/), [`community.member`](/packs/community/data-model/), [`community.post`](/packs/community/data-model/), [`community.comment`](/packs/community/data-model/), [`community.like`](/packs/community/data-model/), [`community.message`](/packs/community/data-model/), [`community.messagelike`](/packs/community/data-model/), [`community.report`](/packs/community/data-model/), [`community.block`](/packs/community/data-model/), [`community.profile`](/packs/community/data-model/).

## gives

Values its customer is given only while the record is live and only between two moments (see GivesSpec, ADR 2141), by a key: a booked class's online link. Answered by `my.given` alone. Only shipped extensions and an org's own may declare it.

Declared as `gives: GivesSpec` on an object. Declared by: [`bookings.booking`](/packs/bookings/data-model/), [`bookings.appointment`](/packs/bookings/data-model/).

## intake

The public-write door (see IntakeSpec, ADR 0720): a form the public answers, the submission the host makes from the answers, or another pack's record a form may also make. Only the host's `intake.submit` creates a submission; nothing else opens a write to the public.

Declared as `intake: IntakeSpec` on an object. Declared by: [`forms.form`](/packs/forms/data-model/), [`forms.submission`](/packs/forms/data-model/), [`jobs.job`](/packs/jobs/data-model/).

## checklists

A checklist the record's person ticks off (see ChecklistsSpec, ADRs 0650 and 0861): a run of the template its `template` field names, made by the host, ticked by the person (or by whoever oversees it, for them), never changed once done, read only by the person and whoever oversees it (its `oversees` permission's holders, else those who roster). It may hold the record out of some states until the run is done (`requiredFor`) and move it on when the run is missed (`onMissed`).

Declared as `checklists: ChecklistsSpec` on an object. Declared by: [`equipment.maintenance`](/packs/equipment/data-model/), [`jobs.assignment`](/packs/jobs/data-model/), [`rostering.shift`](/packs/rostering/data-model/).

## parties

The roles a person or an organisation can have on this object's records (see PartiesSpec, ADR 1141): a job's tenant, a deal's decision maker. Parties are a core record, read the same way on every object; `party.add`, `party.remove` and `party.list` run on an object that declares them, with its own read and write permissions. Being a party gives no access.

Declared as `parties: PartiesSpec` on an object. Declared by: [`deals.deal`](/packs/deals/data-model/), [`jobs.job`](/packs/jobs/data-model/).

## customer

The object's customer (ADR 0402): whose record it is, and what that customer may read and write, field by field. `field` is a relation to one person. A signed-in customer sees only records where it is their own Person, and of those only the fields in `read`; `read` may also name the record's own `createdAt` and `updatedAt`, which the host sets (ADR 0862). Fields in `write` (a subset of `read`) are the ones they may set. Left out, the object does not exist for customers. Only shipped extensions and an org's own may declare it; a runtime extension fails `check`.

Declared as `customer: CustomerSpec` on an object. Declared by: [`bookings.roombooking`](/packs/bookings/data-model/), [`bookings.booking`](/packs/bookings/data-model/), [`bookings.makeup`](/packs/bookings/data-model/), [`bookings.placebell`](/packs/bookings/data-model/), [`bookings.repeat`](/packs/bookings/data-model/), [`bookings.ask`](/packs/bookings/data-model/), [`bookings.appointment`](/packs/bookings/data-model/), [`bookings.weeklytime`](/packs/bookings/data-model/), [`bookings.weeklymiss`](/packs/bookings/data-model/), [`bookings.freesession`](/packs/bookings/data-model/), [`bookings.clientcoach`](/packs/bookings/data-model/), [`bookings.coachask`](/packs/bookings/data-model/), [`bookings.review`](/packs/bookings/data-model/), [`community.member`](/packs/community/data-model/), [`community.post`](/packs/community/data-model/), [`community.comment`](/packs/community/data-model/), [`community.like`](/packs/community/data-model/), [`community.message`](/packs/community/data-model/), [`community.messagelike`](/packs/community/data-model/), [`community.chatmark`](/packs/community/data-model/), [`community.report`](/packs/community/data-model/), [`community.block`](/packs/community/data-model/), [`community.profile`](/packs/community/data-model/), [`community.entry`](/packs/community/data-model/), [`community.log`](/packs/community/data-model/), [`courses.enrolment`](/packs/courses/data-model/), [`courses.review`](/packs/courses/data-model/), [`courses.progress`](/packs/courses/data-model/), [`equipment.fault`](/packs/equipment/data-model/), [`levels.standing`](/packs/levels/data-model/), [`levels.done`](/packs/levels/data-model/), [`levels.invitation`](/packs/levels/data-model/), [`levels.result`](/packs/levels/data-model/), [`memberships.membership`](/packs/memberships/data-model/), [`memberships.pass`](/packs/memberships/data-model/), [`programs.exercise`](/packs/programs/data-model/), [`programs.keydate`](/packs/programs/data-model/), [`programs.assignment`](/packs/programs/data-model/), [`programs.session`](/packs/programs/data-model/), [`programs.position`](/packs/programs/data-model/), [`programs.move`](/packs/programs/data-model/), [`programs.log`](/packs/programs/data-model/), [`programs.workout`](/packs/programs/data-model/), [`programs.goal`](/packs/programs/data-model/), [`programs.result`](/packs/programs/data-model/), [`programs.scan`](/packs/programs/data-model/), [`programs.target`](/packs/programs/data-model/), [`programs.updatedue`](/packs/programs/data-model/), [`programs.updateanswer`](/packs/programs/data-model/), [`reviews.review`](/packs/reviews/data-model/), [`shop.shipment`](/packs/shop/data-model/), [`shop.loan`](/packs/shop/data-model/), [`shop.wanted`](/packs/shop/data-model/), [`ticketing.ask`](/packs/ticketing/data-model/), [`ticketing.ticket`](/packs/ticketing/data-model/).

## public

What the public may read of this object (ADR 0438): the fields in `read`, of the records that meet `when`. Deny by default: left out, the public sees nothing of it, and a record that does not meet `when` is not found. A signed-in customer reads it too, unless the object declares a `customer` (an object declares one or the other, except a publishable object with an author: see `publishable`). The public reaches it only through a pack's tool open to them (`public.list`, `public.get`). Only shipped extensions and an org's own may declare it.

Declared as `public: PublicSpec` on an object. Declared by: [`bookings.classtype`](/packs/bookings/data-model/), [`bookings.stream`](/packs/bookings/data-model/), [`bookings.label`](/packs/bookings/data-model/), [`bookings.room`](/packs/bookings/data-model/), [`bookings.houserule`](/packs/bookings/data-model/), [`bookings.roomlength`](/packs/bookings/data-model/), [`bookings.roomprice`](/packs/bookings/data-model/), [`bookings.staffmember`](/packs/bookings/data-model/), [`bookings.class`](/packs/bookings/data-model/), [`bookings.service`](/packs/bookings/data-model/), [`bookings.servicelength`](/packs/bookings/data-model/), [`bookings.serviceextra`](/packs/bookings/data-model/), [`content.post`](/packs/content/data-model/), [`content.category`](/packs/content/data-model/), [`courses.theme`](/packs/courses/data-model/), [`courses.course`](/packs/courses/data-model/), [`courses.bundle`](/packs/courses/data-model/), [`courses.plan`](/packs/courses/data-model/), [`courses.review`](/packs/courses/data-model/), [`knowledge.helppage`](/packs/knowledge/data-model/), [`knowledge.helptopic`](/packs/knowledge/data-model/), [`memberships.plan`](/packs/memberships/data-model/), [`memberships.price`](/packs/memberships/data-model/), [`memberships.passtype`](/packs/memberships/data-model/), [`reviews.review`](/packs/reviews/data-model/), [`shop.item`](/packs/shop/data-model/), [`shop.variant`](/packs/shop/data-model/), [`shop.delivery`](/packs/shop/data-model/), [`shop.hire`](/packs/shop/data-model/), [`shop.hireunit`](/packs/shop/data-model/), [`ticketing.event`](/packs/ticketing/data-model/), [`ticketing.tickettype`](/packs/ticketing/data-model/).

## signedIn

What every signed-in customer may read of this object (ADR 0447), whoever's record it is: the fields in `read`, of the records that meet `when` (the shape of `public.when`), or of every live record without it. Beside a `customer` declaration it shares those records with every signed-in customer while each still reads and writes their own as before (a class's sessions beside a client's own); on its own it opens the records to read only (an exercise bank). An empty `read` opens the records' identity alone, which the fields other extensions add join with `readWith` (Bookings' weekly class, ADR 0402 amended 2026-12-22). Never read by the public. Only shipped extensions and an org's own may declare it.

Declared as `signedIn: SignedInSpec` on an object. Declared by: [`bookings.series`](/packs/bookings/data-model/), [`community.challenge`](/packs/community/data-model/), [`equipment.item`](/packs/equipment/data-model/), [`levels.set`](/packs/levels/data-model/), [`levels.level`](/packs/levels/data-model/), [`levels.skill`](/packs/levels/data-model/), [`programs.exercise`](/packs/programs/data-model/), [`programs.assignment`](/packs/programs/data-model/), [`programs.session`](/packs/programs/data-model/), [`programs.progression`](/packs/programs/data-model/), [`programs.phase`](/packs/programs/data-model/), [`programs.warmup`](/packs/programs/data-model/), [`programs.test`](/packs/programs/data-model/), [`programs.bodynumber`](/packs/programs/data-model/).

## customerVia

What a customer may read of a record that one of their own records points to (ADR 0439): the fields in `read`, of the records that a record of `from` (an object of this extension that declares a `customer`) whose customer is the caller points to through its relation `field`. A ticket's holder reads its event's name, times and venue whatever the event's state. Deny by default: left out, a customer reads nothing of this object through their own records. An object that declares a `customer` cannot declare it; one that declares `public` or `signedIn` can, and a customer then reads both. Only shipped extensions and an org's own may declare it.

Declared as `customerVia: CustomerViaSpec` on an object. Declared by: [`bookings.classtype`](/packs/bookings/data-model/), [`bookings.roomlength`](/packs/bookings/data-model/), [`bookings.staffmember`](/packs/bookings/data-model/), [`bookings.class`](/packs/bookings/data-model/), [`bookings.service`](/packs/bookings/data-model/), [`bookings.servicelength`](/packs/bookings/data-model/), [`levels.grading`](/packs/levels/data-model/), [`ticketing.event`](/packs/ticketing/data-model/), [`ticketing.tickettype`](/packs/ticketing/data-model/).

## access

Who holds access to a record (stage 42, ADR 0477): a customer for whom one of `sources` is live (an enrolment of theirs pointing at it, or at a bundle that lists it). The parts of a document field this object's schema marks `holders` are read only by a holder; everyone else who may read the record reads it without them. The host asks one question for every read and for `media.play`; a block, a hook or a client app is only told the answer. Only shipped extensions and an org's own may declare it.

Declared as `access: AccessSpec` on an object. Declared by: [`courses.course`](/packs/courses/data-model/).

## publishable

A working copy staff edit and published versions (ADR 0446): `content` names the fields a version keeps. `record.publish` snapshots them as the next version (a person with the publish permission, never an AI actor); `record.versions` and `record.version` read them; `record.restoreVersion` copies one back into the working copy. Editing the working copy never changes a version. Records get read-only `publishedVersion` and `publishedAt`. With an author (ADR 0810): a publishable object may declare a `customer`, the record's author (a review's writer). The author reads and writes their working copy through `customer`; the public reads only the published version through `public` (which may then be declared too), listed by `content.list` and never by an address (no `slug`). The fields in `customer.write` are the author's alone: staff, the assistant, MCP clients, automations and the extension's own code are refused them on every path, so a published version is always the author's words. Staff still publish, unpublish and move the record's states.

Declared as `publishable: PublishableSpec` on an object. Declared by: [`content.post`](/packs/content/data-model/), [`courses.course`](/packs/courses/data-model/), [`courses.bundle`](/packs/courses/data-model/), [`courses.review`](/packs/courses/data-model/), [`forms.form`](/packs/forms/data-model/), [`knowledge.procedure`](/packs/knowledge/data-model/), [`knowledge.helppage`](/packs/knowledge/data-model/), [`programs.program`](/packs/programs/data-model/), [`reviews.review`](/packs/reviews/data-model/), [`shop.item`](/packs/shop/data-model/).

## byHand

How a person makes one by hand in the admin (ADR 1050): its list's New button and the dialog it opens. An object without it has no New button: its records are made by the host, a tool or a pack's own screen. Ask the few fields a person knows when making one; the rest is filled on its page, by the host or by its moves. `cos ext check` refuses a field a person cannot set here (the state field, a stage, a read-only, formula or snapshot field, a field a move fills) and a required field left out that nothing else fills.

Declared as `byHand: ByHandSpec` on an object. Declared by: [`bookings.classtype`](/packs/bookings/data-model/), [`bookings.stream`](/packs/bookings/data-model/), [`bookings.label`](/packs/bookings/data-model/), [`bookings.room`](/packs/bookings/data-model/), [`bookings.staffmember`](/packs/bookings/data-model/), [`bookings.series`](/packs/bookings/data-model/), [`bookings.class`](/packs/bookings/data-model/), [`bookings.closure`](/packs/bookings/data-model/), [`bookings.term`](/packs/bookings/data-model/), [`bookings.service`](/packs/bookings/data-model/), [`bookings.appointment`](/packs/bookings/data-model/), [`community.group`](/packs/community/data-model/), [`content.post`](/packs/content/data-model/), [`content.category`](/packs/content/data-model/), [`courses.theme`](/packs/courses/data-model/), [`courses.course`](/packs/courses/data-model/), [`courses.bundle`](/packs/courses/data-model/), [`courses.plan`](/packs/courses/data-model/), [`courses.enrolment`](/packs/courses/data-model/), [`deals.pipeline`](/packs/deals/data-model/), [`deals.stage`](/packs/deals/data-model/), [`deals.deal`](/packs/deals/data-model/), [`equipment.item`](/packs/equipment/data-model/), [`equipment.plan`](/packs/equipment/data-model/), [`equipment.maintenance`](/packs/equipment/data-model/), [`forms.form`](/packs/forms/data-model/), [`jobs.pipeline`](/packs/jobs/data-model/), [`jobs.stage`](/packs/jobs/data-model/), [`jobs.site`](/packs/jobs/data-model/), [`jobs.visittype`](/packs/jobs/data-model/), [`jobs.price`](/packs/jobs/data-model/), [`jobs.crewteam`](/packs/jobs/data-model/), [`jobs.crewmember`](/packs/jobs/data-model/), [`jobs.rate`](/packs/jobs/data-model/), [`knowledge.procedure`](/packs/knowledge/data-model/), [`knowledge.section`](/packs/knowledge/data-model/), [`knowledge.helppage`](/packs/knowledge/data-model/), [`knowledge.helptopic`](/packs/knowledge/data-model/), [`leads.lead`](/packs/leads/data-model/), [`memberships.pausereason`](/packs/memberships/data-model/), [`memberships.passtype`](/packs/memberships/data-model/), [`programs.exercise`](/packs/programs/data-model/), [`programs.program`](/packs/programs/data-model/), [`programs.progression`](/packs/programs/data-model/), [`programs.phase`](/packs/programs/data-model/), [`programs.warmup`](/packs/programs/data-model/), [`programs.libraryitem`](/packs/programs/data-model/), [`programs.test`](/packs/programs/data-model/), [`programs.bodynumber`](/packs/programs/data-model/), [`rostering.duty`](/packs/rostering/data-model/), [`rostering.dutyseries`](/packs/rostering/data-model/), [`rostering.shift`](/packs/rostering/data-model/), [`shop.item`](/packs/shop/data-model/), [`shop.variant`](/packs/shop/data-model/), [`shop.delivery`](/packs/shop/data-model/), [`stockkeeping.place`](/packs/stockkeeping/data-model/), [`stockkeeping.holder`](/packs/stockkeeping/data-model/), [`stockkeeping.part`](/packs/stockkeeping/data-model/), [`ticketing.event`](/packs/ticketing/data-model/), [`ticketing.tickettype`](/packs/ticketing/data-model/), [`ticketing.ticket`](/packs/ticketing/data-model/).

## brief

What a screen that did not make one of its records says about it in a line or two, besides its title and where it stands (`record.brief`, ADR 1870): a card on a board about a quote says the job's number and its next visit, naming no pack.

Declared as `brief: BriefSpec` on an object. Declared by: [`jobs.job`](/packs/jobs/data-model/), [`jobs.service`](/packs/jobs/data-model/).

## recordPage

How its record page is laid out (ADR 1880): its tabs in order, which of them the host's own sections go in, the field shown beside its name and the pack's screen its list link opens. Without it the page has the tabs its sections name, in the order packs share.

Declared as `recordPage: RecordPageSpec` on an object. Declared by: [`jobs.job`](/packs/jobs/data-model/).
