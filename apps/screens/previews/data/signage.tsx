// Dummy data the Signage previews and the wall views share: a business with two screens on the
// preview's Monday, its slides, and a 16:9 frame to draw a wall view in.
import {
  menuOrder,
  type ScreenInfo,
  type ScreenRow,
  type Slide,
  type ViewSummary,
} from "@composable-os/pack-signage/client";
import { type ReactNode, useEffect } from "react";
import { WALL_THEME } from "../../../../blocks/ui-wall/wall.tsx";
import { ClassesView } from "../../../../packs/bookings/blocks/bookings-screen-classes/classes.tsx";
import { ClassProgramView } from "../../../../packs/programs/blocks/programs-screen-class/class-program.tsx";
import { at, TIME_ZONE } from "../../src/fake.ts";

/** The views a screen may show, as `screen.list` gives them (Signage's, Programs', Bookings'). */
export const VIEWS: ViewSummary[] = [
  {
    key: "signage.home",
    label: "Menu",
    description: "The views a screen can open",
    selfSelect: true,
  },
  {
    key: "signage.message",
    label: "Message",
    description: "A line or two, large",
    selfSelect: true,
  },
  {
    key: "signage.timer",
    label: "Timer",
    description: "Countdown, stopwatch or intervals",
    selfSelect: true,
  },
  {
    key: "signage.slides",
    label: "Slides",
    description: "The slides that are on, in turn",
    selfSelect: true,
  },
  { key: "signage.idle", label: "Clock", description: "The time, dimmed", selfSelect: true },
  {
    key: "programs.class",
    label: "Program",
    description: "Today's session for a class",
    selfSelect: true,
  },
  {
    key: "bookings.classes",
    label: "Today's classes",
    description: "The timetable for today",
    selfSelect: true,
  },
];

/** The pictures other packs' views declare for their home tiles. */
const VIEW_ICONS: Record<string, string> = {
  "programs.class": ClassProgramView.icon,
  "bookings.classes": ClassesView.icon,
};

const SETTINGS = { home: null, idle: { from: "22:00", until: "05:00" }, intervalSeconds: 15 };

export const SCREENS: ScreenRow[] = [
  {
    id: "d_floor",
    name: "Main floor",
    paired: true,
    lastSeenAt: at("09:29"),
    state: "active",
    showing: {
      view: "signage.timer",
      label: "Timer",
      args: {
        mode: "intervals",
        label: "Tabata",
        workSeconds: 20,
        restSeconds: 10,
        rounds: 8,
        leadInSeconds: 3,
        startedAt: "2026-03-02T09:29:12.000Z",
      },
      setAt: at("09:29"),
      setBy: { kind: "staff", name: "Sam Rivera" },
    },
    settings: { ...SETTINGS, home: { view: "programs.class", label: "Program", args: {} } },
  },
  {
    id: "d_front",
    name: "Front desk",
    paired: true,
    lastSeenAt: at("09:28"),
    state: "active",
    showing: {
      view: "signage.slides",
      label: "Slides",
      args: {},
      setAt: at("07:02"),
      setBy: { kind: "screen", name: "Front desk" },
    },
    settings: { ...SETTINGS, home: { view: "signage.slides", label: "Slides", args: {} } },
  },
  {
    id: "d_studio",
    name: "Studio 2",
    paired: true,
    lastSeenAt: "2026-02-27T18:40:00.000Z",
    state: "active",
    showing: null,
    settings: SETTINGS,
  },
];

const slide = (s: Partial<Slide> & Pick<Slide, "id" | "title" | "html">): Slide => ({
  enabled: true,
  order: 100,
  startsOn: null,
  endsOn: null,
  seconds: null,
  problems: [],
  ...s,
});

export const SLIDES: Slide[] = [
  slide({
    id: "s_open",
    title: "Easter opening hours",
    order: 10,
    startsOn: "2026-03-01",
    endsOn: "2026-04-06",
    html: `<div style="display:flex;flex-direction:column;justify-content:center;height:100%;padding:120px;background:linear-gradient(135deg,#0b2a6f,#2f6bff);color:#fff;font-family:system-ui">
  <p style="margin:0;font:700 44px/1 system-ui;letter-spacing:.12em;text-transform:uppercase;opacity:.8">Easter weekend</p>
  <h1 style="margin:24px 0 0;font:800 150px/1 system-ui">Open 8 am to 12 pm</h1>
  <p style="margin:48px 0 0;font:400 60px/1.3 system-ui;opacity:.85">Friday to Monday. Classes as usual from Tuesday.</p>
</div>`,
  }),
  slide({
    id: "s_bring",
    title: "Bring a friend",
    order: 20,
    html: `<div style="display:grid;place-items:center;height:100%;background:#111;color:#fff;text-align:center;font-family:system-ui">
  <div><h1 style="margin:0;font:800 160px/1 system-ui">Bring a friend</h1>
  <p style="margin:40px 0 0;font:400 64px/1.3 system-ui;color:#bbb">Their first week is on us. Ask at the desk.</p></div>
</div>`,
  }),
  slide({
    id: "s_draft",
    title: "Summer timetable",
    enabled: false,
    order: 30,
    html: `<div style="height:100%;padding:120px;background:#f4efe6;color:#222;font-family:system-ui"><h1 style="margin:0;font:800 140px/1 system-ui">New timetable</h1></div>`,
  }),
  slide({
    id: "s_old",
    title: "Old promo",
    enabled: false,
    order: 40,
    html: `<div style="height:100%;background:url(https://example.com/promo.jpg)"></div>`,
    problems: [
      {
        rule: "outside_picture",
        message: "A picture from https://example.com: use a picture from the media library",
      },
    ],
  }),
];

/** The screen a wall view is drawn for: its menu, the business and the zone, the fixed clock. */
export const SCREEN: ScreenInfo = {
  name: "Main floor",
  business: "Northside Strength",
  zone: TIME_ZONE,
  intervalSeconds: 15,
  // As the TV's page builds its home: the views it may choose, in the menu's order, the clock left out.
  menu: menuOrder(VIEWS.filter((v) => v.key !== "signage.home" && v.key !== "signage.idle")).map(
    ({ key, label, description }) => ({
      key,
      label,
      description,
      // As the TV's page gives each tile the picture its view declares.
      ...(VIEW_ICONS[key] ? { icon: VIEW_ICONS[key] } : {}),
    }),
  ),
  home: null,
  now: () => Date.now(),
};

/** What a view is handed besides its data and arguments: a screen that does nothing when used. */
export const WALL = {
  screen: SCREEN,
  select: () => undefined,
  open: () => undefined,
  onKey: () => undefined,
  origin: "http://localhost",
};

/**
 * The root size a wall view is drawn at: views are sized in rem, a hundredth of the frame's width
 * (as the TV's page sets it), so a frame of `100rem` is `unit` × 100 pixels wide.
 */
export function useWallUnit(unit: number): void {
  useEffect(() => {
    const root = document.documentElement;
    const before = root.style.fontSize;
    root.style.fontSize = `${unit}px`;
    return () => {
      root.style.fontSize = before;
    };
  }, [unit]);
}

/** A 16:9 frame in the wall's colours, as a TV shows one view. */
export function WallShot({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div
      data-wall-shot={name}
      className={`relative h-[56.25rem] w-[100rem] overflow-hidden ${WALL_THEME}`}
    >
      {children}
    </div>
  );
}
