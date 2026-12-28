// Ticketing's routine mail (ADR 0590): the buyer's and the holder's emails, which the host sends
// without a person's approval. The tickets and the balance reminder are about an order and go to
// that order's own address once a payment was applied (ADR 0560); the reminder the day before is
// about a ticket and goes to its holder. The host fills every slot from those records, checks
// what it puts in, and links only to the business's own site (Settings → Messages).
//
// Text and push (ADR 0670): the reminder the day before also has a text's and a push's words,
// sent only on the channels a human admin switches on; it is optional (a holder may turn it off)
// and pointless once the event has started. A push opens the ticket's screen in the app. The
// tickets and the balance reminder go to an order's own address, which is not a Person's phone or
// app: they stay email only.
import type { RoutineMailSpec, RoutineSlotSpec } from "@composable-os/sdk";

/** An event, as each message about one names it. */
const EVENT_SLOTS = {
  event: { field: "event.name" },
  when: {
    field: "event.startsAt",
    format: "datetime",
    zone: "event.timezone",
    optional: true,
  },
  short: { field: "event.name", max: 60 },
} satisfies Record<string, RoutineSlotSpec>;

export const ticketingRoutineMail = {
  tickets: {
    label: "Tickets by email",
    description:
      "When an order is first paid (in full, or its deposit): the buyer's tickets, one line per " +
      "ticket with its code, and the page where they can show them. To the order's own address.",
    about: "order",
    slots: {
      events: {
        each: {
          object: "ticket",
          via: "order",
          distinct: "event",
          max: 100,
          line: "{event}[: {when}][, {venue}]",
          slots: {
            event: { field: "event.name" },
            when: {
              field: "event.startsAt",
              format: "datetime",
              zone: "event.timezone",
              year: true,
              optional: true,
            },
            venue: { field: "event.venue", optional: true },
          },
        },
      },
      tickets: {
        each: {
          object: "ticket",
          via: "order",
          max: 100,
          line: "{name}: {code}",
          // The door code: never in a push, which shows on a locked screen.
          slots: { name: { field: "name" }, code: { field: "code", max: 40, private: true } },
        },
      },
      link: { link: "ticketsUrl", withId: "order" },
    },
    messages: {
      one: {
        subject: "Your ticket",
        text: [
          "Thank you. Your ticket is below: show the code at the door.",
          "",
          "{events}",
          "",
          "{tickets}",
          "",
          "[See it any time: {link}]",
        ].join("\n"),
      },
      many: {
        subject: "Your tickets",
        text: [
          "Thank you. Your tickets are below: show the code at the door.",
          "",
          "{events}",
          "",
          "{tickets}",
          "",
          "[See them any time: {link}]",
        ].join("\n"),
      },
    },
  },

  eventReminder: {
    label: "Event reminders",
    description:
      "The day before an event on sale starts, counted in the event's own time zone: its time " +
      "and venue. To each holder of a valid ticket, once however many tickets they hold.",
    about: "ticket",
    essential: false,
    channels: ["email", "text", "push"],
    until: "event.startsAt",
    open: { screen: "ticket" },
    slots: {
      event: { field: "event.name" },
      when: {
        field: "event.startsAt",
        format: "datetime",
        zone: "event.timezone",
        year: true,
        optional: true,
      },
      venue: { field: "event.venue", optional: true },
      count: { count: { max: 1000 } },
      // For texts and pushes, which have less room.
      time: { field: "event.startsAt", format: "time", zone: "event.timezone", optional: true },
      place: { field: "event.venue", max: 40, optional: true },
      short: { field: "event.name", max: 60 },
      // The event's own lines (stage 179, ADR 2391).
      know: { bring: "know", of: "event" },
    },
    messages: {
      one: {
        subject: "Tomorrow: {event}",
        text: [
          "{event} is tomorrow[, starting {when}][ at {venue}].",
          "You have a ticket: bring the code.",
          "[Good to know: {know}]",
        ].join("\n"),
        textMessage: "Tomorrow: {event}[ at {time}][, {place}]. Bring your ticket's code.",
        push: { title: "Tomorrow[ at {time}]", body: "{short}[, {place}]. Bring your ticket." },
      },
      many: {
        subject: "Tomorrow: {event}",
        text: [
          "{event} is tomorrow[, starting {when}][ at {venue}].",
          "You have {count} tickets: bring the code.",
          "[Good to know: {know}]",
        ].join("\n"),
        textMessage: "Tomorrow: {event}[ at {time}][, {place}]. Bring your {count} tickets' codes.",
        push: {
          title: "Tomorrow[ at {time}]",
          body: "{short}[, {place}]. Bring your {count} tickets.",
        },
      },
    },
  },

  // Stage 183: told once when a ticket can be had, a message to everyone going, and an event called
  // off.
  canBook: {
    label: "Tickets to be had",
    description:
      "For somebody who asked to be told: once, when an event that was full has a place, or when " +
      "it goes on sale to them. It keeps no place for them.",
    about: "ask",
    essential: false,
    channels: ["email", "text", "push"],
    until: "event.startsAt",
    open: { screen: "event" },
    slots: { ...EVENT_SLOTS },
    messages: {
      told: {
        subject: "You can book {event}",
        text: [
          "You asked us to tell you: there are places at {event}[ on {when}].",
          "We haven't kept one for you, so book soon if you'd like to come.",
        ].join("\n"),
        textMessage: "There are places at {short}. We haven't kept one for you, so book soon.",
        push: { title: "You can book now", body: "There are places at {short}." },
      },
    },
  },

  eventMessage: {
    label: "Messages to everyone going",
    description:
      "What staff write to everybody with a ticket to an event: the event, and their one line.",
    about: "ticket",
    essential: true,
    channels: ["email", "text", "push"],
    until: "event.endsAt",
    open: { screen: "ticket" },
    slots: { ...EVENT_SLOTS, message: { field: "event.message", max: 300 } },
    messages: {
      message: {
        subject: "About {event}",
        text: ["About {event}[ on {when}]:", "", "{message}"].join("\n"),
        textMessage: "There's a message about {short}. It's in your email.",
        push: { title: "About your event", body: "{short}: there's a message for you." },
      },
    },
  },

  eventOff: {
    label: "Events called off",
    description:
      "When an event is called off: which one, why, and that what was paid goes back. To everybody " +
      "who had a ticket.",
    about: "ticket",
    essential: true,
    channels: ["email", "text", "push"],
    until: "event.endsAt",
    open: { screen: "ticket" },
    slots: { ...EVENT_SLOTS, reason: { field: "event.offReason", max: 300 } },
    messages: {
      off: {
        subject: "Called off: {event}",
        text: [
          "{event}[ on {when}] is off.",
          "",
          "{reason}",
          "",
          "You don't need to do anything. Anything paid goes back to whoever paid it.",
        ].join("\n"),
        textMessage: "{short} is off. Anything paid goes back to whoever paid it.",
        push: { title: "Called off", body: "{short} is off." },
      },
    },
  },

  balance: {
    label: "Balance reminders",
    description:
      "Every morning, for a part-paid ticket order whose balance is due in a week or tomorrow: " +
      "how much is owed, when, and the page to pay it. To the order's own address.",
    about: "order",
    slots: {
      balance: { field: "balance", format: "money", currency: "currency" },
      due: { field: "balanceDueAt", format: "date", year: true },
      link: { link: "payUrl", withId: "order" },
    },
    messages: {
      due: {
        subject: "Balance due {due}",
        text: [
          "The balance on your tickets, {balance}, is due on {due}.",
          "Pay it when you sign in with this email address[: {link}].",
          "You can pay it in one go or in parts.",
        ].join("\n"),
      },
    },
  },
} satisfies Record<string, RoutineMailSpec>;
