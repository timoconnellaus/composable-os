// Two copies of a program changed apart (client/merge.ts): both changes kept where they are of
// different things, and a clash said where they are not. Never a silent guess.
import { describe, expect, it } from "vitest";
import { equal, merge } from "../client/index.ts";

const set = (reps: number, load?: number) => ({
  kind: "reps",
  reps,
  ...(load === undefined ? {} : { load }),
});
const item = (exercise: string, ...sets: unknown[]) => ({ exercise, sets });
const squat = item("squat", set(5, 60), set(5, 60));
const press = item("press", set(8, 30));
const row = item("row", set(10));

describe("merge", () => {
  it("keeps both changes to different sets of one exercise", () => {
    const mine = [item("squat", set(5, 62.5), set(5, 60)), press];
    const theirs = [item("squat", set(5, 60), set(3, 60)), press];
    expect(merge([squat, press], mine, theirs)).toEqual({
      value: [item("squat", set(5, 62.5), set(3, 60)), press],
      clash: false,
    });
  });

  it("keeps an exercise added at the end by one and a set changed by the other", () => {
    const changed = item("squat", set(6, 60), set(5, 60));
    const both = { value: [changed, press, row], clash: false };
    expect(merge([squat, press], [changed, press], [squat, press, row])).toEqual(both);
    expect(merge([squat, press], [squat, press, row], [changed, press])).toEqual(both);
  });

  it("keeps one taken out by one and another changed by the other", () => {
    const changed = item("row", set(12));
    expect(merge([squat, press, row], [press, row], [squat, press, changed])).toEqual({
      value: [press, changed],
      clash: false,
    });
  });

  it("takes a key one side set and one the other took off", () => {
    expect(merge({ a: 1, b: 2 }, { a: 1 }, { a: 1, b: 2, c: 3 } as never)).toEqual({
      value: { a: 1, c: 3 },
      clash: false,
    });
  });

  it("is a clash, mine kept, where both changed one value", () => {
    const out = merge([squat], [item("squat", set(6, 60), set(5, 60))], [
      item("squat", set(8, 60), set(5, 60)),
    ] as never);
    expect(out.clash).toBe(true);
    expect(out.value).toEqual([item("squat", set(6, 60), set(5, 60))]);
  });

  it("is a clash when both added something in the same place", () => {
    expect(merge([squat], [squat, press], [squat, row]).clash).toBe(true);
  });

  it("is a clash when one took out what the other changed", () => {
    expect(merge([squat, press], [press], [item("squat", set(1), set(5, 60)), press]).clash).toBe(
      true,
    );
  });

  it("keeps mine where they clash and the other's elsewhere in the list", () => {
    const [heavier, more] = [item("squat", set(1), set(5, 60)), item("row", set(12))];
    expect(merge([squat, press, row], [press, row], [heavier, press, more])).toEqual({
      value: [press, more],
      clash: true,
    });
    expect(merge([squat, press, row], [heavier, press, more], [press, row])).toEqual({
      value: [heavier, press, more],
      clash: true,
    });
  });

  it("is a clash when one changed the exercise and the other its sets", () => {
    const swapped = { ...squat, exercise: "front" };
    expect(merge([squat], [swapped], [item("squat", set(1), set(5, 60))]).clash).toBe(true);
    const time = { kind: "time", seconds: 30 };
    expect(merge([set(5)], [time] as never, [set(6)]).clash).toBe(true);
  });

  it("does not write a change onto whatever was moved into its place", () => {
    const heavier = item("squat", set(5, 70), set(5, 70));
    // Mine swapped the two weeks; theirs changed the first.
    const base = [{ items: [squat] }, { items: [heavier] }];
    const mine = [{ items: [heavier] }, { items: [squat] }];
    const theirs = [{ items: [item("squat", set(5, 60), set(3, 60))] }, { items: [heavier] }];
    expect(merge(base, mine, theirs).clash).toBe(true);
  });

  it("does not put one exercise's change into a block another took the place of", () => {
    const block = (...items: unknown[]) => ({ kind: "strength", items });
    const noted = { ...block(squat), note: "Slow down" };
    // Mine replaced the only exercise of the block; theirs wrote a note for the one that was there.
    expect(merge([block(squat), row], [block(press), row], [noted, row] as never).clash).toBe(true);
    // One of two replaced: still the same block.
    const pair = block(squat, press);
    const out = merge([pair], [block(squat, row)], [{ ...pair, note: "Slow down" }] as never);
    expect(out).toEqual({ value: [{ ...block(squat, row), note: "Slow down" }], clash: false });
  });

  it("is a clash when one moved a week and changed it, and the other changed the week there now", () => {
    const week = (reps: number, load: number) => ({ items: [item("squat", set(reps, load))] });
    const base = [week(5, 60), week(5, 70)];
    const mine = [week(5, 70), week(6, 60)];
    const theirs = [week(5, 60), { ...week(5, 70), note: "Heavy" }];
    expect(merge<unknown>(base, mine, theirs).clash).toBe(true);
    expect(merge<unknown>(base, theirs, mine).clash).toBe(true);
  });

  it("says two documents are the same whatever the order of their keys", () => {
    expect(equal({ a: 1, b: [1] }, { b: [1], a: 1, c: undefined })).toBe(true);
    expect(equal([1, 2], [1])).toBe(false);
    expect(equal(null, undefined)).toBe(false);
  });
});
