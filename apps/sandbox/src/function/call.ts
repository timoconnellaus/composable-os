// What both of the function's processes do with code (stage 69): reach the door, write code to a
// directory and import it, and call one method of its entrypoint with the run's host objects as
// proxies over the door. The function's own process (entry.ts) does it for the platform's own
// code; a run's process (run-child.ts) for everything else.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, normalize } from "node:path";
import { pathToFileURL } from "node:url";
import {
  type CallAnswer,
  DOOR_CALL_PATH,
  type FunctionCode,
  isTargetRef,
  rebuiltError,
} from "../protocol.ts";

export type Module = Record<string, unknown>;

export interface DoorAddress {
  url: string;
  token: string;
}

/** A door request's answer, or an Error saying why there is none. */
export async function askDoor(
  fetcher: typeof fetch,
  door: DoorAddress,
  path: string,
  body?: unknown,
): Promise<unknown> {
  let response: Response;
  try {
    response = await fetcher(`${door.url}${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        authorization: `Bearer ${door.token}`,
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch (error) {
    throw new Error(
      `The host could not be reached: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const text = await response.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    // Not JSON: said below.
  }
  if (!response.ok) {
    const message = (parsed as { error?: { message?: unknown } } | null)?.error?.message;
    throw new Error(typeof message === "string" ? message : `The host answered ${response.status}`);
  }
  return parsed;
}

/** A host object of the run: each method call goes to the door. */
function hostObject(fetcher: typeof fetch, door: DoorAddress, target: number): object {
  return new Proxy(
    {},
    {
      get(_object, method) {
        if (typeof method !== "string" || method === "then") return undefined;
        return async (...args: unknown[]) => {
          const answer = (await askDoor(fetcher, door, DOOR_CALL_PATH, {
            target,
            method,
            args,
          })) as CallAnswer | null;
          if (!answer || typeof answer !== "object") throw new Error("The host gave no answer");
          if (answer.ok) return answer.value;
          throw rebuiltError(answer.error);
        };
      },
    },
  );
}

/** `value` checked as code. */
export function checkCode(value: unknown): FunctionCode {
  const code = value as Partial<FunctionCode> | null;
  if (
    !code ||
    typeof code.mainModule !== "string" ||
    !code.modules ||
    typeof code.modules !== "object"
  ) {
    throw new Error("The host sent no code");
  }
  return code as FunctionCode;
}

/** Writes `code`'s modules under `dir` (a new directory). */
export function writeCode(dir: string, code: FunctionCode): void {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "package.json"), JSON.stringify({ type: "module" }));
  for (const [path, text] of Object.entries(code.modules)) {
    const relative = normalize(path);
    if (isAbsolute(relative) || relative.startsWith("..")) {
      throw new Error(`A module's path must stay inside its code: ${path}`);
    }
    const file = join(dir, relative);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
}

/** Imports the code written under `dir`. */
export async function importCode(dir: string, mainModule: string): Promise<Module> {
  return (await import(pathToFileURL(join(dir, mainModule)).href)) as Module;
}

/** Calls `method` of `module`'s entrypoint with `args`, host objects reaching the door. */
export async function callEntrypoint(
  module: Module,
  call: { entrypoint: string | null; method: string; args: unknown[]; door: DoorAddress },
  fetcher: typeof fetch,
): Promise<unknown> {
  const Entrypoint = call.entrypoint ? module[call.entrypoint] : module.default;
  if (typeof Entrypoint !== "function") {
    throw new Error(`The code has no entrypoint ${call.entrypoint ?? "default"}`);
  }
  // A fresh instance per call, as the Workers runtime made one per request.
  const instance = new (Entrypoint as new (ctx: unknown, env: unknown) => Module)({}, {});
  const method = instance[call.method];
  if (typeof method !== "function") throw new Error(`The entrypoint has no method ${call.method}`);
  const args = call.args.map((arg) =>
    isTargetRef(arg) ? hostObject(fetcher, call.door, arg.__cosTarget) : arg,
  );
  return (method as (...args: unknown[]) => unknown).apply(instance, args);
}
