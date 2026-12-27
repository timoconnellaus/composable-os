// Which screens' data is held, and for how long (ADR 0660, ADR 2900). A screen's data is fetched
// when it is about to open (hover, focus) or as it opens, held while it is open, and forgotten
// when it closes, or after HOLD_MS when it was never opened.
//
// Hovering along the menu must not send every page's reads: one page's are fetched ahead at a time,
// a pack's screen or the app's own, no sooner than AHEAD_EVERY_MS after the one before, and of
// those waiting only the last one hovered is kept. A person's page is some twenty reads: going down
// a list of people on a quick host would otherwise send them for every row.
import { hashKey, type QueryClient, type QueryKey } from "@tanstack/react-query";
import { HOLD_MS } from "./screen-reads.ts";
import { forgetScreen } from "./staff-client.ts";

/** A slow read never keeps a screen from being shown: it opens after this with what has come. */
const OPEN_AFTER_MS = 8_000;

/** The least time from one page being fetched ahead to the next. */
export const AHEAD_EVERY_MS = 300;

/** Fetches a screen's reads, naming each before it is sent. */
type Fetch = (found: (key: QueryKey) => void) => Promise<void>;

interface Opening {
  scope: string;
  /** The hashes of what is read for it, noted before each is sent. */
  keys: Set<string>;
  /** Its reads on their way, or null. */
  coming: Promise<void> | null;
  /** Its reads were fetched: it opens finished. A screen can be on the page before they are. */
  fetched: boolean;
  /** How many times it is on the page now. */
  shown: number;
  /** It was on the page and has left: nothing more is held for it. */
  closed: boolean;
  timer?: ReturnType<typeof setTimeout>;
}

export class OpenScreens {
  private readonly openings = new Map<string, Opening>();
  /** The page being fetched ahead, or null. */
  private ahead: string | null = null;
  private waiting: { id: string; run: () => Promise<void> } | null = null;
  /** The last one began too short a time ago for another. */
  private resting = false;

  constructor(private readonly client: QueryClient) {}

  /** Whether the screen's data is here, so it opens finished. */
  ready(id: string): boolean {
    const opening = this.openings.get(id);
    return Boolean(opening?.fetched);
  }

  /** Fetches the screen's data, once however often it is asked for. */
  open(id: string, scope: string, fetch: Fetch): Promise<void> {
    const opening = this.opening(id, scope);
    if (opening.coming) return opening.coming;
    if (opening.fetched) {
      // Fetched on hover: held until the page is drawn, which asks again for what is stale by then.
      if (!opening.shown) this.forgetLater(id, HOLD_MS);
      return Promise.resolve();
    }
    clearTimeout(opening.timer);
    let late: ReturnType<typeof setTimeout>;
    const done = fetch((key) => opening.keys.add(hashKey(key)))
      .catch(() => undefined)
      .then(() => {
        // Closed before its reads came: what came after is forgotten too.
        if (this.openings.get(id) !== opening) this.forget(opening);
      });
    const limit = new Promise<void>((resolve) => {
      late = setTimeout(resolve, OPEN_AFTER_MS);
    });
    opening.coming = Promise.race([done, limit]).then(() => {
      clearTimeout(late);
      opening.coming = null;
      opening.fetched = true;
      if (!opening.shown && this.openings.get(id) === opening)
        this.forgetLater(id, opening.closed ? 0 : HOLD_MS);
    });
    return opening.coming;
  }

  /** The same for a link hovered or focused. */
  openAhead(id: string, scope: string, fetch: Fetch): void {
    if (this.ready(id)) return;
    this.fetchAhead(id, () => this.open(id, scope, fetch));
  }

  /**
   * Fetches a hovered page ahead, any page of the app (lib/page-reads.ts): one at a time, and the
   * last one asked for is next.
   */
  fetchAhead(id: string, run: () => Promise<void>): void {
    if (this.ahead === id) return;
    if (this.ahead !== null || this.resting) {
      this.waiting = { id, run };
      return;
    }
    this.ahead = id;
    this.resting = true;
    setTimeout(() => {
      this.resting = false;
      this.nextAhead();
    }, AHEAD_EVERY_MS);
    void run().finally(() => {
      this.ahead = null;
      this.nextAhead();
    });
  }

  private nextAhead(): void {
    const next = this.waiting;
    if (!next || this.ahead !== null || this.resting) return;
    this.waiting = null;
    this.fetchAhead(next.id, next.run);
  }

  /** The page is opening, and fetches for itself now. */
  dropAhead(id: string): void {
    if (this.waiting?.id === id) this.waiting = null;
  }

  /** The screen is on the page; the answer is called when it leaves. */
  show(id: string, scope: string): () => void {
    const opening = this.opening(id, scope);
    clearTimeout(opening.timer);
    opening.shown += 1;
    opening.closed = false;
    this.dropAhead(id);
    return () => {
      opening.shown -= 1;
      // After this turn: React may take it away and put it straight back.
      if (opening.shown) return;
      opening.closed = true;
      this.forgetLater(id, 0);
    };
  }

  private opening(id: string, scope: string): Opening {
    let opening = this.openings.get(id);
    if (!opening) {
      opening = { scope, keys: new Set(), coming: null, fetched: false, shown: 0, closed: false };
      this.openings.set(id, opening);
    }
    return opening;
  }

  private forgetLater(id: string, ms: number): void {
    const opening = this.openings.get(id);
    if (!opening) return;
    clearTimeout(opening.timer);
    opening.timer = setTimeout(() => {
      if (opening.shown || this.openings.get(id) !== opening) return;
      this.openings.delete(id);
      this.forget(opening);
    }, ms);
  }

  private forget(opening: Opening): void {
    // The same screen on another record, open or about to, keeps what it read.
    const others = [...this.openings.values()].filter((o) => o.scope === opening.scope);
    forgetScreen(
      this.client,
      opening.scope,
      others.length
        ? (query) =>
            query.getObserversCount() > 0 || others.some((o) => o.keys.has(query.queryHash))
        : undefined,
    );
  }
}

const byClient = new WeakMap<QueryClient, OpenScreens>();

/** The page's open screens: one for its QueryClient. */
export function openScreens(client: QueryClient): OpenScreens {
  let screens = byClient.get(client);
  if (!screens) {
    screens = new OpenScreens(client);
    byClient.set(client, screens);
  }
  return screens;
}
