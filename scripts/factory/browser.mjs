// What `factory browser` may run for a session, and the macOS sandbox it runs in (the owner's
// choice, 2026-12-04). Chromium registers a Mach service when it launches, which Claude's sandbox
// refuses ("bootstrap_check_in … Permission denied"; `allowMachLookup` covers lookups, not this),
// so e2e tests, the screen checks and the pictures can't run in a session. The factory runs them
// in the item's workspace under its own profile: everything allowed but the factory's home, which
// stays hidden (read and write) as it is from the session. Only these commands; the rest of the
// line is their arguments.

// One command per name; `args` are what the session passed after it.
export const BROWSER_COMMANDS = {
  // E2e specs, e.g. `e2e e2e/door-scanner.spec.ts --project=desktop --project=phone`.
  e2e: (args) => [
    "pnpm",
    ["--filter", "@composable-os/app", "exec", "playwright", "test", ...args],
  ],
  // The screens' pictures (apps/screens).
  shoot: (args) => ["pnpm", ["--filter", "@composable-os/screens", "shoot", ...args]],
  // The docs site's generated pages, which embed the pictures.
  docs: (args) => ["pnpm", ["--filter", "@composable-os/docs", "generate", ...args]],
};

// The macOS sandbox profile: everything but the factory's home.
export const profile = (home) =>
  `(version 1)(allow default)(deny file-read* file-write* (subpath ${JSON.stringify(home)}))`;

// `argv` is what follows `factory browser`: the command's name, its arguments, and `--checks` to
// run the screen checks (FACTORY_CHECKS=1). Anything not in BROWSER_COMMANDS is refused. The
// arguments never reach a shell, and whatever they point Playwright at runs in the same sandbox.
export function browserCommand(argv, { home }) {
  const [name, ...rest] = argv;
  const make = BROWSER_COMMANDS[name];
  if (!make)
    throw new Error(
      `factory browser runs only: ${Object.keys(BROWSER_COMMANDS).join(", ")} (got ${name ?? "nothing"})`,
    );
  const checks = rest.includes("--checks");
  const [command, args] = make(rest.filter((a) => a !== "--checks"));
  return {
    // e2e and the pictures start Chromium, so they take a browser slot; docs don't.
    browser: name !== "docs",
    command: "sandbox-exec",
    args: ["-p", profile(home), command, ...args],
    env: checks ? { FACTORY_CHECKS: "1" } : {},
    show: `${checks ? "FACTORY_CHECKS=1 " : ""}${command} ${args.join(" ")}`,
  };
}
