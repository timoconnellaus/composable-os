// What a review comment keeps of the moments before it (stage 105): the last console errors and
// failed requests, 20 of each, kept in the browser from the first page on. Installed once, in the
// browser only; nothing leaves the page until a comment is pinned.

const KEEP = 20;

export interface ConsoleError {
  message: string;
  at: string;
}

export interface FailedRequest {
  method: string;
  url: string;
  /** 0: no answer at all. */
  status: number;
  at: string;
}

const errors: ConsoleError[] = [];
const failed: FailedRequest[] = [];

const keep = <T>(list: T[], item: T) => {
  list.push(item);
  if (list.length > KEEP) list.splice(0, list.length - KEEP);
};

const short = (value: string, max: number) =>
  value.length > max ? `${value.slice(0, max - 1)}…` : value;

function words(value: unknown): string {
  if (value instanceof Error) return value.stack ?? `${value.name}: ${value.message}`;
  if (typeof value === "string") return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

let installed = false;

/** Starts keeping errors and failed requests. Safe to call more than once. */
export function installCapture() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const now = () => new Date().toISOString();

  const consoleError = console.error.bind(console);
  console.error = (...args: unknown[]) => {
    keep(errors, { message: short(args.map(words).join(" "), 2000), at: now() });
    consoleError(...args);
  };
  window.addEventListener("error", (event) => {
    keep(errors, { message: short(words(event.error ?? event.message), 2000), at: now() });
  });
  window.addEventListener("unhandledrejection", (event) => {
    keep(errors, { message: short(words(event.reason), 2000), at: now() });
  });

  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const method = (
      init?.method ?? (input instanceof Request ? input.method : "GET")
    ).toUpperCase();
    const url = input instanceof Request ? input.url : String(input);
    try {
      const response = await originalFetch(input, init);
      if (!response.ok)
        keep(failed, { method, url: short(url, 2000), status: response.status, at: now() });
      return response;
    } catch (error) {
      // An aborted request was not a failure of the app's.
      if (!(error instanceof DOMException && error.name === "AbortError"))
        keep(failed, { method, url: short(url, 2000), status: 0, at: now() });
      throw error;
    }
  };
}

/** The status a failed operation would have had as a request of its own. */
const STATUS: Record<string, number> = {
  invalid_input: 422,
  forbidden: 403,
  not_found: 404,
  conflict: 409,
  unauthenticated: 401,
};

/**
 * An operation the screen called that failed. Its request itself answered (the error is in the
 * answer), so the fetch above does not see it: the operations client tells us.
 */
export function keepFailedOperation(name: string, code: string) {
  if (!installed) return;
  keep(failed, {
    method: "OP",
    url: `${name} (${code})`,
    status: STATUS[code] ?? 500,
    at: new Date().toISOString(),
  });
}

/** What was kept, oldest first. */
export function captured(): { consoleErrors: ConsoleError[]; failedRequests: FailedRequest[] } {
  return { consoleErrors: [...errors], failedRequests: [...failed] };
}
