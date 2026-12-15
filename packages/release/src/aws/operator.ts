// The operator process on a fleet's box, reached through SSM (stage 70 step 5): what `cos client …`
// calls in place of the operator's Worker and of a connection to the fleet's database, which `cos`
// cannot reach (Postgres listens only on the fleet's container network). Every registry statement
// and every operator action is one SSM command to the operator serving on the box (box.ts
// `operatorCallScript`), so only the operator process writes the registry.
//
// `boxRegistry` gives the registry's writers and readers (`@composable-os/db/registry-*`) the
// statements they call, unchanged; `boxOperatorActions` gives the client commands the `Operator`
// they call. A client's files and exports are not carried this way (an SSM command's text is
// small): `cos client export` and `import` are refused on AWS until they have a way of their own.
import {
  fromWire,
  RELEASE_MIGRATIONS,
  type RegistryAnswer,
  toWire,
} from "@composable-os/db/operator-wire";
import type {
  RegistryStatement,
  RegistryStatements,
  StatementResult,
} from "@composable-os/db/postgres-operator";
import type { Deployment } from "../deployment-contract.ts";
import { operatorCallScript, PACKED_RESULT_LINE } from "./box.ts";
import type { SsmClient } from "./ssm.ts";

/** An operator call that failed on the box: what it said. */
export class BoxOperatorError extends Error {
  readonly usage: boolean;
  constructor(message: string, usage = false) {
    super(message);
    this.name = "BoxOperatorError";
    this.usage = usage;
  }
}

/** One answer of the operator serving on the box. */
interface Answer {
  ok: boolean;
  result?: unknown;
  error?: string;
  usage?: boolean;
}

/** A packed answer's text (`COS-RESULT-Z `: zlib, then base64). */
export async function inflatePacked(packed: string): Promise<string> {
  const bytes = Uint8Array.from(atob(packed), (c) => c.charCodeAt(0));
  const stream = new Blob([bytes as Uint8Array<ArrayBuffer>])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"));
  return new Response(stream).text();
}

/** The operator of one fleet's running release, called through SSM. */
export class BoxOperatorClient {
  readonly ssm: SsmClient;
  readonly deployment: Deployment;
  readonly name: string;
  readonly image: string;
  /** Each call's command, for a test or a log. */
  readonly calls: string[] = [];
  /** Between reads of a call's state (an SSM command takes a second or two). */
  readonly pollMs: number;
  constructor(input: {
    ssm: SsmClient;
    deployment: Deployment;
    name: string;
    image: string;
    pollMs?: number;
  }) {
    this.pollMs = input.pollMs ?? 400;
    this.ssm = input.ssm;
    this.deployment = input.deployment;
    this.name = input.name;
    this.image = input.image;
  }

  /** One operator command on the box; refuses a failure with what the box said. */
  async call<T>(command: string, args: string[] = [], input = ""): Promise<T> {
    this.calls.push(command);
    const run = await this.ssm.run(
      this.deployment.box.instanceId,
      operatorCallScript(this.name, this.image, { command, args, input }),
      { comment: `cos client: operator ${command}`, timeoutSeconds: 1800, pollMs: this.pollMs },
    );
    const line = run.stdout
      .split("\n")
      .reverse()
      .find((l) => l.startsWith(PACKED_RESULT_LINE));
    if (!run.ok || !line) {
      const said = [run.stdout, run.stderr]
        .join("\n")
        .split("\n")
        .filter((l) => l.trim() && !l.startsWith(PACKED_RESULT_LINE))
        .slice(-10);
      throw new BoxOperatorError(
        `the operator on the box (${command}) ended ${run.status}${said.length ? `: ${said.join(" | ")}` : ""}`,
      );
    }
    let answer: Answer;
    try {
      answer = JSON.parse(await inflatePacked(line.slice(PACKED_RESULT_LINE.length))) as Answer;
    } catch {
      throw new BoxOperatorError(`the operator's answer to ${command} could not be read`);
    }
    if (answer.error !== undefined && !("result" in answer)) {
      throw new BoxOperatorError(answer.error, answer.usage === true);
    }
    if (!answer.ok) {
      const error = (answer.result as { error?: unknown } | undefined)?.error;
      throw new BoxOperatorError(
        typeof error === "string" ? error : `the operator's ${command} failed`,
      );
    }
    return answer.result as T;
  }

  /** What the running release's Postgres files are (operator `release`). */
  release(): Promise<{ migrations: string[]; breaking: string[]; baseline: number }> {
    return this.call("release");
  }
}

class BoxStatement implements RegistryStatement {
  readonly client: BoxOperatorClient;
  readonly sql: string;
  readonly values: readonly unknown[];
  constructor(client: BoxOperatorClient, sql: string, values: readonly unknown[] = []) {
    this.client = client;
    this.sql = sql;
    this.values = values;
  }
  bind(...values: unknown[]): BoxStatement {
    return new BoxStatement(this.client, this.sql, values);
  }
  async all<T = Record<string, unknown>>(): Promise<StatementResult<T>> {
    const { answers } = await this.client.call<{ answers: RegistryAnswer[] }>(
      "registry",
      [],
      JSON.stringify({
        batch: false,
        statements: [{ sql: this.sql, values: toWire([...this.values]) }],
      }),
    );
    const answer = answers[0] ?? { results: [], changes: 0 };
    return {
      results: fromWire(answer.results) as T[],
      success: true,
      meta: { changes: answer.changes },
    };
  }
  run<T = Record<string, unknown>>(): Promise<StatementResult<T>> {
    return this.all<T>();
  }
  async first<T = Record<string, unknown>>(column?: string): Promise<T | null> {
    const { results } = await this.all<Record<string, unknown>>();
    const row = results[0];
    if (!row) return null;
    return (column === undefined ? row : (row[column] ?? null)) as T | null;
  }
  async raw<T = unknown[]>(): Promise<T[]> {
    const { results } = await this.all<Record<string, unknown>>();
    return results.map((row) => Object.values(row as object) as T);
  }
}

/** The fleet's registry as its writers and readers call it, each statement run by the operator. */
export function boxRegistry(client: BoxOperatorClient): RegistryStatements {
  return {
    prepare: (sql: string) => new BoxStatement(client, sql),
    async batch(statements: RegistryStatement[]) {
      const sent = statements.map((s) => {
        if (!(s instanceof BoxStatement)) throw new TypeError("not a registry statement");
        return { sql: s.sql, values: toWire([...s.values]) };
      });
      await client.call("registry", [], JSON.stringify({ batch: true, statements: sent }));
      return statements.map(() => ({ results: [], success: true as const, meta: { changes: 0 } }));
    },
  };
}

/**
 * The operator's actions (`op`) as the client commands call them. Migrations are never sent: the
 * operator applies its own release's files, so a list naming other files than the release's is
 * refused here, before anything is sent.
 */
export function boxOperatorActions(
  client: BoxOperatorClient,
  releaseMigrations: readonly string[],
): { op<T = Record<string, unknown>>(action: string, body?: Record<string, unknown>): Promise<T> } {
  return {
    async op<T>(action: string, body: Record<string, unknown> = {}): Promise<T> {
      const sent: Record<string, unknown> = { action, ...body };
      if (Array.isArray(body.migrations)) {
        const names = (body.migrations as { name?: unknown }[]).map((m) => String(m.name));
        if (names.join("\n") !== releaseMigrations.join("\n")) {
          throw new BoxOperatorError(
            `${action}: the migrations named are not the running release's own; run the cos of the fleet's release`,
          );
        }
        sent.migrations = RELEASE_MIGRATIONS;
      }
      return client.call<T>("op", [], JSON.stringify(sent));
    },
  };
}
