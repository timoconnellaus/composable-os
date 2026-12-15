// A sandboxed tool's write announces itself (stage 74 step 2, criterion 3): the front desk books a
// walk-in through Bookings' `bookFor`, which runs in the local sandbox and makes the booking through
// the host's own calls; that commit sends its `cos_live` notice from its own batch, naming the
// client's scope and the class the booking is for, heard on another connection within two seconds
// (the web process's sockets then tell whoever holds that class's topic).
import {
  type ActingUser,
  type ExtensionHost,
  type InvocationContext,
  LIVE_CHANNEL,
  readLiveNotice,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { jobScopeOf } from "@composable-os/db/job-scopes";
import { createNotices, type Notices } from "@composable-os/db/notices";
import { env } from "@composable-os/db/testing/env";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createAdmin, db, host, run, unique } from "./helpers.ts";
import { packFiles } from "./pack-files.ts";

const files = packFiles("bookings");

const shippedHost: ExtensionHost = {
  ...host,
  shipped: async () => [...(await host.shipped()), { id: "bookings", version: "0.1.0" }],
  commitShipped: (id) =>
    id === "bookings"
      ? host.commit({
          id,
          files,
          message: "Shipped bookings 0.1.0",
          author: { name: "Composable OS", email: "release@composableos.dev" },
        })
      : host.commitShipped(id),
};

let admin: ActingUser;
let notices: Notices;
const heard: string[] = [];

const staff = (): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  extensionHost: shippedHost,
});

beforeAll(async () => {
  admin = await createAdmin();
  await refreshSchemaRegistry(db.query);
  await run("extension.install", { id: "bookings", shipped: true }, staff());
  await refreshSchemaRegistry(db.query);
  // The test env is on Postgres (both pools give it HYPERDRIVE).
  const url = env.HYPERDRIVE?.connectionString;
  if (!url) throw new Error("live-notices: the test env has no HYPERDRIVE");
  notices = createNotices({ connectionString: url });
  await notices.listen(LIVE_CHANNEL, (payload) => {
    heard.push(payload);
  });
});

afterAll(async () => {
  await notices.close();
});

describe("a sandboxed tool's write (stage 74)", () => {
  it("sends its class's topic from its own commit, heard within two seconds", async () => {
    const classType = (
      await run<{ id: string }>(
        "record.create",
        { object: "bookings.classtype", values: { name: unique("Strength") } },
        staff(),
      )
    ).id;
    const start = Date.now() + 3 * 60 * 60_000;
    const classId = (
      await run<{ id: string }>(
        "record.create",
        {
          object: "bookings.class",
          values: {
            classType,
            startsAt: new Date(start).toISOString(),
            endsAt: new Date(start + 60 * 60_000).toISOString(),
            timezone: "Australia/Sydney",
            places: 10,
          },
        },
        staff(),
      )
    ).id;
    const topic = `bookings.booking.class=${classId}`;
    const from = heard.length;
    const booked = await run<{ result: string }>(
      "x.bookings.bookFor",
      {
        classId,
        newPerson: { givenName: unique("Walk"), familyName: "In" },
        confirmNew: true,
        paidAtDesk: true,
      },
      staff(),
    );
    expect(booked.result).toBe("booked");
    // Committed before the tool answered: heard within two seconds of the answer at the latest.
    const answered = Date.now();
    while (Date.now() - answered < 2_000) {
      if (heard.slice(from).some((payload) => readLiveNotice(payload)?.topic === topic)) break;
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const mine = heard
      .slice(from)
      .map((payload) => readLiveNotice(payload))
      .filter((notice) => notice?.topic === topic);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine[0]?.scope).toBe(jobScopeOf(env));
  });
});
