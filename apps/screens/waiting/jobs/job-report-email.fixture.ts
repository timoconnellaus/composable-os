// The sample data of JobReportEmailView's frames (design/apps/trade.figcraft#56658), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import before from "./assets/1f2221347f717451.jpg";
import after from "./assets/9de77fec4f941009.jpg";
import type { JobReportEmailViewProps } from "./job-report-email.tsx";

export const fixture = {
  /** Frame 56658. */
  main: {
    from: "Jo Marsh, Marsh Plumbing & Gas",
    to: "Nadia Haddad, Cooks River Realty",
    subject: "Job report M‑2266: garden tap at 3/41 Wardell Road, Dulwich Hill",
    from2: "Marsh Plumbing & Gas",
    fromLines:
      "ABN 51 824 753 556\nLicence 284719C\nUnit 4, 14 Sydenham Road\nMarrickville NSW 2204\n02 9555 0142\noffice@marshplumbing.example",
    number: "M‑2266 · 8 December 2026",
    title: "Job report",
    property: "3/41 Wardell Road\nDulwich Hill",
    yourWorkOrder: "M‑2266\nGarden tap leaking at the wall",
    visit: "Mon 7 Dec 2026\n7:30 to 8:30 am\nDale Nguyen",
    text: "The garden tap on the side wall was dripping at the spindle and leaking where it meets the wall. Dale replaced the tap washer and the spindle O-ring, reseated the tap and resealed the thread into the wall elbow. Dale tested it for 10 minutes at full pressure with no leak.",
    photos: [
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
    text2: "The tap body is worn. It will need replacing within a year or two.",
    text3: "$185.00 including GST, within your $250 limit. Our invoice follows.",
  },
  /** Frame 305356. */
  mainPhone: {
    from: "Jo Marsh, Marsh Plumbing & Gas",
    to: "Nadia Haddad, Cooks River Realty",
    subject: "Job report M‑2266: garden tap at 3/41 Wardell Road, Dulwich Hill",
    from2: "Marsh Plumbing & Gas",
    fromLines:
      "ABN 51 824 753 556\nLicence 284719C\nUnit 4, 14 Sydenham Road\nMarrickville NSW 2204\n02 9555 0142\noffice@marshplumbing.example",
    number: "M‑2266 · 8 December 2026",
    title: "Job report",
    property: "3/41 Wardell Road\nDulwich Hill",
    yourWorkOrder: "M‑2266\nGarden tap leaking at the wall",
    visit: "Mon 7 Dec 2026\n7:30 to 8:30 am\nDale Nguyen",
    text: "The garden tap on the side wall was dripping at the spindle and leaking where it meets the wall. Dale replaced the tap washer and the spindle O-ring, reseated the tap and resealed the thread into the wall elbow. Dale tested it for 10 minutes at full pressure with no leak.",
    photos: [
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
    text2: "The tap body is worn. It will need replacing within a year or two.",
    text3: "$185.00 including GST, within your $250 limit. Our invoice follows.",
  },
} satisfies Record<string, Partial<JobReportEmailViewProps>>;
