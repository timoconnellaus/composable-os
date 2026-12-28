// Bookings' routine mail (ADR 0590): the member emails the host sends without a person's
// approval. Each kind is about one booking; the host sends it to the booking's Person, each of
// their live guardians (ADR 0540), or for a visitor's paid drop-in the order's own address
// (ADR 0560), never anyone the pack names. The words are these: the host fills each slot from the
// booking and its class, checks every value it puts in (a class title or a member's name that
// holds a link, an address or markup is held for a person), and links only to the gym's own site
// (Settings → Messages). The automations (automations.ts) say which kind and message, about
// which booking, and pass only the choices, moments and flags declared here. An admin can turn
// any kind off.
//
// Text and push (ADR 0670): each booking kind also has a text's words and a push's, which go only
// on the channels a human admin switches on for it. A text or push is pointless once the class has
// started (`until`), and the timetable screen of the app is what a push opens. A member may turn
// off reminders, waitlist news and place alerts; the rest are essential (their email always goes).
// A cancellation, being asked about a place, and a place that came free, are urgent: their push does not wait for quiet hours to
// end (ADR 2082), and their text does not when the class starts before then.
import type { RoutineMailSpec, RoutineSlotSpec } from "@composable-os/sdk";

/** What every message reads of the booking's class, and the link to the member's bookings. */
const CLASS_SLOTS = {
  class: { field: "class.title" },
  when: { field: "class.startsAt", format: "datetime", zone: "class.timezone" },
  room: { field: "class.room.name", optional: true },
  link: { link: "bookingsUrl" },
  // For texts and pushes, which have less room: the day, the time, and a title of at most 40
  // characters (a longer one holds only the text or push that shows it).
  day: { field: "class.startsAt", format: "date", zone: "class.timezone" },
  time: { field: "class.startsAt", format: "time", zone: "class.timezone" },
  short: { field: "class.title", max: 40 },
} satisfies Record<string, RoutineSlotSpec>;

/**
 * What to bring, in a reminder (stage 179, ADR 2391): what this person still needs, never what they
 * said they have, and what is good to know. The host words both; nothing to say leaves its line out.
 */
const BRING_SLOTS = {
  gear: { bring: "gear", setting: "remindWhatToBring" },
  know: { bring: "know", setting: "remindWhatToBring" },
} satisfies Record<string, RoutineSlotSpec>;

const BRING_LINES = ["[You still need: {gear}.]", "[Good to know: {know}]"];
const THEIR_BRING_LINES = ["[They still need: {gear}.]", "[Good to know: {know}]"];

/** What every booking kind says of its text and push (ADR 0670). */
const PHONE = {
  channels: ["email", "text", "push"],
  until: "class.startsAt",
  open: { screen: "timetable" },
} as const;

/** Until when somebody asked about a place may say yes. */
const ANSWER_BY = { field: "answerBy", format: "datetime", zone: "class.timezone" } as const;

/** The last line of every email. */
const SIGN_IN = "You can see your bookings when you sign in[: {link}].";

/** For somebody who got their place so late that cancelling for free was over, or nearly. */
const FREE_UNTIL = "[You got the place late, so you can still cancel for free until {freeUntil}.]";

/** The booking's class on the member's calendar. */
const CALENDAR = {
  start: "class.startsAt",
  end: "class.endsAt",
  title: "class.title",
  location: "class.room.name",
  link: "link",
} as const;

/** A moved booking: the old class off the calendar, the new one on it. */
const MOVED_CALENDAR = [
  {
    uid: "movedFrom",
    start: "movedFrom.class.startsAt",
    end: "movedFrom.class.endsAt",
    title: "movedFrom.class.title",
    location: "movedFrom.class.room.name",
    cancelled: true,
    update: true,
  },
  { ...CALENDAR, update: true },
] as const;

/** The weekday of a weekly booking, in words. */
const WEEKDAY = {
  choice: {
    mon: "Monday",
    tue: "Tuesday",
    wed: "Wednesday",
    thu: "Thursday",
    fri: "Friday",
    sat: "Saturday",
    sun: "Sunday",
  },
} satisfies RoutineSlotSpec;

/** What every message reads of a one to one (stage 152), and the link to the member's bookings. */
const ONE_TO_ONE_SLOTS = {
  session: { field: "service.title" },
  when: { field: "startsAt", format: "datetime", zone: "timezone" },
  coach: { field: "staffMember.name", optional: true },
  room: { field: "room.name", optional: true },
  video: { flag: true },
  link: { link: "bookingsUrl" },
  day: { field: "startsAt", format: "date", zone: "timezone" },
  time: { field: "startsAt", format: "time", zone: "timezone" },
  short: { field: "service.title", max: 40 },
} satisfies Record<string, RoutineSlotSpec>;

/** What every one to one kind says of its text and push. */
const ONE_TO_ONE_PHONE = {
  channels: ["email", "text", "push"],
  until: "startsAt",
  open: { screen: "timetable" },
} as const;

/** A one to one on the member's calendar. */
const ONE_TO_ONE_CALENDAR = {
  start: "startsAt",
  end: "endsAt",
  title: "service.title",
  location: "room.name",
  link: "link",
} as const;

/** Where to meet, for one by video: the link itself is in the app, never in an email. */
const BY_VIDEO =
  "[{video}It is by video. The link is in your booking from 15 minutes before it starts.]";

/** What a message about a week that was not booked reads of it. */
const MISSED_SLOTS = {
  session: { field: "service.title" },
  short: { field: "service.title", max: 40 },
  coach: { field: "staffMember.name", optional: true },
  when: { at: true, zone: "weekly.timezone" },
  link: { link: "bookingsUrl" },
} satisfies Record<string, RoutineSlotSpec>;

/** One week that was not booked: why, and what happens next. */
const missed = (why: string, next: string) => ({
  subject: "Not booked: {session}, {when}",
  text: [`{session} on {when} is not booked for you. ${why}`, next, "", SIGN_IN].join("\n"),
  textMessage: "Not booked: {short}, {when}. The email says why.",
  push: { title: "Not booked", body: "{short}, {when}." },
  guardian: {
    subject: "Not booked: {session}, {when} ({member})",
    text: [`{session} on {when} is not booked for {member}. ${why}`, next, "", SIGN_IN].join("\n"),
    textMessage: "{member} is not booked for {short}, {when}. The email says why.",
    push: { title: "Not booked", body: "{member}: {short}. See the email." },
  },
});

/** The messages about one to ones (stage 152): booked or moved, changed, cancelled, a reminder. */
const oneToOneMail = {
  oneToOneConfirmation: {
    label: "One to one confirmations",
    description:
      "When a one to one is booked or moved, by the {term:customer}, a parent or staff. To the " +
      "{term:customer} and their parents or guardians, with an add-to-calendar file.",
    about: "appointment",
    ...ONE_TO_ONE_PHONE,
    slots: {
      ...ONE_TO_ONE_SLOTS,
      oldWhen: {
        field: "movedFrom.startsAt",
        format: "datetime",
        zone: "movedFrom.timezone",
        optional: true,
      },
      twoLeft: { flag: true },
    },
    messages: {
      booked: {
        subject: "Booked: {session}",
        text: [
          "You are booked for {session}[ with {coach}] on {when}[, in {room}].",
          "[{twoLeft}Your pass has two sessions left after this one. Your weekly time stops being booked when they are used.]",
          BY_VIDEO,
          "",
          "The attached file adds it to your calendar.",
          SIGN_IN,
        ].join("\n"),
        textMessage: "Booked: {session}, {day} at {time}.",
        push: { title: "Booked for {day}", body: "{session} at {time}." },
        guardian: {
          subject: "Booked: {session} ({member})",
          text: [
            "{member} is booked for {session}[ with {coach}] on {when}[, in {room}].",
            "[{twoLeft}Their pass has two sessions left after this one. Their weekly time stops being booked when they are used.]",
            BY_VIDEO,
            "",
            "The attached file adds it to your calendar.",
            SIGN_IN,
          ].join("\n"),
          textMessage: "{member} is booked for {short}, {day} at {time}.",
          push: { title: "Booked for {day}", body: "{member}: {short} at {time}." },
        },
        calendar: ONE_TO_ONE_CALENDAR,
      },
      moved: {
        subject: "Moved: {session}",
        text: [
          "{session} has moved[ from {oldWhen}] to {when}[, with {coach}][, in {room}].",
          BY_VIDEO,
          "",
          "The attached files take the old time off your calendar and add the new one.",
          SIGN_IN,
        ].join("\n"),
        textMessage: "{session} has moved to {day} at {time}.",
        push: { title: "Moved to {day}", body: "{session} at {time}." },
        guardian: {
          subject: "Moved: {session} ({member})",
          text: [
            "{member}'s {session} has moved[ from {oldWhen}] to {when}[, with {coach}][, in {room}].",
            BY_VIDEO,
            "",
            "The attached files take the old time off your calendar and add the new one.",
            SIGN_IN,
          ].join("\n"),
          textMessage: "{member}'s {short} has moved to {day} at {time}.",
          push: { title: "Moved to {day}", body: "{member}: {short} at {time}." },
        },
        calendar: [
          {
            uid: "movedFrom",
            start: "movedFrom.startsAt",
            end: "movedFrom.endsAt",
            title: "movedFrom.service.title",
            location: "movedFrom.room.name",
            cancelled: true,
            update: true,
          },
          { ...ONE_TO_ONE_CALENDAR, update: true },
        ],
      },
    },
  },

  oneToOneChange: {
    label: "One to one changes",
    description:
      "When staff change who gives a one to one, or its room. To the {term:customer} and their " +
      "parents or guardians, with an updated add-to-calendar file.",
    about: "appointment",
    ...ONE_TO_ONE_PHONE,
    slots: { ...ONE_TO_ONE_SLOTS, away: { field: "coverFor.name", optional: true } },
    messages: {
      standIn: {
        subject: "Someone else for {session}",
        text: [
          "[{away} is away. ]{session} on {when} is now[ with {coach}][, in {room}].",
          "The time is the same. If this does not suit, move it or cancel it for free when you sign in.",
          BY_VIDEO,
          "",
          "The attached file updates it in your calendar.",
          SIGN_IN,
        ].join("\n"),
        textMessage:
          "Someone else can take you for {short}, {day} at {time}. The email has the details.",
        push: { title: "Someone else for {day}", body: "{short} at {time}. The time is the same." },
        guardian: {
          subject: "Someone else for {session} ({member})",
          text: [
            "[{away} is away. ]{member}'s {session} on {when} is now[ with {coach}][, in {room}].",
            "The time is the same. If this does not suit, move it or cancel it for free when you sign in.",
            BY_VIDEO,
            "",
            "The attached file updates it in your calendar.",
            SIGN_IN,
          ].join("\n"),
          textMessage: "Someone else can take {member} for {short}, {day} at {time}.",
          push: { title: "Someone else for {day}", body: "{member}: {short} at {time}." },
        },
        calendar: { ...ONE_TO_ONE_CALENDAR, update: true },
      },
      asked: {
        subject: "Pick another time for {session}",
        text: [
          "[{coach} is away, and ]nobody else is free for {session} on {when}.",
          "Move it to another time or with someone else when you sign in, or cancel it for free.",
          "",
          SIGN_IN,
        ].join("\n"),
        textMessage: "Nobody can take {short}, {day} at {time}. Sign in to pick another time.",
        push: { title: "Pick another time", body: "Nobody can take {short}, {day} at {time}." },
        guardian: {
          subject: "Pick another time for {session} ({member})",
          text: [
            "[{coach} is away, and ]nobody else is free for {member}'s {session} on {when}.",
            "Move it to another time or with someone else when you sign in, or cancel it for free.",
            "",
            SIGN_IN,
          ].join("\n"),
          textMessage: "Nobody can take {member} for {short}, {day} at {time}. Sign in to move it.",
          push: { title: "Pick another time", body: "For {member}, {day} at {time}." },
        },
      },
      changed: {
        subject: "Changed: {session}",
        text: [
          "{session} on {when} has changed. It is now[ with {coach}][, in {room}].",
          "The time is the same. If this does not suit, move it or cancel it when you sign in.",
          BY_VIDEO,
          "",
          "The attached file updates it in your calendar.",
          SIGN_IN,
        ].join("\n"),
        textMessage: "{session}, {day} at {time}, has changed. The email has the details.",
        push: { title: "Your booking changed", body: "{short}, {day} at {time}." },
        guardian: {
          subject: "Changed: {session} ({member})",
          text: [
            "{member}'s {session} on {when} has changed. It is now[ with {coach}][, in {room}].",
            "The time is the same. If this does not suit, move it or cancel it when you sign in.",
            BY_VIDEO,
            "",
            "The attached file updates it in your calendar.",
            SIGN_IN,
          ].join("\n"),
          textMessage:
            "{member}'s {short}, {day} at {time}, has changed. The email has the details.",
          push: { title: "A booking changed", body: "{member}: {short} at {time}." },
        },
        calendar: { ...ONE_TO_ONE_CALENDAR, update: true },
      },
    },
  },

  oneToOneCancellation: {
    label: "One to one cancellations",
    description:
      "When the {term:business} cancels a one to one. To the {term:customer} and their parents or " +
      "guardians, saying what they get back, with a file that takes it off their calendar.",
    about: "appointment",
    // One cancelled close to its time may go during quiet hours, as a class's does (ADR 0676).
    urgent: true,
    ...ONE_TO_ONE_PHONE,
    slots: {
      ...ONE_TO_ONE_SLOTS,
      money: {
        choice: {
          returned: "You have not lost a session for it.",
          unpaid: "You have nothing to pay.",
          paid: "You have already paid for it. The {term:business} will be in touch about the money.",
          refund:
            "The money paid for it goes back to the card it was paid with, once the {term:business} approves the refund: you will get an email when it has been made.",
        },
        guardian: {
          refund:
            "The money paid for it goes back to the card it was paid with, once the {term:business} approves the refund.",
          returned: "They have not lost a session for it.",
        },
      },
      free: { flag: true },
    },
    messages: {
      cancelled: {
        subject: "Cancelled by the {term:business}: {session}",
        text: [
          "The {term:business} has cancelled {session}[ with {coach}] on {when}.",
          "{money}",
          "[{free}We are sorry it was this late, so we have added a free one for you.]",
          "You can book another time when you sign in.",
          "",
          "The attached file takes it off your calendar.",
          SIGN_IN,
        ].join("\n"),
        textMessage:
          "Cancelled by the {term:business}: {session}, {day} at {time}. The email has the details.",
        push: { title: "Your booking is cancelled", body: "{short}, {day} at {time}." },
        guardian: {
          subject: "Cancelled by the {term:business}: {session} ({member})",
          text: [
            "The {term:business} has cancelled {member}'s {session}[ with {coach}] on {when}.",
            "{money}",
            "[{free}We are sorry it was this late, so we have added a free one for them.]",
            "You can book another time when you sign in.",
            "",
            "The attached file takes it off your calendar.",
            SIGN_IN,
          ].join("\n"),
          textMessage: "Cancelled by the {term:business}: {member}'s {short}, {day} at {time}.",
          push: { title: "Cancelled for {day}", body: "{member}: {short} at {time}." },
        },
        calendar: { ...ONE_TO_ONE_CALENDAR, cancelled: true, update: true },
      },
    },
  },

  // The same time every week (stage 174, ADR 2341): kept or stopped, and a week left out.
  oneToOneWeekly: {
    label: "One to ones every week",
    description:
      "When a {term:staffmember} keeps somebody the same time every week, and when it is stopped. " +
      "To the {term:customer} and their parents or guardians.",
    about: "weeklytime",
    channels: ["email", "text", "push"],
    open: { screen: "timetable" },
    slots: {
      session: { field: "service.title" },
      short: { field: "service.title", max: 40 },
      coach: { field: "staffMember.name", optional: true },
      weekday: WEEKDAY,
      first: { at: true, zone: "timezone" },
      link: { link: "bookingsUrl" },
    },
    messages: {
      kept: {
        subject: "Yours every {weekday}: {session}",
        text: [
          "You have {session}[ with {coach}] every {weekday}. The first is on {first}.",
          "Each week is booked for you as booking opens, from your pass or membership. Move or cancel any one of them as usual.",
          "",
          SIGN_IN,
        ].join("\n"),
        textMessage: "You have {short} every {weekday}, from {first}.",
        push: { title: "Yours every {weekday}", body: "{short}, from {first}." },
        guardian: {
          subject: "Every {weekday}: {session} ({member})",
          text: [
            "{member} has {session}[ with {coach}] every {weekday}. The first is on {first}.",
            "Each week is booked as booking opens, from their pass or membership. Move or cancel any one of them as usual.",
            "",
            SIGN_IN,
          ].join("\n"),
          textMessage: "{member} has {short} every {weekday}, from {first}.",
          push: { title: "Every {weekday}", body: "{member} has {short}." },
        },
      },
      stopped: {
        subject: "No longer every {weekday}: {session}",
        text: [
          "We have stopped booking {session}[ with {coach}] for you every {weekday}.",
          "What is already booked stays booked until you cancel it.",
          "",
          SIGN_IN,
        ].join("\n"),
        textMessage: "{short} is no longer booked for you every {weekday}.",
        push: { title: "No longer every {weekday}", body: "{short}. Your bookings are still on." },
        guardian: {
          subject: "No longer every {weekday}: {session} ({member})",
          text: [
            "We have stopped booking {session}[ with {coach}] for {member} every {weekday}.",
            "What is already booked stays booked until you cancel it.",
            "",
            SIGN_IN,
          ].join("\n"),
          textMessage: "{short} is no longer booked for {member} every {weekday}.",
          push: { title: "No longer every {weekday}", body: "{member}: {short}." },
        },
      },
      paused: {
        subject: "No longer every {weekday}: {session}",
        text: [
          "You are paused, so {session}[ with {coach}] is no longer kept for you every {weekday}.",
          "Ask for your time again when you are back.",
          "",
          SIGN_IN,
        ].join("\n"),
        textMessage: "You are paused, so {short} is no longer kept for you every {weekday}.",
        push: { title: "No longer every {weekday}", body: "You are paused: {short}." },
        guardian: {
          subject: "No longer every {weekday}: {session} ({member})",
          text: [
            "{member} is paused, so {session}[ with {coach}] is no longer kept for them every {weekday}.",
            "Ask for the time again when they are back.",
            "",
            SIGN_IN,
          ].join("\n"),
          textMessage: "{member} is paused, so {short} is no longer kept every {weekday}.",
          push: { title: "No longer every {weekday}", body: "{member} is paused: {short}." },
        },
      },
    },
  },
  oneToOneMissed: {
    label: "One to one weeks not booked",
    description:
      "When one week of a time kept every week could not be booked, and why. To the " +
      "{term:customer} and their parents or guardians, once for each week.",
    about: "weeklymiss",
    channels: ["email", "text", "push"],
    until: "startsAt",
    open: { screen: "timetable" },
    slots: MISSED_SLOTS,
    messages: {
      away: missed("[{coach} is away then.]", "Every other week stays as it is."),
      closed: missed("The {term:business} is closed then.", "Every other week stays as it is."),
      notFree: missed("The time was not free that week.", "Every other week stays as it is."),
      // A rule of the business or the person stopped it. Which one is theirs to hear from staff.
      refused: missed(
        "It could not be booked that week. Ask at the {term:business}.",
        "Every other week stays as it is.",
      ),
      unpaid: missed(
        "No pass or membership covers it.",
        "Once one does, we book it every week again if the time is still free.",
      ),
      onHold: missed(
        "Bookings are on hold for now.",
        "Once that is sorted, we book it every week again if the time is still free.",
      ),
    },
  },

  oneToOneReminder: {
    label: "One to one reminders",
    description:
      "Before each one to one (24 hours by default). To the {term:customer} and their parents or " +
      "guardians.",
    about: "appointment",
    essential: false,
    ...ONE_TO_ONE_PHONE,
    slots: { ...ONE_TO_ONE_SLOTS, ...BRING_SLOTS },
    messages: {
      reminder: {
        subject: "Reminder: {session}",
        text: [
          "You are booked for {session}[ with {coach}] on {when}[, in {room}].",
          BY_VIDEO,
          ...BRING_LINES,
          "If you cannot come, move it or cancel it when you sign in.",
          "",
          SIGN_IN,
        ].join("\n"),
        textMessage: "Reminder: {session}, {day} at {time}.",
        push: { title: "Reminder for {day}", body: "{session} at {time}." },
        guardian: {
          subject: "Reminder: {session} ({member})",
          text: [
            "{member} is booked for {session}[ with {coach}] on {when}[, in {room}].",
            BY_VIDEO,
            ...THEIR_BRING_LINES,
            "If they cannot come, move it or cancel it when you sign in.",
            "",
            SIGN_IN,
          ].join("\n"),
          textMessage: "Reminder: {member} is booked for {short}, {day} at {time}.",
          push: { title: "Reminder for {day}", body: "{member}: {short} at {time}." },
        },
      },
    },
  },
} satisfies Record<string, RoutineMailSpec>;

/** What a message about a booked room says of it. */
const ROOM_SLOTS = {
  room: { field: "room.name" },
  when: { field: "startsAt", format: "datetime", zone: "timezone" },
  day: { field: "startsAt", format: "date", zone: "timezone" },
  time: { field: "startsAt", format: "time", zone: "timezone" },
  link: { link: "bookingsUrl" },
  // A text or a push names the room shortly.
  short: { field: "room.name", max: 40 },
} satisfies Record<string, RoutineSlotSpec>;

/** A booked room on the member's calendar. */
const ROOM_CALENDAR = {
  start: "startsAt",
  end: "endsAt",
  title: "room.name",
  link: "link",
} as const;

/** The messages about rooms {term:customers} book (stage 158): booked or moved, and cancelled. */
const roomMail = {
  roomConfirmation: {
    label: "Room booking confirmations",
    description:
      "When a room is booked or moved, by the {term:customer}, a parent or staff. To the " +
      "{term:customer} and their parents or guardians, with an add-to-calendar file.",
    about: "roombooking",
    ...ONE_TO_ONE_PHONE,
    slots: {
      ...ROOM_SLOTS,
      oldWhen: {
        field: "movedFrom.startsAt",
        format: "datetime",
        zone: "movedFrom.timezone",
        optional: true,
      },
    },
    messages: {
      booked: {
        subject: "Booked: {room}",
        text: [
          "You have booked {room} on {when}.",
          "",
          "The attached file adds it to your calendar.",
          SIGN_IN,
        ].join("\n"),
        textMessage: "Booked: {room}, {day} at {time}.",
        push: { title: "Booked for {day}", body: "{room} at {time}." },
        guardian: {
          subject: "Booked: {room} ({member})",
          text: [
            "{room} is booked for {member} on {when}.",
            "",
            "The attached file adds it to your calendar.",
            SIGN_IN,
          ].join("\n"),
          textMessage: "Booked for {member}: {short}, {day} at {time}.",
          push: { title: "Booked for {day}", body: "{member}: {short} at {time}." },
        },
        calendar: ROOM_CALENDAR,
      },
      moved: {
        subject: "Moved: {room}",
        text: [
          "Your booking of {room} has moved[ from {oldWhen}] to {when}.",
          "",
          "The attached files take the old time off your calendar and add the new one.",
          SIGN_IN,
        ].join("\n"),
        textMessage: "{room} has moved to {day} at {time}.",
        push: { title: "Moved to {day}", body: "{room} at {time}." },
        guardian: {
          subject: "Moved: {room} ({member})",
          text: [
            "{member}'s booking of {room} has moved[ from {oldWhen}] to {when}.",
            "",
            "The attached files take the old time off your calendar and add the new one.",
            SIGN_IN,
          ].join("\n"),
          textMessage: "{member}'s booking of {short} has moved to {day} at {time}.",
          push: { title: "Moved to {day}", body: "{member}: {short} at {time}." },
        },
        calendar: [
          {
            uid: "movedFrom",
            start: "movedFrom.startsAt",
            end: "movedFrom.endsAt",
            title: "movedFrom.room.name",
            cancelled: true,
            update: true,
          },
          { ...ROOM_CALENDAR, update: true },
        ],
      },
    },
  },

  roomCancellation: {
    label: "Room booking cancellations",
    description:
      "When the {term:business} cancels a room someone booked. To the {term:customer} and their " +
      "parents or guardians, saying what they get back, with a file that takes it off their " +
      "calendar.",
    about: "roombooking",
    // One cancelled close to its time may go during quiet hours, as a class's does (ADR 0676).
    urgent: true,
    ...ONE_TO_ONE_PHONE,
    slots: {
      ...ROOM_SLOTS,
      money: {
        choice: {
          returned: "It does not count towards what your plan includes.",
          unpaid: "You have nothing to pay.",
          paid: "You have already paid for it. The {term:business} will be in touch about the money.",
          refund:
            "The money paid for it goes back to the card it was paid with, once the {term:business} approves the refund: you will get an email when it has been made.",
        },
        guardian: {
          refund:
            "The money paid for it goes back to the card it was paid with, once the {term:business} approves the refund.",
          returned: "It does not count towards what their plan includes.",
        },
      },
    },
    messages: {
      cancelled: {
        subject: "Cancelled by the {term:business}: {room}",
        text: [
          "The {term:business} has cancelled your booking of {room} on {when}.",
          "{money}",
          "You can book another time when you sign in.",
          "",
          "The attached file takes it off your calendar.",
          SIGN_IN,
        ].join("\n"),
        textMessage:
          "Cancelled by the {term:business}: {room}, {day} at {time}. The email has the details.",
        push: { title: "Your booking is cancelled", body: "{short}, {day} at {time}." },
        guardian: {
          subject: "Cancelled by the {term:business}: {room} ({member})",
          text: [
            "The {term:business} has cancelled {member}'s booking of {room} on {when}.",
            "{money}",
            "You can book another time when you sign in.",
            "",
            "The attached file takes it off your calendar.",
            SIGN_IN,
          ].join("\n"),
          textMessage:
            "Cancelled by the {term:business}: {member}'s booking of {short}, {day} at {time}.",
          push: { title: "Cancelled for {day}", body: "{member}: {short} at {time}." },
        },
        calendar: { ...ROOM_CALENDAR, cancelled: true, update: true },
      },
    },
  },
} satisfies Record<string, RoutineMailSpec>;

export const bookingsRoutineMail = {
  ...oneToOneMail,
  ...roomMail,

  confirmation: {
    label: "Booking confirmations",
    description:
      "When a booking becomes booked: made by the {term:customer}, a parent or staff, a drop-in paid " +
      "for, moved in from the waitlist, or moved to another class. To the {term:customer} " +
      "and their parents or guardians, with an add-to-calendar file.",
    about: "booking",
    ...PHONE,
    slots: {
      ...CLASS_SLOTS,
      ...BRING_SLOTS,
      oldClass: { field: "movedFrom.class.title", optional: true },
      oldWhen: {
        field: "movedFrom.class.startsAt",
        format: "datetime",
        zone: "movedFrom.class.timezone",
        optional: true,
      },
      // Set only for somebody who got in from the waitlist close to the class (ADR 2253).
      freeUntil: {
        field: "freeUntil",
        format: "datetime",
        zone: "class.timezone",
        optional: true,
      },
    },
    messages: {
      booked: {
        subject: "Booked: {class}",
        text: [
          "You are booked into {class} on {when}[, in {room}].",
          FREE_UNTIL,
          "",
          "The attached file adds it to your calendar.",
          SIGN_IN,
        ].join("\n"),
        textMessage: "Booked: {class}, {day} at {time}.",
        push: { title: "Booked for {day}", body: "{class} at {time}." },
        guardian: {
          subject: "Booked: {class} ({member})",
          text: [
            "{member} is booked into {class} on {when}[, in {room}].",
            FREE_UNTIL,
            "",
            "The attached file adds it to your calendar.",
            SIGN_IN,
          ].join("\n"),
          textMessage: "{member} is booked into {class}, {day} at {time}.",
          push: { title: "Booked for {day}", body: "{member}: {short} at {time}." },
        },
        calendar: CALENDAR,
      },
      // A free first class (stage 187): somebody who has never been, so it says more.
      free: {
        subject: "Your free class: {class}",
        text: [
          "You are booked into {class} on {when}[, in {room}]. It's free: there is nothing to pay.",
          "",
          ...BRING_LINES,
          "Before you come, sign in[: {link}] to read and sign anything we need. Use this email address.",
          "",
          "The attached file adds it to your calendar. If you can't come, cancel it when you sign in, or contact us.",
        ].join("\n"),
        textMessage: "Your free class is booked: {class}, {day} at {time}.",
        push: { title: "Free class on {day}", body: "{class} at {time}." },
        guardian: {
          subject: "Free class: {class} ({member})",
          text: [
            "{member} is booked into {class} on {when}[, in {room}]. It's free: there is nothing to pay.",
            "",
            ...THEIR_BRING_LINES,
            "Before they come, sign in[: {link}] to read and sign anything we need.",
          ].join("\n"),
          textMessage: "{member} has a free class: {short}, {day} at {time}.",
          push: { title: "Free class on {day}", body: "{member}: {short} at {time}." },
        },
        calendar: CALENDAR,
      },
      paid: {
        subject: "Booked and paid: {class}",
        text: [
          "Payment received: you are booked into {class} on {when}[, in {room}].",
          "",
          "The attached file adds it to your calendar.",
          SIGN_IN,
        ].join("\n"),
        textMessage: "Paid and booked: {class}, {day} at {time}.",
        push: { title: "Paid and booked for {day}", body: "{class} at {time}." },
        guardian: {
          subject: "Booked and paid: {class} ({member})",
          text: [
            "Payment received: {member} is booked into {class} on {when}[, in {room}].",
            "",
            "The attached file adds it to your calendar.",
            SIGN_IN,
          ].join("\n"),
          textMessage: "Paid: {member} is booked into {short}, {day} at {time}.",
          push: { title: "Paid and booked for {day}", body: "{member}: {short} at {time}." },
        },
        calendar: CALENDAR,
      },
      promoted: {
        subject: "You're in: {class}",
        text: [
          "A place came free and you are now booked into {class} on {when}[, in {room}], moved in from the waitlist. It used one class from your membership or pass.",
          FREE_UNTIL,
          "",
          "The attached file adds it to your calendar.",
          SIGN_IN,
        ].join("\n"),
        textMessage: "A place came free: you are booked into {class}, {day} at {time}.",
        push: { title: "You're in, {day}", body: "{class} at {time}." },
        // Someone who waited wants to know now, whatever the hour (ADR 2082).
        urgent: true,
        guardian: {
          subject: "You're in: {class} ({member})",
          text: [
            "A place came free and {member} is now booked into {class} on {when}[, in {room}], moved in from the waitlist. It used one class from their membership or pass.",
            FREE_UNTIL,
            "",
            "The attached file adds it to your calendar.",
            SIGN_IN,
          ].join("\n"),
          textMessage: "A place came free: {member} is booked into {short}, {day} at {time}.",
          push: { title: "In from the waitlist", body: "{member}: {short} at {time}." },
        },
        calendar: CALENDAR,
      },
      moved: {
        subject: "Booking moved: {class}",
        text: [
          "The {term:business} moved your booking[ from {oldClass}][ on {oldWhen}] to {class} on {when}[, in {room}].",
          "",
          "The attached files take the old class off your calendar and add the new one.",
          SIGN_IN,
        ].join("\n"),
        textMessage: "Your booking moved to {class}, {day} at {time}.",
        push: { title: "Booking moved to {day}", body: "{class} at {time}." },
        guardian: {
          subject: "Booking moved: {class} ({member})",
          text: [
            "The {term:business} moved {member}'s booking[ from {oldClass}][ on {oldWhen}] to {class} on {when}[, in {room}].",
            "",
            "The attached files take the old class off your calendar and add the new one.",
            SIGN_IN,
          ].join("\n"),
          textMessage: "{member}'s booking moved to {short}, {day} at {time}.",
          push: { title: "Booking moved to {day}", body: "{member}: {short} at {time}." },
        },
        calendar: MOVED_CALENDAR,
      },
      // Changed by the member themselves, or their parent (stage 166).
      changed: {
        subject: "Booking changed: {class}",
        text: [
          "Your booking has changed[ from {oldWhen}] to {class} on {when}[, in {room}].",
          "",
          "The attached files take the old class off your calendar and add the new one.",
          SIGN_IN,
        ].join("\n"),
        textMessage: "Booking changed: {class}, now {day} at {time}.",
        push: { title: "Booking changed to {day}", body: "{class} at {time}." },
        guardian: {
          subject: "Booking changed: {class} ({member})",
          text: [
            "{member}'s booking has changed[ from {oldWhen}] to {class} on {when}[, in {room}].",
            "",
            "The attached files take the old class off your calendar and add the new one.",
            SIGN_IN,
          ].join("\n"),
          textMessage: "{member}'s booking changed: {short}, now {day} at {time}.",
          push: { title: "Booking changed to {day}", body: "{member}: {short} at {time}." },
        },
        calendar: MOVED_CALENDAR,
      },
    },
  },

  // Asked about a place that came free, where the business has the next person asked, or staff
  // offered them one (stage 165, ADR 2250). The place is kept for them only until `answerBy`.
  placeAsk: {
    label: "Asked about a place",
    description:
      "When a place comes free and the next person on the waitlist is asked if they want it, or " +
      "staff offer it to somebody by hand. To them and their parents or guardians, with until " +
      "when they can say yes.",
    about: "booking",
    channels: ["email", "text", "push"],
    until: "answerBy",
    open: { screen: "timetable" },
    urgent: true,
    slots: { ...CLASS_SLOTS, by: ANSWER_BY, byTime: { ...ANSWER_BY, format: "time" } },
    messages: {
      asked: {
        subject: "A place came free in {class}. Want it?",
        text: [
          "A place came free in {class} on {when}[, in {room}]. Want it?",
          "Say yes by {by}. It is kept for you until then, and after that the next person is asked.",
          "",
          "Answer when you sign in[: {link}].",
        ].join("\n"),
        textMessage:
          "A place came free in {short}, {day} at {time}. Want it? Say yes by {by}, when you sign in.",
        push: {
          title: "A place came free. Want it?",
          body: "{short}, {day}. Say yes by {byTime}.",
        },
        guardian: {
          subject: "A place came free in {class} for {member}. Want it?",
          text: [
            "A place came free for {member} in {class} on {when}[, in {room}]. Want it?",
            "Say yes by {by}. It is kept for {member} until then, and after that the next person is asked.",
            "",
            "Answer when you sign in[: {link}].",
          ].join("\n"),
          textMessage:
            "A place came free for {member} in {short}, {day} at {time}. Say yes by {byTime}, when you sign in.",
          push: {
            title: "A place came free. Say yes by {byTime}",
            body: "{member}: {short} at {time}.",
          },
        },
      },
    },
  },

  // The bell on a full class (stage 165): told once for each place, never booked in.
  placeAlert: {
    label: "Place alerts",
    description:
      "When a place opens to anyone in a full class that somebody asked to be told about, without " +
      "joining its waitlist. To them and their parents or guardians.",
    about: "placebell",
    essential: false,
    ...PHONE,
    slots: CLASS_SLOTS,
    messages: {
      open: {
        subject: "A place opened in {class}",
        text: [
          "You asked to be told: a place opened in {class} on {when}[, in {room}].",
          "It goes to whoever books it first.",
          "",
          "Book it when you sign in[: {link}].",
        ].join("\n"),
        textMessage: "A place opened in {short}, {day} at {time}. Whoever books it first gets it.",
        push: {
          title: "A place opened",
          body: "{short}, {day} at {time}. Whoever books first gets it.",
        },
        guardian: {
          subject: "A place opened in {class} ({member})",
          text: [
            "You asked to be told: a place opened in {class} on {when}[, in {room}], for {member}.",
            "It goes to whoever books it first.",
            "",
            "Book it when you sign in[: {link}].",
          ].join("\n"),
          textMessage:
            "A place opened in {short}, {day} at {time}, for {member}. Whoever books it first gets it.",
          push: { title: "A place opened", body: "{member}: {short} at {time}." },
        },
      },
    },
  },

  waitingList: {
    label: "Waitlist news",
    description:
      "When a place is free to whoever takes it first; when somebody's turn came but they could " +
      "not be booked, and why; and when somebody asked about a place did not answer in time. To " +
      "each person waiting and their parents or guardians.",
    about: "booking",
    essential: false,
    ...PHONE,
    slots: {
      ...CLASS_SLOTS,
      by: { ...ANSWER_BY, optional: true },
      why: {
        choice: {
          noUsesLeft: "there are no classes left on the membership or pass for that week",
          notLive: "no membership or pass covers the class's date (ended, or paused)",
          notCovered: "the membership or pass does not cover this class",
          onHold: "bookings are on hold for now",
          limited: "the desk needs to talk about this class before it is booked",
          ages: "it is for people of other ages",
          birthDate: "it is for some ages only, and we have no date of birth yet",
          other: "nothing held could pay for it",
        },
      },
    },
    messages: {
      passedOver: {
        subject: "A place came free: {class}",
        text: [
          "A place came free in {class} on {when}, but we could not move you in: {why}.",
          "You are still on the waitlist for the next place that comes free.",
          "",
          SIGN_IN,
        ].join("\n"),
        textMessage:
          "A place came free in {short}, {day} at {time}, but we could not move you in: {why}.",
        push: { title: "A place came free", body: "{short} at {time}: we could not move you in." },
        guardian: {
          subject: "A place came free: {class} ({member})",
          text: [
            "A place came free in {class} on {when}, but we could not move {member} in: {why}.",
            "{member} is still on the waitlist for the next place that comes free.",
            "",
            SIGN_IN,
          ].join("\n"),
          textMessage:
            "A place came free in {short}, {day} at {time}, but we could not move {member} in. The email says why.",
          push: { title: "A place came free", body: "{member}: we could not move them in." },
        },
      },
      noAnswer: {
        subject: "Your time to say yes has passed: {class}",
        text: [
          "We asked if you wanted a place in {class} on {when}, and did not hear from you[ by {by}]. The place went to the next person.",
          "You are still on the waitlist for the next place that comes free.",
          "",
          SIGN_IN,
        ].join("\n"),
        textMessage:
          "The place in {short}, {day} at {time}, went to the next person. You are still on the waitlist.",
        push: {
          title: "The place went to the next person",
          body: "{short} at {time}. You are still on the waitlist.",
        },
        guardian: {
          subject: "The time to say yes has passed: {class} ({member})",
          text: [
            "We asked if you wanted a place for {member} in {class} on {when}, and did not hear from you[ by {by}]. The place went to the next person.",
            "{member} is still on the waitlist for the next place that comes free.",
            "",
            SIGN_IN,
          ].join("\n"),
          textMessage:
            "The place for {member} in {short}, {day} at {time}, went to the next person. They are still on the waitlist.",
          push: {
            title: "The place went to the next person",
            body: "{member}: {short} at {time}.",
          },
        },
      },
      // Before the waitlist stops where everyone is told at once, and after it for every business.
      placeFree: {
        subject: "A place is free: {class}",
        text: [
          "A place is free in {class} on {when}[, in {room}]. Whoever says yes first gets it.",
          "",
          "Take it when you sign in[: {link}].",
        ].join("\n"),
        textMessage: "A place is free in {short}, {day} at {time}. Whoever says yes first gets it.",
        push: { title: "A place is free", body: "{short} at {time}. First to say yes gets it." },
        urgent: true,
        guardian: {
          subject: "A place is free: {class} ({member})",
          text: [
            "A place is free for {member} in {class} on {when}[, in {room}]. Whoever says yes first gets it.",
            "",
            "Take it when you sign in[: {link}].",
          ].join("\n"),
          textMessage:
            "A place is free for {member} in {short}, {day} at {time}. Whoever says yes first gets it.",
          push: { title: "A place is free", body: "{member}: {short} at {time}." },
        },
      },
    },
  },

  // The same class every week (stage 166, ADR 2260). A week that was booked is a booking
  // confirmation, as any booking is; these are the weeks that were not, and what to decide.
  weekly: {
    label: "Weekly bookings",
    description:
      "When a class someone has every week could not be booked for them (with the reason) or put " +
      "them on the waiting list, when it was moved for one week, when its time has changed for " +
      "good and they are asked whether to follow it, and when a pack is down to its last two " +
      "classes. To the {term:customer} and their parents or guardians.",
    about: "repeat",
    channels: ["email", "text", "push"],
    open: { screen: "timetable" },
    slots: {
      class: { field: "lastClass.title" },
      when: { field: "lastClass.startsAt", format: "datetime", zone: "lastClass.timezone" },
      day: { field: "lastClass.startsAt", format: "date", zone: "lastClass.timezone" },
      time: { field: "lastClass.startsAt", format: "time", zone: "lastClass.timezone" },
      short: { field: "classType.name", max: 40 },
      weekday: WEEKDAY,
      why: {
        choice: {
          noUsesLeft: "there are no classes left on the membership or pass",
          notCovered: "no membership or pass covers it",
          onHold: "bookings are on hold for now",
          full: "the class is full",
          limit: "it would go past how much one person can book",
          agreement: "there is something to read and agree to first",
          signs: "a parent or guardian signs first",
          contact: "we need to know who to call in an emergency first",
          needs: "it needs a level or a skill first",
          ages: "it is for other ages",
          birthDate: "it needs a date of birth first",
          other: "it is not open to book",
        },
      },
      link: { link: "bookingsUrl" },
    },
    messages: {
      notBooked: {
        subject: "Not booked: {class}",
        text: [
          "We could not book {class} on {when} for you: {why}.",
          "We will try again each week.",
          "",
          SIGN_IN,
        ].join("\n"),
        textMessage: "Not booked: {short}, {day} at {time}. The email says why.",
        push: { title: "Not booked for {day}", body: "{short} at {time}: {why}." },
        guardian: {
          subject: "Not booked: {class} ({member})",
          text: [
            "We could not book {class} on {when} for {member}: {why}.",
            "We will try again each week.",
            "",
            SIGN_IN,
          ].join("\n"),
          textMessage: "{member} is not booked into {short}, {day} at {time}. The email says why.",
          push: { title: "Not booked for {day}", body: "{member}: {short} at {time}." },
        },
      },
      waiting: {
        subject: "On the waiting list: {class}",
        text: [
          "{class} on {when} is full, so you are on its waiting list.",
          "If a place comes free, you are moved in and we email you.",
          "",
          SIGN_IN,
        ].join("\n"),
        textMessage: "{short}, {day} at {time}, is full: you are on the waiting list.",
        push: { title: "On the waiting list", body: "{short}, {day} at {time}." },
        guardian: {
          subject: "On the waiting list: {class} ({member})",
          text: [
            "{class} on {when} is full, so {member} is on its waiting list.",
            "If a place comes free, {member} is moved in and we email you.",
            "",
            SIGN_IN,
          ].join("\n"),
          textMessage: "{short}, {day} at {time}, is full: {member} is on the waiting list.",
          push: { title: "On the waiting list", body: "{member}: {short} is full." },
        },
      },
      movedOnce: {
        subject: "At another time this week: {class}",
        text: [
          "{class} is on {when} this week, not at its usual time, so we have not booked it for you.",
          "Book it when you sign in if that suits you. From next week it is booked as usual.",
          "",
          SIGN_IN,
        ].join("\n"),
        textMessage: "{short} is {day} at {time} this week, so we have not booked it for you.",
        push: { title: "Another time this week", body: "{short}, {day} at {time}. Not booked." },
        guardian: {
          subject: "At another time this week: {class} ({member})",
          text: [
            "{class} is on {when} this week, not at its usual time, so we have not booked it for {member}.",
            "Book it when you sign in if that suits. From next week it is booked as usual.",
            "",
            SIGN_IN,
          ].join("\n"),
          textMessage: "{short} is {day} at {time} this week. {member} is not booked.",
          push: { title: "Another time this week", body: "{member} is not booked: {short}." },
        },
      },
      newTime: {
        subject: "{short} has a new time",
        text: [
          "{short} is no longer on at the time you have it every {weekday}.",
          "Open your calendar to say whether to book the new time every week. Until then we do not book it for you.",
          "",
          SIGN_IN,
        ].join("\n"),
        textMessage:
          "{short} has a new time. Open your calendar to say whether to book it every week.",
        push: { title: "{short} has a new time", body: "Do you want it every week?" },
        guardian: {
          subject: "{short} has a new time ({member})",
          text: [
            "{short} is no longer on at the time {member} has it every {weekday}.",
            "Open your calendar to say whether to book the new time every week. Until then we do not book it for {member}.",
            "",
            SIGN_IN,
          ].join("\n"),
          textMessage: "{member}: {short} has a new time. Open your calendar to say what to do.",
          push: { title: "{short} has a new time", body: "Should {member} have it every week?" },
        },
      },
      over: {
        subject: "{short} has finished",
        text: [
          "{short} is no longer on at the time you have it every {weekday}, so we have stopped booking it for you.",
          "The timetable has the classes that are on.",
          "",
          SIGN_IN,
        ].join("\n"),
        textMessage: "{short} is no longer on every {weekday}, so we have stopped booking it.",
        push: { title: "{short} has finished", body: "It is no longer on every {weekday}." },
        guardian: {
          subject: "{short} has finished ({member})",
          text: [
            "{short} is no longer on at the time {member} has it every {weekday}, so we have stopped booking it.",
            "The timetable has the classes that are on.",
            "",
            SIGN_IN,
          ].join("\n"),
          textMessage: "{short} is no longer on every {weekday}. {member} is not booked any more.",
          push: { title: "{short} has finished", body: "{member}: not on every {weekday} now." },
        },
      },
      twoLeft: {
        subject: "Two classes left on your pass",
        text: [
          "You are booked into {class} on {when}. There are two classes left on your pass.",
          "Your weekly booking stops being booked when they are used, so buy another pass before then to keep your place.",
          "",
          SIGN_IN,
        ].join("\n"),
        textMessage: "Two classes left on your pass. Buy another to keep your {weekday} place.",
        push: { title: "Two classes left", body: "Buy another pass to keep your place." },
        guardian: {
          subject: "Two classes left on {member}'s pass",
          text: [
            "{member} is booked into {class} on {when}. There are two classes left on their pass.",
            "Their weekly booking stops being booked when they are used, so buy another pass before then to keep the place.",
            "",
            SIGN_IN,
          ].join("\n"),
          textMessage:
            "Two classes left on {member}'s pass. Buy another to keep the {weekday} place.",
          push: { title: "Two classes left", body: "{member}'s pass has two classes left." },
        },
      },
    },
  },

  change: {
    label: "Class changes",
    description:
      "When staff change a scheduled class's time, day, end or room (a {term:staffmember} swap is " +
      "its own kind, below). To everyone booked or waiting and their parents or guardians, with an updated " +
      "add-to-calendar file for those booked.",
    about: "booking",
    ...PHONE,
    slots: {
      ...CLASS_SLOTS,
      before: { at: true, zone: "class.timezone", optional: true },
      ends: { field: "class.endsAt", format: "time", zone: "class.timezone", optional: true },
      stays: {
        choice: {
          booking: "booking stays",
          waiting: "place on the waitlist stays",
        },
      },
      moved: { flag: true },
      notMoved: { flag: true },
      endChanged: { flag: true },
      roomChanged: { flag: true },
      keep: { flag: true },
    },
    messages: {
      changed: {
        subject: "Class changed: {class}",
        text: [
          "[{moved}{class}][{moved} on {before}][{moved} has moved to {when}.][{notMoved}{class} on {when} has changed.]",
          "[{endChanged}It now ends at {ends}.]",
          "[{roomChanged}It is now in {room}.]",
          "Your {stays} as it is. If the change does not suit, cancel it when you sign in.",
          "",
          "[{keep}The attached file updates it in your calendar.]",
          SIGN_IN,
        ].join("\n"),
        textMessage: "Class changed: {class}, now {day} at {time}. The email has the details.",
        push: { title: "Class changed", body: "{short}: now {day} at {time}." },
        guardian: {
          subject: "Class changed: {class} ({member})",
          text: [
            "[{moved}{class}][{moved} on {before}][{moved} has moved to {when}.][{notMoved}{class} on {when} has changed.]",
            "[{endChanged}It now ends at {ends}.]",
            "[{roomChanged}It is now in {room}.]",
            "{member}'s {stays} as it is. If the change does not suit, cancel it when you sign in.",
            "",
            "[{keep}The attached file updates it in your calendar.]",
            SIGN_IN,
          ].join("\n"),
          textMessage:
            "{member}'s class changed: {short}, now {day} at {time}. The email has the details.",
          push: { title: "Class changed", body: "{member}: {short} has changed." },
        },
        calendar: { ...CALENDAR, update: true, if: "keep" },
      },
      // A {term:customer}'s guest (stage 181) has no account to sign in to.
      guest: {
        subject: "Class changed: {class}",
        text: [
          "[{moved}{class}][{moved} on {before}][{moved} has moved to {when}.][{notMoved}{class} on {when} has changed.]",
          "[{endChanged}It now ends at {ends}.]",
          "[{roomChanged}It is now in {room}.]",
          "You still have your place. If you can't come now, tell whoever is bringing you.",
        ].join("\n"),
        textMessage: "Class changed: {class}, now {day} at {time}.",
        push: { title: "Class changed", body: "{short}: now {day} at {time}." },
        guardian: {
          subject: "Class changed: {class} ({member})",
          text: [
            "[{moved}{class}][{moved} on {before}][{moved} has moved to {when}.][{notMoved}{class} on {when} has changed.]",
            "[{endChanged}It now ends at {ends}.]",
            "[{roomChanged}It is now in {room}.]",
            "{member} still has a place. If they can't come now, tell whoever is bringing them.",
          ].join("\n"),
          textMessage: "{member}'s class changed: {short}, now {day} at {time}.",
          push: { title: "Class changed", body: "{member}: {short} has changed." },
        },
      },
    },
  },

  // Somebody else takes the class (stage 154, amending stage 31's decision 16): only where the
  // business chose to tell people (the pack's setting `tellCoachChange`, off to begin with).
  coachChange: {
    label: "{Term:staffmember} changes",
    description:
      "When somebody else takes a scheduled class, and the {term:business} chose to tell people booked " +
      "(Classes settings). To everyone booked and their parents or guardians.",
    about: "booking",
    essential: false,
    ...PHONE,
    slots: { ...CLASS_SLOTS, taker: { field: "class.staffMember.name", max: 40 } },
    messages: {
      changed: {
        subject: "{taker} is taking {class}",
        text: [
          "{taker} is now taking {class} on {when}[, in {room}].",
          "Your booking stays as it is. If the change does not suit, cancel it when you sign in.",
          "",
          SIGN_IN,
        ].join("\n"),
        textMessage: "{taker} is now taking {short}, {day} at {time}. Your booking stays as it is.",
        push: { title: "Who is taking your class", body: "{taker}: {short} at {time}." },
        guardian: {
          subject: "{taker} is taking {class} ({member})",
          text: [
            "{taker} is now taking {class} on {when}[, in {room}], which {member} is booked into.",
            "The booking stays as it is. If the change does not suit, cancel it when you sign in.",
            "",
            SIGN_IN,
          ].join("\n"),
          textMessage: "{taker} is now taking {member}'s class, {short}, {day} at {time}.",
          push: { title: "Who is taking the class", body: "{taker}: {short} at {time}." },
        },
      },
      // A {term:customer}'s guest (stage 181) has no account to sign in to.
      guest: {
        subject: "{taker} is taking {class}",
        text: [
          "{taker} is now taking {class} on {when}[, in {room}].",
          "You still have your place. If you can't come now, tell whoever is bringing you.",
        ].join("\n"),
        textMessage: "{taker} is now taking {short}, {day} at {time}. You still have your place.",
        push: { title: "Who is taking your class", body: "{taker}: {short} at {time}." },
        guardian: {
          subject: "{taker} is taking {class} ({member})",
          text: [
            "{taker} is now taking {class} on {when}[, in {room}], which {member} is coming to.",
            "They still have their place. If they can't come now, tell whoever is bringing them.",
          ].join("\n"),
          textMessage: "{taker} is now taking {member}'s class, {short}, {day} at {time}.",
          push: { title: "Who is taking the class", body: "{taker}: {short} at {time}." },
        },
      },
    },
  },

  // A place asked for and not given (stage 157, ADR 2172). A yes is a booking, and told as one.
  placeAnswer: {
    label: "Answers to asking for a place",
    description:
      "When staff say no to a {term:customer} who asked for a place in a class that is asked for " +
      "first. To the {term:customer} and their parents or guardians. A yes is told by Booking " +
      "confirmations.",
    about: "ask",
    ...PHONE,
    slots: CLASS_SLOTS,
    messages: {
      no: {
        subject: "No place in {class} this time",
        text: [
          "You asked for a place in {class} on {when}. The {term:business} can't give you one this time.",
          "Nothing was used or charged. You can pick another class when you sign in.",
          "",
          SIGN_IN,
        ].join("\n"),
        textMessage:
          "No place in {class}, {day} at {time}, this time. Nothing was used or charged.",
        push: { title: "No place this time", body: "{short}, {day} at {time}." },
        guardian: {
          subject: "No place in {class} this time ({member})",
          text: [
            "You asked for a place for {member} in {class} on {when}. The {term:business} can't give them one this time.",
            "Nothing was used or charged. You can pick another class when you sign in.",
            "",
            SIGN_IN,
          ].join("\n"),
          textMessage: "No place for {member} in {short}, {day} at {time}, this time.",
          push: { title: "No place this time", body: "{member}: {short} at {time}." },
        },
      },
    },
  },

  cancellation: {
    label: "Class cancellations",
    description:
      "When the {term:business} cancels a class (staff, a closure, or a series ended). To everyone whose " +
      "booking it cancelled and their parents or guardians: the reason, that nothing was used " +
      "or that a paid drop-in's money goes back once approved, with a file that takes it off " +
      "their calendar.",
    about: "booking",
    // A cancellation close to the class may go during quiet hours (ADR 0676).
    urgent: true,
    ...PHONE,
    slots: {
      ...CLASS_SLOTS,
      // What staff wrote for members, never their own reason beside it (stage 154).
      reason: { field: "class.membersReason", max: 200, optional: true },
      // The next class like it (stage 164): left out when none is on the timetable.
      next: { at: true, zone: "class.timezone", optional: true },
      money: {
        choice: {
          refund:
            "The money paid for it goes back to the card it was paid with, once the {term:business} approves the refund: you will get an email when it has been made.",
          rest: "Part of what was paid came back as credit when it was cancelled late. The rest goes back to the card it was paid with, once the {term:business} approves the refund.",
          credit: "What was paid for it has already come back as credit.",
          unpaid: "Nothing was charged.",
          membership: "Nothing was used from your membership or pass.",
        },
        guardian: {
          refund:
            "The money paid for it goes back to the card it was paid with, once the {term:business} approves the refund.",
          membership: "Nothing was used from their membership or pass.",
        },
      },
    },
    messages: {
      cancelled: {
        subject: "Cancelled by the {term:business}: {class}",
        text: [
          "The {term:business} has cancelled {class} on {when}.",
          "[The reason: {reason}]",
          "{money}",
          "[The next one is {next}. You can book it when you sign in.]",
          "",
          "The attached file takes it off your calendar.",
          SIGN_IN,
        ].join("\n"),
        textMessage:
          "Cancelled by the {term:business}: {class}, {day} at {time}. The email has the details.",
        push: { title: "Class cancelled", body: "{short}, {day} at {time}." },
        guardian: {
          subject: "Cancelled by the {term:business}: {class} ({member})",
          text: [
            "The {term:business} has cancelled {class} on {when}, which {member} was booked into.",
            "[The reason: {reason}]",
            "{money}",
            "[The next one is {next}. You can book it when you sign in.]",
            "",
            "The attached file takes it off your calendar.",
            SIGN_IN,
          ].join("\n"),
          textMessage:
            "Cancelled by the {term:business}: {short}, {day} at {time}, which {member} was booked into.",
          push: { title: "Class cancelled", body: "{member}: {short} at {time}." },
        },
        calendar: { ...CALENDAR, cancelled: true, update: true },
      },
    },
  },

  // What a late cancel or a no-show came to (stage 164, ADR 2240), told once, when it is settled.
  missed: {
    label: "Late cancels and no-shows",
    description:
      "What a late cancel or a no-show cost, once the class has started: a fee, a free one, or, " +
      "where too many stop people booking ahead, the class it used. To the {term:customer} and " +
      "their parents or guardians. Nothing is sent when the {term:business} has set none of these.",
    about: "booking",
    slots: {
      class: { field: "class.title" },
      when: { field: "class.startsAt", format: "datetime", zone: "class.timezone" },
      fee: { field: "missFee", format: "money", optional: true },
      late: { flag: true },
      noShow: { flag: true },
      free: { flag: true },
      freeOnly: { flag: true },
      used: { flag: true },
      makeUp: { flag: true },
      link: { link: "bookingsUrl" },
    },
    messages: {
      settled: {
        subject: "[{late}Late cancel][{noShow}Missed]: {class}",
        text: [
          "[{late}You cancelled {class} on {when} after free cancelling had ended.][{noShow}You missed {class} on {when}.]",
          "[It costs {fee}. You can see it with your payments when you sign in.]",
          "[{free}It was a free one for this year, so there is nothing to pay and you get the class back.]",
          "[{freeOnly}It was a free one for this year, so there is nothing to pay.]",
          "[{used}It used one class.]",
          "[{makeUp}You got a make-up class for it.]",
          "",
          "If something went wrong, tell the {term:business}.",
          SIGN_IN,
        ].join("\n"),
        guardian: {
          subject: "[{late}Late cancel][{noShow}Missed]: {class} ({member})",
          text: [
            "[{late}{member}'s place in {class} on {when} was cancelled after free cancelling had ended.][{noShow}{member} missed {class} on {when}.]",
            "[It costs {fee}. You can see it with your payments when you sign in.]",
            "[{free}It was a free one for this year, so there is nothing to pay and they get the class back.]",
            "[{freeOnly}It was a free one for this year, so there is nothing to pay.]",
            "[{used}It used one class.]",
            "[{makeUp}They got a make-up class for it.]",
            "",
            "If something went wrong, tell the {term:business}.",
            SIGN_IN,
          ].join("\n"),
        },
      },
    },
  },

  reminder: {
    label: "Class reminders",
    description:
      "Before each scheduled class (3 hours by default: the class type's reminder, else the " +
      "organisation's). To everyone booked and their parents or guardians, and a visitor who " +
      "paid for a place staff have not yet confirmed.",
    about: "booking",
    essential: false,
    ...PHONE,
    slots: {
      ...CLASS_SLOTS,
      ...BRING_SLOTS,
      // When the place of somebody who has not checked in is given away (stage 173, ADR 2331).
      by: { at: true, zone: "class.timezone", optional: true },
      early: { flag: true },
    },
    messages: {
      reminder: {
        subject: "Reminder: {class}",
        text: [
          "A reminder: you are booked into {class} on {when}[, in {room}].",
          ...BRING_LINES,
          "[Check in by {by}. After that your place goes to someone else.]",
          "If you cannot come, cancel when you sign in, so someone waiting can have the place.",
          "",
          SIGN_IN,
        ].join("\n"),
        textMessage:
          "Reminder: {class}, {day} at {time}.[{early} Check in early.] Can't come? Cancel when you sign in, so someone waiting gets the place.",
        push: {
          title: "Reminder for {day}[{early}: check in early]",
          body: "{class} at {time}.",
        },
        guardian: {
          subject: "Reminder: {class} ({member})",
          text: [
            "A reminder: {member} is booked into {class} on {when}[, in {room}].",
            ...THEIR_BRING_LINES,
            "[{member} has to be checked in by {by}. After that the place goes to someone else.]",
            "If they cannot come, cancel when you sign in, so someone waiting can have the place.",
            "",
            SIGN_IN,
          ].join("\n"),
          textMessage:
            "Reminder: {member} is booked into {short}, {day} at {time}.[{early} Check in early to keep the place.]",
          push: {
            title: "Reminder for {day}[{early}: check in early]",
            body: "{member}: {short} at {time}.",
          },
        },
      },
      // A {term:customer}'s guest (stage 181) has no account to sign in to.
      guest: {
        subject: "Reminder: {class}",
        text: [
          "A reminder: you are coming to {class} on {when}[, in {room}].",
          ...BRING_LINES,
          "[Check in by {by}. After that your place goes to someone else.]",
          "If you can't come, tell whoever is bringing you, so someone waiting can have the place.",
        ].join("\n"),
        textMessage:
          "Reminder: {class}, {day} at {time}.[{early} Check in early to keep your place.]",
        push: { title: "Reminder for {day}", body: "{class} at {time}." },
        guardian: {
          subject: "Reminder: {class} ({member})",
          text: [
            "A reminder: {member} is coming to {class} on {when}[, in {room}].",
            ...THEIR_BRING_LINES,
            "[{member} has to be checked in by {by}. After that the place goes to someone else.]",
            "If they can't come, tell whoever is bringing them, so someone waiting can have the place.",
          ].join("\n"),
          textMessage:
            "Reminder: {member} is coming to {short}, {day} at {time}.[{early} Check in early to keep the place.]",
          push: { title: "Reminder for {day}", body: "{member}: {short} at {time}." },
        },
      },
    },
  },

  // Somebody who had not checked in by the time places are given away (stage 173, ADR 2331).
  placeGiven: {
    label: "Places given away",
    description:
      "When somebody has not checked in by the time the {term:business} gives places away: their " +
      "place has gone, and whether it counts as a no-show. To the {term:customer} and their " +
      "parents or guardians.",
    about: "booking",
    // They may be on their way.
    urgent: true,
    ...PHONE,
    slots: { ...CLASS_SLOTS, counts: { flag: true } },
    messages: {
      given: {
        subject: "Your place was given away: {class}",
        text: [
          "You had not checked in for {class} on {when}, so your place was given away.",
          "[{counts}It counts as a no-show.]",
          "If you are nearly there, ask at the desk whether there is still room.",
          "",
          SIGN_IN,
        ].join("\n"),
        textMessage:
          "You had not checked in for {short} at {time}, so your place was given away. Nearly there? Ask at the desk.",
        push: {
          title: "Your place was given away",
          body: "{short} at {time}. Nearly there? Ask at the desk.",
        },
        guardian: {
          subject: "{member}'s place was given away: {class}",
          text: [
            "{member} had not been checked in for {class} on {when}, so the place was given away.",
            "[{counts}It counts as a no-show.]",
            "If you are nearly there, ask at the desk whether there is still room.",
            "",
            SIGN_IN,
          ].join("\n"),
          textMessage:
            "{member} had not been checked in for {short} at {time}, so the place was given away.",
          push: { title: "A place was given away", body: "{member}: {short} at {time}." },
        },
      },
    },
  },

  dropIn: {
    label: "Drop-in payments and refunds",
    description:
      "When a visitor pays for a class that staff still have to confirm, and when a paid " +
      "drop-in's refund has been made. About the order: to the address that paid it, never " +
      "anyone else.",
    // About the order (the coordinator's D3): a payer's notice goes to the address that paid.
    about: "order",
    slots: {
      what: {
        each: {
          object: "booking",
          via: "dropInOrder",
          max: 1,
          line: "{class} on {when}",
          slots: {
            class: { field: "class.title" },
            when: { field: "class.startsAt", format: "datetime", zone: "class.timezone" },
          },
        },
      },
      link: { link: "bookingsUrl" },
    },
    messages: {
      held: {
        subject: "Payment received",
        text: [
          "Payment received for {what}. Your place is held: the {term:business} confirms it shortly, and you will get an email when it has.",
          "",
          SIGN_IN,
        ].join("\n"),
      },
      refunded: {
        subject: "Refund made",
        text: [
          "Your refund for {what} has been made to the card you paid with. Banks can take a few days to show it.",
          "",
          SIGN_IN,
        ].join("\n"),
      },
    },
  },
  // Feedback after a class (stage 29 step 5, decision 4; ADR 0723): a follow-up, which a member
  // may stop with one tap (ADR 0675), carrying a personal link to the form the gym chose
  // (`feedbackForm`). The host makes the link for the booking's Person about this booking, good
  // for a week, and sends it at most once a month to a member; a child's goes to their guardian,
  // never to the child's own address. The same link is "Needs your attention" in the app.
  feedback: {
    label: "Feedback after a class",
    description:
      "A few hours after a {term:customer} is ticked as come (3 by default), when a feedback form is " +
      "chosen in the settings: a short email asking how the class was, with a link to the form " +
      "that works once and for a week. At most once a month to a {term:customer}; a child's goes to their " +
      "parent or guardian. {Term:customers} can stop these emails with one tap.",
    about: "booking",
    purpose: "follow_up",
    slots: {
      class: { field: "class.title" },
      day: { field: "class.startsAt", format: "date", zone: "class.timezone" },
      form: { formLink: { object: "forms.form", setting: "feedbackForm", days: 7, once: 30 } },
    },
    messages: {
      ask: {
        subject: "How was {class}?",
        text: [
          "Thank you for coming to {class} on {day}. How was it?",
          "",
          "Tell us here (it takes a minute; the link works once, for a week):",
          "{form}",
        ].join("\n"),
        guardian: {
          subject: "How was {class}? ({member})",
          text: [
            "Thank you for bringing {member} to {class} on {day}. How was it?",
            "",
            "Tell us here (it takes a minute; the link works once, for a week):",
            "{form}",
          ].join("\n"),
        },
      },
    },
  },
  // A make-up class nobody has used (stage 182). Its last day is the host's own sum, which stands
  // behind the end of any allowance (ADR 0590, the 2026-12-26 note).
  makeUpEnding: {
    label: "Make-up classes running out",
    description:
      "Three days before the last day of a make-up class nobody has used, with a link to book; and " +
      "the morning after that day, to say it has ended.",
    about: "makeup",
    essential: false,
    channels: ["email", "text", "push"],
    open: { screen: "timetable" },
    slots: { day: { field: "until", format: "date" }, link: { link: "bookingsUrl" } },
    messages: {
      ending: {
        subject: "Use your make-up class by {day}",
        text: "You have a make-up class you haven't used. Its last day is {day}.\n\nBook a class when you sign in[: {link}].",
        textMessage: "You have a make-up class you haven't used. Its last day is {day}.",
        push: { title: "Use it by {day}", body: "You have a make-up class you haven't used." },
        guardian: {
          subject: "Use {member}'s make-up class by {day}",
          text: "{member} has a make-up class they haven't used. Its last day is {day}.\n\nBook a class when you sign in[: {link}].",
          textMessage: "{member} has a make-up class they haven't used. Its last day is {day}.",
          push: { title: "Use it by {day}", body: "{member} has a make-up class to use." },
        },
      },
      ended: {
        subject: "Your make-up class has ended",
        text: "The last day to use your make-up class was {day}, so you can't book with it any more.\n\nYou can see your bookings when you sign in[: {link}].",
        textMessage: "Your make-up class has ended. Its last day was {day}.",
        push: { title: "Your make-up class has ended", body: "Its last day was {day}." },
        guardian: {
          subject: "{member}'s make-up class has ended",
          text: "The last day to use {member}'s make-up class was {day}, so you can't book with it any more.\n\nYou can see their bookings when you sign in[: {link}].",
          textMessage: "{member}'s make-up class has ended. Its last day was {day}.",
          push: { title: "A make-up class has ended", body: "{member}: its last day was {day}." },
        },
      },
    },
  },
} satisfies Record<string, RoutineMailSpec>;
