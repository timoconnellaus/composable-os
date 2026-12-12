// The fake Cloudflare API and the fake GitHub, served over real HTTP, and the CLI run against them.
// Shared by the installer's tests (cli.test.ts) and the client repo's (client-repo.test.ts).
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import type { HostDefinition } from "@composable-os/product";
import {
  FIXTURE_PRODUCT_DEFINITION as DEMO,
  FakeCloudflare,
  FakeGitHub,
  type MemoryDeployment,
  memoryDeployment,
  TEST_CONNECTION_STRING,
} from "@composable-os/release/testing";
import { Redactor } from "../src/io.ts";
import { type Env, runCli } from "../src/main.ts";
import { registryOpener } from "./registry.ts";

/** A fleet's connection string in the tests: parsed into Hyperdrive's origin, never connected to. */
export const FLEET_CONNECTION_STRING =
  "postgres://fleet:Fleet-Pa55word-not-real@fleet-db.example.test:5432/fleet?sslmode=require";

export const TOKEN = "cf-token-0123456789-secret";
export const ACCOUNT = "acc00000000000000000000000000cli";

export interface World {
  cf: FakeCloudflare;
  github: FakeGitHub;
  server: Server;
  env: Env;
  /** Every request to the fake GitHub: its path and the Authorization header it carried. */
  githubCalls: { path: string; authorization: string | null }[];
  /** Answers a GitHub request in place of the fake (a rate limit), when it returns a response. */
  githubHook?: ((path: string) => Response | undefined) | undefined;
  /** The products `--host` may name (default: the fixture's demo alone). */
  products?: { all: Record<string, HostDefinition>; default: string };
  /**
   * The deployment databases `cos` opens, in memory, one per connection string: COS_DATABASE_URL
   * is TEST_CONNECTION_STRING by default, COS_FLEET_DATABASE_URL FLEET_CONNECTION_STRING.
   */
  databases: Map<string, MemoryDeployment>;
  /** Opens the registry of a fleet's connection string (one per string, on the test Postgres). */
  openRegistry: ReturnType<typeof registryOpener>;
  /** The database a connection string names (made on first use; COS_DATABASE_URL's by default). */
  database(url?: string): MemoryDeployment;
}

export async function startWorld(): Promise<World> {
  const cf = new FakeCloudflare({
    token: TOKEN,
    accountId: ACCOUNT,
    subdomain: "acme",
    zones: [
      { id: "zone00000000000000000000000shop", name: "shop.example" },
      // A host of many clients' own zone (stage 66 step 8).
      { id: "zone0000000000000000000000fleet", name: "fleet.example" },
    ],
  });
  let github!: FakeGitHub;
  let world!: World;
  const server = createServer(async (req, res) => {
    const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const body = chunks.length ? Buffer.concat(chunks) : undefined;
    const url = `${origin}${req.url}`;
    let response: Response;
    if (req.url?.startsWith("/client/v4/")) {
      response = await cf.fetch(
        new Request(url, {
          method: req.method,
          headers: req.headers as Record<string, string>,
          ...(body && req.method !== "GET" ? { body } : {}),
        }),
      );
    } else if (req.url === "/api/health") {
      const version = cf.liveBinding("demo-app", "COS_RELEASE_VERSION")?.text;
      response = Response.json({ status: "ok", version, migrations: { upToDate: true } });
    } else {
      const authorization = req.headers.authorization ?? null;
      world.githubCalls.push({ path: req.url ?? "", authorization });
      response =
        world.githubHook?.(req.url ?? "") ??
        (await github.fetch(url, {
          headers: {
            ...(authorization ? { authorization } : {}),
            ...(req.headers.accept ? { accept: req.headers.accept } : {}),
          },
        }));
    }
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  github = new FakeGitHub("example/demo", origin);
  const databases = new Map<string, MemoryDeployment>();
  const opened = (url: string) => {
    let db = databases.get(url);
    if (!db) {
      db = memoryDeployment();
      databases.set(url, db);
    }
    return db;
  };
  world = {
    githubCalls: [],
    cf,
    github,
    server,
    env: {
      COS_CLOUDFLARE_API: `${origin}/client/v4`,
      COS_GITHUB_API: origin,
      COS_HEALTH_ORIGIN: origin,
      CLOUDFLARE_API_TOKEN: TOKEN,
      COS_DATABASE_URL: TEST_CONNECTION_STRING,
      COS_FLEET_DATABASE_URL: FLEET_CONNECTION_STRING,
    },
    openRegistry: registryOpener(),
    databases,
    database: (url = TEST_CONNECTION_STRING) => opened(url),
  };
  return world;
}

export async function runIn(world: World, ...argv: string[]) {
  const lines: string[] = [];
  const redactor = new Redactor();
  const code = await runCli(argv, {
    io: {
      interactive: false,
      out: (l) => lines.push(redactor.clean(l)),
      err: (l) => lines.push(redactor.clean(l)),
      ask: async () => {
        throw new Error("no prompts in tests");
      },
    },
    redactor,
    products: world.products ?? { all: { [DEMO.id]: DEMO }, default: DEMO.id },
    env: world.env,
    ghVerifier: null,
    smokeDelayMs: 0,
    openRegistry: world.openRegistry,
    openPostgres: (url) => world.database(url),
  });
  return { code, output: lines.join("\n") };
}
