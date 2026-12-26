// Doors that open by themselves (stage 190, ADRs 2500 and 2501) through the real doors gatekeeper
// module, on its made-up lock company, with the host's own minute:
//   - a card given is told to the doors within the minute, and stopped is gone from them in the next;
//   - its number is sealed with the connection: in no table, answer or log;
//   - only the host's own queue may use the connection: no person, assistant, connected app or
//     automation opens a door through it.
import {
  type ActingUser,
  type InvocationContext,
  installShippedExtensions,
  invokeByName,
  personCodeKeys,
} from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { fakeDoors } from "../../../packages/gatekeeper-doors/src/fake.ts";
import { REFUSED } from "../../../packages/gatekeeper-doors/src/queue-class.ts";
import { integrationRuntime } from "../src/integrations/runtime.ts";
import { minuteTick } from "../src/runner.ts";
import { rawSql } from "./database.ts";
import { createAdmin, db, host, newCustomer, unique } from "./helpers.ts";

// biome-ignore lint/suspicious/noExplicitAny: each test reads the part of an answer it checks.
type Any = any;
const integrations = integrationRuntime(env);
const doors = fakeDoors();
/** Nobody's real number. */
const NUMBER = "0099 4412 7731";

let admin: ActingUser;
let connection: string;
const context = (): InvocationContext => ({
  actor: "human",
  user: admin,
  origin: { surface: "ui" },
  db,
  integrations,
  extensionHost: host,
  personCodes: personCodeKeys("the-doors-test-secret"),
});
const staff = (name: string, input: unknown = {}): Promise<Any> =>
  invokeByName(name, input, context());
let person: string;
let front: string;
// Early in an hour: a list starts at one, so the first minute of the next tells it again.
let tick = Math.ceil(Date.now() / 3_600_000) * 3_600_000 + 5 * 60_000;
async function minute(): Promise<Any> {
  tick += 60_000;
  return (await minuteTick(env, new Date(tick))).doors;
}

beforeAll(async () => {
  doors.reset();
  doors.clock = () => new Date(tick);
  admin = await createAdmin();
  await installShippedExtensions({ db, host });
  await staff("integration.setVendor", { vendor: "doors", enabled: true });
  const made = await staff("connection.create", { vendor: "doors", scope: "org" });
  connection = made.connection.id;
  await staff("connection.bindResource", { id: connection, url: "doors://site" });
  await staff("door.linked.find");
  const { doors: found } = await staff("door.linked.list");
  front = found.find((d: Any) => d.name === "Front door").id;
  person = (await newCustomer(context(), "door")).principal.personId;
  // A door for the people staff add: what a plan opens is the core suite's.
  await staff("door.linked.update", {
    id: front,
    live: true,
    exitChecked: true,
    who: "people",
    named: [{ object: "person", id: person }],
  });
  await staff("door.settings.update", { way: "door", byCard: true, aloneAge: null });
}, 120_000);

describe("the made-up doors through the gatekeeper", () => {
  it("a card opens the door from the next minute, and not once it is stopped", async () => {
    const log = vi.spyOn(console, "error");
    const card = await staff("door.key.give", { personId: person, number: NUMBER, charge: false });
    expect(await minute()).toMatchObject({ reached: true, told: 1, left: 0 });
    const number = doors.has("front", person)?.keys[0]?.value as string;
    expect(doors.use("front", number)).toBe(true);
    expect(await minute()).toMatchObject({ heard: 1, told: 0 });
    expect(
      await rawSql.all("SELECT how FROM core_visit WHERE person_id = ?", person),
    ).toMatchObject([{ how: "door" }]);

    await staff("door.key.stop", { id: card.id, why: "lost" });
    await minute();
    expect(doors.use("front", number)).toBe(false);
    expect(doors.has("front", person)).toBeNull();
    expect(JSON.stringify(log.mock.calls)).not.toContain(number);
    log.mockRestore();
  });

  it("nobody but the host uses the connection", async () => {
    const bound = await rawSql.first<{ resources: string }>(
      "SELECT resources FROM core_integration_connection WHERE id = ?",
      connection,
    );
    const resources = (
      typeof bound?.resources === "string" ? JSON.parse(bound.resources) : bound?.resources
    ) as { key: string }[];
    const before = doors.light("front");
    for (const actor of ["human", "assistant", "mcp", "automation"] as const) {
      for (const [method, args] of [
        ["open", [{ door: "front", ref: unique("ref") }]],
        ["put", [[]]],
        ["doors", []],
      ] as const) {
        await expect(
          integrations.call({
            connectionId: connection,
            resource: resources[0]?.key as string,
            method,
            args: [...args],
            caller: {
              actor,
              userId: admin.id,
              userName: admin.name,
              role: "admin",
              origin: { surface: "ui" },
            },
          }),
        ).rejects.toThrow(REFUSED);
      }
    }
    expect(doors.light("front")).toBe(before);
  });
});
