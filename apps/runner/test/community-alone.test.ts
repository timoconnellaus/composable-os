// Stage 184: Community in a business without Bookings, Programs or Memberships. A challenge has none
// of those packs' fields there, so what the editor sends must be saved all the same.
import {
  type ActingUser,
  type InvocationContext,
  refreshSchemaRegistry,
} from "@composable-os/core";
import { beforeAll, expect, it } from "vitest";
import {
  blankChallenge,
  challengeFormOf,
  challengeInput,
} from "../../../packs/community/client/challenge-form.ts";
import { setPreset } from "./automation-fixture.ts";
import { createAdmin, db, run } from "./helpers.ts";
import { hostWith } from "./pack-files.ts";

const extensionHost = hostWith("community");
let admin: ActingUser;
const tool = (name: string, input: object) =>
  // biome-ignore lint/suspicious/noExplicitAny: each tool answers with its own shape.
  run<any>(
    `x.community.${name}`,
    input as Record<string, unknown>,
    {
      actor: "human",
      user: admin,
      origin: { surface: "ui" },
      db,
      extensionHost,
    } as InvocationContext,
  );

beforeAll(async () => {
  admin = await createAdmin();
  await setPreset("balanced");
  await refreshSchemaRegistry(db.query);
  await run("extension.install", { id: "community", shipped: true }, {
    actor: "human",
    user: admin,
    origin: { surface: "ui" },
    db,
    extensionHost,
  } as InvocationContext);
  await refreshSchemaRegistry(db.query);
}, 120_000);

it("saves what the editor sends, and what it sends when the challenge is changed", async () => {
  const { ways, today } = await tool("challengeList", {});
  expect(ways).toEqual(["visits", "log"]);
  const form = { ...blankChallenge(ways, today), name: "Twenty visits" };
  const made = await tool("saveChallenge", challengeInput(form, true));
  expect(made).toMatchObject({ onHome: true });
  const open = challengeFormOf(await tool("challengePeople", { challengeId: made.id }));
  expect(open).toMatchObject({ counts: "visits", classTypes: [], test: "", program: "" });
  await tool("saveChallenge", challengeInput({ ...open, name: "Thirty visits" }, true));
  expect((await tool("challengeList", {})).challenges).toMatchObject([{ name: "Thirty visits" }]);
}, 60_000);
