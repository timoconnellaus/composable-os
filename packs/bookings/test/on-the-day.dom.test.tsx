// @vitest-environment happy-dom
// What staff press about a class before it starts (stage 173): a class with too few people, on Today
// and on its card on the week; who else gives it; and who has stopped coming.
import { act } from "react";
import { describe, expect, it } from "vitest";
import {
  monday,
  smallClasses,
  stoppedComing,
} from "../../../apps/screens/previews/data/bookings.ts";
import { missHooks } from "../../../apps/screens/previews/data/misses.ts";
import { type Answers, NOW } from "../../../apps/screens/src/fake.ts";
import { ClassCard } from "../blocks/bookings-staff-timetable/class-card.tsx";
import { TodaySmallClasses } from "../blocks/bookings-today/small-classes.tsx";
import { TodayStoppedComing } from "../blocks/bookings-today/stopped-coming.tsx";
import type { BookingsOperations } from "../client/index.ts";
import { bookedLabel, takenLabel } from "../client/index.ts";
import { page, says, saysNo } from "./pressing.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Given = Answers<BookingsOperations>;
type In<K extends keyof BookingsOperations> = BookingsOperations[K]["input"];
type Klass = (typeof monday)["classes"][number];

const { draw, find, press } = page(new Date(`${NOW}Z`));

describe("a class with too few people", () => {
  const today = async () => {
    const kept: In<"x.bookings.keepClass">[] = [];
    const off: In<"x.bookings.cancelClass">[] = [];
    let classes = smallClasses.classes;
    await draw(
      <TodaySmallClasses
        bookings={missHooks({
          "x.bookings.smallClasses": () => ({ classes }),
          "x.bookings.keepClass": (input) => {
            kept.push(input);
            classes = [];
            return { result: "kept", classId: input.classId };
          },
          "x.bookings.cancelClass": (input) => {
            off.push(input);
            classes = [];
            return {} as BookingsOperations["x.bookings.cancelClass"]["output"];
          },
        } as Given)}
      />,
    );
    return { kept, off };
  };

  it("is asked about on Today, and kept", async () => {
    const { kept, off } = await today();
    says("Mobility has 1 booked. Call it off?");
    await press("Keep Mobility");
    expect(kept).toEqual([{ classId: "cls_5" }]);
    expect(off).toEqual([]);
    says("Mobility is on, however few are booked.");
    saysNo("Call it off?");
  });

  it("or called off, with the reason members read", async () => {
    const { kept, off } = await today();
    await press("Call it off and tell 1 person");
    expect(kept).toEqual([]);
    expect(off).toEqual([
      {
        classId: "cls_5",
        reason: "Fewer people booked than the class needs",
        membersReason: "Too few people booked",
      },
    ]);
    says("Mobility is called off, and whoever was booked is told.");
  });
});

it("somebody who stopped coming is said until they are dealt with", async () => {
  const done: In<"x.bookings.stoppedDone">[] = [];
  let people = stoppedComing.people;
  await draw(
    <TodayStoppedComing
      bookings={missHooks({
        "x.bookings.stoppedComing": () => ({ days: 10, people }),
        "x.bookings.stoppedDone": (input) => {
          done.push(input);
          people = people.filter((one) => one.personId !== input.personId);
          return { result: "done", personId: input.personId };
        },
      })}
    />,
  );
  says("Tara Quinn");
  says("19 days");
  says("Not here since joining on");
  await press("Dealt with: Tara Quinn");
  expect(done).toEqual([{ personId: "p_8", since: stoppedComing.people[0]?.since }]);
  says("Tara Quinn comes off this list");
  says("Jonah Reid");
});

describe("a class's card on the week", () => {
  const base = monday.classes[0] as Klass;
  const card = async (klass: Klass, answers: Given = {}) => {
    const chip = document.createElement("button");
    document.body.append(chip);
    let changed = 0;
    await draw(
      <ClassCard
        bookings={missHooks({
          "record.list": {
            items: [
              { id: "stf_1", values: { name: "Mia Laurent" } },
              { id: "stf_2", values: { name: "Sam Okafor" } },
            ],
          },
          ...answers,
        })}
        klass={klass}
        at={chip}
        onOpen={() => {}}
        onEdit={() => {}}
        onChanged={() => {
          changed += 1;
        }}
        onClose={() => {}}
      />,
    );
    return () => changed;
  };

  it("says when it calls itself off, and runs it anyway", async () => {
    const kept: string[] = [];
    const changed = await card(
      {
        ...base,
        booked: 1,
        day: {
          ...base.day,
          short: { at: "2026-03-05T16:00:00.000Z", needs: 3, has: 1, byItself: true },
        },
      },
      {
        "x.bookings.keepClass": ({ classId }) => {
          kept.push(classId);
          return { result: "kept", classId };
        },
      },
    );
    says("1 booked and it needs 3. It cancels itself at 4:00 pm, Thu 5 Mar.");
    await press("Run it anyway");
    expect(kept).toEqual([base.id]);
    expect(changed()).toBe(1);
  });

  it("says how many it is over, and takes another person off it", async () => {
    const off: In<"x.bookings.classCoachRemove">[] = [];
    await card(
      {
        ...base,
        booked: 7,
        day: {
          ...base.day,
          limit: 4,
          over: 3,
          also: [{ id: "cc_1", staffMemberId: "stf_2", name: "Sam Okafor", everyWeek: false }],
        },
      },
      {
        "x.bookings.classCoachRemove": (input) => {
          off.push(input);
          return { result: "removed", classes: 1 };
        },
      },
    );
    says("3 over the 4 it takes now. Everyone booked keeps their place.");
    await press("Take Sam Okafor off");
    expect(off).toEqual([{ id: "cc_1", everyWeek: false }]);
  });

  it("offers nobody to add while everyone is on it", async () => {
    await card({
      ...base,
      staffMemberId: "stf_1",
      day: {
        ...base.day,
        also: [{ id: "cc_1", staffMemberId: "stf_2", name: "Sam Okafor", everyWeek: true }],
      },
    });
    says("Every week");
    expect(find("Add a")).toBeUndefined();
    await act(async () => {});
  });
});

it("a class's places are said as they are now", () => {
  const day = { turnUp: false, limit: null, over: 0, short: null };
  const klass = { booked: 7, places: 12 };
  expect(bookedLabel({ ...klass, day })).toBe("7 of 12 booked");
  expect(takenLabel({ ...klass, day: { ...day, limit: 8 } })).toBe("7 of 8");
  expect(takenLabel({ ...klass, day: { ...day, limit: 4, over: 3 } })).toBe("7 of 4 · 3 over");
  expect(takenLabel({ ...klass, day: { ...day, turnUp: true } })).toBe("7 here");
  expect(takenLabel({ booked: 0, places: 12, day: { ...day, turnUp: true } })).toBe("Just turn up");
});
