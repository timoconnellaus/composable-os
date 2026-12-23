// @vitest-environment happy-dom
// A job's photos on its page (stage 104), pressed as the office does: the photos under each
// visit's day and who took them, a photo opened with when, by whom and on which visit, Download,
// and the next and previous photo of the job by the buttons and the arrow keys, stopping at
// either end.
import type { JobPhotos as Answer, JobsHooks } from "@composable-os/pack-jobs/client";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { JobPhotos, photoGroups } from "../blocks/jobs-job/photos.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const MONDAY = {
  id: "vis_2",
  starts: "2031-06-09T07:30:00.000Z",
  ends: "2031-06-09T08:30:00.000Z",
  zone: "UTC",
};
const THURSDAY = {
  id: "vis_1",
  starts: "2031-06-05T14:00:00.000Z",
  ends: "2031-06-05T15:00:00.000Z",
  zone: "UTC",
};
const PHOTOS: Answer["photos"] = [
  {
    id: "ph_3",
    picture: "fil_c",
    takenAt: "2031-06-09T08:14:00.000Z",
    sent: false,
    takenByName: "Dale Nguyen",
    visit: MONDAY,
  },
  {
    id: "ph_2",
    picture: "fil_b",
    takenAt: "2031-06-09T07:41:00.000Z",
    sent: true,
    takenByName: "Sam Okafor",
    visit: MONDAY,
  },
  {
    id: "ph_1",
    picture: "fil_a",
    takenAt: "2031-06-05T14:26:00.000Z",
    sent: false,
    takenByName: "Dale Nguyen",
    visit: THURSDAY,
  },
];

function hooks(answer: Partial<ReturnType<JobsHooks["useJobPhotos"]>>) {
  return {
    useJobPhotos: () => ({ data: undefined, isPending: false, error: null, ...answer }),
  } as unknown as Pick<JobsHooks, "useJobPhotos">;
}
const withPhotos = (photos = PHOTOS, more = false) =>
  hooks({ data: { jobId: "job_1", title: "Garden tap", zone: "UTC", photos, more } as Answer });

let root: Root | null = null;
let box: HTMLElement;
async function show(jobs: Pick<JobsHooks, "useJobPhotos">) {
  box = document.body.appendChild(document.createElement("div"));
  root = createRoot(box);
  await act(async () => root?.render(<JobPhotos jobs={jobs} jobId="job_1" />));
}
afterEach(async () => {
  await act(async () => root?.unmount());
  box.remove();
});

const text = () => document.body.textContent ?? "";
const button = (name: string) =>
  [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === name) as
    | HTMLButtonElement
    | undefined;
const press = async (el: Element | null | undefined) => {
  expect(el).toBeTruthy();
  await act(async () => (el as HTMLElement).click());
};
const key = async (name: string) =>
  act(async () => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
  });
const large = () => document.querySelector('[role="dialog"] img') as HTMLImageElement | null;
const thumbs = () => [...box.querySelectorAll('button[aria-label^="Photo"]')];

describe("a job's photos in the office", () => {
  it("lists the photos under each visit's day and who took them, newest first", async () => {
    await show(withPhotos());
    expect([...box.querySelectorAll("h2")].map((h) => h.textContent)).toEqual([
      "Mon 9 Jun · Dale Nguyen and Sam Okafor",
      "Thu 5 Jun · Dale Nguyen",
    ]);
    expect(thumbs()).toHaveLength(3);
    // A picture that did not say when it was taken shows when it was sent, as that.
    expect(text()).toContain("8:14 am");
    expect(text()).toContain("Sent 7:41 am");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it("opens a photo with when, by whom and which visit, and a Download of its picture", async () => {
    await show(withPhotos());
    await press(thumbs()[0]);
    expect(large()?.getAttribute("src")).toBe("/api/files/fil_c");
    expect(text()).toContain("1 of 3");
    expect(text()).toContain("Mon 9 Jun, 8:14 am");
    expect(text()).toContain("Dale Nguyen");
    expect(text()).toContain("Mon 9 Jun, 7:30 am–8:30 am");
    const download = [...document.querySelectorAll("a")].find((a) => a.textContent === "Download");
    expect(download?.getAttribute("href")).toBe("/api/files/fil_c");
    expect(download?.hasAttribute("download")).toBe(true);
  });

  it("goes to the next and previous photo by the buttons and the arrow keys, and stops at each end", async () => {
    await show(withPhotos());
    await press(thumbs()[0]);
    // The first photo: Previous is there, in its place, and cannot be pressed.
    expect(button("Previous")?.disabled).toBe(true);
    expect(button("Next")?.disabled).toBe(false);
    await key("ArrowLeft");
    expect(text()).toContain("1 of 3");
    await press(button("Next"));
    expect(text()).toContain("2 of 3");
    expect(large()?.getAttribute("src")).toBe("/api/files/fil_b");
    expect(text()).toContain("Sent");
    await key("ArrowRight");
    // The last photo: on to the next visit's, and no further.
    expect(text()).toContain("3 of 3");
    expect(text()).toContain("Thu 5 Jun, 2:00 pm–3:00 pm");
    expect(button("Next")?.disabled).toBe(true);
    await key("ArrowRight");
    expect(text()).toContain("3 of 3");
    await key("ArrowLeft");
    expect(text()).toContain("2 of 3");
    await press(button("Previous"));
    expect(text()).toContain("1 of 3");
  });

  it("goes to the next photo on a swipe left and the one before on a swipe right", async () => {
    await show(withPhotos());
    await press(thumbs()[1]);
    const swipe = async (from: number, to: number) =>
      act(async () => {
        const down = new MouseEvent("pointerdown", { clientX: from, bubbles: true });
        Object.defineProperty(down, "isPrimary", { value: true });
        large()?.dispatchEvent(down);
        large()?.dispatchEvent(new MouseEvent("pointerup", { clientX: to, bubbles: true }));
      });
    await swipe(300, 120);
    expect(text()).toContain("3 of 3");
    await swipe(120, 300);
    expect(text()).toContain("2 of 3");
    // A second finger (a pinch) is not a swipe.
    await act(async () => {
      const down = new MouseEvent("pointerdown", { clientX: 300, bubbles: true });
      Object.defineProperty(down, "isPrimary", { value: false });
      large()?.dispatchEvent(down);
      large()?.dispatchEvent(new MouseEvent("pointerup", { clientX: 100, bubbles: true }));
    });
    expect(text()).toContain("2 of 3");
    // A tap is not a swipe.
    await swipe(200, 210);
    expect(text()).toContain("2 of 3");
  });

  it("says when there are none, when they could not be loaded, and when only the newest are shown", async () => {
    await show(withPhotos([]));
    expect(text()).toContain("No photos yet");
    await act(async () => root?.unmount());
    box.remove();
    await show(hooks({ error: new Error("no") as never }));
    expect(text()).toContain("We could not load the photos.");
    await act(async () => root?.unmount());
    box.remove();
    await show(withPhotos(PHOTOS, true));
    expect(text()).toContain("The newest 3 photos are shown.");
  });

  it("Next follows the photos as they are laid out when two visits' photos interleave", async () => {
    const other = { ...MONDAY, id: "vis_3" };
    const between = {
      ...(PHOTOS[0] as Answer["photos"][number]),
      id: "ph_8",
      picture: "fil_x",
      takenAt: "2031-06-09T08:00:00.000Z",
      takenByName: "Priya Shah",
      visit: other,
    };
    // By time: ph_3 (8:14), ph_8 (8:00, another visit), ph_2 (7:41). Laid out: ph_3, ph_2, ph_8.
    await show(withPhotos([PHOTOS[0], between, PHOTOS[1], PHOTOS[2]] as Answer["photos"]));
    await press(thumbs()[0]);
    await press(button("Next"));
    expect(large()?.getAttribute("src")).toBe("/api/files/fil_b");
    await press(button("Next"));
    expect(large()?.getAttribute("src")).toBe("/api/files/fil_x");
  });

  it("keeps the photos on screen when a later refresh fails, and says when a picture is gone", async () => {
    const gone = { ...(PHOTOS[0] as Answer["photos"][number]), picture: null };
    await show(
      hooks({
        data: { jobId: "job_1", title: "", zone: "UTC", photos: [gone], more: false } as Answer,
        error: new Error("no") as never,
      }),
    );
    expect(text()).not.toContain("We could not load the photos.");
    await press(thumbs()[0]);
    expect(text()).toContain("This picture is no longer kept.");
    expect([...document.querySelectorAll("a")].some((a) => a.textContent === "Download")).toBe(
      false,
    );
  });

  it("groups a photo on no visit by the day it was taken", () => {
    const loose = { ...(PHOTOS[0] as Answer["photos"][number]), id: "ph_9", visit: null };
    expect(photoGroups([loose, ...PHOTOS], "UTC").map((g) => [g.heading, g.photos.length])).toEqual(
      [
        ["Mon 9 Jun · Dale Nguyen", 1],
        ["Mon 9 Jun · Dale Nguyen and Sam Okafor", 2],
        ["Thu 5 Jun · Dale Nguyen", 1],
      ],
    );
  });
});
