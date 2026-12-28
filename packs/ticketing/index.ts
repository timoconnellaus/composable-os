// Ticketing (stage 27): events, the ticket types sold for them, and the tickets a paid order
// grants. Any product can turn it on (`packs` in its product.ts); a product that does not list it
// has none of this.
//
// Everything that is a rule is the host's, declared here as behaviours (ADR 0404):
//   - an event's lifecycle (`states`) and its places, shared by its ticket types (`capacity`);
//   - a ticket type is for sale (`sellable`): its price, sale window, most per order and deposit
//     are fields staff edit, and a paid line grants one ticket per place, with the host's code,
//     in the batch that marks the order paid; a full refund or a cancelled deposit voids them;
//   - a ticket is its holder's (`customer`): they read its event, type, code and state, and
//     nothing else, through the visibility seam, and through it their event's name, times and
//     venue and their ticket type's name, live, whatever the event's state (`customerVia`);
//   - the door role (`roles`, ADR 0436): check tickets in and read events, ticket types and
//     tickets, and nothing else.
// The tools in tools.ts compose the host's operations and add no rules of their own.
import {
  AGES,
  AGES_ADULT,
  adultFields,
  ageFields,
  defineExtension,
  knowField,
  MEMBER_PRICE,
  memberPlansField,
  memberPriceField,
  NEEDS,
  needsField,
  WHO_CAN_FIELDS,
  whoFields,
} from "@composable-os/sdk";
import { ticketingAutomations } from "./automations.ts";
import { ticketingDashboards } from "./dashboards.ts";
import { callOff, messageEveryone, tellMe, whoIsComing } from "./events.ts";
import { ticketingRoutineMail } from "./routine-mail.ts";
import {
  checkIn,
  eventsOnSale,
  myTickets,
  orderStart,
  salesSummary,
  undoCheckIn,
} from "./tools.ts";

/** Who can buy a ticket: anyone on a plan, not chosen plans, which are another pack's. */
const { plans: _plans, ...BUYERS } = WHO_CAN_FIELDS;
/** Whether a young child needs an adult there. Nothing is ticked: an event has its own words. */
const { bookingTick: _tick, ...WITH_ADULT } = adultFields();
const AGES_WITH_ADULT = { ...AGES, adult: AGES_ADULT.adult };

export default defineExtension({
  id: "ticketing",
  version: "0.1.0",
  contractVersion: 1,
  tier: "general",
  label: "Ticketing",
  description:
    "Events, ticket types for sale and the tickets a paid order grants, with check-in at the " +
    "door. Buyers are people; tickets are theirs to see.",
  permissions: {
    // order.start: a buyer's order, priced and held by the host. order.get: whether a ticket's
    // order still has a balance owing, at check-in. query.sql: revenue per ticket type for the
    // sales summary. person.get (read person): the holder's name a check-in reports.
    read: ["person"],
    // public.list and capacity.get: the events on sale and their places, for the public.
    // extensionSettings.list: the pages the blocks link to. routine-mail: the buyer's and the
    // holder's email (routine-mail.ts, ADR 0590), sent by the host from the email-send
    // connection an admin binds to each automation.
    // order.settings.get: the currency the sales summary's amounts are in (staff).
    operations: [
      "order.start",
      "order.get",
      "query.sql",
      "public.list",
      "capacity.get",
      // Who each ticket type is for, and the offer on it (stage 170).
      "person.whoFits",
      "discount.onSale",
      // What each ticket costs, when it opens and what giving one up gives back; who is coming; and
      // giving everybody theirs back when an event is called off (stage 183).
      "order.prices",
      "order.people",
      "order.pullOut",
      // Admins are told of a ticket to a called-off event that nothing could pay back.
      "notification.send",
      "extensionSettings.list",
      "order.settings.get",
      "wording.numbers",
    ],
    modules: ["ops", "routine-mail", "email-send"],
  },
  objects: {
    event: {
      label: "Event",
      plural: "Events",
      icon: "calendar",
      titleField: "name",
      // What its records are about in time: its list's calendar (ADR 1051).
      calendar: { date: "startsAt", end: "endsAt" },
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      // Its zone is asked too: its times are entered on that zone's clock (COS-59).
      byHand: { label: "New event", fields: ["name", "timezone", "startsAt", "endsAt", "venue"] },
      description: "Something tickets are sold for: a camp, a workshop, a night.",
      place: { key: "events", order: 10 },
      fields: {
        name: { type: "text", label: "Name", required: true },
        startsAt: { type: "datetime", label: "Starts" },
        endsAt: { type: "datetime", label: "Ends" },
        // Where the event's clock is (ADR 0460): its days and times are this zone's, for buyers,
        // holders, the emails and the reminders. Left empty, the deployment's zone.
        timezone: {
          type: "timezone",
          label: "Time zone",
          required: true,
          description:
            "The event's own time zone, e.g. Asia/Bangkok for a camp in Thailand. Its dates are " +
            "shown, and its reminders sent, on this zone's days. Empty: this deployment's zone.",
        },
        venue: { type: "text", label: "Venue" },
        // Where the event is, for tax at checkout (ADR 0479): admission is taxed where the event
        // is held, so the payment provider is given this address, not the buyer's. Staff only.
        // Picked, never typed (ADR 0023, amended 2026-12-01): the country by its name (stored as
        // its ISO code, the business's country when left empty), the state from the country's
        // list where it is known, and the postcode checked against the country's format.
        taxCountry: {
          type: "country",
          label: "Country (for tax)",
          description:
            "Where the event is held. Needed to sell tickets while tax at checkout is on: " +
            "tickets are taxed where the event is held. Empty: the business's country.",
        },
        taxRegion: {
          type: "text",
          label: "State or region (for tax)",
          format: "region",
          countryField: "taxCountry",
        },
        taxPostcode: {
          type: "text",
          label: "Postcode (for tax)",
          format: "postcode",
          countryField: "taxCountry",
        },
        taxCity: { type: "text", label: "City (for tax)" },
        // Drawn as the one address field (ADR 1690), with the tax fields above as its parts.
        taxAddress: {
          type: "text",
          label: "Street address (for tax)",
          format: "address",
          addressFields: {
            city: "taxCity",
            region: "taxRegion",
            postalCode: "taxPostcode",
            country: "taxCountry",
          },
        },
        description: { type: "longText", label: "Description" },
        image: { type: "url", label: "Image" },
        status: {
          type: "select",
          label: "Status",
          track: "timeline",
          options: [
            { value: "draft", label: "Draft" },
            { value: "on_sale", label: "On sale" },
            { value: "ended", label: "Ended" },
            { value: "cancelled", label: "Cancelled" },
          ],
        },
        places: {
          type: "number",
          label: "Places",
          description:
            "How many people the event holds across all its ticket types. Empty: no limit " +
            "beyond each ticket type's own.",
        },
        // How many one booking takes, and what giving a place up gives back (stage 183): the host
        // holds both. A new event starts with these; one made before has none of them.
        mostEach: {
          type: "number",
          label: "Most for one person",
          min: 1,
          max: 100,
          step: 1,
          default: 1,
          description: "Places one person may have. Empty: no limit.",
        },
        mostFamily: {
          type: "number",
          label: "Most on one booking",
          min: 1,
          max: 100,
          step: 1,
          default: 6,
          description: "Everybody a person books for, themselves included. Empty: no limit.",
        },
        mostGuests: {
          type: "number",
          label: "Guests one person may bring",
          min: 0,
          max: 100,
          step: 1,
          default: 5,
          description: "People who aren't their children. 0: nobody. Empty: no limit.",
        },
        moneyDays: {
          type: "number",
          label: "Money back until, days before",
          min: 0,
          max: 365,
          step: 1,
          default: 7,
          description: "For someone who gives their place up. Empty: no money back.",
        },
        moneyPart: {
          type: "number",
          label: "How much money back, %",
          min: 0,
          max: 100,
          step: 1,
          description: "Empty: all of it.",
        },
        creditHours: {
          type: "number",
          label: "Credit until, hours before",
          min: 0,
          max: 8760,
          step: 1,
          default: 48,
          description: "After the money back ends. Empty: no credit.",
        },
        creditPart: {
          type: "number",
          label: "How much credit, %",
          min: 0,
          max: 100,
          step: 1,
          description: "Empty: all of it.",
        },
        friend: {
          type: "boolean",
          label: "A place can go to a friend",
          default: false,
          description: "Tells people to message you to give their place to somebody else.",
        },
        cause: {
          type: "text",
          label: "Raising money for",
          description:
            "Who gifts go to. With it, anybody booking may give something on top, on its own line.",
        },
        // What everybody going was last told, and why it was called off (events.ts): the words of the
        // messages the host sends them.
        message: {
          type: "text",
          label: "Last message to everyone going",
          readOnly: true,
        },
        messageAt: { type: "datetime", label: "Last message sent", readOnly: true },
        offReason: { type: "text", label: "Why it was called off", readOnly: true },
        offRefunds: {
          type: "boolean",
          label: "Money goes back",
          readOnly: true,
          description: "Set by calling the event off: everything paid goes back.",
        },
        // Lines worth knowing before it (stage 179): on its page, on a ticket and in the reminder.
        goodToKnow: knowField(),
        // What everybody booking any of its tickets needs first (ADR 2350): an invitation, a level.
        ...needsField(),
      },
      needs: NEEDS,
      bring: { know: "goodToKnow" },
      states: {
        field: "status",
        initial: "draft",
        moves: [
          { from: "draft", to: "on_sale", by: ["staff"] },
          { from: "on_sale", to: "draft", by: ["staff"] },
          { from: "on_sale", to: "ended", by: ["staff"], final: true },
          { from: ["draft", "on_sale"], to: "cancelled", by: ["staff"], final: true },
        ],
      },
      capacity: { places: "places" },
      // The public reads an event while it is on sale (ADR 0438): what its page shows.
      public: {
        read: [
          "name",
          "startsAt",
          "endsAt",
          "timezone",
          "venue",
          "description",
          "image",
          "status",
          "mostEach",
          "mostFamily",
          "mostGuests",
          "friend",
          "cause",
          "goodToKnow",
        ],
        when: { field: "status", in: ["on_sale"] },
      },
      // A ticket's holder reads its event whatever the event's state (ADR 0439): an ended
      // event's name, times and venue are what a ticket is looked at for.
      customerVia: {
        from: "ticketing.ticket",
        field: "event",
        read: [
          "name",
          "startsAt",
          "endsAt",
          "timezone",
          "venue",
          "description",
          "image",
          "status",
          "friend",
          "goodToKnow",
        ],
      },
      indexes: [["status", "startsAt"], ["startsAt"]],
    },
    tickettype: {
      label: "Ticket type",
      plural: "Ticket types",
      icon: "ticket",
      titleField: "name",
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: { label: "New ticket type", fields: ["event", "name", "price", "places"] },
      description:
        "One kind of ticket for an event, with its own price and places: a package, a room " +
        "type. One ticket is one person.",
      navigation: "settings",
      place: { key: "events" },
      fields: {
        event: { type: "relation", label: "Event", to: "ticketing.event", required: true },
        name: { type: "text", label: "Name", required: true },
        description: { type: "longText", label: "Description" },
        price: {
          type: "currency",
          label: "Price",
          required: true,
          min: 0,
          description: "What everybody pays. 0 is free.",
        },
        ...memberPriceField(),
        payWhat: {
          type: "boolean",
          label: "Pay what you like",
          default: false,
          description: "The buyer says what they pay. People on a plan still get their own price.",
        },
        payLeast: {
          type: "currency",
          label: "The least they pay",
          min: 0,
          description: "For pay what you like. Empty: nothing at all is fine.",
        },
        paySuggested: {
          type: "currency",
          label: "Suggested",
          min: 0,
          description: "What pay what you like starts at. Empty: the price.",
        },
        places: {
          type: "number",
          label: "Places",
          description: "How many of this ticket type there are. Empty: only the event's limit.",
        },
        membersFrom: {
          type: "datetime",
          label: "On sale to people on a plan from",
          description: "Before everybody else. Empty: when it goes on sale to everybody.",
        },
        onSaleFrom: { type: "datetime", label: "On sale from" },
        onSaleUntil: { type: "datetime", label: "On sale until" },
        maxPerOrder: {
          type: "number",
          label: "Most per order",
          description: "The most one order may hold. Empty: 10.",
        },
        depositAmount: {
          type: "currency",
          label: "Deposit",
          description: "Set with a balance due date to let buyers pay a deposit now.",
        },
        balanceDue: { type: "date", label: "Balance due" },
        ...ageFields(),
        ...WITH_ADULT,
        ...needsField(),
        ...whoFields(),
      },
      // Who can have one (stage 170, ADR 2300), their ages (2041) and what they need first (2170):
      // asked of everybody booked in that the host knows (ADR 2433). A guest's age is the door's.
      whoCan: BUYERS,
      // A young child needs an adult on the same booking (ADR 2270), where the business says so.
      ages: AGES_WITH_ADULT,
      // What its event needs is needed too (ADR 2350).
      needs: { ...NEEDS, via: "event" },
      capacity: { places: "places", pool: "event", show: "low", lowAt: 10 },
      // Where agreement may be needed (stage 44, ADR 0641): nothing is attached by default, so a
      // ticket sells as before until the business attaches a document (a waiver) to "event". The
      // buyer agrees for themselves (ADR 0644). The checkout block shows what is due and lets the
      // buyer agree on the way (issue #292).
      agreements: {
        point: "event",
        label: "Buying a ticket",
        suggests: ["waiver"],
        inlineStep: true,
      },
      sellable: {
        price: "price",
        // Used in person, so it may be paid for in the app (stage 171, ADR 2310).
        usedIn: "in_person",
        saleWindow: { from: "onSaleFrom", until: "onSaleUntil", membersFrom: "membersFrom" },
        // What people on a plan pay, and free tickets, booked as any other (ADRs 2430 to 2434).
        memberPrice: MEMBER_PRICE,
        mayBeFree: true,
        payWhatYouLike: {
          on: "payWhat",
          least: "payLeast",
          suggested: "paySuggested",
          cause: "event.cause",
        },
        people: {
          of: "event",
          each: "event.mostEach",
          family: "event.mostFamily",
          others: "event.mostGuests",
        },
        pullOut: {
          at: "event.startsAt",
          moneyDays: "event.moneyDays",
          moneyPart: "event.moneyPart",
          creditHours: "event.creditHours",
          creditPart: "event.creditPart",
        },
        maxPerOrder: "maxPerOrder",
        deposit: { amount: "depositAmount", balanceDue: "balanceDue" },
        grants: {
          object: "ticket",
          set: {
            name: "line.title",
            tickettype: "item",
            event: "item.event",
            holder: "order.person",
            order: "order",
            code: "code",
          },
          void: "void",
        },
        // Tax at checkout (ADR 0479), only once a human admin turns it on: Stripe's "Admission to
        // Amusement, Entertainment & Recreation Venues – Participant", taxed at the event's place.
        // Which code fits the company's events is its accountant's call; an admin may change it
        // in Settings → Orders.
        tax: {
          code: "txcd_50010001",
          place: {
            via: "event",
            country: "taxCountry",
            region: "taxRegion",
            postcode: "taxPostcode",
            city: "taxCity",
            line1: "taxAddress",
          },
        },
        // In the finance reports (ADR 0792): earned when the event starts.
        finance: {
          category: { key: "tickets", label: "Tickets" },
          earned: "at_date",
          at: "event.startsAt",
        },
      },
      // A ticket type is public while its event is on sale; its places are capacity.get's.
      public: {
        read: [
          "event",
          "name",
          "description",
          "price",
          "payWhat",
          "payLeast",
          "paySuggested",
          "membersFrom",
          "onSaleFrom",
          "onSaleUntil",
          "maxPerOrder",
          "depositAmount",
          "balanceDue",
        ],
        when: { via: "event", field: "status", in: ["on_sale"] },
      },
      // A ticket's holder reads the name of its ticket type, whatever its event's state. Reading
      // it is not buying it: a customer buys only what they may read as the public (ADR 0439).
      customerVia: { from: "ticketing.ticket", field: "tickettype", read: ["name"] },
      indexes: [["event"]],
    },
    // "Tell me" (stage 183): somebody who can't have one yet, told once when they can. The host looks
    // every minute (ADR 2450), so a place given up, refunded or added all count.
    ask: {
      label: "Told when there's a ticket",
      plural: "Told when there's a ticket",
      icon: "bell",
      titleField: "name",
      titleDefault: { from: ["person", "tickettype"] },
      navigation: "settings",
      place: { key: "events" },
      description: "Somebody who asked to be told when a ticket can be had. It keeps no place.",
      fields: {
        name: { type: "text", label: "Name", required: true },
        person: { type: "relation", label: "Person", to: "person", required: true },
        event: { type: "relation", label: "Event", to: "ticketing.event", required: true },
        tickettype: {
          type: "relation",
          label: "Ticket type",
          to: "ticketing.tickettype",
          required: true,
        },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "waiting", label: "Waiting for a place" },
            { value: "soon", label: "Waiting for it to go on sale" },
            { value: "sooner", label: "Waiting for it to go on sale to people on a plan" },
            { value: "told", label: "Told" },
            { value: "stopped", label: "Taken back" },
          ],
        },
      },
      states: {
        field: "state",
        initial: "waiting",
        create: { in: { soon: ["customer"], sooner: ["customer"] } },
        moves: [
          { from: ["waiting", "soon", "sooner"], to: "told", by: ["host"], final: true },
          {
            from: ["waiting", "soon", "sooner"],
            to: "stopped",
            by: ["staff", "customer", "host"],
            final: true,
          },
        ],
        after: [
          { from: "waiting", to: "told", ifFree: { of: "tickettype" } },
          { from: "soon", to: "told", at: "tickettype.onSaleFrom" },
          { from: "sooner", to: "told", at: "tickettype.membersFrom" },
        ],
        // Nobody is told of an event that is over or called off.
        follows: {
          relation: "event",
          when: { ended: "stopped", cancelled: "stopped" },
          from: ["waiting", "soon", "sooner"],
        },
      },
      unique: [{ fields: ["person", "tickettype"], states: ["waiting", "soon", "sooner"] }],
      customer: {
        field: "person",
        read: ["event", "tickettype", "state"],
        write: ["event", "tickettype", "state"],
        createOnly: ["event", "tickettype"],
      },
      indexes: [["person", "state"], ["state"], ["event", "state"]],
    },
    ticket: {
      label: "Ticket",
      plural: "Tickets",
      icon: "ticket-check",
      titleField: "name",
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: {
        label: "Give a ticket",
        help: "A complimentary ticket, given by hand. Its holder is asked to agree to the event's terms, as a buyer is.",
        fields: ["event", "tickettype", "holder"],
        narrow: { tickettype: { event: "event" } },
      },
      description:
        "One person's ticket, granted by the host when its order was paid, with a code that " +
        "is checked at the door.",
      // Named after its holder, else its ticket type (ADR 0246): nobody types a ticket's name.
      titleDefault: { from: ["holder", "tickettype"] },
      place: { key: "events", order: 11 },
      fields: {
        name: { type: "text", label: "Name", required: true },
        code: {
          type: "text",
          label: "Code",
          readOnly: true,
          description:
            "Made by the host when the ticket is granted. The QR code carries only this.",
        },
        tickettype: {
          type: "relation",
          label: "Ticket type",
          to: "ticketing.tickettype",
          required: true,
        },
        event: { type: "relation", label: "Event", to: "ticketing.event", required: true },
        holder: { type: "relation", label: "Holder", to: "person" },
        // Which order granted it, set by the host's grant (ADR 0590, the fourth review): never
        // written by a caller, or a ticket could be moved to another buyer's order and mailed.
        order: {
          type: "text",
          label: "Order",
          format: "order",
          readOnly: true,
          description: "The order that granted this ticket, set by the host.",
        },
        state: {
          type: "select",
          label: "State",
          track: "timeline",
          options: [
            { value: "valid", label: "Valid" },
            { value: "used", label: "Used" },
            { value: "void", label: "Void" },
          ],
        },
        usedAt: { type: "datetime", label: "Checked in at" },
        usedBy: { type: "user", label: "Checked in by" },
        usedByName: {
          type: "text",
          label: "Checked in by",
          snapshotOf: "usedBy",
          description: "The name of whoever checked the ticket in, as it was then.",
        },
      },
      states: {
        field: "state",
        initial: "valid",
        moves: [
          { from: "valid", to: "used", by: ["staff"] },
          { from: "used", to: "valid", by: ["staff"] },
          { from: ["valid", "used"], to: "void", by: ["staff", "host"], final: true },
        ],
      },
      // A ticket made by hand starts a ticket as buying one does: the same point, asked by the
      // engine for its holder when a caller makes one or gives it to another holder (stage 44,
      // issue #281). Valid and used are the same ticket, so undoing a check-in asks nobody. One a
      // paid order grants is the host's, asked when the order started.
      agreements: {
        point: "event",
        label: "Buying a ticket",
        suggests: ["waiver"],
        enter: ["valid"],
        keeps: ["valid", "used"],
        person: "holder",
        // The same point as buying one, so the checkout's step answers it too (issue #292).
        inlineStep: true,
      },
      // The holder reads their ticket's event, type, code and state, and changes nothing.
      // A child's ticket is their parent's or guardian's to show as well.
      customer: {
        field: "holder",
        // Whose it is: theirs or a child's, for a screen that shows each apart (stage 175).
        read: ["event", "tickettype", "holder", "code", "state"],
        write: [],
        guardians: {},
      },
      // In the holder's own calendar (stage 62 step 2, ADR 0891): the event's name, venue and
      // times while the ticket is valid or used. A void ticket drops out on the next fetch.
      calendarEntry: {
        starts: "event.startsAt",
        ends: "event.endsAt",
        title: "event.name",
        place: "event.venue",
        live: ["valid", "used"],
        // In their own list (stage 142, ADR 2020) a ticket checked in says they came, and one
        // the business voided says it is off.
        zone: "event.timezone",
        says: { used: "came", void: "called_off" },
      },
      timelineLinks: ["holder"],
      indexes: [["code"], ["event", "state"], ["holder"], ["order"]],
    },
  },
  views: {
    onSale: {
      label: "On sale",
      object: "ticketing.event",
      filter: { field: "status", op: "eq", value: "on_sale" },
      sort: { field: "startsAt", direction: "asc" },
      columns: ["name", "startsAt", "venue", "places", "taken", "available"],
    },
    thisWeek: {
      label: "This week's events",
      object: "ticketing.event",
      filter: {
        and: [
          { field: "startsAt", op: "gte", value: { $relative: "startOfWeek" } },
          { field: "startsAt", op: "lt", value: { $relative: "startOfNextWeek" } },
        ],
      },
      sort: { field: "startsAt", direction: "asc" },
      columns: ["name", "startsAt", "venue", "status", "taken"],
    },
    unusedTickets: {
      label: "Unused tickets",
      object: "ticketing.ticket",
      filter: { field: "state", op: "eq", value: "valid" },
      sort: { field: "createdAt", direction: "desc" },
      columns: ["name", "event", "tickettype", "holder", "code", "createdAt"],
    },
  },
  dashboards: ticketingDashboards,
  // A buyer's tickets on their Person page; check-ins post to their timeline through the
  // ticket's tracked state and its holder link, and orders through the host (ADR 0429).
  screens: {
    // Everybody coming to an event, on its page (stage 183): ticked in, told something, or told it's
    // off.
    whoIsComing: {
      label: "Who's coming",
      block: "ticketing-who-is-coming",
      export: "WhoIsComing",
      width: "narrow",
      skeleton: "list",
      opens: ["whoIsComing", "checkIn"],
      record: { object: "ticketing.event", as: "eventId", tab: "going" },
    },
  },
  recordTabs: {
    personTickets: {
      label: "Tickets",
      on: "person",
      tab: "bookings",
      view: {
        type: "table",
        object: "ticketing.ticket",
        relation: "holder",
        columns: ["name", "event", "tickettype", "state", "usedAt", "code"],
        sort: { field: "createdAt", direction: "desc" },
      },
      order: 30,
    },
  },
  settingsPlace: "events",
  settings: {
    ticketsUrl: {
      type: "text",
      label: "Where buyers see their tickets",
      description:
        "The page on your site or app where a signed-in buyer sees their tickets. Linked from the " +
        "tickets email, with ?order=<id>, when it is on your site (Settings → Messages).",
      // The link in every buyer's email: a person's to change.
      personApproves: true,
    },
    payUrl: {
      type: "text",
      label: "Where buyers pay a balance",
      description:
        "The page where a signed-in buyer pays what is owed on an order. Linked from the balance " +
        "reminders, with ?order=<id>, when it is on your site (Settings → Messages).",
      personApproves: true,
    },
  },
  // The buyer's and the holder's email (ADR 0590): routine mail the host sends on its own.
  routineMail: ticketingRoutineMail,
  // What a journey can start or stop on (stage 53, ADR 0802), about a ticket's holder: the host
  // records the last time each had each, in the write's batch.
  journeySignals: {
    ticketBought: {
      label: "Ticket bought",
      description: "A ticket is granted to its holder when its order is paid.",
      object: "ticket",
      // Counted per day as well (stage 82, ADR 1020), for "bought a ticket in the last N days". No
      // `day`: a ticket is made in the batch that records its order paid, so the write's clock is
      // the paid time.
      counted: true,
    },
    checkedIn: {
      label: "Checked in at an event",
      description: "A ticket is checked in at the door.",
      object: "ticket",
      enters: ["used"],
      from: ["valid"],
    },
  },
  // What a business's rules are built from (stage 82, ADR 1020). No SQL here.
  measures: {
    ticketsBought: {
      label: "Tickets bought",
      description: "Tickets they were granted in the last days or weeks the rule says.",
      shape: "countIn",
      signal: "ticketBought",
      unit: { one: "ticket", other: "tickets" },
    },
    daysSinceEvent: {
      label: "Days since last event",
      description: "Days since a ticket of theirs was last checked in at the door.",
      shape: "daysSince",
      signal: "checkedIn",
      unit: { one: "event", other: "events" },
    },
  },
  automations: ticketingAutomations,
  parts: {
    // Choosing the plans a ticket's own price is for. Without Memberships it is for any plan.
    memberPlans: {
      label: "Which plans get the lower price",
      description: "Says which plans a ticket type's price for people on a plan is for.",
      needs: ["memberships"],
      permissions: { read: ["memberships.plan"] },
      fields: { tickettype: memberPlansField("memberships.plan") },
    },
  },
  roles: {
    door: {
      label: "Door",
      description:
        "Checks tickets in at the door and sees events, ticket types and tickets. Nothing " +
        "else: no people, orders, leads or settings.",
      permissions: ["ticketing:checkin"],
      read: ["ticketing.event", "ticketing.tickettype", "ticketing.ticket"],
    },
  },
  tools: {
    eventsOnSale,
    orderStart,
    myTickets,
    tellMe,
    salesSummary,
    whoIsComing,
    checkIn,
    undoCheckIn,
    messageEveryone,
    callOff,
  },
  // Its section of My account (stage 48, ADR 0710): the tickets a buyer holds, shown once they hold
  // one, with their children's.
  portal: {
    tickets: {
      label: "My tickets",
      web: { block: "ticketing-my-tickets", export: "MyTickets" },
      native: { block: "ticketing-native-my-tickets", export: "MyTicketsScreen" },
      order: 40,
      has: ["ticketing.ticket"],
    },
  },
});
