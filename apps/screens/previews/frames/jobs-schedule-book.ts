// The sample data of BookVisitView's frames (design/apps/trade.figcraft#72007), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import type { BookVisitViewProps } from "../../../../packs/jobs/blocks/jobs-schedule/book-view.tsx";

export const fixture = {
  /** Frame 72007. */
  main: {
    workOrder: "M‑2284",
    names: "Grace and Nadia",
    crew: "Priya",
    title: "Book a visit for Grace O'Neill",
    description:
      "104 Illawarra Road, Marrickville · Leak under the bathroom vanity · Cooks River M‑2284",
    typeOfWork: "Plumbing repair",
    window: "Thu 10 Dec, 12 to 2 pm",
    person: "Grace",
    day: "2026-12-07",
    length: "45 min",
    optionCards: [
      {
        id: "1",
        line: "At this address then for M‑2270, replace shower head and arm. M‑2284 joins that visit: 45 min more.",
        title: "Priya Shah, Van 3",
        value: "priya-shah",
        kind: "chosen",
      },
      {
        id: "2",
        line: "Free from 1:41 pm, after 101 Denison Road, Dulwich Hill. A second visit to this address that day.",
        title: "Dale Nguyen, Van 2",
        value: "dale-nguyen",
        kind: "open",
      },
      {
        id: "3",
        line: "Free from 1:47 pm, after 90 Liverpool Road, Ashfield. A second visit to this address that day.",
        title: "Sam Okafor, Van 1",
        value: "sam-okafor",
        kind: "open",
      },
    ],
    how: "Customer, Corner Bakehouse · text to 0420 555 384",
    who: "Leo Marchetti",
    words:
      "Hi Leo, you're booked: Marsh Plumbing & Gas will come Wed 9 Dec before 7 am for the hot water at your kitchen sink. Your plumber will text when they are on the way. Reply here if you need to change it.",
    address: "18 Gordon Street, Petersham",
    when: "today at 8:41 am",
    crew2: "Priya",
    minutes: "45 min",
    otherAddress: "104 Illawarra Road",
    name: "Priya",
    person2: "Grace",
    when2: "today at 8:41 am",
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
    radioGroupValue: "priya-shah",
  },
  /** Frame 72577. */
  mainPhone: {
    workOrder: "M‑2284",
    names: "Grace and Nadia",
    crew: "Priya",
    title: "Book a visit for Grace O'Neill",
    description:
      "104 Illawarra Road, Marrickville · Leak under the bathroom vanity · Cooks River M‑2284",
    typeOfWork: "Plumbing repair",
    window: "Thu 10 Dec, 12 to 2 pm",
    person: "Grace",
    day: "2026-12-07",
    length: "45 min",
    optionCards: [
      {
        id: "1",
        line: "At this address then for M‑2270, replace shower head and arm. M‑2284 joins that visit: 45 min more.",
        title: "Priya Shah, Van 3",
        value: "priya-shah",
        kind: "chosen",
      },
      {
        id: "2",
        line: "Free from 1:41 pm, after 101 Denison Road, Dulwich Hill. A second visit to this address that day.",
        title: "Dale Nguyen, Van 2",
        value: "dale-nguyen",
        kind: "open",
      },
      {
        id: "3",
        line: "Free from 1:47 pm, after 90 Liverpool Road, Ashfield. A second visit to this address that day.",
        title: "Sam Okafor, Van 1",
        value: "sam-okafor",
        kind: "open",
      },
    ],
    how: "Customer, Corner Bakehouse · text to 0420 555 384",
    who: "Leo Marchetti",
    words:
      "Hi Leo, you're booked: Marsh Plumbing & Gas will come Wed 9 Dec before 7 am for the hot water at your kitchen sink. Your plumber will text when they are on the way. Reply here if you need to change it.",
    address: "18 Gordon Street, Petersham",
    when: "today at 8:41 am",
    crew2: "Priya",
    minutes: "45 min",
    otherAddress: "104 Illawarra Road",
    name: "Priya",
    person2: "Grace",
    when2: "today at 8:41 am",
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
    radioGroupValue: "priya-shah",
  },
  /** Frame 72873. */
  refused: {
    workOrder: "M‑2284",
    names: "Grace and Nadia",
    crew: "Priya",
    title: "Book a visit for Grace O'Neill",
    description:
      "104 Illawarra Road, Marrickville · Leak under the bathroom vanity · Cooks River M‑2284",
    typeOfWork: "Plumbing repair",
    window: "Thu 10 Dec, 12 to 2 pm",
    person: "Dan Marsh",
    day: "2026-12-07",
    length: "45 min",
    optionCards: [
      {
        id: "1",
        line: "At this address then for M‑2270, then at 18 Gordon Street, Petersham. Booked by Dan Marsh at 9:14 am.",
        title: "Priya Shah, Van 3",
        value: "priya-shah",
        kind: "blocked",
      },
      {
        id: "2",
        line: "Free from 1:41 pm, after 101 Denison Road, Dulwich Hill. A second visit to this address that day.",
        title: "Dale Nguyen, Van 2",
        value: "dale-nguyen",
        kind: "open",
      },
      {
        id: "3",
        line: "Free from 1:47 pm, after 90 Liverpool Road, Ashfield. A second visit to this address that day.",
        title: "Sam Okafor, Van 1",
        value: "sam-okafor",
        kind: "open",
      },
    ],
    how: "Customer, Corner Bakehouse · text to 0420 555 384",
    who: "Leo Marchetti",
    words:
      "Hi Leo, you're booked: Marsh Plumbing & Gas will come Wed 9 Dec before 7 am for the hot water at your kitchen sink. Your plumber will text when they are on the way. Reply here if you need to change it.",
    when: "Thu 10 Dec, 12 to 2 pm",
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
    address: "18 Gordon Street, Petersham",
    crew2: "Priya",
    minutes: "45 min",
    otherAddress: "104 Illawarra Road",
    name: "Priya",
    person2: "Grace",
    when2: "today at 8:41 am",
    refused: true,
  },
  /** Frame 73446. */
  refusedPhone: {
    workOrder: "M‑2284",
    names: "Grace and Nadia",
    crew: "Priya",
    title: "Book a visit for Grace O'Neill",
    description:
      "104 Illawarra Road, Marrickville · Leak under the bathroom vanity · Cooks River M‑2284",
    typeOfWork: "Plumbing repair",
    window: "Thu 10 Dec, 12 to 2 pm",
    person: "Dan Marsh",
    day: "2026-12-07",
    length: "45 min",
    optionCards: [
      {
        id: "1",
        line: "At this address then for M‑2270, then at 18 Gordon Street, Petersham. Booked by Dan Marsh at 9:14 am.",
        title: "Priya Shah, Van 3",
        value: "priya-shah",
        kind: "blocked",
      },
      {
        id: "2",
        line: "Free from 1:41 pm, after 101 Denison Road, Dulwich Hill. A second visit to this address that day.",
        title: "Dale Nguyen, Van 2",
        value: "dale-nguyen",
        kind: "open",
      },
      {
        id: "3",
        line: "Free from 1:47 pm, after 90 Liverpool Road, Ashfield. A second visit to this address that day.",
        title: "Sam Okafor, Van 1",
        value: "sam-okafor",
        kind: "open",
      },
    ],
    how: "Customer, Corner Bakehouse · text to 0420 555 384",
    who: "Leo Marchetti",
    words:
      "Hi Leo, you're booked: Marsh Plumbing & Gas will come Wed 9 Dec before 7 am for the hot water at your kitchen sink. Your plumber will text when they are on the way. Reply here if you need to change it.",
    when: "Thu 10 Dec, 12 to 2 pm",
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
    address: "18 Gordon Street, Petersham",
    crew2: "Priya",
    minutes: "45 min",
    otherAddress: "104 Illawarra Road",
    name: "Priya",
    person2: "Grace",
    when2: "today at 8:41 am",
    refused: true,
  },
  /** Frame 73745. */
  gas: {
    workOrder: "M‑2284",
    names: "Leo",
    crew: "Priya",
    title: "Book a visit for Corner Bakehouse",
    description: "301 King Street, Newtown · No hot water at the kitchen sink · customer job",
    person: "Leo",
    address: "18 Gordon Street, Petersham",
    when: "today at 8:41 am",
    crew2: "Priya",
    minutes: "45 min",
    otherAddress: "104 Illawarra Road",
    name: "Priya",
    typeOfWork: "Gas fitting",
    window: "Wed 9 Dec, before 7 am",
    person2: "Grace",
    when2: "today at 8:41 am",
    length: "1 h",
    optionCards: [
      {
        id: "1",
        line: "Gasfitter. Free then, 12 min from the warehouse, the first visit of the day.",
        title: "Sam Okafor, Van 1",
        value: "sam-okafor",
        kind: "chosen",
      },
      {
        id: "2",
        line: "Gasfitter. Free then, 20 min from home in Earlwood.",
        title: "Priya Shah, Van 3",
        value: "priya-shah",
        kind: "open",
      },
      {
        id: "3",
        line: "Not licensed for gas work.",
        title: "Dale Nguyen, Van 2",
        value: "dale-nguyen",
        kind: "blocked",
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
    day: "2026-12-07",
    how: "Customer, Corner Bakehouse · text to 0420 555 384",
    who: "Leo Marchetti",
    words:
      "Hi Leo, you're booked: Marsh Plumbing & Gas will come Wed 9 Dec before 7 am for the hot water at your kitchen sink. Your plumber will text when they are on the way. Reply here if you need to change it.",
    gas: true,
    radioGroupValue: "sam-okafor",
  },
  /** Frame 74293. */
  gasPhone: {
    workOrder: "M‑2284",
    names: "Leo",
    crew: "Priya",
    title: "Book a visit for Corner Bakehouse",
    description: "301 King Street, Newtown · No hot water at the kitchen sink · customer job",
    person: "Leo",
    address: "18 Gordon Street, Petersham",
    when: "today at 8:41 am",
    crew2: "Priya",
    minutes: "45 min",
    otherAddress: "104 Illawarra Road",
    name: "Priya",
    typeOfWork: "Gas fitting",
    window: "Wed 9 Dec, before 7 am",
    person2: "Grace",
    when2: "today at 8:41 am",
    length: "1 h",
    optionCards: [
      {
        id: "1",
        line: "Gasfitter. Free then, 12 min from the warehouse, the first visit of the day.",
        title: "Sam Okafor, Van 1",
        value: "sam-okafor",
        kind: "chosen",
      },
      {
        id: "2",
        line: "Gasfitter. Free then, 20 min from home in Earlwood.",
        title: "Priya Shah, Van 3",
        value: "priya-shah",
        kind: "open",
      },
      {
        id: "3",
        line: "Not licensed for gas work.",
        title: "Dale Nguyen, Van 2",
        value: "dale-nguyen",
        kind: "blocked",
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
    day: "2026-12-07",
    how: "Customer, Corner Bakehouse · text to 0420 555 384",
    who: "Leo Marchetti",
    words:
      "Hi Leo, you're booked: Marsh Plumbing & Gas will come Wed 9 Dec before 7 am for the hot water at your kitchen sink. Your plumber will text when they are on the way. Reply here if you need to change it.",
    gas: true,
    radioGroupValue: "sam-okafor",
  },
  /** Frame 74581. */
  booked: {
    title: "Book a visit for Grace O'Neill",
    description:
      "104 Illawarra Road, Marrickville · Leak under the bathroom vanity · Cooks River M‑2284",
    names: "Grace O'Neill and Nadia Haddad",
    typeOfWork: "Plumbing repair",
    window: "Thu 10 Dec, 12 to 2 pm",
    person: "Grace",
    day: "2026-12-07",
    length: "45 min",
    optionCards: [
      {
        id: "1",
        line: "At this address then for M‑2270, replace shower head and arm. M‑2284 joins that visit: 45 min more.",
        title: "Priya Shah, Van 3",
        value: "priya-shah",
        kind: "chosen",
      },
      {
        id: "2",
        line: "Free from 1:41 pm, after 101 Denison Road, Dulwich Hill. A second visit to this address that day.",
        title: "Dale Nguyen, Van 2",
        value: "dale-nguyen",
        kind: "open",
      },
      {
        id: "3",
        line: "Free from 1:47 pm, after 90 Liverpool Road, Ashfield. A second visit to this address that day.",
        title: "Sam Okafor, Van 1",
        value: "sam-okafor",
        kind: "open",
      },
    ],
    how: "Customer, Corner Bakehouse · text to 0420 555 384",
    who: "Leo Marchetti",
    words:
      "Hi Leo, you're booked: Marsh Plumbing & Gas will come Wed 9 Dec before 7 am for the hot water at your kitchen sink. Your plumber will text when they are on the way. Reply here if you need to change it.",
    crew: "12 to 2 pm, Priya",
    address: "18 Gordon Street, Petersham",
    when: "today at 8:41 am",
    crew2: "Priya",
    minutes: "45 min",
    otherAddress: "104 Illawarra Road",
    workOrder: "M‑2284",
    name: "Priya",
    person2: "Grace",
    when2: "today at 8:41 am",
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
    radioGroupValue: "priya-shah",
  },
  /** Frame 75032. */
  bookedPhone: {
    title: "Book a visit for Grace O'Neill",
    description:
      "104 Illawarra Road, Marrickville · Leak under the bathroom vanity · Cooks River M‑2284",
    names: "Grace O'Neill and Nadia Haddad",
    typeOfWork: "Plumbing repair",
    window: "Thu 10 Dec, 12 to 2 pm",
    person: "Grace",
    day: "2026-12-07",
    length: "45 min",
    optionCards: [
      {
        id: "1",
        line: "At this address then for M‑2270, replace shower head and arm. M‑2284 joins that visit: 45 min more.",
        title: "Priya Shah, Van 3",
        value: "priya-shah",
        kind: "chosen",
      },
      {
        id: "2",
        line: "Free from 1:41 pm, after 101 Denison Road, Dulwich Hill. A second visit to this address that day.",
        title: "Dale Nguyen, Van 2",
        value: "dale-nguyen",
        kind: "open",
      },
      {
        id: "3",
        line: "Free from 1:47 pm, after 90 Liverpool Road, Ashfield. A second visit to this address that day.",
        title: "Sam Okafor, Van 1",
        value: "sam-okafor",
        kind: "open",
      },
    ],
    how: "Customer, Corner Bakehouse · text to 0420 555 384",
    who: "Leo Marchetti",
    words:
      "Hi Leo, you're booked: Marsh Plumbing & Gas will come Wed 9 Dec before 7 am for the hot water at your kitchen sink. Your plumber will text when they are on the way. Reply here if you need to change it.",
    crew: "12 to 2 pm, Priya",
    address: "18 Gordon Street, Petersham",
    when: "today at 8:41 am",
    crew2: "Priya",
    minutes: "45 min",
    otherAddress: "104 Illawarra Road",
    workOrder: "M‑2284",
    name: "Priya",
    person2: "Grace",
    when2: "today at 8:41 am",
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
    radioGroupValue: "priya-shah",
  },
} satisfies Record<string, Partial<BookVisitViewProps>>;
