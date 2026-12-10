// The sample data of JobReportView's frames (design/apps/trade.figcraft#55690), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import before from "./assets/1f2221347f717451.jpg";
import hose from "./assets/6a5f5b5f73eef7f4.jpg";
import after from "./assets/9de77fec4f941009.jpg";
import type { JobReportViewProps } from "./job-report.tsx";

export const fixture = {
  main: {
    picture2: before,
    subtitle2:
      "Work done, job report not sent · 3/41 Wardell Road, Dulwich Hill · Cooks River M‑2266",
    title: "Garden tap leaking at the wall",
    recordTabs: [
      {
        id: "1",
        label: "Overview",
        active: false,
        hasCount: false,
      },
      {
        id: "2",
        label: "Visits",
        active: false,
        hasCount: true,
        count: "1",
      },
      {
        id: "3",
        label: "Job report",
        active: true,
        hasCount: false,
      },
      {
        id: "4",
        label: "Invoice",
        active: false,
        hasCount: false,
      },
      {
        id: "5",
        label: "History",
        active: false,
        hasCount: false,
      },
    ],
    photos3: [
      {
        id: "1",
        picture: before,
        caption: "Before: tap dripping at the spindle",
      },
      {
        id: "2",
        picture: after,
        caption: "After: new washer and O-ring, no drip",
      },
    ],
    emailTo: "Nadia Haddad, nadia@cooksriver.example",
    from: "Marsh Plumbing & Gas",
    fromLines:
      "ABN 51 824 753 556\nLicence 284719C\nUnit 4, 14 Sydenham Road\nMarrickville NSW 2204\n02 9555 0142\noffice@marshplumbing.example",
    number: "M‑2266 · 8 December 2026",
    title2: "Job report",
    property: "3/41 Wardell Road\nDulwich Hill",
    yourWorkOrder: "M‑2266\nGarden tap leaking at the wall",
    visit: "Mon 7 Dec 2026\n7:30 to 8:30 am\nDale Nguyen",
    paperTexts: [
      {
        id: "1",
        text: "What we found and did",
        kind: "heading",
      },
      {
        id: "2",
        text: "The garden tap on the side wall was dripping at the spindle and leaking where it meets the wall. Dale replaced the tap washer and the spindle O-ring, reseated the tap and resealed the thread into the wall elbow. Dale tested it for 10 minutes at full pressure with no leak.",
        kind: "body",
      },
    ],
    photos4: [
      {
        id: "1",
        picture: before,
        caption: "Before: tap dripping at the spindle",
      },
    ],
    reportSections: [
      {
        id: "1",
        paperTexts: [
          {
            id: "1",
            text: "Recommendations",
            kind: "heading",
          },
          {
            id: "2",
            text: "The tap body is worn. It will need replacing within a year or two.",
            kind: "body",
          },
        ],
      },
      {
        id: "2",
        paperTexts: [
          {
            id: "3",
            text: "Cost",
            kind: "heading",
          },
          {
            id: "4",
            text: "$185.00 including GST, within your $250 limit. Our invoice follows.",
            kind: "body",
          },
        ],
      },
    ],
    subtitle: "3/41 Wardell Road, Dulwich Hill · Cooks River M‑2266",
    photos: [
      {
        id: "1",
        picture: before,
        pick: "picked",
        caption: "Before: tap dripping at the spindle",
      },
      {
        id: "2",
        picture: after,
        pick: "picked",
        caption: "After: new washer and O-ring, no drip",
      },
      {
        id: "3",
        picture: hose,
        pick: "left out",
        caption: "Garden hose taken off for the job",
      },
    ],
    cost: "$185.00 including GST, within the $250 limit",
    photos2: [
      {
        id: "1",
        picture: before,
        caption: "Before: tap dripping at the spindle",
      },
      {
        id: "2",
        picture: after,
        caption: "After: new washer and O-ring, no drip",
      },
    ],
  },
  mainPhone: {
    picture2: before,
    subtitle2:
      "Work done, job report not sent · 3/41 Wardell Road, Dulwich Hill · Cooks River M‑2266",
    title: "Garden tap leaking at the wall",
    recordTabs: [
      {
        id: "1",
        label: "Overview",
        active: false,
        hasCount: false,
      },
      {
        id: "2",
        label: "Visits",
        active: false,
        hasCount: true,
        count: "1",
      },
      {
        id: "3",
        label: "Job report",
        active: true,
        hasCount: false,
      },
      {
        id: "4",
        label: "Invoice",
        active: false,
        hasCount: false,
      },
      {
        id: "5",
        label: "History",
        active: false,
        hasCount: false,
      },
    ],
    photos3: [
      {
        id: "1",
        picture: before,
        caption: "Before: tap dripping at the spindle",
      },
      {
        id: "2",
        picture: after,
        caption: "After: new washer and O-ring, no drip",
      },
    ],
    emailTo: "Nadia Haddad, nadia@cooksriver.example",
    from: "Marsh Plumbing & Gas",
    fromLines:
      "ABN 51 824 753 556\nLicence 284719C\nUnit 4, 14 Sydenham Road\nMarrickville NSW 2204\n02 9555 0142\noffice@marshplumbing.example",
    number: "M‑2266 · 8 December 2026",
    title2: "Job report",
    property: "3/41 Wardell Road\nDulwich Hill",
    yourWorkOrder: "M‑2266\nGarden tap leaking at the wall",
    visit: "Mon 7 Dec 2026\n7:30 to 8:30 am\nDale Nguyen",
    paperTexts: [
      {
        id: "1",
        text: "What we found and did",
        kind: "heading",
      },
      {
        id: "2",
        text: "The garden tap on the side wall was dripping at the spindle and leaking where it meets the wall. Dale replaced the tap washer and the spindle O-ring, reseated the tap and resealed the thread into the wall elbow. Dale tested it for 10 minutes at full pressure with no leak.",
        kind: "body",
      },
    ],
    photos4: [
      {
        id: "1",
        picture: before,
        caption: "Before: tap dripping at the spindle",
      },
    ],
    reportSections: [
      {
        id: "1",
        paperTexts: [
          {
            id: "1",
            text: "Recommendations",
            kind: "heading",
          },
          {
            id: "2",
            text: "The tap body is worn. It will need replacing within a year or two.",
            kind: "body",
          },
        ],
      },
      {
        id: "2",
        paperTexts: [
          {
            id: "3",
            text: "Cost",
            kind: "heading",
          },
          {
            id: "4",
            text: "$185.00 including GST, within your $250 limit. Our invoice follows.",
            kind: "body",
          },
        ],
      },
    ],
    subtitle: "3/41 Wardell Road, Dulwich Hill · Cooks River M‑2266",
    photos: [
      {
        id: "1",
        picture: before,
        pick: "picked",
        caption: "Before: tap dripping at the spindle",
      },
      {
        id: "2",
        picture: after,
        pick: "picked",
        caption: "After: new washer and O-ring, no drip",
      },
      {
        id: "3",
        picture: hose,
        pick: "left out",
        caption: "Garden hose taken off for the job",
      },
    ],
    cost: "$185.00 including GST, within the $250 limit",
    photos2: [
      {
        id: "1",
        picture: before,
        caption: "Before: tap dripping at the spindle",
      },
      {
        id: "2",
        picture: after,
        caption: "After: new washer and O-ring, no drip",
      },
    ],
  },
  noPhoto: {
    picture2: before,
    subtitle2:
      "Work done, job report not sent · 3/41 Wardell Road, Dulwich Hill · Cooks River M‑2266",
    title: "Garden tap leaking at the wall",
    recordTabs: [
      {
        id: "1",
        label: "Overview",
        active: false,
        hasCount: false,
      },
      {
        id: "2",
        label: "Visits",
        active: false,
        hasCount: true,
        count: "1",
      },
      {
        id: "3",
        label: "Job report",
        active: true,
        hasCount: false,
      },
      {
        id: "4",
        label: "Invoice",
        active: false,
        hasCount: false,
      },
      {
        id: "5",
        label: "History",
        active: false,
        hasCount: false,
      },
    ],
    photos: [
      {
        id: "1",
        picture: before,
        pick: "picked",
        caption: "Before: tap dripping at the spindle",
      },
      {
        id: "2",
        picture: after,
        pick: "picked",
        caption: "After: new washer and O-ring, no drip",
      },
      {
        id: "3",
        picture: hose,
        pick: "left out",
        caption: "Garden hose taken off for the job",
      },
    ],
    cost: "$185.00 including GST, within the $250 limit",
    emailTo: "Nadia Haddad, nadia@cooksriver.example",
    from: "Marsh Plumbing & Gas",
    fromLines:
      "ABN 51 824 753 556\nLicence 284719C\nUnit 4, 14 Sydenham Road\nMarrickville NSW 2204\n02 9555 0142\noffice@marshplumbing.example",
    number: "M‑2266 · 8 December 2026",
    title2: "Job report",
    property: "3/41 Wardell Road\nDulwich Hill",
    yourWorkOrder: "M‑2266\nGarden tap leaking at the wall",
    visit: "Mon 7 Dec 2026\n7:30 to 8:30 am\nDale Nguyen",
    paperTexts: [
      {
        id: "1",
        text: "What we found and did",
        kind: "heading",
      },
      {
        id: "2",
        text: "The garden tap on the side wall was dripping at the spindle and leaking where it meets the wall. Dale replaced the tap washer and the spindle O-ring, reseated the tap and resealed the thread into the wall elbow. Dale tested it for 10 minutes at full pressure with no leak.",
        kind: "body",
      },
    ],
    photos3: [
      {
        id: "1",
        picture: before,
        caption: "Before: tap dripping at the spindle",
      },
    ],
    reportSections: [
      {
        id: "1",
        paperTexts: [
          {
            id: "1",
            text: "Recommendations",
            kind: "heading",
          },
          {
            id: "2",
            text: "The tap body is worn. It will need replacing within a year or two.",
            kind: "body",
          },
        ],
      },
      {
        id: "2",
        paperTexts: [
          {
            id: "3",
            text: "Cost",
            kind: "heading",
          },
          {
            id: "4",
            text: "$185.00 including GST, within your $250 limit. Our invoice follows.",
            kind: "body",
          },
        ],
      },
    ],
    subtitle: "3/41 Wardell Road, Dulwich Hill · Cooks River M‑2266",
    photos2: [
      {
        id: "1",
        picture: before,
        caption: "Before: tap dripping at the spindle",
      },
      {
        id: "2",
        picture: after,
        caption: "After: new washer and O-ring, no drip",
      },
    ],
    photos4: [
      {
        id: "1",
        picture: before,
        caption: "Before: tap dripping at the spindle",
      },
    ],
    noPhoto: true,
  },
  noPhotoPhone: {
    picture2: before,
    subtitle2:
      "Work done, job report not sent · 3/41 Wardell Road, Dulwich Hill · Cooks River M‑2266",
    title: "Garden tap leaking at the wall",
    recordTabs: [
      {
        id: "1",
        label: "Overview",
        active: false,
        hasCount: false,
      },
      {
        id: "2",
        label: "Visits",
        active: false,
        hasCount: true,
        count: "1",
      },
      {
        id: "3",
        label: "Job report",
        active: true,
        hasCount: false,
      },
      {
        id: "4",
        label: "Invoice",
        active: false,
        hasCount: false,
      },
      {
        id: "5",
        label: "History",
        active: false,
        hasCount: false,
      },
    ],
    photos: [
      {
        id: "1",
        picture: before,
        pick: "picked",
        caption: "Before: tap dripping at the spindle",
      },
      {
        id: "2",
        picture: after,
        pick: "picked",
        caption: "After: new washer and O-ring, no drip",
      },
      {
        id: "3",
        picture: hose,
        pick: "left out",
        caption: "Garden hose taken off for the job",
      },
    ],
    cost: "$185.00 including GST, within the $250 limit",
    emailTo: "Nadia Haddad, nadia@cooksriver.example",
    from: "Marsh Plumbing & Gas",
    fromLines:
      "ABN 51 824 753 556\nLicence 284719C\nUnit 4, 14 Sydenham Road\nMarrickville NSW 2204\n02 9555 0142\noffice@marshplumbing.example",
    number: "M‑2266 · 8 December 2026",
    title2: "Job report",
    property: "3/41 Wardell Road\nDulwich Hill",
    yourWorkOrder: "M‑2266\nGarden tap leaking at the wall",
    visit: "Mon 7 Dec 2026\n7:30 to 8:30 am\nDale Nguyen",
    paperTexts: [
      {
        id: "1",
        text: "What we found and did",
        kind: "heading",
      },
      {
        id: "2",
        text: "The garden tap on the side wall was dripping at the spindle and leaking where it meets the wall. Dale replaced the tap washer and the spindle O-ring, reseated the tap and resealed the thread into the wall elbow. Dale tested it for 10 minutes at full pressure with no leak.",
        kind: "body",
      },
    ],
    photos3: [
      {
        id: "1",
        picture: before,
        caption: "Before: tap dripping at the spindle",
      },
    ],
    reportSections: [
      {
        id: "1",
        paperTexts: [
          {
            id: "1",
            text: "Recommendations",
            kind: "heading",
          },
          {
            id: "2",
            text: "The tap body is worn. It will need replacing within a year or two.",
            kind: "body",
          },
        ],
      },
      {
        id: "2",
        paperTexts: [
          {
            id: "3",
            text: "Cost",
            kind: "heading",
          },
          {
            id: "4",
            text: "$185.00 including GST, within your $250 limit. Our invoice follows.",
            kind: "body",
          },
        ],
      },
    ],
    subtitle: "3/41 Wardell Road, Dulwich Hill · Cooks River M‑2266",
    photos2: [
      {
        id: "1",
        picture: before,
        caption: "Before: tap dripping at the spindle",
      },
      {
        id: "2",
        picture: after,
        caption: "After: new washer and O-ring, no drip",
      },
    ],
    photos4: [
      {
        id: "1",
        picture: before,
        caption: "Before: tap dripping at the spindle",
      },
    ],
    noPhoto: true,
  },
} satisfies Record<string, Partial<JobReportViewProps>>;
