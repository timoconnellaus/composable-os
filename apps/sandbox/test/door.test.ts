// The door (stage 69 step 3): a token names one run, in this process, until it ends or passes its
// deadline; nothing else is answered (criterion 3's door checks, locally).
import { afterAll, describe, expect, it } from "vitest";
import { createDoor } from "../src/host/door.ts";

let clock = 1_000;
const door = createDoor({ bind: "127.0.0.1", port: 0, now: () => clock });
afterAll(() => door.close());

class Target {
  async call(module: string) {
    return `answered ${module}`;
  }
  async close() {
    return "closed";
  }
}

async function call(
  token: string | null,
  body: unknown = { target: 0, method: "call", args: ["ops"] },
) {
  const url = await door.ready();
  const response = await fetch(`${url}/call`, {
    method: "POST",
    headers: { ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json()) as unknown };
}

describe("the door", () => {
  it("answers a live run's token, and only `call`", async () => {
    const run = door.open({ targets: [new Target()], deadline: clock + 1_000 });
    expect(await call(run.token)).toEqual({
      status: 200,
      body: { ok: true, value: "answered ops" },
    });
    expect((await call(run.token, { target: 0, method: "close", args: [] })).body).toMatchObject({
      ok: false,
    });
    run.close();
  });

  it("refuses no token, an ended run's token and a run past its deadline", async () => {
    expect((await call(null)).status).toBe(401);
    const ended = door.open({ targets: [new Target()], deadline: clock + 1_000 });
    ended.close();
    expect((await call(ended.token)).status).toBe(401);
    const late = door.open({ targets: [new Target()], deadline: clock + 1_000 });
    clock += 2_000;
    expect((await call(late.token)).status).toBe(401);
    expect(door.openRuns).toBe(0);
  });

  it("gives a run's code once, and nothing to another run", async () => {
    const url = await door.ready();
    const run = door.open({
      targets: [],
      code: async () => ({ mainModule: "a.js", modules: { "a.js": "" } }),
      deadline: clock + 1_000,
    });
    const other = door.open({ targets: [], deadline: clock + 1_000 });
    const get = (token: string) =>
      fetch(`${url}/code`, { headers: { authorization: `Bearer ${token}` } });
    expect((await get(other.token)).status).toBe(404);
    expect(await (await get(run.token)).json()).toEqual({
      mainModule: "a.js",
      modules: { "a.js": "" },
    });
    expect((await get(run.token)).status).toBe(404);
    expect((await fetch(`${url}/other`)).status).toBe(404);
    run.close();
    other.close();
  });
});
