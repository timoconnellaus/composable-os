// Making a member's picture again from its pixels (stage 150, ADR 2101): what the host asks for
// each picture that arrives. The work is a thread's (worker.ts), so a slow or hostile picture never
// holds the host's own thread: one picture at a time, a few waiting, each given so long, and the
// thread ended when there is nothing left to make (its memory with it) or when one overstays.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { Worker } from "node:worker_threads";
import type { PictureAnswer, PictureJob, PictureSourceType } from "./shared.ts";

export {
  LARGE_WIDTH,
  MAX_PIXELS,
  type MadePicture,
  type PictureAnswer,
  type PictureRefusal,
  type PictureSourceType,
  SMALL_WIDTH,
} from "./shared.ts";

/** Pictures waiting for the one being made: past this a picture is turned away, to try again. */
export const PICTURES_WAITING = 8;
/** The longest one picture may take. */
export const PICTURE_TIMEOUT_MS = 30_000;
/** How long the thread is kept with nothing to do. */
const IDLE_MS = 10_000;

/** The thread's module and the WebAssembly it loads. */
export interface PictureFiles {
  worker: string;
  wasm: string;
}

/** The files in a built host: what the build wrote beside the server (vite.ts). */
export function builtPictureFiles(dir: string): PictureFiles {
  return { worker: `${dir}/worker.js`, wasm: `${dir}/magick.wasm` };
}

/** The files in a checkout: this package's own source and its dependency. */
export function sourcePictureFiles(): PictureFiles {
  return {
    worker: fileURLToPath(new URL("./worker.ts", import.meta.url)),
    wasm: createRequire(import.meta.url).resolve("@imagemagick/magick-wasm/magick.wasm"),
  };
}

/** The picture could not be made now, and may be tried again: too many waiting, or the thread died. */
export class PictureBusyError extends Error {
  override name = "PictureBusyError";
}

export interface PictureMaker {
  make(
    bytes: Uint8Array,
    type: PictureSourceType,
    options?: { square?: boolean },
  ): Promise<PictureAnswer>;
  close(): Promise<void>;
}

interface Waiting {
  job: PictureJob;
  resolve(answer: PictureAnswer): void;
  reject(error: Error): void;
}

export function createPictureMaker(
  files: PictureFiles,
  options: { timeoutMs?: number } = {},
): PictureMaker {
  const waiting: Waiting[] = [];
  let thread: Worker | null = null;
  let current: Waiting | null = null;
  let timer: NodeJS.Timeout | null = null;
  let idle: NodeJS.Timeout | null = null;
  let closed = false;

  const stopThread = async () => {
    if (idle) clearTimeout(idle);
    if (timer) clearTimeout(timer);
    idle = timer = null;
    const ending = thread;
    thread = null;
    await ending?.terminate();
  };

  /** Ends the current picture, one way or the other, and starts the next. */
  const settle = (finish: (done: Waiting) => void) => {
    const done = current;
    current = null;
    if (timer) clearTimeout(timer);
    timer = null;
    if (done) finish(done);
    next();
  };

  const startThread = (): Worker => {
    const started = new Worker(files.worker, {
      workerData: { wasm: files.wasm },
      // It is given nothing of the host's: not its environment, its arguments or its standard input.
      env: {},
      argv: [],
      execArgv: [],
      resourceLimits: { maxOldGenerationSizeMb: 256 },
    });
    started.unref();
    started.on("message", (answer: PictureAnswer) => {
      if (thread === started) settle((done) => done.resolve(answer));
    });
    const died = () => {
      if (thread !== started) return;
      thread = null;
      settle((done) => done.reject(new PictureBusyError("The picture could not be made")));
    };
    started.on("error", died);
    started.on("exit", died);
    return started;
  };

  const next = () => {
    if (current || closed) return;
    current = waiting.shift() ?? null;
    if (!current) {
      idle ??= setTimeout(() => void stopThread(), IDLE_MS);
      idle.unref();
      return;
    }
    if (idle) clearTimeout(idle);
    idle = null;
    thread ??= startThread();
    timer = setTimeout(() => {
      // A picture that takes this long is made to take it: refused, and the thread with it.
      void stopThread();
      settle((done) => done.resolve({ ok: false, reason: "damaged" }));
    }, options.timeoutMs ?? PICTURE_TIMEOUT_MS);
    const { bytes, ...rest } = current.job;
    thread.postMessage({ bytes, ...rest });
  };

  return {
    make(bytes, type, { square = false } = {}) {
      if (closed || waiting.length >= PICTURES_WAITING) {
        return Promise.reject(new PictureBusyError("Too many pictures are being made"));
      }
      return new Promise((resolve, reject) => {
        waiting.push({ job: { bytes, type, square }, resolve, reject });
        next();
      });
    },
    async close() {
      closed = true;
      for (const one of waiting.splice(0)) one.reject(new PictureBusyError("The host is closing"));
      if (current) settle((done) => done.reject(new PictureBusyError("The host is closing")));
      await stopThread();
    },
  };
}
