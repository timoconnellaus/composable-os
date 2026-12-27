// @vitest-environment happy-dom
// The website's calendar and both accounts' phone calendar link as a customer presses them
// (web-calendar, native-calendar, stage 142), and what the template's phone app keeps and saves of
// the calendar. The host's answers are the screen previews' made-up family. The Calendar tab itself
// is tested with the Bookings pack (packs/bookings/test/native-calendar.dom.test.tsx).
import {
  CALENDAR_HOOKS_CALL,
  type CalendarOperations,
  createCalendarHooks,
  NetworkError,
} from "@composable-os/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyCalendar, familyCalendar } from "../../apps/screens/previews/data/calendar.ts";
import { type Answers, fakeClient, NOW, react } from "../../apps/screens/src/fake.ts";
import { addToPhone, calendarHooks } from "../../templates/client/apps/mobile/src/calendar.ts";
import { forgetKept } from "../../templates/client/apps/mobile/src/kept.ts";
import { CalendarLink as NativeCalendarLink } from "../native-calendar/calendar-link.tsx";
import { YourCalendar } from "../web-calendar/calendar.tsx";
import { CalendarLink } from "../web-calendar/calendar-link.tsx";
import { files, phone } from "./expo-shim.ts";
import { Platform, Text } from "./react-native-shim.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let el: HTMLElement;
let root: Root;
let drawings = 0;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${NOW}Z`) });
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
});
afterEach(() => {
  act(() => root.unmount());
  el.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
  files.clear();
  Object.assign(phone, { action: "saved", granted: true, asked: 0, events: [] });
});

// Turns, not a wait in milliseconds: on a busy machine an answer can take longer than any one wait.
const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((done) => setTimeout(done, 0));
  });
const words = () => el.textContent ?? "";
const button = (name: string | RegExp) => {
  const found = [...el.querySelectorAll("rn-pressable, button, a")].find((b) => {
    const said = (b.getAttribute("aria-label") ?? b.textContent ?? "").trim();
    return typeof name === "string" ? said === name : name.test(said);
  });
  if (!found) throw new Error(`no button "${name}" in: ${words()}`);
  return found as HTMLElement;
};
const press = async (name: string | RegExp) => {
  await act(async () => button(name).click());
  await settle();
};
const draw = async (node: ReactElement) => {
  // A cache of its own each time: nothing is remembered from the last drawing.
  drawings += 1;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () =>
    root.render(
      <QueryClientProvider key={drawings} client={client}>
        {node}
      </QueryClientProvider>,
    ),
  );
  await settle();
};
const hooks = (answers: Partial<Answers<CalendarOperations>>) =>
  createCalendarHooks(
    react,
    fakeClient<CalendarOperations>(CALENDAR_HOOKS_CALL, {
      "me.calendar": familyCalendar,
      ...answers,
    }),
  );
const entry = (id: string) => {
  const found = familyCalendar({ from: "2026-01-01", until: "2026-12-31" }).entries.find(
    (e) => e.id === id,
  );
  if (!found) throw new Error(`no ${id}`);
  return found;
};

describe("the website's calendar", () => {
  it("lists what every pack has booked, by day, with the child each is for", async () => {
    await draw(<YourCalendar calendar={hooks({})} />);
    const rows = [...el.querySelectorAll("li")].map((li) => li.textContent);
    expect(
      rows.map(
        (r) =>
          r?.match(
            /Strength|Personal training|Junior Movers|Tumbling|Handstand workshop|Mobility/,
          )?.[0],
      ),
    ).toEqual([
      "Strength",
      "Personal training",
      "Junior Movers",
      "Tumbling",
      "Handstand workshop",
      "Mobility",
    ]);
    expect(rows[2]).toContain("Leo");
    expect(rows[3]).toContain("Ava");
    expect(rows[0]).not.toMatch(/Leo|Ava|Priya/);
    expect(words()).toContain("Leo and Ava");
  });

  it("a day pressed shows only it, and pressed again shows them all", async () => {
    await draw(<YourCalendar calendar={hooks({})} book={{ label: "Book a class", href: "/b" }} />);
    await press(/^Monday 2 March|^Today.*2 March/);
    expect(el.querySelectorAll("li")).toHaveLength(1);
    expect(el.querySelectorAll('[aria-pressed="true"]')).toHaveLength(1);
    await press(/2 March/);
    expect(el.querySelectorAll("li")).toHaveLength(6);
    // A day with nothing on says so, with the way to book.
    await press(/^\w+ 3 March/);
    expect(words()).toMatch(/Nothing on Tue 3 Mar/);
    expect(button("Book a class").getAttribute("href")).toBe("/b");
  });

  it("leads to the page's section that changes an entry, and to none it has not", async () => {
    await draw(
      <YourCalendar
        calendar={hooks({})}
        sectionHref={(key) => (key === "bookings.mine" ? "#mine" : undefined)}
      />,
    );
    const links = [...el.querySelectorAll("li")].map((li) =>
      li.querySelector("a")?.getAttribute("href"),
    );
    // A one to one has no section, and the ticket's pack none on this page.
    expect(links).toEqual(["#mine", undefined, "#mine", "#mine", undefined, "#mine"]);
  });

  it("saves one entry as a calendar file", async () => {
    let saved: Blob | undefined;
    vi.spyOn(URL, "createObjectURL").mockImplementation((blob) => {
      saved = blob as Blob;
      return "blob:one";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    await draw(<YourCalendar calendar={hooks({})} />);
    await press("Add Personal training to your calendar");
    const text = (await saved?.text()) ?? "";
    expect(saved?.type).toBe("text/calendar");
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(text).toContain("SUMMARY:Personal training");
  });

  it("a past month says who came, with nothing left to change", async () => {
    await draw(<YourCalendar calendar={hooks({})} />);
    await press("Previous month");
    expect(words()).toMatch(/Came/);
    expect(words()).toMatch(/Missed/);
    expect(words()).toMatch(/Cancelled/);
    expect(el.querySelector("li button, li a")).toBeNull();
  });

  it("nothing booked offers the way to book, and a failure the way to try again", async () => {
    await draw(
      <YourCalendar
        calendar={hooks({ "me.calendar": emptyCalendar })}
        book={{ label: "Book a class", href: "/b" }}
      />,
    );
    expect(words()).toContain("Nothing booked");
    expect(button("Book a class")).toBeTruthy();
    // Nobody but them: no key to the dots.
    expect(words()).not.toContain("You");
    await draw(
      <YourCalendar
        calendar={hooks({
          "me.calendar": () => {
            throw new NetworkError("offline");
          },
        })}
      />,
    );
    expect(button("Try again")).toBeTruthy();
  });
});

describe("the phone calendar link", () => {
  const made = { path: "/calendar/tok_1.ics", createdAt: "2026-03-02T00:00:00.000Z" };
  for (const [skin, Link, copy] of [
    ["website", CalendarLink, "Copy the link"],
    ["phone app", NativeCalendarLink, "Send the link"],
  ] as const) {
    it(`${skin}: made once, on the host's own address, then turned off`, async () => {
      const calls: string[] = [];
      let active = false;
      await draw(
        <Link
          hostUrl="https://admin.example.com/"
          calendar={hooks({
            "me.calendarFeed.status": () => ({ active, createdAt: null }),
            "me.calendarFeed.rotate": () => {
              calls.push("rotate");
              active = true;
              return made as never;
            },
            "me.calendarFeed.revoke": () => {
              calls.push("revoke");
              active = false;
              return { revoked: true } as never;
            },
          })}
        />,
      );
      expect(words()).toContain("Get a private link");
      await press("Get my link");
      expect(button(copy)).toBeTruthy();
      expect(words()).toContain("Anyone with this link");
      await press("Turn it off");
      expect(calls).toEqual(["rotate", "revoke"]);
      expect(words()).not.toContain("tok_1");
      expect(words()).toContain("Turned off.");
    });
  }

  it("website: the whole link is on the page to copy, and opens a calendar app", async () => {
    await draw(
      <CalendarLink
        hostUrl="https://admin.example.com/"
        calendar={hooks({
          "me.calendarFeed.status": { active: true, createdAt: null },
          "me.calendarFeed.rotate": made as never,
        })}
      />,
    );
    await press("Get a new link");
    expect(words()).toContain("https://admin.example.com/calendar/tok_1.ics");
    expect(button("Open in my calendar").getAttribute("href")).toBe(
      "webcal://admin.example.com/calendar/tok_1.ics",
    );
  });
});

const range = { from: "2026-03-01", until: "2026-05-01" };
function AppCalendar({ api }: { api: unknown }) {
  const read = calendarHooks({ api } as never).useCalendar(range);
  if (!read.data) return <Text>{read.error ? "failed" : "loading"}</Text>;
  return <Text>{`${read.data.entries.length} ${read.data.keptAt ? "kept" : "new"}`}</Text>;
}

describe("the template's phone app", () => {
  /** The app reading its calendar afresh: nothing in memory, only what the phone kept. */
  async function reads(answer: () => unknown) {
    const operations = { "me.calendar": {} };
    const api = {
      operations,
      query: (name: string, input: unknown) => ({
        queryKey: [name, input],
        queryFn: async () => answer(),
      }),
    };
    await draw(<AppCalendar api={api} />);
    return words();
  }
  const noSignal = () => {
    throw new NetworkError("offline");
  };

  it("keeps the last calendar for when there is no signal, and forgets it at sign-out", async () => {
    expect(await reads(noSignal)).toBe("failed");
    expect(await reads(() => familyCalendar(range))).toBe("6 new");
    expect(await reads(noSignal)).toBe("6 kept");
    forgetKept();
    expect(files.size).toBe(0);
    expect(await reads(noSignal)).toBe("failed");
    // Nothing kept is nothing to take away.
    expect(() => forgetKept()).not.toThrow();
  });

  it("opens the phone's own new event page with the booking in it", async () => {
    expect(await addToPhone(entry("apt_1"))).toBe(true);
    const { startsAt, timeZone, place } = entry("apt_1");
    expect(phone.events[0]).toMatchObject({
      title: "Personal training",
      startDate: new Date(startsAt),
      timeZone,
      location: place,
    });
    // Put away, and Android, which never says: nothing is claimed.
    for (const action of ["canceled", "done"] as const) {
      phone.action = action;
      expect(await addToPhone(entry("apt_1"))).toBe(false);
    }
  });

  it("asks first on iOS 16, and leaves a no alone", async () => {
    const was = { OS: Platform.OS, Version: (Platform as { Version?: unknown }).Version };
    Object.assign(Platform, { OS: "ios", Version: "16.7" });
    phone.granted = false;
    expect(await addToPhone(entry("apt_1"))).toBe(false);
    expect(phone).toMatchObject({ asked: 1, events: [] });
    Object.assign(Platform, { Version: "18.2" });
    expect(await addToPhone(entry("apt_1"))).toBe(true);
    expect(phone.asked).toBe(1);
    Object.assign(Platform, was);
  });
});
