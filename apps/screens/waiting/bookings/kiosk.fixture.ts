// The sample data of KioskView's frames (design/apps/gym.figcraft#89971), written by design/tools/gen.mjs
// --fixture: each frame's rows and data as the design draws them, edited by the step into the
// operation's output shape. A frames check draws the screen with each (design/frames.json).
import { createElement } from "react";
import type { KioskViewProps } from "./kiosk.tsx";
import { kioskCameraUrl } from "./kiosk-camera.ts";

// The camera's picture, as the frame draws it: the tablet's camera goes here.
const scanCamera = createElement("img", { src: kioskCameraUrl, alt: "", style: { width: "100%" } });

export const fixture = {
  /** Frame 89971. */
  main: {
    timeZone: "Australia/Sydney",
    time: "2026-12-08T17:26:00+11:00",
    personName: "Nina K.",
    pinDotsEntered: "2",
  },
  /** Frame 89972. */
  notFound: {
    timeZone: "Australia/Sydney",
    time: "2026-12-08T17:26:00+11:00",
    personName: "Nina K.",
    notFound: true,
  },
  /** Frame 89973. */
  off: {
    timeZone: "Australia/Sydney",
    time: "2026-12-08T17:26:00+11:00",
    personName: "Nina K.",
    off: true,
  },
  /** Frame 89967. */
  ready: {
    pin: "nin",
    itemRows: [
      {
        id: "1",
        title: "Nina K.",
        divider: false,
      },
      {
        id: "2",
        title: "Ninh T.",
        divider: true,
      },
    ],
    firstName: "Nina",
    booking: "5:30 pm Handstands with Kai Mercer",
    time: "2026-12-08T17:26:00+11:00",
    timeZone: "Australia/Sydney",
    personName: "Nina K.",
    scanCamera,
    ready: true,
  },
  /** Frame 89968. */
  checkedIn: {
    pin: "nin",
    itemRows: [
      {
        id: "1",
        title: "Nina K.",
        divider: false,
      },
      {
        id: "2",
        title: "Ninh T.",
        divider: true,
      },
    ],
    time: "2026-12-08T17:26:00+11:00",
    timeZone: "Australia/Sydney",
    personName: "Nina K.",
    firstName: "Nina",
    booking: "5:30 pm Handstands with Kai Mercer",
    checkedIn: true,
  },
  /** Frame 89969. */
  desk: {
    pin: "nin",
    itemRows: [
      {
        id: "1",
        title: "Nina K.",
        divider: false,
      },
      {
        id: "2",
        title: "Ninh T.",
        divider: true,
      },
    ],
    firstName: "Nina",
    booking: "5:30 pm Handstands with Kai Mercer",
    time: "2026-12-08T17:26:00+11:00",
    timeZone: "Australia/Sydney",
    personName: "Nina K.",
    desk: true,
  },
  /** Frame 89970. */
  name: {
    firstName: "Nina",
    booking: "5:30 pm Handstands with Kai Mercer",
    time: "2026-12-08T17:26:00+11:00",
    timeZone: "Australia/Sydney",
    personName: "Nina K.",
    pin: "nin",
    itemRows: [
      {
        id: "1",
        title: "Nina K.",
        divider: false,
      },
      {
        id: "2",
        title: "Ninh T.",
        divider: true,
      },
    ],
    name: true,
  },
  /** Frame 89974. */
  notWorking: {
    pin: "nin",
    itemRows: [
      {
        id: "1",
        title: "Nina K.",
        divider: false,
      },
      {
        id: "2",
        title: "Ninh T.",
        divider: true,
      },
    ],
    firstName: "Nina",
    booking: "5:30 pm Handstands with Kai Mercer",
    time: "2026-12-08T17:26:00+11:00",
    timeZone: "Australia/Sydney",
    personName: "Nina K.",
    notWorking: true,
  },
} satisfies Record<string, Partial<KioskViewProps>>;
