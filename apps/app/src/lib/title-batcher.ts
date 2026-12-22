// Reads titles of related records together: the titles asked for in the same moment are read with
// one list per object, and an id the list does not answer is asked on its own (record-titles.ts).

/** What the batcher calls: the two reads, as `callOp` makes them. */
export interface TitleCalls {
  list(object: string, ids: string[]): Promise<{ id: string; title?: string | null }[]>;
  get(object: string, id: string): Promise<{ title?: string | null }>;
}

/** How long the batcher waits for more asks before it reads (a render's worth). */
const WAIT_MS = 10;
/** The most ids one `record.list` reads (its limit's top, core's LIST_MAX_LIMIT). */
const MAX_IDS = 200;

interface Waiting {
  id: string;
  resolve: (title: string | null) => void;
  reject: (error: unknown) => void;
}

/** A batcher of title reads over `calls`. */
export function createTitleBatcher(calls: TitleCalls) {
  const queues = new Map<string, Waiting[]>();
  let scheduled = false;

  async function read(object: string, waiting: Waiting[]) {
    const ids = [...new Set(waiting.map((w) => w.id))];
    const found = new Map<string, string | null>();
    for (let i = 0; i < ids.length; i += MAX_IDS) {
      try {
        const items = await calls.list(object, ids.slice(i, i + MAX_IDS));
        for (const item of items) found.set(item.id, item.title ?? null);
      } catch {
        // The list refused (an object it does not take): each is asked on its own below.
      }
    }
    for (const w of waiting) {
      if (found.has(w.id)) w.resolve(found.get(w.id) ?? null);
      else
        calls.get(object, w.id).then(
          (record) => w.resolve(record.title ?? null),
          (error: unknown) => w.reject(error),
        );
    }
  }

  function flush() {
    scheduled = false;
    const all = [...queues];
    queues.clear();
    for (const [object, waiting] of all) void read(object, waiting);
  }

  /** The title of record `id` of `object`, or null when it has none. Rejects when it is gone. */
  return function recordTitle(object: string, id: string): Promise<string | null> {
    return new Promise((resolve, reject) => {
      const queue = queues.get(object) ?? [];
      queue.push({ id, resolve, reject });
      queues.set(object, queue);
      if (!scheduled) {
        scheduled = true;
        setTimeout(flush, WAIT_MS);
      }
    });
  };
}
