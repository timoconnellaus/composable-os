// A milestone's shout-out (stage 189, ADR 2493): one post for each person the host names, once, and
// nothing about anybody it does not name.
import { createTestHost } from "@composable-os/sdk/testing";
import { expect, it } from "vitest";
import extension from "../index.ts";
import { POST } from "../names.ts";

type Named = { id: string; name: string; unit: "visits" | "years"; reached: number };

function gym(waiting: Named[]) {
  const host = createTestHost(extension, {
    records: { [POST]: [] },
    operations: {
      // The host gives each one once.
      "reward.shoutOut": () => ({ next: waiting.shift() ?? null }),
      "settings.get": () => ({ orgName: "Kestrel Lane Gym" }),
    },
  });
  return {
    host,
    posts: () => [...(host.records.get(POST)?.values() ?? [])] as Record<string, unknown>[],
  };
}
const visits = (n: number, name = "Aroha N", reached = 100): Named => ({
  id: `mst_${n}`,
  name,
  unit: "visits",
  reached,
});

it("posts one for each person the host names, under the business's name", async () => {
  const { host, posts } = gym([
    visits(1),
    visits(2, "Dean H", 1),
    { id: "mst_3", name: "Priya N", unit: "years", reached: 5 },
  ]);
  await host.runAutomation("shoutOut", {} as never);
  expect(posts().map((post) => post.words)).toEqual([
    "100 visits. Well done, Aroha N!",
    "1 visit. Well done, Dean H!",
    "5 years with us. Thank you, Priya N!",
  ]);
  expect(posts()[0]).toMatchObject({
    kind: "business",
    state: "shown",
    shownName: "Kestrel Lane Gym",
  });
  await host.runAutomation("shoutOut", {} as never);
  expect(posts()).toHaveLength(3);
});

it("posts nothing when the host names nobody, and leaves a crowd for the next hour", async () => {
  const none = gym([]);
  await none.host.runAutomation("shoutOut", {} as never);
  expect(none.posts()).toEqual([]);
  const many = gym(Array.from({ length: 14 }, (_, i) => visits(i)));
  await many.host.runAutomation("shoutOut", {} as never);
  expect(many.posts()).toHaveLength(10);
  await many.host.runAutomation("shoutOut", {} as never);
  expect(many.posts()).toHaveLength(14);
});
