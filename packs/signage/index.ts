// Signage (stage 83 step 5; ADRs 1030 and 1032): what the business's screens show. A screen is a TV
// on a wall, paired by the code it shows (core's `screen` device, ADR 1032); what it shows is one
// view and its arguments, which staff choose (`screen.show`) or the screen chooses itself from its
// remote (`screen.select`, for a view about no one person). This pack is general (ADR 0980): any
// business with a screen on the wall uses it, and no word in it is a gym's.
//
// It holds:
//   - the slides (`signage.slide`): HTML posters a screen turns through, each checked when it is
//     written and drawn in a sandboxed frame that runs no script (slide-html.ts); the HTML is
//     written only by this pack's tools, so the check holds for every writer;
//   - five views, each a screen may choose itself: home (its menu), a message, a timer (set,
//     started, paused and stopped as data, counted by the screen), the slides, and a quiet page;
//   - the TV's page (`signage-tv`): the block the desk origin's /screen draws, which pairs the TV,
//     draws whatever it shows with that view's block, follows the screen's live topic and answers
//     the remote's keys;
//   - two staff screens at the Screens place: each screen, what it shows and a button for each
//     view, with its settings and pairing (`control`), and the slides (`slides`).
//
// What a screen may read and choose is the host's (the device check, ADR 1032): a view's read is
// called only with the arguments the screen shows. Who runs the screens is core's screens:control
// (admins, and anyone an admin grants it); the staff screens' writes are core's `screen.*`
// operations and this pack's slide tools, each held to it. Other packs declare their own views
// (Programs' class program, Bookings' classes), drawn by their own blocks.
import { defineExtension } from "@composable-os/sdk";
import {
  homeView,
  idleView,
  messageView,
  SCREEN,
  slideCheck,
  slideCreate,
  slideRemove,
  slides,
  slidesView,
  slideUpdate,
  timerView,
} from "./tools.ts";

export { SCREEN };

export default defineExtension({
  id: "signage",
  version: "0.1.0",
  contractVersion: 1,
  tier: "general",
  label: "Signage",
  description:
    "What the screens on the wall show: slides, a message, a timer, the time, and other " +
    "features' views (a class's program, the day's classes), chosen by staff or from the TV's " +
    "remote.",
  permissions: { operations: [], modules: ["ops"] },
  objects: {
    slide: {
      label: "Slide",
      plural: "Slides",
      icon: "presentation",
      titleField: "title",
      description:
        "A poster a screen turns through: HTML for a 1920 by 1080 canvas, shown on its days, " +
        "for its seconds. Never runs script; pictures from the media library only.",
      fields: {
        title: { type: "text", label: "Title", required: true },
        html: {
          type: "longText",
          label: "HTML",
          description:
            "The slide itself. Written only by the slide tools, which refuse a script, an event " +
            "attribute, a javascript: link, a frame or form, and a picture from outside the media " +
            "library.",
          readOnly: true,
        },
        enabled: {
          type: "boolean",
          label: "On the screens",
          default: false,
          description: "Off keeps it as a draft.",
        },
        order: {
          type: "number",
          label: "Order",
          default: 100,
          min: 0,
          max: 10_000,
          step: 1,
          description: "Where it comes in the turn: lower first.",
        },
        startsOn: { type: "date", label: "First day" },
        endsOn: { type: "date", label: "Last day" },
        seconds: {
          type: "number",
          label: "Seconds",
          min: 5,
          max: 300,
          step: 1,
          description: "How long it shows; empty, each screen's interval.",
        },
      },
    },
  },
  tools: {
    slides,
    slideCheck,
    slideCreate,
    slideUpdate,
    slideRemove,
    homeView,
    messageView,
    timerView,
    slidesView,
    idleView,
  },
  screens: {
    control: {
      label: "Screens",
      block: "signage-control",
      export: "ScreenControl",
      width: "standard",
      skeleton: "cards",
      place: { key: "screens", order: 10 },
      opens: ["slides"],
    },
    slides: {
      label: "Slides",
      block: "signage-slides",
      export: "SlideLibrary",
      width: "wide",
      skeleton: "cards",
      place: { key: "screens", order: 20 },
      opens: ["slides", "slideCreate"],
    },
  },
  // The page a paired screen draws: the desk origin's /screen.
  screenPage: { block: "signage-tv", export: "ScreenPage" },
  // What a screen may show (ADR 1032). Each is about no one person, so the TV's remote may choose
  // it (`selfSelect`).
  screenViews: {
    home: {
      label: "Home",
      description: "The screen's menu of what it can show, with the time.",
      block: "signage-views",
      export: "HomeView",
      read: "homeView",
      selfSelect: true,
    },
    message: {
      label: "Message",
      description: "A headline and a line under it, large.",
      block: "signage-views",
      export: "MessageView",
      read: "messageView",
      selfSelect: true,
    },
    timer: {
      label: "Timer",
      description: "A countdown, a stopwatch, or work and rest rounds, large.",
      block: "signage-views",
      export: "TimerView",
      read: "timerView",
      selfSelect: true,
      // It also runs over a class's program (or any view), small at the foot of the screen.
      over: true,
    },
    slides: {
      label: "Slides",
      description: "The slides that are on, one after another.",
      block: "signage-views",
      export: "SlidesView",
      read: "slidesView",
      selfSelect: true,
    },
    idle: {
      label: "Quiet",
      description: "The business's name and the time, dimmed: for when it is closed.",
      block: "signage-views",
      export: "IdleView",
      read: "idleView",
      selfSelect: true,
    },
  },
});
