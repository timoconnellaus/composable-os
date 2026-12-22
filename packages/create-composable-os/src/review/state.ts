// What `cos review` keeps in a checkout (stage 105 step 4), under `.cos/review/` at its root, which
// git ignores:
//
//   review.json      the open review: which host, since when. Its absence is "no review open", and
//                    both hooks look for this file first and do nothing without it.
//   cursor           the last change the agent has seen (x.feedback.commentWait's cursor), shared
//                    by `cos review wait` and the hooks, so each hands over only what is new.
//   auth.json        per host, the OAuth client and tokens `cos review sign-in` got for its MCP
//                    connection (mode 0600). Never printed.
//   handed-back      the comments the Stop hook last handed back as not fixed, so it hands the
//                    same ones back once and then waits.
//   waiters/<id>     the token of the Stop hook waiting for a Claude Code session; a newer Stop
//                    hook, or a tool call in that session, ends the older wait.
//   last-error       what last went wrong in a hook, shown by `cos review status`.
//   pictures/<id>.jpg
//                    a comment's picture, read from the host with file.read (a test environment
//                    only), so the agent opens it as a file. `.png` or `.webp` for those types.
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";

/** The folder `cos review` keeps its state in, relative to the checkout's root. */
export const STATE_DIR = join(".cos", "review");

/**
 * The checkout's root: Claude Code's project folder when a hook runs (CLAUDE_PROJECT_DIR), else
 * the nearest folder up from `cwd` with a `.git` (a folder, or a worktree's file), else `cwd`.
 */
export function checkoutRoot(cwd: string, env: Record<string, string | undefined>): string {
  if (env.CLAUDE_PROJECT_DIR) return resolve(env.CLAUDE_PROJECT_DIR);
  let dir = resolve(cwd);
  for (;;) {
    if (existsSync(join(dir, ".git"))) return dir;
    const up = dirname(dir);
    if (up === dir) return resolve(cwd);
    dir = up;
  }
}

/** The open review. */
export interface OpenReview {
  host: string;
  startedAt: string;
}

/** One host's MCP connection: the OAuth client `cos review sign-in` registered and its tokens. */
export interface HostAuth {
  clientId: string;
  tokenEndpoint: string;
  revocationEndpoint?: string;
  resource: string;
  accessToken: string;
  refreshToken: string | null;
  /** When the access token ends, ms since the epoch. */
  expiresAt: number;
}

function readJson<T>(file: string): T | null {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as T;
  } catch {
    return null;
  }
}

/** Written whole or not at all: a hook reading it never sees half a file. */
function writeAtomic(file: string, text: string, mode?: number) {
  mkdirSync(dirname(file), { recursive: true });
  const temporary = `${file}.${process.pid}.tmp`;
  writeFileSync(temporary, text, mode === undefined ? {} : { mode });
  if (mode !== undefined) chmodSync(temporary, mode);
  renameSync(temporary, file);
}

/** The state of `cos review` in one checkout. */
export class ReviewState {
  readonly dir: string;
  constructor(readonly root: string) {
    this.dir = join(root, STATE_DIR);
  }

  get reviewFile() {
    return join(this.dir, "review.json");
  }

  open(): OpenReview | null {
    return readJson<OpenReview>(this.reviewFile);
  }

  start(review: OpenReview) {
    writeAtomic(this.reviewFile, `${JSON.stringify(review, null, 2)}\n`);
  }

  stop() {
    rmSync(this.reviewFile, { force: true });
    rmSync(join(this.dir, "waiters"), { recursive: true, force: true });
    rmSync(join(this.dir, "handed-back"), { force: true });
  }

  cursor(): string | undefined {
    try {
      return readFileSync(join(this.dir, "cursor"), "utf8").trim() || undefined;
    } catch {
      return undefined;
    }
  }

  saveCursor(cursor: string) {
    writeAtomic(join(this.dir, "cursor"), `${cursor}\n`);
  }

  private get authFile() {
    return join(this.dir, "auth.json");
  }

  auth(host: string): HostAuth | null {
    return readJson<Record<string, HostAuth>>(this.authFile)?.[host] ?? null;
  }

  /** The hosts this checkout is signed in to. */
  signedInHosts(): string[] {
    return Object.keys(readJson<Record<string, HostAuth>>(this.authFile) ?? {});
  }

  saveAuth(host: string, auth: HostAuth | null) {
    const all = readJson<Record<string, HostAuth>>(this.authFile) ?? {};
    if (auth) all[host] = auth;
    else delete all[host];
    writeAtomic(this.authFile, `${JSON.stringify(all, null, 2)}\n`, 0o600);
  }

  handedBack(): string {
    try {
      return readFileSync(join(this.dir, "handed-back"), "utf8").trim();
    } catch {
      return "";
    }
  }

  saveHandedBack(ids: string) {
    writeAtomic(join(this.dir, "handed-back"), `${ids}\n`);
  }

  private waiterFile(session: string) {
    // A session id is Claude Code's UUID; anything else is made safe for a file name.
    return join(this.dir, "waiters", session.replace(/[^A-Za-z0-9_-]/g, "_") || "session");
  }

  /** Marks this process as the one waiting for `session`; returns its token. */
  armWaiter(session: string): string {
    const token = `${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    writeAtomic(this.waiterFile(session), token);
    return token;
  }

  waiterArmed(session: string, token: string): boolean {
    try {
      return readFileSync(this.waiterFile(session), "utf8") === token;
    } catch {
      return false;
    }
  }

  disarmWaiter(session: string) {
    rmSync(this.waiterFile(session), { force: true });
  }

  /** Where a picture of this type is kept, and whether it is there already. */
  picturePath(id: string, type: string): string {
    const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
    return join(this.dir, "pictures", `${id.replace(/[^A-Za-z0-9_-]/g, "_")}.${ext}`);
  }

  /** The picture kept for `id` already, of any type, or null. */
  savedPicture(id: string): string | null {
    for (const type of ["image/jpeg", "image/png", "image/webp"]) {
      const file = this.picturePath(id, type);
      if (existsSync(file)) return file;
    }
    return null;
  }

  /** Keeps a picture's bytes; returns its path. */
  savePicture(id: string, type: string, bytes: Uint8Array): string {
    const file = this.picturePath(id, type);
    mkdirSync(dirname(file), { recursive: true });
    const temporary = `${file}.${process.pid}.tmp`;
    writeFileSync(temporary, bytes);
    renameSync(temporary, file);
    return file;
  }

  lastError(): string | null {
    try {
      return readFileSync(join(this.dir, "last-error"), "utf8").trim() || null;
    } catch {
      return null;
    }
  }

  saveLastError(message: string | null) {
    if (message === null) rmSync(join(this.dir, "last-error"), { force: true });
    else writeAtomic(join(this.dir, "last-error"), `${new Date().toISOString()} ${message}\n`);
  }
}
