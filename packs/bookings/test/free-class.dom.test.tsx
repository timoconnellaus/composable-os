// @vitest-environment happy-dom
// A free first class as a person presses it (stage 187): a class picked, who they are, and booked;
// what is missing said in place; a class that just filled; someone who has been before; a signed-in
// customer, asked only for what isn't known; and the business's own rules for it.
import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { bookingSettings, onSale } from "../../../apps/screens/previews/data/booking-settings.ts";
import { week } from "../../../apps/screens/previews/data/bookings.ts";
import { makeUpHooks } from "../../../apps/screens/previews/data/make-ups.ts";
import { type Answers, NOW } from "../../../apps/screens/src/fake.ts";
import { wearWords } from "../../../apps/screens/src/words.ts";
import { FreeClass } from "../blocks/bookings-free-class/free-class.tsx";
import { ClassSettings } from "../blocks/bookings-settings/class-settings.tsx";
import type { BookingsOperations, FreeClasses } from "../client/index.ts";
import { page, says, saysNo } from "./pressing.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
wearWords(true);

const { draw, press, type } = page(new Date(`${NOW}Z`));
const open = week.classes.filter((c) => c.state === "scheduled" && c.places.status !== "sold_out");
const free: FreeClasses = {
  on: true,
  mine: true,
  classes: open,
  asks: { postcode: false, birthDate: false },
  offers: "Can Kestrel Lane Gym text you about offers and news?",
  turnstile: false,
  shown: "shown",
};
const show = (answers: Answers<BookingsOperations>, signedIn = false) =>
  draw(
    <FreeClass
      bookings={makeUpHooks({ "x.bookings.freeClasses": free, ...answers })}
      signedIn={signedIn}
      plansUrl="/memberships"
    />,
  );
async function fill() {
  await type("First name", "Mia");
  await type("Last name", "Reid");
  await type("Mobile number", "0491 570 156");
  await type("Email", "mia@example.com");
  await act(async () => document.getElementById("free-class-offers-no")?.click());
}

describe("a free class on the website", () => {
  it("books the class picked, once every box is filled in", async () => {
    const book = vi.fn(() => ({ result: "booked" }) as const);
    await show({ "x.bookings.bookFree": book });
    says("No card needed.");
    await press("Choose");
    await press("Book free class");
    says("Add your mobile number");
    says("Choose Yes or No");
    expect(book).not.toHaveBeenCalled();
    await fill();
    await press("Book free class");
    expect(book).toHaveBeenCalledWith({
      classId: open.at(-1)?.id,
      name: "Mia Reid",
      email: "mia@example.com",
      mobile: "0491 570 156",
      offers: false,
      shown: "shown",
      website: "",
    });
    says("You're booked, Mia");
  });

  it("goes back to the classes when one just filled, and keeps what was typed", async () => {
    await show({
      "x.bookings.bookFree": {
        result: "refused",
        reason: "none_left",
        field: null,
        message: "The free places in this class are taken. Choose another class.",
      },
    });
    await press("Choose");
    await fill();
    await press("Book free class");
    says("The free places in this class are taken.");
    says("Pick a class.");
    await press("Choose");
    expect(document.querySelector<HTMLInputElement>("#free-class-firstName")?.value).toBe("Mia");
  });

  it("says kindly that it is for a first visit, with what is next", async () => {
    await show({
      "x.bookings.bookFree": {
        result: "refused",
        reason: "first_visit",
        field: null,
        message: "We can't book a free class with these details. It is for a first visit.",
      },
    });
    await press("Choose");
    await fill();
    await press("Book free class");
    says("It is for a first visit.");
    expect(document.querySelector('a[href="/memberships"]')?.textContent).toBe(
      "See passes and memberships",
    );
  });

  it("asks a signed-in customer for nothing the business knows", async () => {
    const book = vi.fn(() => ({ result: "booked" }) as const);
    await show({ "x.bookings.bookFree": book }, true);
    await press("Choose");
    saysNo("Mobile number");
    await press("Book free class");
    expect(book).toHaveBeenCalledTimes(1);
  });

  it("tells one who has had theirs what is next", async () => {
    await show({ "x.bookings.freeClasses": { ...free, mine: false, classes: [] } }, true);
    says("You've had your free class. Here's what's next.");
  });
});

describe("the business's rules for it", () => {
  const settings = (values: Record<string, unknown>, more: Answers<BookingsOperations> = {}) => {
    const [item] = bookingSettings.items;
    return draw(
      <ClassSettings
        bookings={makeUpHooks({
          "extensionSettings.list": {
            items: [{ extension: "bookings", values: { ...item?.values, ...values } }],
          },
          "record.list": onSale,
          "settings.get": { baseCurrency: "AUD" },
          ...more,
        })}
      />,
    );
  };

  it("off, it is one sentence", async () => {
    await settings({ freeClass: "off" });
    says("Someone who has never been can book a free class in");
    saysNo("In each class, the places that go free");
  });

  it("ticks the class types it is for, and asks for postcodes for people nearby", async () => {
    const save = vi.fn(() => ({}) as never);
    await settings(
      { freeClass: "chosen", freeClassMost: 2, freeClassWho: "locals" },
      { "record.update": save },
    );
    const ticks = document.querySelector('[aria-label="Class types with a free first class"]');
    await act(async () => ticks?.querySelector("label")?.click());
    expect(save).toHaveBeenCalledWith(
      expect.objectContaining({ object: "bookings.classtype", values: { freeFirst: true } }),
    );
    says("Until you do, nobody can book a free class.");
  });
});
