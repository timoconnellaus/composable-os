// @vitest-environment happy-dom
// A class's list on the day, as a coach presses it (stage 173): a tick with no signal is kept on the
// device and sent later as it was pressed; one somebody else made is never undone by it; a walk-in
// is booked and ticked in one go; somebody whose place was given away is let in; and people are put
// into groups.
import { NetworkError } from "@composable-os/client";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { hiitRoster } from "../../../apps/screens/previews/data/bookings.ts";
import { missHooks } from "../../../apps/screens/previews/data/misses.ts";
import { type Answers, NOW } from "../../../apps/screens/src/fake.ts";
import { ClassList } from "../blocks/bookings-class-list/class-list.tsx";
import { type BookingsOperations, type KeptMark, keepMark, readKept } from "../client/index.ts";
import { page, says, saysNo } from "./pressing.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Given = Answers<BookingsOperations>;
type In<K extends keyof BookingsOperations> = BookingsOperations[K]["input"];

const { draw, find, press, type } = page(new Date(`${NOW}Z`));

/** The host's own copy of the list, a device's storage and its signal. */
function gym(over: Given = {}) {
  const bookings = hiitRoster.bookings.map((b) => ({ ...b }));
  const kept = new Map<string, string>();
  const signal = { on: true, back: () => {} };
  const ticks: In<"x.bookings.markAttended">[] = [];
  const undone: In<"x.bookings.undoAttended">[] = [];
  const of = (id: string) => {
    const one = bookings.find((b) => b.id === id);
    if (!one) throw new Error(`no booking ${id}`);
    return one;
  };
  const answers: Given = {
    "x.bookings.roster": () => ({ ...hiitRoster, bookings: bookings.map((b) => ({ ...b })) }),
    "access.mine": { operations: [] },
    "photo.profile.get": { items: [] },
    "x.bookings.findPeople": { people: [] },
    "person.ages": { ages: [] },
    "x.bookings.markAttended": (input) => {
      if (!signal.on) throw new NetworkError("no signal");
      ticks.push(input);
      const one = of(input.bookingId);
      if (one.state === "attended") {
        return {
          result: "already",
          bookingId: one.id,
          state: "attended",
          markedAt: one.markedAt,
          markedBy: one.markedBy,
          message: `Already ticked as come by ${one.markedBy}.`,
        };
      }
      Object.assign(one, { state: "attended", markedAt: input.at ?? new Date().toISOString() });
      return { result: "attended", bookingId: one.id, message: "Ticked: they came." };
    },
    "x.bookings.undoAttended": (input) => {
      if (!signal.on) throw new NetworkError("no signal");
      undone.push(input);
      const one = of(input.bookingId);
      if (input.markedAt && input.markedAt !== one.markedAt) {
        return {
          result: "already",
          bookingId: one.id,
          state: one.state,
          markedAt: one.markedAt,
          markedBy: one.markedBy,
          message: `Already ticked as come by ${one.markedBy}.`,
        };
      }
      Object.assign(one, { state: "booked", markedAt: null });
      return { result: "booked", bookingId: one.id, message: "Unticked: booked again." };
    },
    ...over,
  };
  const device = {
    storage: {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
    },
    online: () => signal.on,
    onBack: (listener: () => void) => {
      signal.back = listener;
      return () => {
        signal.back = () => {};
      };
    },
  };
  const open = () =>
    draw(<ClassList bookings={missHooks(answers)} classId="cls_1" device={device} />);
  const back = async () => {
    signal.on = true;
    await act(async () => {
      signal.back();
      for (let i = 0; i < 30; i++) await new Promise((done) => setTimeout(done, 0));
    });
  };
  return { bookings, of, kept, signal, ticks, undone, open, back };
}

const ticked = (name: string) => find(`Came: ${name}`)?.getAttribute("aria-checked");

describe("the list", () => {
  it("says who is here, who is not yet, and what staff want to know of them", async () => {
    await gym().open();
    says("2 of 5 here");
    says("Not here yet");
    for (const words of ["First time", "Birthday", "Owes money", "Health note"]) says(words);
    says("Place given away");
    says("Not here by 6:25 am");
  });

  it("ticks a name in one press", async () => {
    const at = gym();
    await at.open();
    await press("Came: Ella Novak");
    expect(at.ticks).toEqual([{ bookingId: "bk_4" }]);
    expect(ticked("Ella Novak")).toBe("true");
    says("3 of 5 here");
    expect(at.kept.size).toBe(0);
  });
});

describe("with no signal", () => {
  it("keeps the tick, with no name, and sends it as it was pressed when the signal is back", async () => {
    const at = gym();
    await at.open();
    at.signal.on = false;
    await press("Came: Ella Novak");
    expect(ticked("Ella Novak")).toBe("true");
    says("No signal. 1 tick is kept here and sent when it is back.");
    const [text] = [...at.kept.values()];
    expect(text).not.toContain("Ella");
    const [mark] = readKept(text ?? null, Date.parse(`${NOW}Z`)) as [KeptMark];
    expect(mark).toMatchObject({ bookingId: "bk_4", came: true });
    await at.back();
    expect(at.ticks).toEqual([{ bookingId: "bk_4", at: mark.at }]);
    says("Signal is back: 1 tick sent.");
    saysNo("No signal.");
    expect(at.kept.size).toBe(0);
  });

  it("leaves what somebody else did meanwhile", async () => {
    const at = gym();
    await at.open();
    at.signal.on = false;
    await press("Came: Ella Novak");
    await press("Came: Jordan Lee");
    expect(ticked("Jordan Lee")).toBe("false");
    // Meanwhile the desk ticks Ella, and unticks and ticks Jordan again.
    Object.assign(at.of("bk_4"), { state: "attended", markedAt: "2026-03-02T09:00:00.000Z" });
    Object.assign(at.of("bk_1"), { markedAt: "2026-03-02T09:29:00.000Z" });
    await at.back();
    expect(at.of("bk_4").markedAt).toBe("2026-03-02T09:00:00.000Z");
    expect(at.of("bk_1").state).toBe("attended");
    expect(ticked("Jordan Lee")).toBe("true");
    says("Already ticked as come by Sam Rivera.");
  });

  it("sends what an earlier visit to the page left", async () => {
    const at = gym();
    at.kept.set(
      "bookings.roll:usr_amy",
      JSON.stringify([{ bookingId: "bk_4", came: true, at: "2026-03-02T09:10:00.000Z" }]),
    );
    await at.open();
    expect(at.ticks).toEqual([{ bookingId: "bk_4", at: "2026-03-02T09:10:00.000Z" }]);
    expect(at.kept.size).toBe(0);
  });

  it("never sends what another account kept on this device", async () => {
    const at = gym();
    const theirs = JSON.stringify([
      { bookingId: "bk_4", came: true, at: "2026-03-02T09:10:00.000Z" },
    ]);
    at.kept.set("bookings.roll:usr_ben", theirs);
    await at.open();
    expect(at.ticks).toEqual([]);
    saysNo("is kept here");
    expect(at.kept.get("bookings.roll:usr_ben")).toBe(theirs);
  });

  it("has nothing to send of a tick taken back before it went", () => {
    const at = "2026-03-02T09:10:00.000Z";
    const one = { bookingId: "b", at };
    expect(keepMark(keepMark([], { ...one, came: true }), { ...one, came: false })).toEqual([]);
  });

  it("keeps nothing older than a day, or that is not a tick", () => {
    const raw = JSON.stringify([
      { bookingId: "old", came: true, at: "2026-02-27T09:10:00.000Z" },
      { bookingId: "good", came: true, at: "2026-03-02T09:10:00.000Z" },
      null,
      { came: true },
    ]);
    expect(readKept(raw, Date.parse(`${NOW}Z`)).map((m) => m.bookingId)).toEqual(["good"]);
    expect(readKept("{")).toEqual([]);
  });
});

describe("somebody not on it", () => {
  it("a new person walks in with a name and a mobile, paid at the desk, and is ticked", async () => {
    const sent: In<"x.bookings.bookFor">[] = [];
    const at = gym({
      "x.bookings.bookFor": (input) => {
        sent.push(input);
        return {
          result: "booked",
          bookingId: "bk_9",
          classId: "cls_1",
          holderId: null,
          personId: "p_9",
          ticked: true,
        };
      },
    });
    await at.open();
    await press("Add a walk-in");
    await type("First name", "Nadia");
    await type("Mobile", "0400 000 000");
    await press("Add to the class");
    expect(sent).toEqual([
      {
        classId: "cls_1",
        newPerson: { givenName: "Nadia", phone: "0400 000 000" },
        confirmNew: false,
        paidAtDesk: true,
        walkIn: true,
      },
    ]);
    says("Nadia is in the class and ticked in.");
  });

  it("nobody is added where the gym takes no walk-ins", async () => {
    await gym({ "x.bookings.roster": { ...hiitRoster, walkIns: false } }).open();
    expect(find("Add a walk-in")).toBeUndefined();
  });

  it("whoever's place was given away is let in, or told why not", async () => {
    const asked: string[] = [];
    let full = true;
    const at = gym({
      "x.bookings.letBackIn": ({ bookingId }) => {
        asked.push(bookingId);
        return full
          ? { result: "refused", reason: "full", message: "The class is full now." }
          : { result: "in", bookingId, message: "Let in, and ticked." };
      },
    });
    await at.open();
    await press("Let Dev Anand in");
    says("The class is full now.");
    full = false;
    await press("Let Dev Anand in");
    says("Dev Anand is in too.");
    expect(asked).toEqual(["bk_7", "bk_7"]);
  });
});

it("people are put into a group, and the list shows each group", async () => {
  const sent: In<"x.bookings.setGroup">[] = [];
  const at = gym({
    "x.bookings.setGroup": (input) => {
      sent.push(input);
      for (const id of input.bookingIds) at.of(id).group = input.group;
      return { classId: input.classId, group: input.group, changed: input.bookingIds.length };
    },
  });
  await at.open();
  await press("Groups");
  const pick = [...document.querySelectorAll<HTMLElement>("[data-slot=picker] button")].find(
    (one) => one.textContent === "Ella Novak",
  );
  await act(async () => pick?.click());
  await press("New group");
  await type("Name of the group", "Lane 2");
  await press("Add");
  expect(sent).toEqual([{ classId: "cls_1", bookingIds: ["bk_4"], group: "Lane 2" }]);
  await press("Done");
  says("Lane 2");
  says("No group");
});

it("a class nobody books says how many are here", async () => {
  const klass = { ...hiitRoster.class, day: { ...hiitRoster.class.day, turnUp: true } };
  await gym({ "x.bookings.roster": { ...hiitRoster, class: klass, bookings: [] } }).open();
  says("0 here");
  says("People just turn up to this class.");
  expect(find("Tick someone in")).toBeDefined();
});
