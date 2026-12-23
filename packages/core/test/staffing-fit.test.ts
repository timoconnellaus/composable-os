import { beforeAll, describe, expect, it } from "vitest";
import { type ActingUser, invoke } from "../src/index.ts";
import { rawSql } from "./database.ts";
import { extId, manifest, reconcile } from "./extension-helpers.ts";
import { context, createUser } from "./helpers.ts";

const ext = extId("stft");
const SHIFT = `${ext}.shift`;

const fixture = manifest(ext, {
  objects: {
    service: {
      label: "Service",
      plural: "Services",
      titleField: "name",
      fields: { name: { type: "text", label: "Name", required: true } },
    },
    shift: {
      label: "Shift",
      plural: "Shifts",
      titleField: "name",
      fields: {
        name: { type: "text", label: "Name" },
        service: { type: "relation", label: "Service", to: `${ext}.service` },
        staff: { type: "user", label: "Staff" },
        startsAt: { type: "datetime", label: "Starts at" },
        endsAt: { type: "datetime", label: "Ends at" },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "scheduled", label: "Scheduled" },
            { value: "cancelled", label: "Cancelled" },
          ],
        },
      },
      states: {
        field: "state",
        initial: "scheduled",
        moves: [{ from: "scheduled", to: "cancelled", by: ["staff"] }],
      },
      staffed: {
        who: { field: "staff" },
        starts: "startsAt",
        ends: "endsAt",
        kind: "service",
        live: ["scheduled"],
      },
    },
  },
});

// A Sunday. Monday 1 June 2026 is the day asked about.
const NOW = "2026-05-31T00:00:00.000Z";
const OPS = ["staffing.fit", "staffing.hours.set", "staffing.away"];
let admin: ActingUser;
let extUser: ActingUser;
let sam: ActingUser;
let dale: ActingUser;
let other: ActingUser;

/** A shipped pack's tool run called for `user`: a person at the screen unless `actor` says not. */
const tool = (user: ActingUser, actor = "human") =>
  context(extUser, {
    actor: "extension",
    clock: () => new Date(NOW),
    extension: {
      id: ext,
      permissions: { operations: OPS, objects: {} } as never,
      tool: {
        name: "fit",
        humanOnly: actor === "human",
        permission: "records:write",
        calledBy: { account: user.id, actor },
      },
    },
  });

interface Fit {
  people: { account: string; name: string }[];
  shifts: { account: string; object: string; id: string; starts: string; ends: string }[];
  truncated: boolean;
  candidates: {
    starts: string;
    ends: string;
    working: boolean;
    notWorking?: { account: string; reason: string }[];
  }[];
}
const askFit = (user: ActingUser, input: Record<string, unknown>, actor?: string) =>
  invoke("staffing.fit", input as never, tool(user, actor)) as Promise<Fit>;

const at = (day: number, time: string) => `2026-06-0${day}T${time}:00.000Z`;
async function shift(user: ActingUser, starts: string, ends: string) {
  const made = await invoke(
    "record.create",
    {
      object: SHIFT,
      values: { name: "Visit", service, staff: user.id, startsAt: starts, endsAt: ends },
    },
    context(admin, { clock: () => new Date(NOW) }),
  );
  return made.id as string;
}

let service: string;
let samNine: string;
let daleNoon: string;

beforeAll(async () => {
  admin = await createUser("admin");
  extUser = await createUser("member");
  sam = await createUser("member");
  dale = await createUser("member");
  other = await createUser("member");
  await rawSql.run("UPDATE core_user SET kind = 'extension' WHERE id = ?", extUser.id);
  await reconcile(fixture, NOW);
  await rawSql.run(
    "INSERT INTO core_extensions (id, source, status, version, commit_oid, manifest, user_id, installed_at, updated_at) VALUES (?, 'shipped', 'active', '1.0.0', 'c1', '{}', ?, ?, ?)",
    ext,
    admin.id,
    NOW,
    NOW,
  );
  // Sam works 07:00 to 17:00 on weekdays. Dale has no usual hours, and is away on Tuesday.
  await invoke(
    "staffing.hours.set",
    {
      kind: "weekly",
      weekdays: ["mon", "tue", "wed", "thu", "fri"],
      startTime: "07:00",
      endTime: "17:00",
      zone: "UTC",
    } as never,
    tool(sam),
  );
  await invoke(
    "staffing.away",
    {
      kind: "leave",
      startsAt: "2026-06-02T00:00",
      endsAt: "2026-06-03T00:00",
      zone: "UTC",
    } as never,
    tool(dale),
  );
  service = (
    await invoke(
      "record.create",
      { object: `${ext}.service`, values: { name: "Visits" } },
      context(admin, { clock: () => new Date(NOW) }),
    )
  ).id as string;
  samNine = await shift(sam, at(1, "09:00"), at(1, "10:00"));
  daleNoon = await shift(dale, at(1, "12:30"), at(1, "14:00"));
  await shift(other, at(1, "08:00"), at(1, "09:00"));
}, 60_000);

describe("staffing.fit", () => {
  it("answers the group's shifts in the window, in order, and leaves out the ones being moved", async () => {
    const day = { accounts: [sam.id, dale.id], from: at(1, "00:00"), to: at(2, "00:00") };
    const all = await askFit(admin, day);
    expect(all.truncated).toBe(false);
    expect(all.shifts).toEqual([
      { account: sam.id, object: SHIFT, id: samNine, starts: at(1, "09:00"), ends: at(1, "10:00") },
      {
        account: dale.id,
        object: SHIFT,
        id: daleNoon,
        starts: at(1, "12:30"),
        ends: at(1, "14:00"),
      },
    ]);
    const without = await askFit(admin, { ...day, exclude: [{ object: SHIFT, id: samNine }] });
    expect(without.shifts.map((s) => s.id)).toEqual([daleNoon]);
  });

  it("says whether everyone is working at each candidate, and why not to a person who rosters", async () => {
    const answer = await askFit(admin, {
      accounts: [sam.id, dale.id],
      from: at(1, "00:00"),
      to: at(3, "00:00"),
      candidates: [
        { starts: at(1, "10:30"), ends: at(1, "12:00") },
        { starts: at(1, "06:00"), ends: at(1, "07:30") },
        { starts: at(1, "16:00"), ends: at(1, "17:30") },
        { starts: at(2, "10:00"), ends: at(2, "11:00") },
      ],
    });
    expect(answer.candidates.map((c) => c.working)).toEqual([true, false, false, false]);
    expect(answer.candidates[0]?.notWorking).toEqual([]);
    expect(answer.candidates[1]?.notWorking).toEqual([
      { account: sam.id, reason: "outside_hours" },
    ]);
    expect(answer.candidates[2]?.notWorking).toEqual([
      { account: sam.id, reason: "outside_hours" },
    ]);
    expect(answer.candidates[3]?.notWorking).toEqual([{ account: dale.id, reason: "away" }]);
  });

  it("someone with no usual hours works at any time", async () => {
    const answer = await askFit(admin, {
      accounts: [dale.id],
      from: at(1, "00:00"),
      to: at(2, "00:00"),
      candidates: [{ starts: at(1, "03:00"), ends: at(1, "04:00") }],
    });
    expect(answer.candidates[0]?.working).toBe(true);
  });

  it("tells someone on the crew only that a time does not work, never who is away", async () => {
    const answer = await askFit(sam, {
      accounts: [sam.id, dale.id],
      from: at(2, "00:00"),
      to: at(3, "00:00"),
      candidates: [{ starts: at(2, "10:00"), ends: at(2, "11:00") }],
    });
    expect(answer.candidates).toEqual([
      { starts: at(2, "10:00"), ends: at(2, "11:00"), working: false },
    ]);
  });

  it("tells an assistant acting for someone who rosters no reasons either", async () => {
    const answer = await askFit(
      admin,
      {
        accounts: [dale.id],
        from: at(2, "00:00"),
        to: at(3, "00:00"),
        candidates: [{ starts: at(2, "10:00"), ends: at(2, "11:00") }],
      },
      "assistant",
    );
    expect(answer.candidates[0]).toEqual({
      starts: at(2, "10:00"),
      ends: at(2, "11:00"),
      working: false,
    });
  });

  it("refuses someone who does not roster asking about a group they are not in", async () => {
    await expect(
      askFit(sam, { accounts: [dale.id, other.id], from: at(1, "00:00"), to: at(2, "00:00") }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("someone who does not roster asks only about the days around now", async () => {
    const far = { accounts: [sam.id, dale.id], from: "2026-09-01T00:00:00.000Z" };
    await expect(askFit(sam, { ...far, to: "2026-09-02T00:00:00.000Z" })).rejects.toMatchObject({
      code: "forbidden",
      details: { rule: "fit_window" },
    });
    await expect(
      askFit(sam, {
        accounts: [sam.id],
        from: "2026-05-01T00:00:00.000Z",
        to: "2026-05-02T00:00:00.000Z",
      }),
    ).rejects.toMatchObject({ code: "forbidden", details: { rule: "fit_window" } });
    expect((await askFit(admin, { ...far, to: "2026-09-02T00:00:00.000Z" })).shifts).toEqual([]);
  });

  it("refuses a window over a week, and a candidate outside the window", async () => {
    await expect(
      askFit(admin, { accounts: [sam.id], from: at(1, "00:00"), to: "2026-06-09T00:00:00.000Z" }),
    ).rejects.toMatchObject({ code: "invalid_input" });
    await expect(
      askFit(admin, {
        accounts: [sam.id],
        from: at(1, "00:00"),
        to: at(2, "00:00"),
        candidates: [{ starts: at(2, "10:00"), ends: at(2, "11:00") }],
      }),
    ).rejects.toMatchObject({ code: "invalid_input" });
  });

  it("names the people it asked about", async () => {
    const answer = await askFit(admin, {
      accounts: [sam.id],
      from: at(1, "00:00"),
      to: at(2, "00:00"),
    });
    expect(answer.people.map((p) => p.account)).toEqual([sam.id]);
    expect(answer.people[0]?.name).toBeTruthy();
  });

  it("is not called from outside a shipped pack's tool", async () => {
    await expect(
      invoke(
        "staffing.fit",
        { accounts: [sam.id], from: at(1, "00:00"), to: at(2, "00:00") } as never,
        context(admin, { clock: () => new Date(NOW) }),
      ),
    ).rejects.toBeTruthy();
  });
});
