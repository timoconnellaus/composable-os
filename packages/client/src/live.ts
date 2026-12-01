// Live updates in the typed client (stage 83 step 1, ADR 1030): one socket per host, shared by
// every screen that watches something, on the web and in React Native alike.
//
// - A live read's answer carries a ticket (`live: { ticket, expiresAt }`) naming the topics it
//   read. The client hands it to the hub under the query's key; the hub sends it on the socket.
// - The room numbers a socket's topics in the order its tickets name them (1, 2, …); the hub
//   numbers them the same way from the tickets it sent, so `{"changed":[n,…]}` tells it which
//   watched queries to read again. Nothing else ever comes down the socket.
// - When the socket drops (a release, a lapsed ticket, the network) the hub reconnects (1, 2, 4 …
//   30 seconds, jittered) and reads every watched query again once it is back. A screen marked
//   live is read again every 15 seconds while the socket has been down for 30.
//
// No DOM or platform types: the socket and the timers are the platform's, passed in or found on
// `globalThis` (ADR 0418).

/** What a live read's answer carries beside its data. */
export interface LiveAnswer {
  ticket: string;
  expiresAt: string;
}

/** The little of a WebSocket the hub uses: the browser's and React Native's both fit. */
export interface LiveSocketLike {
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((event: unknown) => void) | null;
  onmessage: ((event: { data: unknown }) => void) | null;
  onclose: ((event: unknown) => void) | null;
  onerror: ((event: unknown) => void) | null;
}

export type LiveSocketFactory = (url: string) => LiveSocketLike;

interface Timers {
  setTimeout(fn: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
  setInterval(fn: () => void, ms: number): unknown;
  clearInterval(handle: unknown): void;
}

export interface LiveOptions {
  /** The socket's address: `wss://<host>/api/v1/live`, or the desk origin's `/live` for a screen. */
  url: string;
  /** Opens a socket. Default: the platform's `WebSocket`. */
  socket?: LiveSocketFactory;
  /** Default: the platform's timers. Tests pass their own. */
  timers?: Timers;
  now?: () => number;
  random?: () => number;
}

/** What a screen shows of the socket: a small "reconnecting" mark while it is down. */
export type LiveState = "idle" | "connecting" | "open" | "reconnecting";

export interface LiveHub {
  /**
   * Watches a query under `key` (its query key, `liveKey`): `refetch` is called when something it
   * read changed, on reconnect, and (`screen`) every 15 seconds while the socket is down. Returns
   * the function that stops watching.
   */
  watch(key: string, refetch: () => unknown, options?: { screen?: boolean }): () => void;
  /** A live read's ticket for `key`: sent on the socket while `key` is watched. */
  ticket(key: string, answer: LiveAnswer): void;
  state(): LiveState;
  /** Called with the state whenever it changes. Returns the function that stops listening. */
  subscribe(listener: (state: LiveState) => void): () => void;
  /** Closes the socket and forgets every watcher. */
  close(): void;
}

/** A query key as the hub keys it. */
export function liveKey(queryKey: readonly unknown[]): string {
  return JSON.stringify(queryKey);
}

/** How long to wait before the `attempt`th reconnect: 1, 2, 4 … 30 seconds, jittered. */
export function reconnectDelay(attempt: number, random: () => number): number {
  const base = Math.min(30_000, 1_000 * 2 ** attempt);
  return Math.round(base * (0.5 + random() / 2));
}

/** Read again every 15 seconds on a live screen… */
export const LIVE_POLL_MS = 15_000;
/** …once the socket has been down this long. */
export const LIVE_OFFLINE_MS = 30_000;
/** A keep-alive the room's runtime answers without waking it. */
export const LIVE_PING_MS = 30_000;

const BASE64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

/** UTF-8 text of base64url, without the platform's atob (React Native's may be missing). */
function decodeBase64url(text: string): string {
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const char of text) {
    const value = BASE64URL.indexOf(char);
    if (value < 0) throw new Error("not base64url");
    buffer = (buffer << 6) | value;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  let out = "";
  for (let i = 0; i < bytes.length; ) {
    const b = bytes[i] as number;
    const size = b < 0x80 ? 1 : b < 0xe0 ? 2 : b < 0xf0 ? 3 : 4;
    let code = size === 1 ? b : b & (0xff >> (size + 1));
    for (let j = 1; j < size; j += 1) code = (code << 6) | ((bytes[i + j] ?? 0) & 0x3f);
    out += String.fromCodePoint(code);
    i += size;
  }
  return out;
}

/** The topics a ticket names, in its order (the payload is readable; only the host can sign it). */
export function ticketTopics(ticket: string): string[] {
  try {
    const payload = JSON.parse(decodeBase64url(ticket.split(".")[0] ?? "")) as { t?: unknown };
    return Array.isArray(payload.t) ? payload.t.filter((t) => typeof t === "string") : [];
  } catch {
    return [];
  }
}

const OPEN = 1;

function platformTimers(): Timers {
  const g = globalThis as unknown as Timers;
  return {
    setTimeout: (fn, ms) => g.setTimeout(fn, ms),
    clearTimeout: (handle) => g.clearTimeout(handle),
    setInterval: (fn, ms) => g.setInterval(fn, ms),
    clearInterval: (handle) => g.clearInterval(handle),
  };
}

function platformSocket(): LiveSocketFactory {
  const Socket = (globalThis as unknown as { WebSocket?: new (url: string) => LiveSocketLike })
    .WebSocket;
  if (!Socket) throw new Error("No WebSocket: pass `socket` to createLive");
  return (url) => new Socket(url);
}

/** The hub for one host. */
export function createLive(options: LiveOptions): LiveHub {
  const timers = options.timers ?? platformTimers();
  const now = options.now ?? (() => Date.now());
  const random = options.random ?? Math.random;
  const open = options.socket ?? platformSocket();

  const watchers = new Map<string, Set<{ refetch: () => unknown; screen: boolean }>>();
  const tickets = new Map<string, { answer: LiveAnswer; topics: string[] }>();
  const listeners = new Set<(state: LiveState) => void>();

  let socket: LiveSocketLike | null = null;
  let current: LiveState = "idle";
  let everOpened = false;
  let attempt = 0;
  let downSince: number | null = null;
  let retry: unknown = null;
  let poll: unknown = null;
  let ping: unknown = null;
  // This socket's numbering, as the room's: topic → number, number → topic.
  let numbers = new Map<string, number>();
  let topicsByNumber = new Map<number, string>();
  let sent = new Set<string>();

  const setState = (state: LiveState) => {
    if (state === current) return;
    current = state;
    for (const listener of listeners) listener(state);
  };

  const refetchAll = (onlyScreens: boolean) => {
    for (const set of watchers.values()) {
      for (const watcher of set) if (!onlyScreens || watcher.screen) safely(watcher.refetch);
    }
  };

  const send = (answer: LiveAnswer, topics: readonly string[]) => {
    if (!socket || socket.readyState !== OPEN || sent.has(answer.ticket)) return;
    if (Date.parse(answer.expiresAt) <= now()) return;
    socket.send(JSON.stringify({ ticket: answer.ticket }));
    sent.add(answer.ticket);
    for (const topic of topics) {
      if (numbers.has(topic)) continue;
      const n = numbers.size + 1;
      numbers.set(topic, n);
      topicsByNumber.set(n, topic);
    }
  };

  const onChanged = (changed: unknown) => {
    if (!Array.isArray(changed)) return;
    const topics = new Set(
      changed.map((n) => topicsByNumber.get(Number(n))).filter((t): t is string => Boolean(t)),
    );
    for (const [key, set] of watchers) {
      const held = tickets.get(key);
      if (!held?.topics.some((t) => topics.has(t))) continue;
      for (const watcher of set) safely(watcher.refetch);
    }
  };

  const stopTimers = () => {
    if (retry !== null) timers.clearTimeout(retry);
    if (poll !== null) timers.clearInterval(poll);
    if (ping !== null) timers.clearInterval(ping);
    retry = poll = ping = null;
  };

  const connect = () => {
    if (socket || retry !== null || !watchers.size) return;
    numbers = new Map();
    topicsByNumber = new Map();
    sent = new Set();
    setState(everOpened ? "reconnecting" : "connecting");
    let ws: LiveSocketLike;
    try {
      ws = open(options.url);
    } catch {
      scheduleReconnect();
      return;
    }
    socket = ws;
    ws.onopen = () => {
      if (socket !== ws) return;
      const reconnected = everOpened;
      everOpened = true;
      attempt = 0;
      downSince = null;
      setState("open");
      let any = false;
      for (const [key, held] of tickets) {
        if (!watchers.has(key) || Date.parse(held.answer.expiresAt) <= now()) continue;
        send(held.answer, held.topics);
        any = true;
      }
      // Back after a drop, or nothing to send: read everything again, which renews the tickets.
      if (reconnected || !any) refetchAll(false);
    };
    ws.onmessage = (event) => {
      if (socket !== ws || typeof event.data !== "string") return;
      try {
        onChanged((JSON.parse(event.data) as { changed?: unknown }).changed);
      } catch {
        // Only `{"changed":[…]}` is ever sent; anything else is ignored.
      }
    };
    ws.onclose = () => {
      if (socket !== ws) return;
      socket = null;
      scheduleReconnect();
    };
    ws.onerror = () => {
      // A close follows.
    };
  };

  const scheduleReconnect = () => {
    if (!watchers.size) {
      setState("idle");
      return;
    }
    downSince ??= now();
    setState("reconnecting");
    const delay = reconnectDelay(attempt, random);
    attempt += 1;
    retry = timers.setTimeout(() => {
      retry = null;
      connect();
    }, delay);
  };

  const start = () => {
    if (poll === null) {
      poll = timers.setInterval(() => {
        if (socket?.readyState === OPEN || downSince === null) return;
        if (now() - downSince >= LIVE_OFFLINE_MS) refetchAll(true);
      }, LIVE_POLL_MS);
    }
    if (ping === null) {
      ping = timers.setInterval(() => {
        if (socket?.readyState === OPEN) socket.send("ping");
      }, LIVE_PING_MS);
    }
    connect();
  };

  const stop = () => {
    stopTimers();
    const ws = socket;
    socket = null;
    ws?.close(1000, "Nothing watched");
    everOpened = false;
    attempt = 0;
    downSince = null;
    setState("idle");
  };

  return {
    watch(key, refetch, watchOptions = {}) {
      const watcher = { refetch, screen: watchOptions.screen === true };
      let set = watchers.get(key);
      if (!set) {
        set = new Set();
        watchers.set(key, set);
      }
      set.add(watcher);
      const held = tickets.get(key);
      if (held) send(held.answer, held.topics);
      start();
      return () => {
        const mine = watchers.get(key);
        mine?.delete(watcher);
        if (mine && !mine.size) watchers.delete(key);
        if (!watchers.size) stop();
      };
    },
    ticket(key, answer) {
      const held = { answer, topics: ticketTopics(answer.ticket) };
      tickets.set(key, held);
      if (watchers.has(key)) send(held.answer, held.topics);
    },
    state: () => current,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    close() {
      watchers.clear();
      tickets.clear();
      stop();
    },
  };
}

function safely(fn: () => unknown): void {
  try {
    const result = fn() as { catch?: (handler: () => void) => unknown } | undefined;
    result?.catch?.(() => {});
  } catch {
    // A read that fails shows its own error on its screen.
  }
}

/** The app's React and TanStack Query, as far as `useLiveQuery` uses them. */
export interface LiveReact {
  useQuery<T>(options: {
    queryKey: readonly unknown[];
    queryFn: () => Promise<T>;
    enabled?: boolean;
  }): { data: T | undefined; isPending: boolean; error: unknown; refetch?: () => unknown };
  useEffect(effect: () => undefined | (() => void), deps: readonly unknown[]): void;
  useRef<T>(initial: T): { current: T };
}

/**
 * `useLiveQuery`, for the web and React Native: `useQuery` that also watches the query on the
 * hub, so it is read again when something it read changes. Make the client with
 * `createClient(specs, { live: hub })` so its live reads hand their tickets to the hub.
 * `screen: true` marks a live screen (the session, the class, the TV): it is read every 15
 * seconds while the socket is down.
 */
export function createUseLiveQuery(react: LiveReact, hub: LiveHub) {
  return function useLiveQuery<T>(options: {
    queryKey: readonly unknown[];
    queryFn: () => Promise<T>;
    enabled?: boolean;
    screen?: boolean;
  }) {
    const { screen, ...query } = options;
    const result = react.useQuery(query);
    const refetch = react.useRef(result.refetch);
    refetch.current = result.refetch;
    const key = liveKey(options.queryKey);
    const enabled = options.enabled !== false;
    react.useEffect(() => {
      if (!enabled) return undefined;
      return hub.watch(key, () => refetch.current?.(), { screen: screen === true });
    }, [key, enabled, screen === true]);
    return result;
  };
}
