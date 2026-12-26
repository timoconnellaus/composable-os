// @vitest-environment happy-dom
// "Different at a location" on Class settings and on a class type's own rules (stage 168, ADR
// 2280): not a word of it with one location, each location's own value in the rule's own sentence,
// and what is saved when it changes.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { bookingSettings, onSale } from "../../../apps/screens/previews/data/booking-settings.ts";
import { fakeClient, react } from "../../../apps/screens/src/fake.ts";
import { ClassSettings } from "../blocks/bookings-settings/class-settings.tsx";
import { ClassTypeRules } from "../blocks/bookings-settings/class-type-rules.tsx";
import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "../client/index.ts";

const TWO = {
  items: [
    { id: "loc_main", name: "Kestrel Lane", state: "open" },
    { id: "loc_road", name: "Harbour Road", state: "open" },
    { id: "loc_old", name: "Old Mill", state: "closed" },
  ],
};
type Value = BookingsOperations["location.values.list"]["output"]["items"][number];

function hooks(locations: typeof TWO, own: Value[]) {
  const saved = vi.fn();
  const bookings = createBookingsHooks(
    react,
    fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
      "extensionSettings.list": bookingSettings,
      "record.list": onSale,
      "record.get": { id: "ct_strength", values: { name: "Strength" } },
      "settings.get": { baseCurrency: "AUD" },
      "location.list": locations,
      "location.values.list": { items: own },
    }),
  );
  const wrapped = {
    ...bookings,
    useSaveValueAt: () =>
      ({
        error: null,
        mutateAsync: async (input: unknown) => saved(input),
      }) as unknown as ReturnType<typeof bookings.useSaveValueAt>,
  };
  return { bookings: wrapped, saved };
}

let root: Root | undefined;
async function draw(element: ReactElement) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const box = document.createElement("div");
  document.body.append(box);
  root = createRoot(box);
  const client = new QueryClient();
  await act(async () =>
    root?.render(<QueryClientProvider client={client}>{element}</QueryClientProvider>),
  );
  // The made-up host answers a moment later.
  await act(async () => new Promise((done) => setTimeout(done, 0)));
  return box;
}
afterEach(async () => {
  await act(async () => root?.unmount());
  document.body.replaceChildren();
});

const late: Value = { field: "lateMinutes", location: "loc_road", value: 720 };

describe("Class settings by location", () => {
  it("says nothing of locations while there is one", async () => {
    const { bookings } = hooks({ items: TWO.items.slice(0, 1) }, []);
    const box = await draw(<ClassSettings bookings={bookings} />);
    expect(box.textContent).toContain("Free to cancel until");
    expect(box.textContent).not.toMatch(/location|Kestrel/i);
  });

  it("shows a location's own number in the sentence's choices, and only open locations", async () => {
    const { bookings } = hooks(TWO, [late]);
    const box = await draw(<ClassSettings bookings={bookings} />);
    expect(box.textContent).toContain("At Harbour Road");
    expect(box.textContent).toContain("Same at every location");
    expect(box.textContent).not.toContain("Old Mill");
    const label = box.querySelector('[aria-label$="at Harbour Road"]');
    expect(label?.textContent).toContain("12 hours");
  });

  it("taking the difference away goes back to the usual one", async () => {
    const { bookings, saved } = hooks(TWO, [late]);
    const box = await draw(<ClassSettings bookings={bookings} />);
    const undo = box.querySelector<HTMLButtonElement>(
      'button[aria-label$="the same at Harbour Road as everywhere"]',
    );
    await act(async () => undo?.click());
    expect(saved).toHaveBeenCalledExactlyOnceWith({
      of: { extension: "bookings" },
      field: "lateMinutes",
      location: "loc_road",
      value: null,
    });
    expect(box.textContent).not.toContain("At Harbour Road");
  });

  it("a class type shows a rule that differs only at a location", async () => {
    const { bookings } = hooks(TWO, [late]);
    const box = await draw(<ClassTypeRules bookings={bookings} classTypeId="ct_strength" />);
    expect(box.textContent).toContain("Free to cancel until");
    expect(box.textContent).toContain("At Harbour Road");
    expect(box.textContent).not.toContain("Booking opens");
  });
});
