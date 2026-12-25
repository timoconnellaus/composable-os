// @vitest-environment happy-dom
// The crew's day on the phone (stage 104), pressed as a tradie presses it, against the pack's own
// tools on the SDK's test host: the day's visits, one opened, Start driving, the map button that
// then appears, Start visit, and Finish visit with what was done. React Native is drawn with
// plain elements (blocks/test/react-native-shim.tsx).
import { createTestHost, type TestHost } from "@composable-os/sdk/testing";
import { act, type ComponentProps, useCallback, useEffect, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AppShell } from "../../../blocks/native-app/app-shell.tsx";
import { Button } from "../../../blocks/native-base/button.tsx";
import { Text } from "../../../blocks/native-base/text.tsx";
import { inputs, opened, Platform } from "../../../blocks/test/react-native-shim.tsx";
import { crewTabs } from "../blocks/jobs-native-crew-app/crew-app.tsx";
import type { MapsApp } from "../blocks/jobs-native-my-day/directions.ts";
import { MyDayScreen } from "../blocks/jobs-native-my-day/my-day.tsx";
import type { AddPart, PartsOnAVisit } from "../blocks/jobs-native-my-day/parts.tsx";
import type { PhotosOnAVisit, PickedPhoto } from "../blocks/jobs-native-my-day/photos.tsx";
import jobs from "../index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SAM = { kind: "staff", userId: "usr_sam", name: "Sam" } as const;
const JOB = "jobs.job";
const SITE = "jobs.site";
const VISIT = "jobs.visit";
const PLACE = "jobs.assignment";

let host: TestHost;
let el: HTMLElement;
let root: Root;

// The test host runs one tool at a time (it keeps who is calling in one place), so calls that a
// screen makes at once are queued here, as separate requests would be on a real host.
let line: Promise<unknown> = Promise.resolve();
function runTool<T>(name: string, input: unknown): Promise<T> {
  const run = line.then(() => host.runTool<T>(name, input as never, { caller: SAM }));
  line = run.catch(() => undefined);
  return run;
}

function useTool<T>(name: string, input: unknown) {
  const [state, setState] = useState<{ data?: T; error: unknown; isPending: boolean }>({
    error: null,
    isPending: true,
  });
  const key = JSON.stringify(input);
  const refetch = useCallback(async () => {
    try {
      const data = await runTool<T>(name, JSON.parse(key));
      setState({ data, error: null, isPending: false });
    } catch (error) {
      setState({ error, isPending: false });
    }
  }, [name, key]);
  useEffect(() => {
    void refetch();
  }, [refetch]);
  return { ...state, refetch };
}
/** Calls that do not reach the host (`unsent`), and answers lost on the way back (`lost`). */
const signal = { unsent: 0, lost: 0 };
const offline = () => Object.assign(new Error("Network request failed"), { name: "NetworkError" });
const useAct = (name: string) => ({
  isPending: false,
  mutateAsync: async (input: unknown) => {
    if (signal.unsent > 0) {
      signal.unsent -= 1;
      throw offline();
    }
    const out = await runTool(name, input);
    if (signal.lost > 0) {
      signal.lost -= 1;
      throw offline();
    }
    return out;
  },
});
const hooks = {
  useMyVisits: (days = 1) => useTool("myVisits", { days }),
  useMarkOnTheWay: () => useAct("markOnTheWay"),
  useMarkOnSite: () => useAct("markOnSite"),
  useMarkDone: () => useAct("markDone"),
  useWriteWorkDone: () => useAct("writeWorkDone"),
} as unknown as ComponentProps<typeof MyDayScreen>["jobs"];

/** Today at an hour, in UTC: the visits carry that zone, so the day is the same anywhere. */
const at = (hour: number) => {
  const day = new Date().toISOString().slice(0, 10);
  return `${day}T${String(hour).padStart(2, "0")}:00:00.000Z`;
};

beforeEach(() => {
  opened.length = 0;
  Platform.OS = "android";
  host = createTestHost(jobs, {
    records: {
      [SITE]: [
        {
          id: "site_1",
          name: "Unit 4, 88 Placeholder Parade",
          line1: "Unit 4, 88 Placeholder Parade",
          suburb: "Tarrow Bend",
          gettingIn: "Unit 4 is up the back stairs.",
        },
        { id: "site_2", name: "Lot 14, Wattle Rise estate", line1: "Lot 14, Wattle Rise estate" },
      ],
      [JOB]: [
        {
          id: "job_1",
          title: "Lights out in the stairwell",
          site: "site_1",
          workDone: "Found the fault at the switchboard.",
        },
        { id: "job_2", title: "Temporary power for a new build", site: "site_2" },
      ],
      [VISIT]: [
        { id: "vis_1", job: "job_1", starts: at(1), ends: at(2), zone: "UTC", state: "booked" },
        { id: "vis_2", job: "job_2", starts: at(3), ends: at(4), zone: "UTC", state: "booked" },
      ],
      [PLACE]: [
        {
          id: "pl_1",
          visit: "vis_1",
          staff: SAM.userId,
          state: "booked",
          starts: at(1),
          ends: at(2),
        },
        {
          id: "pl_2",
          visit: "vis_2",
          staff: SAM.userId,
          state: "booked",
          starts: at(3),
          ends: at(4),
        },
      ],
    },
    operations: { "record.contacts": () => ({ contacts: [] }) },
  });
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
});
afterEach(() => {
  act(() => root.unmount());
  el.remove();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((done) => setTimeout(done, 0));
  });
async function press(words: string) {
  const found = [...el.querySelectorAll<HTMLElement>("rn-pressable")].filter(
    (node) => (node.textContent ?? "").includes(words) || node.dataset.label === words,
  );
  const target = found.at(-1);
  if (!target) throw new Error(`nothing to press says "${words}": ${el.textContent}`);
  await act(async () => target.click());
  await settle();
}
const pressable = (words: string) =>
  [...el.querySelectorAll<HTMLElement>("rn-pressable")].some(
    (node) => (node.textContent ?? "").includes(words) || node.dataset.label === words,
  );
const draw = async (maps?: ComponentProps<typeof MyDayScreen>["maps"]) => {
  await act(async () => root.render(<MyDayScreen jobs={hooks} maps={maps} />));
  await settle();
};
const stateOf = (id: string) => host.records.get(VISIT)?.get(id)?.state;

const partsHooks = {
  useMyJob: (jobId: string | null) => useTool("myJob", { jobId }),
  useAddMaterial: () => useAct("addMaterial"),
  useRemoveMaterial: () => useAct("removeMaterial"),
} as unknown as PartsOnAVisit["jobs"];
const LINE = "jobs.line";

describe("parts used on a visit", () => {
  // The app's picker of a part from the van, stood in for by two buttons: the Stock pack's
  // screen is tested in its own pack, where a refusal from here is said on its screen.
  const picker: AddPart = ({ usedOn, on, back, onBack, onUsed, onPutBack, kept }) => {
    expect(kept).toBeTypeOf("object");
    const part = {
      useId: "use-key-0001",
      name: "Double power point 10 A",
      code: "DPP10",
      unit: null,
      quantity: 2,
    };
    return (
      <>
        <Text>{`From the van for ${usedOn}`}</Text>
        <Button label={`Use 2 ${on}`} onPress={() => void onUsed(part).catch(() => undefined)} />
        <Button label="Undo" onPress={() => void onPutBack(part)} />
        <Button label={back} onPress={onBack} />
      </>
    );
  };
  const lines = () =>
    [...(host.records.get(LINE)?.values() ?? [])].map((l) => [l.description, l.quantity, l.state]);

  it("records a part from the van on the job, and takes it back on Undo", async () => {
    await act(async () =>
      root.render(<MyDayScreen jobs={hooks} parts={{ jobs: partsHooks, addPart: picker }} />),
    );
    await settle();
    await press("88 Placeholder Parade");
    await press("Parts");
    expect(el.textContent).toContain("No parts used yet");
    await press("Add a part");
    // Only the street address is the van's to keep: the unit stays in the app.
    expect(el.textContent).toContain("From the van for 88 Placeholder Parade, Tarrow Bend");
    await press("Use 2 on this job");
    expect(lines()).toEqual([["Double power point 10 A", 2, "draft"]]);
    expect([...(host.records.get(LINE)?.values() ?? [])][0]).toMatchObject({
      kind: "material",
      itemCode: "DPP10",
      recordedBy: SAM.userId,
    });
    // Sent again, the job still has one line.
    await press("Use 2 on this job");
    expect(lines()).toHaveLength(1);
    // Back on the list, the part is there with how many.
    await press("Parts");
    expect(el.textContent).toContain("Double power point 10 A");
    expect(el.textContent).not.toContain("No parts used yet");
    // Undo in the picker takes that line back off the job.
    await press("Add a part");
    await press("Undo");
    expect(lines()).toEqual([["Double power point 10 A", 2, "void"]]);
    await press("Parts");
    expect(el.textContent).toContain("No parts used yet");
  });

  it("keeps a part the job did not get, to send again", async () => {
    host.records.get(LINE)?.clear();
    await act(async () =>
      root.render(<MyDayScreen jobs={hooks} parts={{ jobs: partsHooks, addPart: picker }} />),
    );
    await settle();
    await press("88 Placeholder Parade");
    await press("Parts");
    await press("Add a part");
    signal.unsent = 1;
    await press("Use 2 on this job");
    expect(lines()).toEqual([]);
    // Left the picker: the part off the van is still owed to the job, and says so.
    await press("Parts");
    expect(el.textContent).toContain("2 Double power point 10 A not on the job yet");
    expect(el.textContent).not.toContain("No parts used yet");
    await press("Try again");
    expect(lines()).toEqual([["Double power point 10 A", 2, "draft"]]);
    expect(el.textContent).not.toContain("not on the job yet");
  });

  it("takes back a part whose line the phone never heard of", async () => {
    host.records.get(LINE)?.clear();
    await act(async () =>
      root.render(<MyDayScreen jobs={hooks} parts={{ jobs: partsHooks, addPart: picker }} />),
    );
    await settle();
    await press("88 Placeholder Parade");
    await press("Parts");
    await press("Add a part");
    // The job made the line, and the answer was lost.
    signal.lost = 1;
    await press("Use 2 on this job");
    expect(lines()).toEqual([["Double power point 10 A", 2, "draft"]]);
    await press("Undo");
    expect(lines()).toEqual([["Double power point 10 A", 2, "void"]]);
  });

  it("is read-only where the app has no picker, and absent without the hooks", async () => {
    host.records.get(LINE)?.clear();
    await host.runTool(
      "addMaterial",
      { jobId: "job_1", description: "Cable", quantity: 30, unit: "m", requestId: "req-mat-0009" },
      { caller: { ...SAM, userId: "usr_dale", name: "Dale" } },
    );
    await act(async () => root.render(<MyDayScreen jobs={hooks} parts={{ jobs: partsHooks }} />));
    await settle();
    await press("88 Placeholder Parade");
    await press("Parts");
    expect(el.textContent).toContain("Cable");
    expect(el.textContent).toContain("Dale");
    expect(pressable("Add a part")).toBe(false);
    await act(async () => root.render(<MyDayScreen jobs={hooks} />));
    await settle();
    expect(pressable("Parts")).toBe(false);
  });
});

describe("photos on a visit", () => {
  const PHOTO = "jobs.photo";
  const photosHooks = {
    useMyJob: (jobId: string | null) => useTool("myJob", { jobId }),
    useAddPhoto: () => useAct("addPhoto"),
  } as unknown as PhotosOnAVisit["jobs"];
  // The phone's camera and photos, stood in for: each picture is sent as the app would send it,
  // and the host's waiting file is the test host's.
  let n = 0;
  const shot = (): PickedPhoto => ({ uri: `file:///photo-${++n}.jpg`, name: `photo-${n}.jpg` });
  const sent: string[] = [];
  const camera = {
    take: async () => shot(),
    choose: async () => [shot(), shot()],
    upload: async (photo: PickedPhoto) => {
      if (signal.unsent > 0) {
        signal.unsent -= 1;
        throw offline();
      }
      sent.push(photo.name);
      return host.upload({ by: SAM.userId });
    },
  };
  const photos = () =>
    [...(host.records.get(PHOTO)?.values() ?? [])].map((p) => [p.visit, p.takenBy, p.state]);
  const open = async (given: PhotosOnAVisit) => {
    await act(async () => root.render(<MyDayScreen jobs={hooks} photos={given} />));
    await settle();
    await press("88 Placeholder Parade");
    await press("Photos");
  };
  beforeEach(() => {
    n = 0;
    sent.length = 0;
    signal.unsent = 0;
    signal.lost = 0;
  });

  it("takes a photo and chooses two, each on this visit with its time", async () => {
    await open({ jobs: photosHooks, ...camera });
    expect(el.textContent).toContain("Lights out in the stairwell");
    expect(el.textContent).toContain("No photos on this visit yet");
    await press("Take a photo");
    expect(photos()).toEqual([["vis_1", SAM.userId, "kept"]]);
    expect(el.textContent).not.toContain("No photos on this visit yet");
    // The one just taken is shown from the phone.
    expect(el.querySelectorAll('[data-label^="Photo, "]')).toHaveLength(1);
    await press("Choose from your photos");
    expect(photos()).toHaveLength(3);
    expect(sent).toEqual(["photo-1.jpg", "photo-2.jpg", "photo-3.jpg"]);
    // The visit's row counts them.
    await press("Visit");
    expect(el.textContent).toContain("Photos3");
  });

  it("a chosen photo keeps its own time, and one that has none says when it was sent", async () => {
    const own = new Date(Date.now() - 3 * 3_600_000).toISOString();
    await open({
      jobs: photosHooks,
      ...camera,
      choose: async () => [{ ...shot(), takenAt: own }, shot()],
    });
    await press("Take a photo");
    await press("Choose from your photos");
    const kept = [...(host.records.get(PHOTO)?.values() ?? [])].map((p) => p.timeIs);
    // The camera's is taken now; the first chosen says when; the second does not.
    expect(kept).toEqual(["taken", "taken", "sent"]);
    expect([...(host.records.get(PHOTO)?.values() ?? [])][1]?.takenAt).toBe(own);
    expect(el.textContent?.match(/Sent /g)).toHaveLength(1);
    expect(el.querySelectorAll('[data-label^="Photo, Sent "]')).toHaveLength(1);
  });

  it("keeps a photo that did not send, and sends it once on Try again", async () => {
    await open({ jobs: photosHooks, ...camera });
    signal.unsent = 1;
    await press("Take a photo");
    expect(photos()).toEqual([]);
    expect(el.textContent).toContain("1 photo not sent yet");
    // Still owed after leaving the screen, and the visit, and coming back: the row says so.
    await press("Visit");
    expect(el.textContent).toContain("0 · 1 not sent");
    await press("My day");
    await press("88 Placeholder Parade");
    expect(el.textContent).toContain("0 · 1 not sent");
    await press("Photos");
    expect(el.textContent).toContain("1 photo not sent yet");
    // The picture reaches the host, and the answer about the visit is lost.
    signal.lost = 1;
    await press("Try again");
    expect(photos()).toHaveLength(1);
    expect(el.textContent).toContain("1 photo not sent yet");
    // The same picture and the same key: still one photo, and it is not sent twice.
    await press("Try again");
    expect(photos()).toHaveLength(1);
    expect(sent).toEqual(["photo-1.jpg"]);
    expect(el.textContent).not.toContain("not sent yet");
  });

  it("a photo owed is still owed after another tab, where the app keeps the day's memory", async () => {
    const photosKept = new Map<string, { current: unknown }>();
    const day = (
      <MyDayScreen jobs={hooks} photos={{ jobs: photosHooks, ...camera }} photosKept={photosKept} />
    );
    await act(async () => root.render(day));
    await settle();
    await press("88 Placeholder Parade");
    await press("Photos");
    signal.unsent = 1;
    await press("Take a photo");
    // Another tab: the day is gone from the screen, then back.
    await act(async () => root.render(<Text>Van stock</Text>));
    await act(async () => root.render(day));
    await settle();
    await press("88 Placeholder Parade");
    expect(el.textContent).toContain("0 · 1 not sent");
    await press("Photos");
    await press("Try again");
    expect(photos()).toHaveLength(1);
    await press("Visit");
    expect(el.textContent).toContain("Photos1");
  });

  it("two presses of Try again send each waiting photo once", async () => {
    await open({ jobs: photosHooks, ...camera });
    signal.unsent = 2;
    await press("Choose from your photos");
    expect(el.textContent).toContain("2 photos not sent yet");
    const again = [...el.querySelectorAll<HTMLElement>("rn-pressable")].filter((node) =>
      (node.textContent ?? "").includes("Try again"),
    );
    await act(async () => {
      again.at(-1)?.click();
      again.at(-1)?.click();
    });
    await settle();
    expect(photos()).toHaveLength(2);
    expect(sent).toEqual(["photo-1.jpg", "photo-2.jpg"]);
  });

  it("says when the host turns a photo down, and does not keep asking", async () => {
    await open({
      // A tool's refusal reaches the phone as the host hands it on: inside its own error.
      jobs: {
        ...photosHooks,
        useAddPhoto: () => ({
          mutateAsync: (input: unknown) =>
            runTool("addPhoto", input).catch((error) => {
              throw Object.assign(new Error(error.message), {
                code: "extension_error",
                details: { code: error.code },
              });
            }),
        }),
      } as unknown as PhotosOnAVisit["jobs"],
      ...camera,
      // Someone else's upload: the host refuses to put it on the visit.
      upload: async () => host.upload({ by: "usr_other" }),
    });
    await press("Take a photo");
    expect(photos()).toEqual([]);
    expect(el.textContent).toContain("A photo could not be added to this visit.");
    expect(el.textContent).not.toContain("not sent yet");
    // The visit's row says one was not added, until the next press.
    await press("Visit");
    expect(el.textContent).toContain("0 · 1 not added");
  });

  it("lists a workmate's photo by time and name, and adds none without a camera", async () => {
    const dale = { ...SAM, userId: "usr_dale", name: "Dale" };
    host.records
      .get(PLACE)
      ?.set("pl_9", { id: "pl_9", visit: "vis_1", staff: dale.userId, state: "booked" });
    await host.runTool(
      "addPhoto",
      { visitId: "vis_1", fileId: host.upload({ by: dale.userId }) },
      { caller: dale },
    );
    await open({ jobs: photosHooks });
    expect(el.textContent).toContain("Dale");
    expect(pressable("Take a photo")).toBe(false);
    expect(pressable("Choose from your photos")).toBe(false);
    await act(async () => root.render(<MyDayScreen jobs={hooks} />));
    await settle();
    expect(pressable("Photos")).toBe(false);
  });
});

describe("the crew's day on the phone", () => {
  it("lists the day's visits and takes one from Start driving to Finish visit", async () => {
    await draw();
    expect(el.textContent).toContain("2 visits today");
    await press("88 Placeholder Parade");
    expect(el.textContent).toContain("Visit 1 of 2");
    expect(el.textContent).toContain("Getting in");
    // Before driving the address is plain words: there is no way into maps.
    expect(pressable("Open directions in maps")).toBe(false);
    await press("Start driving");
    expect(stateOf("vis_1")).toBe("on_the_way");
    // Start driving stays in the app: nothing opens until the map button is pressed.
    expect(opened).toEqual([]);
    expect(el.textContent).toContain("On the way");
    await press("Open directions in maps");
    // The street address only: the unit stays in the app.
    expect(opened).toEqual([
      `geo:0,0?q=${encodeURIComponent("88 Placeholder Parade, Tarrow Bend")}`,
    ]);
    await press("Start visit");
    expect(stateOf("vis_1")).toBe("on_site");
    await press("Finish visit");
    // What an earlier visit wrote is there to add to.
    expect(el.textContent).toContain("Found the fault at the switchboard.");
    await act(async () =>
      inputs.get("What was done (optional)")?.(
        "Found the fault at the switchboard. Replaced two fittings.",
      ),
    );
    await press("Finish visit");
    expect(stateOf("vis_1")).toBe("done");
    expect(host.records.get(JOB)?.get("job_1")?.workDone).toBe(
      "Found the fault at the switchboard. Replaced two fittings.",
    );
    // Back on the day, where the visit says it is done.
    expect(el.textContent).toContain("2 visits today");
    expect(el.textContent).toContain("Visit done");
    await press("88 Placeholder Parade");
    expect(el.textContent).toContain("What was done");
  });

  it("closing the Finish visit sheet keeps what was typed", async () => {
    await draw();
    await press("88 Placeholder Parade");
    await press("Start driving");
    await press("Start visit");
    await press("Finish visit");
    await act(async () => inputs.get("What was done (optional)")?.("Replaced two fittings."));
    await press("Cancel");
    expect(stateOf("vis_1")).toBe("on_site");
    await press("Finish visit");
    await press("Finish visit");
    expect(stateOf("vis_1")).toBe("done");
    expect(host.records.get(JOB)?.get("job_1")?.workDone).toBe("Replaced two fittings.");
  });

  it("finishing with nothing typed leaves what was written on the job", async () => {
    await draw();
    await press("88 Placeholder Parade");
    await press("Start driving");
    await press("Start visit");
    await press("Finish visit");
    await press("Finish visit");
    expect(stateOf("vis_1")).toBe("done");
    expect(host.records.get(JOB)?.get("job_1")?.workDone).toBe(
      "Found the fault at the switchboard.",
    );
  });

  it("a site with no street address has no map button, and still starts", async () => {
    await draw();
    await press("Lot 14, Wattle Rise estate");
    expect(el.textContent).toContain(
      "No street address for this site yet, so there are no directions.",
    );
    await press("Start driving");
    expect(stateOf("vis_2")).toBe("on_the_way");
    expect(pressable("Open directions in maps")).toBe(false);
  });

  it("an iPhone asks which maps app once and keeps the answer", async () => {
    Platform.OS = "ios";
    let kept: MapsApp | null = null;
    const maps = {
      get: async () => kept,
      set: async (app: MapsApp) => {
        kept = app;
      },
    };
    await draw(maps);
    await press("88 Placeholder Parade");
    await press("Start driving");
    expect(opened).toEqual([]);
    await press("Open directions in maps");
    expect(el.textContent).toContain("Open directions in");
    expect(el.textContent).toContain("You can change this in Account.");
    expect(opened).toEqual([]);
    await press("Google Maps");
    expect(kept).toBe("google");
    expect(opened).toHaveLength(1);
    expect(opened[0]).toContain("google.com/maps/dir");
    await press("Open directions in maps");
    expect(opened).toHaveLength(2);
    expect(opened[1]).toBe(opened[0]);
  });

  it("an iPhone with Apple Maps chosen opens Apple Maps", async () => {
    Platform.OS = "ios";
    await draw({ get: async () => "apple", set: async () => {} });
    await press("88 Placeholder Parade");
    await press("Start driving");
    await press("Open directions in maps");
    expect(opened).toEqual([
      `https://maps.apple.com/?daddr=${encodeURIComponent("88 Placeholder Parade, Tarrow Bend")}`,
    ]);
  });

  it("the crew app on the shell: My day, Van stock, and Account where an iPhone's maps app is changed", async () => {
    Platform.OS = "ios";
    const kept = new Map<string, string>();
    const storage = {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
    };
    const session = {
      signedIn: async () => true,
      requestCode: async () => true,
      signIn: async () => true,
      signOut: async () => {},
    };
    await act(async () =>
      root.render(
        <AppShell
          session={session}
          email="sam@example.com"
          onSignedOut={() => {}}
          tabs={crewTabs({
            jobs: hooks,
            vanStock: <Text>Van 1</Text>,
            storage,
            business: "Kestrel Electrical",
          })}
        />,
      ),
    );
    await settle();
    expect(el.textContent).toContain("2 visits today");
    await press("Van stock");
    expect(el.textContent).toContain("Van 1");
    await press("Account");
    expect(el.textContent).toContain("Kestrel Electrical");
    // The email the app kept from the last sign-in: this phone was already signed in.
    expect(el.textContent).toContain("sam@example.com");
    expect(el.textContent).toContain("Not chosen yet");
    await press("Directions open in");
    await press("Apple Maps");
    expect(kept.get("jobs.crew.maps")).toBe("apple");
    expect(el.textContent).not.toContain("Not chosen yet");
    // The choice made in Account is the one the map button uses.
    await press("My day");
    await press("88 Placeholder Parade");
    await press("Start driving");
    await press("Open directions in maps");
    expect(opened).toHaveLength(1);
    expect(opened[0]).toContain("maps.apple.com");
    // Back in Account the choice is still the one made.
    await press("Account");
    expect(el.textContent).toContain("Apple Maps");
    expect(el.textContent).not.toContain("Not chosen yet");
  });

  it("without Stock there is no Van stock tab, and Android has no directions row", async () => {
    Platform.OS = "android";
    const session = {
      signedIn: async () => true,
      requestCode: async () => true,
      signIn: async () => true,
      signOut: async () => {},
    };
    const storage = { getItem: () => null, setItem: () => {} };
    await act(async () =>
      root.render(
        <AppShell
          session={session}
          onSignedOut={() => {}}
          tabs={crewTabs({ jobs: hooks, storage, business: "Kestrel Electrical" })}
        />,
      ),
    );
    await settle();
    expect(el.textContent).toContain("My day");
    expect(el.textContent).not.toContain("Van stock");
    await press("Account");
    expect(el.textContent).toContain("Kestrel Electrical");
    expect(el.textContent).not.toContain("Directions open in");
  });

  it("a choice the phone could not keep is not shown as made", async () => {
    Platform.OS = "ios";
    const session = {
      signedIn: async () => true,
      requestCode: async () => true,
      signIn: async () => true,
      signOut: async () => {},
    };
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("Storage is full");
      },
    };
    await act(async () =>
      root.render(
        <AppShell
          session={session}
          onSignedOut={() => {}}
          tabs={crewTabs({ jobs: hooks, storage })}
        />,
      ),
    );
    await settle();
    await press("Account");
    await press("Directions open in");
    await press("Google Maps");
    expect(el.textContent).toContain("Not chosen yet");
    expect(el.textContent).toContain("We could not keep that on this phone. Try again.");
  });
});
