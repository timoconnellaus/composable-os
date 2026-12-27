// @vitest-environment happy-dom
// A location on the company's website (web-locations): its page, the list of them, and moving home.
import {
  createLocationHooks,
  createOpeningHoursHooks,
  LOCATION_HOOKS_CALL,
  type LocationOperations,
  OPENING_HOURS_HOOKS_CALL,
  type OpeningHoursOperations,
} from "@composable-os/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  harbourRoadHours,
  harbourRoadPage,
  myHome,
  oneLocation,
  twoLocations,
} from "../../apps/screens/previews/data/locations.ts";
import { type Answers, fakeClient, react } from "../../apps/screens/src/fake.ts";
import { LocationPage, Locations } from "../web-locations/location-page.tsx";
import { YourLocation } from "../web-locations/your-location.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let unmount = () => {};
afterEach(() => unmount());

const settle = () =>
  act(async () => {
    for (let i = 0; i < 10; i++) await new Promise((done) => setTimeout(done, 0));
  });

async function show(node: ReactNode) {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  act(() =>
    root.render(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>),
  );
  unmount = () => {
    act(() => root.unmount());
    el.remove();
  };
  await settle();
  return el;
}
const locations = (answers: Answers<LocationOperations> = {}) =>
  createLocationHooks(
    react,
    fakeClient<LocationOperations>(LOCATION_HOOKS_CALL, {
      "location.shown": twoLocations,
      "location.page": harbourRoadPage,
      "me.location.get": myHome,
      ...answers,
    }),
  );
const hours = createOpeningHoursHooks(
  react,
  fakeClient<OpeningHoursOperations>(OPENING_HOURS_HOOKS_CALL, {
    "openingHours.now": harbourRoadHours,
  }),
);
async function press(el: HTMLElement, words: string) {
  const button = [...el.querySelectorAll("button")].find((b) => b.textContent === words);
  if (!button) throw new Error(`no button says "${words}": ${el.textContent}`);
  await act(async () => button.click());
  await settle();
}

describe("a location's page", () => {
  it("says where it is, how to get in, what it has and its hours", async () => {
    const el = await show(<LocationPage locations={locations()} hours={hours} id="loc_2" />);
    expect(el.querySelector("h1")?.textContent).toBe("Harbour Road");
    expect(el.querySelector<HTMLAnchorElement>('a[href^="tel:"]')?.textContent).toBe(
      "Call 0191 498 0102",
    );
    for (const words of ["Free parking", "Step-free entrance", "Open now", "Usually staffed"]) {
      expect(el.textContent).toContain(words);
    }
  });

  it("leaves out what the business has not said", async () => {
    const bare = { ...harbourRoadPage, mapUrl: null, phone: null, gettingThere: null, has: [] };
    const el = await show(
      <LocationPage locations={locations({ "location.page": bare })} hours={hours} id="loc_2" />,
    );
    for (const words of ["Open the map", "Call", "Getting there", "What it has"]) {
      expect(el.textContent).not.toContain(words);
    }
  });

  it("lists them with a link each, and nothing with one", async () => {
    const href = (id: string) => `/locations/${id}`;
    const el = await show(<Locations locations={locations()} href={href} />);
    expect([...el.querySelectorAll("a")].map((a) => a.getAttribute("href"))).toEqual([
      "/locations/loc_1",
      "/locations/loc_2",
    ]);
    unmount();
    const one = await show(
      <Locations locations={locations({ "location.shown": oneLocation })} href={href} />,
    );
    expect(one.textContent).toBe("");
  });
});

describe("your location", () => {
  it("shows what changes before it moves, and sends the prices that were shown", async () => {
    const set = vi.fn(() => ({ location: "loc_2", chosen: true, prices: [] }));
    const el = await show(<YourLocation locations={locations({ "me.location.set": set })} />);
    await press(el, "Move here");
    expect(el.textContent).toContain("£64.00 every 2 weeks now, £54.00 every 2 weeks from 12 Mar");
    expect(set).not.toHaveBeenCalled();
    await press(el, "Make it my location");
    expect(set).toHaveBeenCalledExactlyOnceWith({
      location: "loc_2",
      prices: [{ subscriptionId: "sub_1", amount: 5400 }],
    });
    expect(el.textContent).toContain("Harbour Road is your location now");
  });

  it("too soon to move again: says from when, with nothing to press", async () => {
    const el = await show(
      <YourLocation
        locations={locations({
          "me.location.get": {
            ...myHome({}),
            canChange: false,
            from: "2026-04-01T00:00:00.000Z",
          },
        })}
      />,
    );
    expect(el.textContent).toContain("You can change it from 1 Apr");
    expect(el.querySelector("button")).toBeNull();
  });

  it("is not there with one location", async () => {
    const el = await show(
      <YourLocation locations={locations({ "location.shown": oneLocation })} />,
    );
    expect(el.textContent).toBe("");
  });
});
