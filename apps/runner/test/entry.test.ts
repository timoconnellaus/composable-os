// cos-runner's main module (ADR 1230): src/index.ts stands in for every class src/runner.ts
// exports that the runtime instantiates, and forwards each of its methods. A class or a method
// added to src/runner.ts's entries without its shell would not be reachable once deployed: this
// says which.
import { DurableObject, exports, WorkerEntrypoint, WorkflowEntrypoint } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import * as entry from "../src/index.ts";
import * as runner from "../src/runner.ts";

const RUNTIME_BASES: object[] = [DurableObject, WorkerEntrypoint, WorkflowEntrypoint].map(
  (base) => base.prototype,
);

/** Whether `value` is a class the runtime instantiates: one on a runtime base. */
function isRuntimeClass(value: unknown): value is { prototype: object } {
  if (typeof value !== "function") return false;
  for (let level = value.prototype; level; level = Object.getPrototypeOf(level)) {
    if (RUNTIME_BASES.includes(level)) return true;
  }
  return false;
}

/** A class's methods, its own and inherited, down to the runtime's base: what RPC reaches. */
function methodsOf(cls: { prototype: object }): { methods: string[]; accessors: string[] } {
  const methods = new Set<string>();
  const accessors = new Set<string>();
  for (
    let level: object | null = cls.prototype;
    level && !RUNTIME_BASES.includes(level) && level !== Object.prototype;
    level = Object.getPrototypeOf(level)
  ) {
    for (const name of Object.getOwnPropertyNames(level)) {
      if (name === "constructor") continue;
      const descriptor = Object.getOwnPropertyDescriptor(level, name);
      if (descriptor?.get || descriptor?.set) accessors.add(name);
      else if (typeof descriptor?.value === "function") methods.add(name);
    }
  }
  return { methods: [...methods].sort(), accessors: [...accessors].sort() };
}

const runtimeClasses = (module: Record<string, unknown>) =>
  Object.keys(module)
    .filter((name) => isRuntimeClass(module[name]))
    .sort();

describe("the runner's main module", () => {
  it("has a shell for every class of the runner the runtime instantiates, and no other", () => {
    const real = runtimeClasses(runner);
    expect(real).toContain("default");
    expect(real).toContain("ExtensionWorkspace");
    expect(runtimeClasses(entry)).toEqual(real);
  });

  it("forwards every method of each, and has no accessor to forward", () => {
    const modules = {
      entry: entry as Record<string, unknown>,
      runner: runner as Record<string, unknown>,
    };
    for (const name of runtimeClasses(runner)) {
      const real = methodsOf(modules.runner[name] as { prototype: object });
      const shell = methodsOf(modules.entry[name] as { prototype: object });
      expect({ name, accessors: real.accessors }).toEqual({ name, accessors: [] });
      expect({ name, methods: shell.methods }).toEqual({ name, methods: real.methods });
    }
  });

  it("serves the runner's calls through the shell", async () => {
    expect(entry.default.name).toBe("Runner");
    await expect(exports.default.ping()).resolves.toMatchObject({ ok: true });
  });
});
