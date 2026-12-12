// The sample data of ScanCodeView's frames (design/apps/gym.figcraft#86724), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import { createElement } from "react";
import type { ScanCodeViewProps } from "./scan.tsx";
import { cameraUrl } from "./scan-camera.ts";

// The camera's picture, as the frame draws it (exported from the design): the app's camera goes here.
const scanCamera = createElement("img", { src: cameraUrl, alt: "", style: { width: "100%" } });

export const fixture = {
  /** Frame 86724. */
  main: {
    timeZone: "Australia/Sydney",
    name: "Nina Kowalski",
    scanCamera,
    workRows: [
      {
        id: "1",
        fact1: "21 Day Reset",
        fact2: "2026-12-08T17:20:00+11:00",
        title: "Tom Ferreira",
        divider: false,
        line: "5:30 pm Handstands",
      },
      {
        id: "2",
        fact1: "The Master",
        fact2: "2026-12-08T17:17:00+11:00",
        title: "Mei-Ling Zhou",
        divider: true,
        line: "5:30 pm Handstands",
      },
      {
        id: "3",
        fact1: "The Athlete",
        fact2: "2026-12-08T17:14:00+11:00",
        title: "Aroha Ngata",
        divider: true,
        line: "5:30 pm Handstands",
      },
    ],
    count: 3,
    summary: "5:30 pm Handstands · The Athlete",
    code: "482 915",
  },
  /** Frame 87336. */
  mainPhone: {
    timeZone: "Australia/Sydney",
    name: "Nina Kowalski",
    scanCamera,
    workRows: [
      {
        id: "1",
        fact1: "21 Day Reset",
        fact2: "2026-12-08T17:20:00+11:00",
        title: "Tom Ferreira",
        divider: false,
        line: "5:30 pm Handstands",
      },
      {
        id: "2",
        fact1: "The Master",
        fact2: "2026-12-08T17:17:00+11:00",
        title: "Mei-Ling Zhou",
        divider: true,
        line: "5:30 pm Handstands",
      },
      {
        id: "3",
        fact1: "The Athlete",
        fact2: "2026-12-08T17:14:00+11:00",
        title: "Aroha Ngata",
        divider: true,
        line: "5:30 pm Handstands",
      },
    ],
    count: 3,
    summary: "5:30 pm Handstands · The Athlete",
    code: "482 915",
  },
  /** Frame 87178. */
  scanningPhone: {
    timeZone: "Australia/Sydney",
    name: "Nina Kowalski",
    scanCamera,
    workRows: [
      {
        id: "1",
        fact1: "21 Day Reset",
        fact2: "2026-12-08T17:20:00+11:00",
        title: "Tom Ferreira",
        divider: false,
        line: "5:30 pm Handstands",
      },
      {
        id: "2",
        fact1: "The Master",
        fact2: "2026-12-08T17:17:00+11:00",
        title: "Mei-Ling Zhou",
        divider: true,
        line: "5:30 pm Handstands",
      },
      {
        id: "3",
        fact1: "The Athlete",
        fact2: "2026-12-08T17:14:00+11:00",
        title: "Aroha Ngata",
        divider: true,
        line: "5:30 pm Handstands",
      },
    ],
    count: 3,
    summary: "5:30 pm Handstands · The Athlete",
    scanning: true,
    code: "482 915",
  },
  /** Frame 87494. */
  notInPhone: {
    timeZone: "Australia/Sydney",
    name: "Hamish Doyle",
    scanCamera,
    workRows: [
      {
        id: "1",
        fact1: "21 Day Reset",
        fact2: "2026-12-08T17:20:00+11:00",
        title: "Tom Ferreira",
        divider: false,
        line: "5:30 pm Handstands",
      },
      {
        id: "2",
        fact1: "The Master",
        fact2: "2026-12-08T17:17:00+11:00",
        title: "Mei-Ling Zhou",
        divider: true,
        line: "5:30 pm Handstands",
      },
      {
        id: "3",
        fact1: "The Athlete",
        fact2: "2026-12-08T17:14:00+11:00",
        title: "Aroha Ngata",
        divider: true,
        line: "5:30 pm Handstands",
      },
    ],
    count: 3,
    summary: "Membership paused until Mon 14 Dec.",
    notIn: true,
    code: "482 915",
  },
  /** Frame 87652. */
  notFoundPhone: {
    timeZone: "Australia/Sydney",
    name: "Nina Kowalski",
    scanCamera,
    workRows: [
      {
        id: "1",
        fact1: "21 Day Reset",
        fact2: "2026-12-08T17:20:00+11:00",
        title: "Tom Ferreira",
        divider: false,
        line: "5:30 pm Handstands",
      },
      {
        id: "2",
        fact1: "The Master",
        fact2: "2026-12-08T17:17:00+11:00",
        title: "Mei-Ling Zhou",
        divider: true,
        line: "5:30 pm Handstands",
      },
      {
        id: "3",
        fact1: "The Athlete",
        fact2: "2026-12-08T17:14:00+11:00",
        title: "Aroha Ngata",
        divider: true,
        line: "5:30 pm Handstands",
      },
    ],
    count: 3,
    summary: "5:30 pm Handstands · The Athlete",
    notFound: true,
    code: "482 915",
  },
  /** Frame 87810. */
  cameraOffPhone: {
    timeZone: "Australia/Sydney",
    name: "Nina Kowalski",
    scanCamera,
    emptyStateDescription: "Turn it on for this site in the browser.",
    workRows: [
      {
        id: "1",
        fact1: "21 Day Reset",
        fact2: "2026-12-08T17:20:00+11:00",
        title: "Tom Ferreira",
        divider: false,
        line: "5:30 pm Handstands",
      },
      {
        id: "2",
        fact1: "The Master",
        fact2: "2026-12-08T17:17:00+11:00",
        title: "Mei-Ling Zhou",
        divider: true,
        line: "5:30 pm Handstands",
      },
      {
        id: "3",
        fact1: "The Athlete",
        fact2: "2026-12-08T17:14:00+11:00",
        title: "Aroha Ngata",
        divider: true,
        line: "5:30 pm Handstands",
      },
    ],
    count: 3,
    summary: "5:30 pm Handstands · The Athlete",
    cameraOff: true,
    code: "482 915",
  },
  /** Frame 87968. */
  noSignalPhone: {
    timeZone: "Australia/Sydney",
    name: "Nina Kowalski",
    scanCamera,
    workRows: [
      {
        id: "1",
        fact1: "21 Day Reset",
        fact2: "2026-12-08T17:20:00+11:00",
        title: "Tom Ferreira",
        divider: false,
        line: "5:30 pm Handstands",
      },
      {
        id: "2",
        fact1: "The Master",
        fact2: "2026-12-08T17:17:00+11:00",
        title: "Mei-Ling Zhou",
        divider: true,
        line: "5:30 pm Handstands",
      },
      {
        id: "3",
        fact1: "The Athlete",
        fact2: "2026-12-08T17:14:00+11:00",
        title: "Aroha Ngata",
        divider: true,
        line: "5:30 pm Handstands",
      },
    ],
    count: 3,
    summary: "5:30 pm Handstands · The Athlete",
    noSignal: true,
    code: "482 915",
  },
} satisfies Record<string, Partial<ScanCodeViewProps>>;
