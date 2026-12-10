// The sample data of BookVisitView's frames (design/apps/trade.figcraft#72007), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { BookVisitViewProps } from "../../../../packs/jobs/blocks/jobs-schedule/book-view.tsx";

export const fixture = {
  /** Frame 72007. */
  main: {
    radioGroupValue: "priya-shah",
    title: "Book a visit for Grace O'Neill",
    description:
      "104 Illawarra Road, Marrickville · Leak under the bathroom vanity · Cooks River M‑2284",
    names: "Grace and Nadia",
    optionCards: [
      {
        id: "1",
        title: "Priya Shah, Van 3",
        kind: "chosen",
        line: "At this address then for M‑2270, replace shower head and arm. M‑2284 joins that visit: 45 min more.",
        value: "priya-shah",
      },
      {
        id: "2",
        title: "Dale Nguyen, Van 2",
        kind: "open",
        line: "Free from 1:41 pm, after 101 Denison Road, Dulwich Hill. A second visit to this address that day.",
        value: "dale-nguyen",
      },
      {
        id: "3",
        title: "Sam Okafor, Van 1",
        kind: "open",
        line: "Free from 1:47 pm, after 90 Liverpool Road, Ashfield. A second visit to this address that day.",
        value: "sam-okafor",
      },
    ],
    toldCards: [
      {
        id: "1",
        how: "Tenant · text to 0447 555 126",
        who: "Grace O'Neill",
        words:
          "Hi Grace, you're booked: Marsh Plumbing & Gas will come Thu 10 Dec between 12 and 2 pm and fix the leak under your bathroom vanity in the same visit as the shower head. Your plumber will text when they are on the way. Reply here if you need to change it.",
      },
      {
        id: "2",
        how: "Property manager, Cooks River Realty · email",
        who: "Nadia Haddad",
        words:
          "M‑2284, 104 Illawarra Road, Marrickville: booked for Thu 10 Dec between 12 and 2 pm, in the same visit as M‑2270. The tenant has agreed the time.",
      },
    ],
  },
  /** Frame 72577. */
  mainPhone: {
    radioGroupValue: "priya-shah",
    title: "Book a visit for Grace O'Neill",
    description:
      "104 Illawarra Road, Marrickville · Leak under the bathroom vanity · Cooks River M‑2284",
    names: "Grace and Nadia",
    optionCards: [
      {
        id: "1",
        title: "Priya Shah, Van 3",
        kind: "chosen",
        line: "At this address then for M‑2270, replace shower head and arm. M‑2284 joins that visit: 45 min more.",
        value: "priya-shah",
      },
      {
        id: "2",
        title: "Dale Nguyen, Van 2",
        kind: "open",
        line: "Free from 1:41 pm, after 101 Denison Road, Dulwich Hill. A second visit to this address that day.",
        value: "dale-nguyen",
      },
      {
        id: "3",
        title: "Sam Okafor, Van 1",
        kind: "open",
        line: "Free from 1:47 pm, after 90 Liverpool Road, Ashfield. A second visit to this address that day.",
        value: "sam-okafor",
      },
    ],
    toldCards: [
      {
        id: "1",
        how: "Tenant · text to 0447 555 126",
        who: "Grace O'Neill",
        words:
          "Hi Grace, you're booked: Marsh Plumbing & Gas will come Thu 10 Dec between 12 and 2 pm and fix the leak under your bathroom vanity in the same visit as the shower head. Your plumber will text when they are on the way. Reply here if you need to change it.",
      },
      {
        id: "2",
        how: "Property manager, Cooks River Realty · email",
        who: "Nadia Haddad",
        words:
          "M‑2284, 104 Illawarra Road, Marrickville: booked for Thu 10 Dec between 12 and 2 pm, in the same visit as M‑2270. The tenant has agreed the time.",
      },
    ],
  },
  /** Frame 72873. */
  refused: {
    title: "Book a visit for Grace O'Neill",
    description:
      "104 Illawarra Road, Marrickville · Leak under the bathroom vanity · Cooks River M‑2284",
    names: "Grace and Nadia",
    optionCards: [
      {
        id: "1",
        title: "Priya Shah, Van 3",
        kind: "blocked",
        line: "At this address then for M‑2270, then at 18 Gordon Street, Petersham. Booked by Dan Marsh at 9:14 am.",
        value: "priya-shah",
      },
      {
        id: "2",
        title: "Dale Nguyen, Van 2",
        kind: "open",
        line: "Free from 1:41 pm, after 101 Denison Road, Dulwich Hill. A second visit to this address that day.",
        value: "dale-nguyen",
      },
      {
        id: "3",
        title: "Sam Okafor, Van 1",
        kind: "open",
        line: "Free from 1:47 pm, after 90 Liverpool Road, Ashfield. A second visit to this address that day.",
        value: "sam-okafor",
      },
    ],
    toldCards: [
      {
        id: "1",
        how: "Tenant · text to 0447 555 126",
        who: "Grace O'Neill",
        words:
          "Hi Grace, you're booked: Marsh Plumbing & Gas will come Thu 10 Dec between 12 and 2 pm to fix the leak under your bathroom vanity. Your plumber will text when they are on the way. Reply here if you need to change it.",
      },
      {
        id: "2",
        how: "Property manager, Cooks River Realty · email",
        who: "Nadia Haddad",
        words:
          "M‑2284, 104 Illawarra Road, Marrickville: the visit is booked for Thu 10 Dec between 12 and 2 pm. The tenant has agreed the time.",
      },
    ],
    refused: true,
  },
  /** Frame 73446. */
  refusedPhone: {
    title: "Book a visit for Grace O'Neill",
    description:
      "104 Illawarra Road, Marrickville · Leak under the bathroom vanity · Cooks River M‑2284",
    names: "Grace and Nadia",
    optionCards: [
      {
        id: "1",
        title: "Priya Shah, Van 3",
        kind: "blocked",
        line: "At this address then for M‑2270, then at 18 Gordon Street, Petersham. Booked by Dan Marsh at 9:14 am.",
        value: "priya-shah",
      },
      {
        id: "2",
        title: "Dale Nguyen, Van 2",
        kind: "open",
        line: "Free from 1:41 pm, after 101 Denison Road, Dulwich Hill. A second visit to this address that day.",
        value: "dale-nguyen",
      },
      {
        id: "3",
        title: "Sam Okafor, Van 1",
        kind: "open",
        line: "Free from 1:47 pm, after 90 Liverpool Road, Ashfield. A second visit to this address that day.",
        value: "sam-okafor",
      },
    ],
    toldCards: [
      {
        id: "1",
        how: "Tenant · text to 0447 555 126",
        who: "Grace O'Neill",
        words:
          "Hi Grace, you're booked: Marsh Plumbing & Gas will come Thu 10 Dec between 12 and 2 pm to fix the leak under your bathroom vanity. Your plumber will text when they are on the way. Reply here if you need to change it.",
      },
      {
        id: "2",
        how: "Property manager, Cooks River Realty · email",
        who: "Nadia Haddad",
        words:
          "M‑2284, 104 Illawarra Road, Marrickville: the visit is booked for Thu 10 Dec between 12 and 2 pm. The tenant has agreed the time.",
      },
    ],
    refused: true,
  },
  /** Frame 73745. */
  gas: {
    radioGroupValue: "sam-okafor",
    title: "Book a visit for Corner Bakehouse",
    description: "301 King Street, Newtown · No hot water at the kitchen sink · customer job",
    names: "Leo",
    optionCards: [
      {
        id: "1",
        title: "Sam Okafor, Van 1",
        kind: "chosen",
        line: "Gasfitter. Free then, 12 min from the warehouse, his first visit of the day.",
        value: "sam-okafor",
      },
      {
        id: "2",
        title: "Priya Shah, Van 3",
        kind: "open",
        line: "Gasfitter. Free then, 20 min from home in Earlwood.",
        value: "priya-shah",
      },
      {
        id: "3",
        title: "Dale Nguyen, Van 2",
        kind: "blocked",
        line: "Not licensed for gas work.",
        value: "dale-nguyen",
      },
    ],
    toldCards: [
      {
        id: "1",
        how: "Tenant · text to 0447 555 126",
        who: "Grace O'Neill",
        words:
          "Hi Grace, you're booked: Marsh Plumbing & Gas will come Thu 10 Dec between 12 and 2 pm and fix the leak under your bathroom vanity in the same visit as the shower head. Your plumber will text when they are on the way. Reply here if you need to change it.",
      },
      {
        id: "2",
        how: "Property manager, Cooks River Realty · email",
        who: "Nadia Haddad",
        words:
          "M‑2284, 104 Illawarra Road, Marrickville: booked for Thu 10 Dec between 12 and 2 pm, in the same visit as M‑2270. The tenant has agreed the time.",
      },
    ],
    gas: true,
  },
  /** Frame 74293. */
  gasPhone: {
    radioGroupValue: "sam-okafor",
    title: "Book a visit for Corner Bakehouse",
    description: "301 King Street, Newtown · No hot water at the kitchen sink · customer job",
    names: "Leo",
    optionCards: [
      {
        id: "1",
        title: "Sam Okafor, Van 1",
        kind: "chosen",
        line: "Gasfitter. Free then, 12 min from the warehouse, his first visit of the day.",
        value: "sam-okafor",
      },
      {
        id: "2",
        title: "Priya Shah, Van 3",
        kind: "open",
        line: "Gasfitter. Free then, 20 min from home in Earlwood.",
        value: "priya-shah",
      },
      {
        id: "3",
        title: "Dale Nguyen, Van 2",
        kind: "blocked",
        line: "Not licensed for gas work.",
        value: "dale-nguyen",
      },
    ],
    toldCards: [
      {
        id: "1",
        how: "Tenant · text to 0447 555 126",
        who: "Grace O'Neill",
        words:
          "Hi Grace, you're booked: Marsh Plumbing & Gas will come Thu 10 Dec between 12 and 2 pm and fix the leak under your bathroom vanity in the same visit as the shower head. Your plumber will text when they are on the way. Reply here if you need to change it.",
      },
      {
        id: "2",
        how: "Property manager, Cooks River Realty · email",
        who: "Nadia Haddad",
        words:
          "M‑2284, 104 Illawarra Road, Marrickville: booked for Thu 10 Dec between 12 and 2 pm, in the same visit as M‑2270. The tenant has agreed the time.",
      },
    ],
    gas: true,
  },
  /** Frame 74581. */
  booked: {
    radioGroupValue: "priya-shah",
    title: "Book a visit for Grace O'Neill",
    description:
      "104 Illawarra Road, Marrickville · Leak under the bathroom vanity · Cooks River M‑2284",
    names: "Grace and Nadia",
    optionCards: [
      {
        id: "1",
        title: "Priya Shah, Van 3",
        kind: "chosen",
        line: "At this address then for M‑2270, replace shower head and arm. M‑2284 joins that visit: 45 min more.",
        value: "priya-shah",
      },
      {
        id: "2",
        title: "Dale Nguyen, Van 2",
        kind: "open",
        line: "Free from 1:41 pm, after 101 Denison Road, Dulwich Hill. A second visit to this address that day.",
        value: "dale-nguyen",
      },
      {
        id: "3",
        title: "Sam Okafor, Van 1",
        kind: "open",
        line: "Free from 1:47 pm, after 90 Liverpool Road, Ashfield. A second visit to this address that day.",
        value: "sam-okafor",
      },
    ],
    toldCards: [
      {
        id: "1",
        how: "Tenant · text to 0447 555 126",
        who: "Grace O'Neill",
        words:
          "Hi Grace, you're booked: Marsh Plumbing & Gas will come Thu 10 Dec between 12 and 2 pm and fix the leak under your bathroom vanity in the same visit as the shower head. Your plumber will text when they are on the way. Reply here if you need to change it.",
      },
      {
        id: "2",
        how: "Property manager, Cooks River Realty · email",
        who: "Nadia Haddad",
        words:
          "M‑2284, 104 Illawarra Road, Marrickville: booked for Thu 10 Dec between 12 and 2 pm, in the same visit as M‑2270. The tenant has agreed the time.",
      },
    ],
    booked: true,
  },
  /** Frame 75032. */
  bookedPhone: {
    radioGroupValue: "priya-shah",
    title: "Book a visit for Grace O'Neill",
    description:
      "104 Illawarra Road, Marrickville · Leak under the bathroom vanity · Cooks River M‑2284",
    names: "Grace and Nadia",
    optionCards: [
      {
        id: "1",
        title: "Priya Shah, Van 3",
        kind: "chosen",
        line: "At this address then for M‑2270, replace shower head and arm. M‑2284 joins that visit: 45 min more.",
        value: "priya-shah",
      },
      {
        id: "2",
        title: "Dale Nguyen, Van 2",
        kind: "open",
        line: "Free from 1:41 pm, after 101 Denison Road, Dulwich Hill. A second visit to this address that day.",
        value: "dale-nguyen",
      },
      {
        id: "3",
        title: "Sam Okafor, Van 1",
        kind: "open",
        line: "Free from 1:47 pm, after 90 Liverpool Road, Ashfield. A second visit to this address that day.",
        value: "sam-okafor",
      },
    ],
    toldCards: [
      {
        id: "1",
        how: "Tenant · text to 0447 555 126",
        who: "Grace O'Neill",
        words:
          "Hi Grace, you're booked: Marsh Plumbing & Gas will come Thu 10 Dec between 12 and 2 pm and fix the leak under your bathroom vanity in the same visit as the shower head. Your plumber will text when they are on the way. Reply here if you need to change it.",
      },
      {
        id: "2",
        how: "Property manager, Cooks River Realty · email",
        who: "Nadia Haddad",
        words:
          "M‑2284, 104 Illawarra Road, Marrickville: booked for Thu 10 Dec between 12 and 2 pm, in the same visit as M‑2270. The tenant has agreed the time.",
      },
    ],
    booked: true,
  },
} satisfies Record<string, Partial<BookVisitViewProps>>;
