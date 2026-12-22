// The sample data of MoveVisitView's frames (design/apps/trade.figcraft#78124), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { MoveVisitViewProps } from "../../../../packs/jobs/blocks/jobs-schedule/move-view.tsx";

export const fixture = {
  /** Frame 78124. */
  main: {
    names: "Chloe, Sam and Olivia",
    title: "Move the visit at 88 Marion Street",
    description: "Blocked kitchen sink · Belle & Hart BH‑11885 · booked Wed 9 Dec, 8 to 10 am, Sam",
    reason: "The tenant can't make it",
    optionCards: [
      {
        id: "1",
        line: "Sam Okafor, Van 1. After 6 Dalhousie Street, Haberfield, 11 min away.",
        title: "Thu 10 Dec, 10 am to 12 pm",
        value: "thu-10-dec-10-am-to-12-pm",
        kind: "chosen",
      },
      {
        id: "2",
        line: "Sam Okafor, Van 1. At 66 Marion Street, Leichhardt at 12, in the same street.",
        title: "Fri 11 Dec, 12 to 2 pm",
        value: "fri-11-dec-12-to-2-pm",
        kind: "open",
      },
      {
        id: "3",
        line: "Priya Shah, Van 3. The first visit of the day, 21 min from home in Earlwood.",
        title: "Thu 10 Dec, 8 to 10 am",
        value: "thu-10-dec-8-to-10-am",
        kind: "open",
      },
    ],
    toldCards2: [
      {
        id: "1",
        how: "Customer · not told, the window stays 10 am to 12 pm",
        who: "Emma Sutherland",
        told: false,
      },
      {
        id: "2",
        how: "Technician, Van 1 · on their phone",
        who: "Sam Okafor",
        words: "Today: 9 Trafalgar Street, Annandale is off your day. Priya has it.",
        told: true,
      },
      {
        id: "3",
        how: "Technician, Van 3 · on their phone",
        who: "Priya Shah",
        words:
          "Today: added 9 Trafalgar Street, Annandale, window 10 am to 12 pm. Leaking shower mixer, 1 h. It is your next visit.",
        told: true,
      },
    ],
    meta: "Chloe Davies · today, 11:02 am",
    text: "Sorry, I've been called in to work tomorrow morning. Could you do Thursday instead?",
    toldCards: [
      {
        id: "1",
        how: "Tenant · text to 0405 555 334",
        who: "Chloe Davies",
        words:
          "Hi Chloe, no problem. Your visit has moved to Thu 10 Dec between 10 am and 12 pm. Your plumber will text when they are on the way.",
      },
      {
        id: "2",
        how: "Technician, Van 1 · on their phone",
        who: "Sam Okafor",
        words:
          "Wed 9 Dec: 88 Marion Street, Leichhardt is off your day. Thu 10 Dec: added, 10 am to 12 pm, blocked kitchen sink.",
      },
      {
        id: "3",
        how: "Property manager, Belle & Hart Real Estate · email",
        who: "Olivia Grant",
        words:
          "BH‑11885, 88 Marion Street, Leichhardt: the tenant asked to move the visit. It is now Thu 10 Dec between 10 am and 12 pm, a day later than booked.",
      },
    ],
    radioGroupValue: "thu-10-dec-10-am-to-12-pm",
  },
  /** Frame 78750. */
  mainPhone: {
    names: "Chloe, Sam and Olivia",
    title: "Move the visit at 88 Marion Street",
    description: "Blocked kitchen sink · Belle & Hart BH‑11885 · booked Wed 9 Dec, 8 to 10 am, Sam",
    reason: "The tenant can't make it",
    optionCards: [
      {
        id: "1",
        line: "Sam Okafor, Van 1. After 6 Dalhousie Street, Haberfield, 11 min away.",
        title: "Thu 10 Dec, 10 am to 12 pm",
        value: "thu-10-dec-10-am-to-12-pm",
        kind: "chosen",
      },
      {
        id: "2",
        line: "Sam Okafor, Van 1. At 66 Marion Street, Leichhardt at 12, in the same street.",
        title: "Fri 11 Dec, 12 to 2 pm",
        value: "fri-11-dec-12-to-2-pm",
        kind: "open",
      },
      {
        id: "3",
        line: "Priya Shah, Van 3. The first visit of the day, 21 min from home in Earlwood.",
        title: "Thu 10 Dec, 8 to 10 am",
        value: "thu-10-dec-8-to-10-am",
        kind: "open",
      },
    ],
    toldCards2: [
      {
        id: "1",
        how: "Customer · not told, the window stays 10 am to 12 pm",
        who: "Emma Sutherland",
        told: false,
      },
      {
        id: "2",
        how: "Technician, Van 1 · on their phone",
        who: "Sam Okafor",
        words: "Today: 9 Trafalgar Street, Annandale is off your day. Priya has it.",
        told: true,
      },
      {
        id: "3",
        how: "Technician, Van 3 · on their phone",
        who: "Priya Shah",
        words:
          "Today: added 9 Trafalgar Street, Annandale, window 10 am to 12 pm. Leaking shower mixer, 1 h. It is your next visit.",
        told: true,
      },
    ],
    meta: "Chloe Davies · today, 11:02 am",
    text: "Sorry, I've been called in to work tomorrow morning. Could you do Thursday instead?",
    toldCards: [
      {
        id: "1",
        how: "Tenant · text to 0405 555 334",
        who: "Chloe Davies",
        words:
          "Hi Chloe, no problem. Your visit has moved to Thu 10 Dec between 10 am and 12 pm. Your plumber will text when they are on the way.",
      },
      {
        id: "2",
        how: "Technician, Van 1 · on their phone",
        who: "Sam Okafor",
        words:
          "Wed 9 Dec: 88 Marion Street, Leichhardt is off your day. Thu 10 Dec: added, 10 am to 12 pm, blocked kitchen sink.",
      },
      {
        id: "3",
        how: "Property manager, Belle & Hart Real Estate · email",
        who: "Olivia Grant",
        words:
          "BH‑11885, 88 Marion Street, Leichhardt: the tenant asked to move the visit. It is now Thu 10 Dec between 10 am and 12 pm, a day later than booked.",
      },
    ],
    radioGroupValue: "thu-10-dec-10-am-to-12-pm",
  },
  /** Frame 79035. */
  overran: {
    names: "Sam and Priya",
    title: "Move the visit at 9 Trafalgar Street",
    description: "Leaking shower mixer · Emma Sutherland · booked today, 10 am to 12 pm, Sam",
    reason: "The job before overran",
    optionCards: [
      {
        id: "1",
        line: "Priya Shah, Van 3. Free now in Dulwich Hill, 17 min away: there about 11:50 am.",
        title: "Today, 10 am to 12 pm, the same window",
        value: "today-10-am-to-12-pm-the-same-window",
        kind: "chosen",
      },
      {
        id: "2",
        line: "Sam Okafor, Van 1. After 31 Balmain Road, Leichhardt, 10 min away.",
        title: "Today, 2 to 4 pm",
        value: "today-2-to-4-pm",
        kind: "open",
      },
    ],
    toldCards2: [
      {
        id: "1",
        how: "Customer · not told, the window stays 10 am to 12 pm",
        who: "Emma Sutherland",
        told: false,
      },
      {
        id: "2",
        how: "Technician, Van 1 · on their phone",
        who: "Sam Okafor",
        words: "Today: 9 Trafalgar Street, Annandale is off your day. Priya has it.",
        told: true,
      },
      {
        id: "3",
        how: "Technician, Van 3 · on their phone",
        who: "Priya Shah",
        words:
          "Today: added 9 Trafalgar Street, Annandale, window 10 am to 12 pm. Leaking shower mixer, 1 h. It is your next visit.",
        told: true,
      },
    ],
    meta: "Chloe Davies · today, 11:02 am",
    text: "Sorry, I've been called in to work tomorrow morning. Could you do Thursday instead?",
    toldCards: [
      {
        id: "1",
        how: "Tenant · text to 0405 555 334",
        who: "Chloe Davies",
        words:
          "Hi Chloe, no problem. Your visit has moved to Thu 10 Dec between 10 am and 12 pm. Your plumber will text when they are on the way.",
      },
      {
        id: "2",
        how: "Technician, Van 1 · on their phone",
        who: "Sam Okafor",
        words:
          "Wed 9 Dec: 88 Marion Street, Leichhardt is off your day. Thu 10 Dec: added, 10 am to 12 pm, blocked kitchen sink.",
      },
      {
        id: "3",
        how: "Property manager, Belle & Hart Real Estate · email",
        who: "Olivia Grant",
        words:
          "BH‑11885, 88 Marion Street, Leichhardt: the tenant asked to move the visit. It is now Thu 10 Dec between 10 am and 12 pm, a day later than booked.",
      },
    ],
    overran: true,
    radioGroupValue: "today-10-am-to-12-pm-the-same-window",
  },
  /** Frame 79478. */
  overranPhone: {
    names: "Sam and Priya",
    title: "Move the visit at 9 Trafalgar Street",
    description: "Leaking shower mixer · Emma Sutherland · booked today, 10 am to 12 pm, Sam",
    reason: "The job before overran",
    optionCards: [
      {
        id: "1",
        line: "Priya Shah, Van 3. Free now in Dulwich Hill, 17 min away: there about 11:50 am.",
        title: "Today, 10 am to 12 pm, the same window",
        value: "today-10-am-to-12-pm-the-same-window",
        kind: "chosen",
      },
      {
        id: "2",
        line: "Sam Okafor, Van 1. After 31 Balmain Road, Leichhardt, 10 min away.",
        title: "Today, 2 to 4 pm",
        value: "today-2-to-4-pm",
        kind: "open",
      },
    ],
    toldCards2: [
      {
        id: "1",
        how: "Customer · not told, the window stays 10 am to 12 pm",
        who: "Emma Sutherland",
        told: false,
      },
      {
        id: "2",
        how: "Technician, Van 1 · on their phone",
        who: "Sam Okafor",
        words: "Today: 9 Trafalgar Street, Annandale is off your day. Priya has it.",
        told: true,
      },
      {
        id: "3",
        how: "Technician, Van 3 · on their phone",
        who: "Priya Shah",
        words:
          "Today: added 9 Trafalgar Street, Annandale, window 10 am to 12 pm. Leaking shower mixer, 1 h. It is your next visit.",
        told: true,
      },
    ],
    meta: "Chloe Davies · today, 11:02 am",
    text: "Sorry, I've been called in to work tomorrow morning. Could you do Thursday instead?",
    toldCards: [
      {
        id: "1",
        how: "Tenant · text to 0405 555 334",
        who: "Chloe Davies",
        words:
          "Hi Chloe, no problem. Your visit has moved to Thu 10 Dec between 10 am and 12 pm. Your plumber will text when they are on the way.",
      },
      {
        id: "2",
        how: "Technician, Van 1 · on their phone",
        who: "Sam Okafor",
        words:
          "Wed 9 Dec: 88 Marion Street, Leichhardt is off your day. Thu 10 Dec: added, 10 am to 12 pm, blocked kitchen sink.",
      },
      {
        id: "3",
        how: "Property manager, Belle & Hart Real Estate · email",
        who: "Olivia Grant",
        words:
          "BH‑11885, 88 Marion Street, Leichhardt: the tenant asked to move the visit. It is now Thu 10 Dec between 10 am and 12 pm, a day later than booked.",
      },
    ],
    overran: true,
    radioGroupValue: "today-10-am-to-12-pm-the-same-window",
  },
  /** Frame 81006. */
  crewSick: {
    names: "Grace, Dale and Nadia",
    title: "Move the visit at 104 Illawarra Road",
    description:
      "Replace shower head and arm, leak under the bathroom vanity · Cooks River M‑2270 and M‑2284 · booked Thu 10 Dec, 12 to 2 pm, Priya",
    reason: "The crew is off sick",
    optionCards: [
      {
        id: "1",
        line: "Dale Nguyen, Van 2. After 101 Denison Road, Dulwich Hill, 11 min away.",
        title: "Thu 10 Dec, 2 to 4 pm",
        value: "thu-10-dec-2-to-4-pm",
        kind: "chosen",
      },
      {
        id: "2",
        line: "Sam Okafor, Van 1. After 66 Marion Street, Leichhardt, 15 min away.",
        title: "Fri 11 Dec, 2 to 4 pm",
        value: "fri-11-dec-2-to-4-pm",
        kind: "open",
      },
      {
        id: "3",
        line: "Sam Okafor is at 90 Liverpool Road, Ashfield and Dale Nguyen is at 101 Denison Road, Dulwich Hill.",
        title: "Thu 10 Dec, 12 to 2 pm, the same window",
        value: "thu-10-dec-12-to-2-pm-the-same-window",
        kind: "blocked",
      },
    ],
    toldCards2: [
      {
        id: "1",
        how: "Tenant · text to 0447 555 126",
        who: "Grace O'Neill",
        words:
          "Hi Grace, it's Jo from Marsh Plumbing & Gas. Our plumber is off sick on Thursday, so your visit for the shower head and the vanity leak has moved to Thu 10 Dec between 2 and 4 pm. Reply here if that doesn't suit.",
        told: true,
      },
      {
        id: "2",
        how: "Technician, Van 2 · on their phone",
        who: "Dale Nguyen",
        words:
          "Thu 10 Dec: added 104 Illawarra Road, Marrickville, 2 to 4 pm. Replace shower head and arm, leak under the bathroom vanity, 1 h 30 min.",
        told: true,
      },
      {
        id: "3",
        how: "Property manager, Cooks River Realty · email",
        who: "Nadia Haddad",
        words:
          "M‑2270 and M‑2284, 104 Illawarra Road, Marrickville: our plumber is off sick, so the visit has moved from 12 to 2 pm to 2 to 4 pm on Thu 10 Dec. The tenant has been told.",
        told: true,
      },
      {
        id: "4",
        how: "Technician, Van 3 · not told, off sick",
        who: "Priya Shah",
        told: false,
      },
    ],
    meta: "Chloe Davies · today, 11:02 am",
    text: "Sorry, I've been called in to work tomorrow morning. Could you do Thursday instead?",
    toldCards: [
      {
        id: "1",
        how: "Tenant · text to 0405 555 334",
        who: "Chloe Davies",
        words:
          "Hi Chloe, no problem. Your visit has moved to Thu 10 Dec between 10 am and 12 pm. Your plumber will text when they are on the way.",
      },
      {
        id: "2",
        how: "Technician, Van 1 · on their phone",
        who: "Sam Okafor",
        words:
          "Wed 9 Dec: 88 Marion Street, Leichhardt is off your day. Thu 10 Dec: added, 10 am to 12 pm, blocked kitchen sink.",
      },
      {
        id: "3",
        how: "Property manager, Belle & Hart Real Estate · email",
        who: "Olivia Grant",
        words:
          "BH‑11885, 88 Marion Street, Leichhardt: the tenant asked to move the visit. It is now Thu 10 Dec between 10 am and 12 pm, a day later than booked.",
      },
    ],
    crewSick: true,
    radioGroupValue: "thu-10-dec-2-to-4-pm",
  },
  /** Frame 81553. */
  crewSickPhone: {
    names: "Grace, Dale and Nadia",
    title: "Move the visit at 104 Illawarra Road",
    description:
      "Replace shower head and arm, leak under the bathroom vanity · Cooks River M‑2270 and M‑2284 · booked Thu 10 Dec, 12 to 2 pm, Priya",
    reason: "The crew is off sick",
    optionCards: [
      {
        id: "1",
        line: "Dale Nguyen, Van 2. After 101 Denison Road, Dulwich Hill, 11 min away.",
        title: "Thu 10 Dec, 2 to 4 pm",
        value: "thu-10-dec-2-to-4-pm",
        kind: "chosen",
      },
      {
        id: "2",
        line: "Sam Okafor, Van 1. After 66 Marion Street, Leichhardt, 15 min away.",
        title: "Fri 11 Dec, 2 to 4 pm",
        value: "fri-11-dec-2-to-4-pm",
        kind: "open",
      },
      {
        id: "3",
        line: "Sam Okafor is at 90 Liverpool Road, Ashfield and Dale Nguyen is at 101 Denison Road, Dulwich Hill.",
        title: "Thu 10 Dec, 12 to 2 pm, the same window",
        value: "thu-10-dec-12-to-2-pm-the-same-window",
        kind: "blocked",
      },
    ],
    toldCards2: [
      {
        id: "1",
        how: "Tenant · text to 0447 555 126",
        who: "Grace O'Neill",
        words:
          "Hi Grace, it's Jo from Marsh Plumbing & Gas. Our plumber is off sick on Thursday, so your visit for the shower head and the vanity leak has moved to Thu 10 Dec between 2 and 4 pm. Reply here if that doesn't suit.",
        told: true,
      },
      {
        id: "2",
        how: "Technician, Van 2 · on their phone",
        who: "Dale Nguyen",
        words:
          "Thu 10 Dec: added 104 Illawarra Road, Marrickville, 2 to 4 pm. Replace shower head and arm, leak under the bathroom vanity, 1 h 30 min.",
        told: true,
      },
      {
        id: "3",
        how: "Property manager, Cooks River Realty · email",
        who: "Nadia Haddad",
        words:
          "M‑2270 and M‑2284, 104 Illawarra Road, Marrickville: our plumber is off sick, so the visit has moved from 12 to 2 pm to 2 to 4 pm on Thu 10 Dec. The tenant has been told.",
        told: true,
      },
      {
        id: "4",
        how: "Technician, Van 3 · not told, off sick",
        who: "Priya Shah",
        told: false,
      },
    ],
    meta: "Chloe Davies · today, 11:02 am",
    text: "Sorry, I've been called in to work tomorrow morning. Could you do Thursday instead?",
    toldCards: [
      {
        id: "1",
        how: "Tenant · text to 0405 555 334",
        who: "Chloe Davies",
        words:
          "Hi Chloe, no problem. Your visit has moved to Thu 10 Dec between 10 am and 12 pm. Your plumber will text when they are on the way.",
      },
      {
        id: "2",
        how: "Technician, Van 1 · on their phone",
        who: "Sam Okafor",
        words:
          "Wed 9 Dec: 88 Marion Street, Leichhardt is off your day. Thu 10 Dec: added, 10 am to 12 pm, blocked kitchen sink.",
      },
      {
        id: "3",
        how: "Property manager, Belle & Hart Real Estate · email",
        who: "Olivia Grant",
        words:
          "BH‑11885, 88 Marion Street, Leichhardt: the tenant asked to move the visit. It is now Thu 10 Dec between 10 am and 12 pm, a day later than booked.",
      },
    ],
    crewSick: true,
    radioGroupValue: "thu-10-dec-2-to-4-pm",
  },
  /** Frame 81815. */
  moved: {
    title: "Move the visit at 88 Marion Street",
    description: "Blocked kitchen sink · Belle & Hart BH‑11885 · booked Wed 9 Dec, 8 to 10 am, Sam",
    names: "Chloe Davies, Sam Okafor and Olivia Grant",
    reason: "The tenant can't make it",
    optionCards: [
      {
        id: "1",
        line: "Sam Okafor, Van 1. After 6 Dalhousie Street, Haberfield, 11 min away.",
        title: "Thu 10 Dec, 10 am to 12 pm",
        value: "thu-10-dec-10-am-to-12-pm",
        kind: "chosen",
      },
      {
        id: "2",
        line: "Sam Okafor, Van 1. At 66 Marion Street, Leichhardt at 12, in the same street.",
        title: "Fri 11 Dec, 12 to 2 pm",
        value: "fri-11-dec-12-to-2-pm",
        kind: "open",
      },
      {
        id: "3",
        line: "Priya Shah, Van 3. The first visit of the day, 21 min from home in Earlwood.",
        title: "Thu 10 Dec, 8 to 10 am",
        value: "thu-10-dec-8-to-10-am",
        kind: "open",
      },
    ],
    toldCards2: [
      {
        id: "1",
        how: "Customer · not told, the window stays 10 am to 12 pm",
        who: "Emma Sutherland",
        told: false,
      },
      {
        id: "2",
        how: "Technician, Van 1 · on their phone",
        who: "Sam Okafor",
        words: "Today: 9 Trafalgar Street, Annandale is off your day. Priya has it.",
        told: true,
      },
      {
        id: "3",
        how: "Technician, Van 3 · on their phone",
        who: "Priya Shah",
        words:
          "Today: added 9 Trafalgar Street, Annandale, window 10 am to 12 pm. Leaking shower mixer, 1 h. It is your next visit.",
        told: true,
      },
    ],
    meta: "Chloe Davies · today, 11:02 am",
    text: "Sorry, I've been called in to work tomorrow morning. Could you do Thursday instead?",
    toldCards: [
      {
        id: "1",
        how: "Tenant · text to 0405 555 334",
        who: "Chloe Davies",
        words:
          "Hi Chloe, no problem. Your visit has moved to Thu 10 Dec between 10 am and 12 pm. Your plumber will text when they are on the way.",
      },
      {
        id: "2",
        how: "Technician, Van 1 · on their phone",
        who: "Sam Okafor",
        words:
          "Wed 9 Dec: 88 Marion Street, Leichhardt is off your day. Thu 10 Dec: added, 10 am to 12 pm, blocked kitchen sink.",
      },
      {
        id: "3",
        how: "Property manager, Belle & Hart Real Estate · email",
        who: "Olivia Grant",
        words:
          "BH‑11885, 88 Marion Street, Leichhardt: the tenant asked to move the visit. It is now Thu 10 Dec between 10 am and 12 pm, a day later than booked.",
      },
    ],
    moved: true,
    radioGroupValue: "thu-10-dec-10-am-to-12-pm",
  },
  /** Frame 82368. */
  movedPhone: {
    title: "Move the visit at 88 Marion Street",
    description: "Blocked kitchen sink · Belle & Hart BH‑11885 · booked Wed 9 Dec, 8 to 10 am, Sam",
    names: "Chloe Davies, Sam Okafor and Olivia Grant",
    reason: "The tenant can't make it",
    optionCards: [
      {
        id: "1",
        line: "Sam Okafor, Van 1. After 6 Dalhousie Street, Haberfield, 11 min away.",
        title: "Thu 10 Dec, 10 am to 12 pm",
        value: "thu-10-dec-10-am-to-12-pm",
        kind: "chosen",
      },
      {
        id: "2",
        line: "Sam Okafor, Van 1. At 66 Marion Street, Leichhardt at 12, in the same street.",
        title: "Fri 11 Dec, 12 to 2 pm",
        value: "fri-11-dec-12-to-2-pm",
        kind: "open",
      },
      {
        id: "3",
        line: "Priya Shah, Van 3. The first visit of the day, 21 min from home in Earlwood.",
        title: "Thu 10 Dec, 8 to 10 am",
        value: "thu-10-dec-8-to-10-am",
        kind: "open",
      },
    ],
    toldCards2: [
      {
        id: "1",
        how: "Customer · not told, the window stays 10 am to 12 pm",
        who: "Emma Sutherland",
        told: false,
      },
      {
        id: "2",
        how: "Technician, Van 1 · on their phone",
        who: "Sam Okafor",
        words: "Today: 9 Trafalgar Street, Annandale is off your day. Priya has it.",
        told: true,
      },
      {
        id: "3",
        how: "Technician, Van 3 · on their phone",
        who: "Priya Shah",
        words:
          "Today: added 9 Trafalgar Street, Annandale, window 10 am to 12 pm. Leaking shower mixer, 1 h. It is your next visit.",
        told: true,
      },
    ],
    meta: "Chloe Davies · today, 11:02 am",
    text: "Sorry, I've been called in to work tomorrow morning. Could you do Thursday instead?",
    toldCards: [
      {
        id: "1",
        how: "Tenant · text to 0405 555 334",
        who: "Chloe Davies",
        words:
          "Hi Chloe, no problem. Your visit has moved to Thu 10 Dec between 10 am and 12 pm. Your plumber will text when they are on the way.",
      },
      {
        id: "2",
        how: "Technician, Van 1 · on their phone",
        who: "Sam Okafor",
        words:
          "Wed 9 Dec: 88 Marion Street, Leichhardt is off your day. Thu 10 Dec: added, 10 am to 12 pm, blocked kitchen sink.",
      },
      {
        id: "3",
        how: "Property manager, Belle & Hart Real Estate · email",
        who: "Olivia Grant",
        words:
          "BH‑11885, 88 Marion Street, Leichhardt: the tenant asked to move the visit. It is now Thu 10 Dec between 10 am and 12 pm, a day later than booked.",
      },
    ],
    moved: true,
    radioGroupValue: "thu-10-dec-10-am-to-12-pm",
  },
} satisfies Record<string, Partial<MoveVisitViewProps>>;
