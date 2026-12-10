// The sample data of MoveVisitView's frames (design/apps/trade.figcraft#78124), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { MoveVisitViewProps } from "../../../../packs/jobs/blocks/jobs-schedule/move-view.tsx";

export const fixture = {
  /** Frame 78124. */
  main: {
    radioGroupValue: "thu-10-dec-10-am-to-12-pm",
    title: "Move the visit at 88 Marion Street",
    description: "Blocked kitchen sink · Belle & Hart BH‑11885 · booked Wed 9 Dec, 8 to 10 am, Sam",
    names: "Chloe, Sam and Olivia",
    optionCards: [
      {
        id: "1",
        title: "Thu 10 Dec, 10 am to 12 pm",
        kind: "chosen",
        line: "Sam Okafor, Van 1. After 6 Dalhousie Street, Haberfield, 11 min away.",
        value: "thu-10-dec-10-am-to-12-pm",
      },
      {
        id: "2",
        title: "Fri 11 Dec, 12 to 2 pm",
        kind: "open",
        line: "Sam Okafor, Van 1. He is at 66 Marion Street, Leichhardt at 12, in the same street.",
        value: "fri-11-dec-12-to-2-pm",
      },
      {
        id: "3",
        title: "Thu 10 Dec, 8 to 10 am",
        kind: "open",
        line: "Priya Shah, Van 3. Her first visit of the day, 21 min from home in Earlwood.",
        value: "thu-10-dec-8-to-10-am",
      },
    ],
    toldCards2: [
      {
        id: "1",
        told: false,
        how: "Customer · not told, her window stays 10 am to 12 pm",
        who: "Emma Sutherland",
      },
      {
        id: "2",
        told: true,
        how: "Technician, Van 1 · on his phone",
        who: "Sam Okafor",
        words: "Today: 9 Trafalgar Street, Annandale is off your day. Priya has it.",
      },
      {
        id: "3",
        told: true,
        how: "Technician, Van 3 · on her phone",
        who: "Priya Shah",
        words:
          "Today: added 9 Trafalgar Street, Annandale, window 10 am to 12 pm. Leaking shower mixer, 1 h. It is your next visit.",
      },
    ],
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
        how: "Technician, Van 1 · on his phone",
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
  },
  /** Frame 78750. */
  mainPhone: {
    radioGroupValue: "thu-10-dec-10-am-to-12-pm",
    title: "Move the visit at 88 Marion Street",
    description: "Blocked kitchen sink · Belle & Hart BH‑11885 · booked Wed 9 Dec, 8 to 10 am, Sam",
    names: "Chloe, Sam and Olivia",
    optionCards: [
      {
        id: "1",
        title: "Thu 10 Dec, 10 am to 12 pm",
        kind: "chosen",
        line: "Sam Okafor, Van 1. After 6 Dalhousie Street, Haberfield, 11 min away.",
        value: "thu-10-dec-10-am-to-12-pm",
      },
      {
        id: "2",
        title: "Fri 11 Dec, 12 to 2 pm",
        kind: "open",
        line: "Sam Okafor, Van 1. He is at 66 Marion Street, Leichhardt at 12, in the same street.",
        value: "fri-11-dec-12-to-2-pm",
      },
      {
        id: "3",
        title: "Thu 10 Dec, 8 to 10 am",
        kind: "open",
        line: "Priya Shah, Van 3. Her first visit of the day, 21 min from home in Earlwood.",
        value: "thu-10-dec-8-to-10-am",
      },
    ],
    toldCards2: [
      {
        id: "1",
        told: false,
        how: "Customer · not told, her window stays 10 am to 12 pm",
        who: "Emma Sutherland",
      },
      {
        id: "2",
        told: true,
        how: "Technician, Van 1 · on his phone",
        who: "Sam Okafor",
        words: "Today: 9 Trafalgar Street, Annandale is off your day. Priya has it.",
      },
      {
        id: "3",
        told: true,
        how: "Technician, Van 3 · on her phone",
        who: "Priya Shah",
        words:
          "Today: added 9 Trafalgar Street, Annandale, window 10 am to 12 pm. Leaking shower mixer, 1 h. It is your next visit.",
      },
    ],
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
        how: "Technician, Van 1 · on his phone",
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
  },
  /** Frame 79035. */
  overran: {
    radioGroupValue: "today-10-am-to-12-pm-the-same-window",
    title: "Move the visit at 9 Trafalgar Street",
    description: "Leaking shower mixer · Emma Sutherland · booked today, 10 am to 12 pm, Sam",
    names: "Sam and Priya",
    optionCards: [
      {
        id: "1",
        title: "Today, 10 am to 12 pm, the same window",
        kind: "chosen",
        line: "Priya Shah, Van 3. Free now in Dulwich Hill, 17 min away: there about 11:50 am.",
        value: "today-10-am-to-12-pm-the-same-window",
      },
      {
        id: "2",
        title: "Today, 2 to 4 pm",
        kind: "open",
        line: "Sam Okafor, Van 1. After 31 Balmain Road, Leichhardt, 10 min away.",
        value: "today-2-to-4-pm",
      },
    ],
    toldCards2: [
      {
        id: "1",
        told: false,
        how: "Customer · not told, her window stays 10 am to 12 pm",
        who: "Emma Sutherland",
      },
      {
        id: "2",
        told: true,
        how: "Technician, Van 1 · on his phone",
        who: "Sam Okafor",
        words: "Today: 9 Trafalgar Street, Annandale is off your day. Priya has it.",
      },
      {
        id: "3",
        told: true,
        how: "Technician, Van 3 · on her phone",
        who: "Priya Shah",
        words:
          "Today: added 9 Trafalgar Street, Annandale, window 10 am to 12 pm. Leaking shower mixer, 1 h. It is your next visit.",
      },
    ],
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
        how: "Technician, Van 1 · on his phone",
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
  },
  /** Frame 79478. */
  overranPhone: {
    radioGroupValue: "today-10-am-to-12-pm-the-same-window",
    title: "Move the visit at 9 Trafalgar Street",
    description: "Leaking shower mixer · Emma Sutherland · booked today, 10 am to 12 pm, Sam",
    names: "Sam and Priya",
    optionCards: [
      {
        id: "1",
        title: "Today, 10 am to 12 pm, the same window",
        kind: "chosen",
        line: "Priya Shah, Van 3. Free now in Dulwich Hill, 17 min away: there about 11:50 am.",
        value: "today-10-am-to-12-pm-the-same-window",
      },
      {
        id: "2",
        title: "Today, 2 to 4 pm",
        kind: "open",
        line: "Sam Okafor, Van 1. After 31 Balmain Road, Leichhardt, 10 min away.",
        value: "today-2-to-4-pm",
      },
    ],
    toldCards2: [
      {
        id: "1",
        told: false,
        how: "Customer · not told, her window stays 10 am to 12 pm",
        who: "Emma Sutherland",
      },
      {
        id: "2",
        told: true,
        how: "Technician, Van 1 · on his phone",
        who: "Sam Okafor",
        words: "Today: 9 Trafalgar Street, Annandale is off your day. Priya has it.",
      },
      {
        id: "3",
        told: true,
        how: "Technician, Van 3 · on her phone",
        who: "Priya Shah",
        words:
          "Today: added 9 Trafalgar Street, Annandale, window 10 am to 12 pm. Leaking shower mixer, 1 h. It is your next visit.",
      },
    ],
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
        how: "Technician, Van 1 · on his phone",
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
  },
  /** Frame 81006. */
  crewSick: {
    radioGroupValue: "thu-10-dec-2-to-4-pm",
    title: "Move the visit at 104 Illawarra Road",
    description:
      "Replace shower head and arm, leak under the bathroom vanity · Cooks River M‑2270 and M‑2284 · booked Thu 10 Dec, 12 to 2 pm, Priya",
    names: "Grace, Dale and Nadia",
    optionCards: [
      {
        id: "1",
        title: "Thu 10 Dec, 2 to 4 pm",
        kind: "chosen",
        line: "Dale Nguyen, Van 2. After 101 Denison Road, Dulwich Hill, 11 min away.",
        value: "thu-10-dec-2-to-4-pm",
      },
      {
        id: "2",
        title: "Fri 11 Dec, 2 to 4 pm",
        kind: "open",
        line: "Sam Okafor, Van 1. After 66 Marion Street, Leichhardt, 15 min away.",
        value: "fri-11-dec-2-to-4-pm",
      },
      {
        id: "3",
        title: "Thu 10 Dec, 12 to 2 pm, the same window",
        kind: "blocked",
        line: "Sam Okafor is at 90 Liverpool Road, Ashfield and Dale Nguyen is at 101 Denison Road, Dulwich Hill.",
        value: "thu-10-dec-12-to-2-pm-the-same-window",
      },
    ],
    toldCards2: [
      {
        id: "1",
        told: true,
        how: "Tenant · text to 0447 555 126",
        who: "Grace O'Neill",
        words:
          "Hi Grace, it's Jo from Marsh Plumbing & Gas. Our plumber is off sick on Thursday, so your visit for the shower head and the vanity leak has moved to Thu 10 Dec between 2 and 4 pm. Reply here if that doesn't suit.",
      },
      {
        id: "2",
        told: true,
        how: "Technician, Van 2 · on his phone",
        who: "Dale Nguyen",
        words:
          "Thu 10 Dec: added 104 Illawarra Road, Marrickville, 2 to 4 pm. Replace shower head and arm, leak under the bathroom vanity, 1 h 30 min.",
      },
      {
        id: "3",
        told: true,
        how: "Property manager, Cooks River Realty · email",
        who: "Nadia Haddad",
        words:
          "M‑2270 and M‑2284, 104 Illawarra Road, Marrickville: our plumber is off sick, so the visit has moved from 12 to 2 pm to 2 to 4 pm on Thu 10 Dec. The tenant has been told.",
      },
      {
        id: "4",
        told: false,
        how: "Technician, Van 3 · not told, she is off sick",
        who: "Priya Shah",
      },
    ],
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
        how: "Technician, Van 1 · on his phone",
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
  },
  /** Frame 81553. */
  crewSickPhone: {
    radioGroupValue: "thu-10-dec-2-to-4-pm",
    title: "Move the visit at 104 Illawarra Road",
    description:
      "Replace shower head and arm, leak under the bathroom vanity · Cooks River M‑2270 and M‑2284 · booked Thu 10 Dec, 12 to 2 pm, Priya",
    names: "Grace, Dale and Nadia",
    optionCards: [
      {
        id: "1",
        title: "Thu 10 Dec, 2 to 4 pm",
        kind: "chosen",
        line: "Dale Nguyen, Van 2. After 101 Denison Road, Dulwich Hill, 11 min away.",
        value: "thu-10-dec-2-to-4-pm",
      },
      {
        id: "2",
        title: "Fri 11 Dec, 2 to 4 pm",
        kind: "open",
        line: "Sam Okafor, Van 1. After 66 Marion Street, Leichhardt, 15 min away.",
        value: "fri-11-dec-2-to-4-pm",
      },
      {
        id: "3",
        title: "Thu 10 Dec, 12 to 2 pm, the same window",
        kind: "blocked",
        line: "Sam Okafor is at 90 Liverpool Road, Ashfield and Dale Nguyen is at 101 Denison Road, Dulwich Hill.",
        value: "thu-10-dec-12-to-2-pm-the-same-window",
      },
    ],
    toldCards2: [
      {
        id: "1",
        told: true,
        how: "Tenant · text to 0447 555 126",
        who: "Grace O'Neill",
        words:
          "Hi Grace, it's Jo from Marsh Plumbing & Gas. Our plumber is off sick on Thursday, so your visit for the shower head and the vanity leak has moved to Thu 10 Dec between 2 and 4 pm. Reply here if that doesn't suit.",
      },
      {
        id: "2",
        told: true,
        how: "Technician, Van 2 · on his phone",
        who: "Dale Nguyen",
        words:
          "Thu 10 Dec: added 104 Illawarra Road, Marrickville, 2 to 4 pm. Replace shower head and arm, leak under the bathroom vanity, 1 h 30 min.",
      },
      {
        id: "3",
        told: true,
        how: "Property manager, Cooks River Realty · email",
        who: "Nadia Haddad",
        words:
          "M‑2270 and M‑2284, 104 Illawarra Road, Marrickville: our plumber is off sick, so the visit has moved from 12 to 2 pm to 2 to 4 pm on Thu 10 Dec. The tenant has been told.",
      },
      {
        id: "4",
        told: false,
        how: "Technician, Van 3 · not told, she is off sick",
        who: "Priya Shah",
      },
    ],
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
        how: "Technician, Van 1 · on his phone",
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
  },
  /** Frame 81815. */
  moved: {
    radioGroupValue: "thu-10-dec-10-am-to-12-pm",
    title: "Move the visit at 88 Marion Street",
    description: "Blocked kitchen sink · Belle & Hart BH‑11885 · booked Wed 9 Dec, 8 to 10 am, Sam",
    names: "Chloe, Sam and Olivia",
    optionCards: [
      {
        id: "1",
        title: "Thu 10 Dec, 10 am to 12 pm",
        kind: "chosen",
        line: "Sam Okafor, Van 1. After 6 Dalhousie Street, Haberfield, 11 min away.",
        value: "thu-10-dec-10-am-to-12-pm",
      },
      {
        id: "2",
        title: "Fri 11 Dec, 12 to 2 pm",
        kind: "open",
        line: "Sam Okafor, Van 1. He is at 66 Marion Street, Leichhardt at 12, in the same street.",
        value: "fri-11-dec-12-to-2-pm",
      },
      {
        id: "3",
        title: "Thu 10 Dec, 8 to 10 am",
        kind: "open",
        line: "Priya Shah, Van 3. Her first visit of the day, 21 min from home in Earlwood.",
        value: "thu-10-dec-8-to-10-am",
      },
    ],
    toldCards2: [
      {
        id: "1",
        told: false,
        how: "Customer · not told, her window stays 10 am to 12 pm",
        who: "Emma Sutherland",
      },
      {
        id: "2",
        told: true,
        how: "Technician, Van 1 · on his phone",
        who: "Sam Okafor",
        words: "Today: 9 Trafalgar Street, Annandale is off your day. Priya has it.",
      },
      {
        id: "3",
        told: true,
        how: "Technician, Van 3 · on her phone",
        who: "Priya Shah",
        words:
          "Today: added 9 Trafalgar Street, Annandale, window 10 am to 12 pm. Leaking shower mixer, 1 h. It is your next visit.",
      },
    ],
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
        how: "Technician, Van 1 · on his phone",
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
  },
  /** Frame 82368. */
  movedPhone: {
    radioGroupValue: "thu-10-dec-10-am-to-12-pm",
    title: "Move the visit at 88 Marion Street",
    description: "Blocked kitchen sink · Belle & Hart BH‑11885 · booked Wed 9 Dec, 8 to 10 am, Sam",
    names: "Chloe, Sam and Olivia",
    optionCards: [
      {
        id: "1",
        title: "Thu 10 Dec, 10 am to 12 pm",
        kind: "chosen",
        line: "Sam Okafor, Van 1. After 6 Dalhousie Street, Haberfield, 11 min away.",
        value: "thu-10-dec-10-am-to-12-pm",
      },
      {
        id: "2",
        title: "Fri 11 Dec, 12 to 2 pm",
        kind: "open",
        line: "Sam Okafor, Van 1. He is at 66 Marion Street, Leichhardt at 12, in the same street.",
        value: "fri-11-dec-12-to-2-pm",
      },
      {
        id: "3",
        title: "Thu 10 Dec, 8 to 10 am",
        kind: "open",
        line: "Priya Shah, Van 3. Her first visit of the day, 21 min from home in Earlwood.",
        value: "thu-10-dec-8-to-10-am",
      },
    ],
    toldCards2: [
      {
        id: "1",
        told: false,
        how: "Customer · not told, her window stays 10 am to 12 pm",
        who: "Emma Sutherland",
      },
      {
        id: "2",
        told: true,
        how: "Technician, Van 1 · on his phone",
        who: "Sam Okafor",
        words: "Today: 9 Trafalgar Street, Annandale is off your day. Priya has it.",
      },
      {
        id: "3",
        told: true,
        how: "Technician, Van 3 · on her phone",
        who: "Priya Shah",
        words:
          "Today: added 9 Trafalgar Street, Annandale, window 10 am to 12 pm. Leaking shower mixer, 1 h. It is your next visit.",
      },
    ],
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
        how: "Technician, Van 1 · on his phone",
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
  },
} satisfies Record<string, Partial<MoveVisitViewProps>>;
