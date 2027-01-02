// A class's list on the day (stage 173): the ticks, which work with no signal. A tick the host
// cannot be told of is kept on the device as the booking's id, which way and when, never a name,
// and sent when there is a signal again. The host keeps whichever tick came first and undoes only
// the very tick a person took back, so two people's lists join up. The web's and the phone's lists
// run this, each with its own React and somewhere of its own to keep the ticks.
import { type DeviceStorage, hostRefused, plural } from "@composable-os/client";
import { t } from "../messages/en.ts";
import { type BookingsHooks, type MarkResult, ordinal } from "./index.ts";

type Roster = NonNullable<ReturnType<BookingsHooks["useRoster"]>["data"]>;
export type OnRoll = Roster["bookings"][number];

/** "100th visit", where the business marks it (stage 189); null: nothing to say. */
export const visitsLabel = (visits: number | null | undefined): string | null =>
  visits ? t("gym.roll.visits", { nth: ordinal(visits) }) : null;

/** One tick, or one taken back, that the host has not been told of. */
export interface KeptMark {
  bookingId: string;
  came: boolean;
  at: string;
  /** Of one taken back: when it was ticked, so only that tick is undone. */
  was?: string;
}

/** Each account's own: another one signing in on this device never sends them as theirs. */
const keptKey = (account: string) => `bookings.roll:${account}`;
/** The host takes no tick older than this as it was, so it is not kept longer. */
const KEPT_MS = 86_400_000;
const RETRY_MS = 15_000;

/** What is kept, read back; anything not a tick, or too old, is left out. */
export function readKept(raw: string | null, now = Date.now()): KeptMark[] {
  let kept: unknown;
  try {
    kept = JSON.parse(raw ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(kept)) return [];
  return kept.flatMap((one: Partial<KeptMark> | null) => {
    if (typeof one?.bookingId !== "string" || typeof one.came !== "boolean") return [];
    const at = typeof one.at === "string" ? Date.parse(one.at) : Number.NaN;
    if (!(now - at < KEPT_MS)) return [];
    return [
      {
        bookingId: one.bookingId,
        came: one.came,
        at: one.at as string,
        ...(typeof one.was === "string" ? { was: one.was } : {}),
      },
    ];
  });
}

/** What is kept with one more: a tick taken back before it was sent leaves nothing to send. */
export function keepMark(kept: readonly KeptMark[], mark: KeptMark): KeptMark[] {
  const before = kept.find((one) => one.bookingId === mark.bookingId);
  const rest = kept.filter((one) => one.bookingId !== mark.bookingId);
  return before && before.came !== mark.came ? rest : [...rest, mark];
}

/** The list as this device has it: the host's, with what was pressed here and not yet sent. */
export function withKept(bookings: readonly OnRoll[], kept: readonly KeptMark[]): OnRoll[] {
  if (!kept.length) return [...bookings];
  const by = new Map(kept.map((one) => [one.bookingId, one]));
  return bookings.map((booking) => {
    const mark = by.get(booking.id);
    if (!mark) return booking;
    return mark.came
      ? { ...booking, state: "attended", markedAt: booking.markedAt ?? mark.at }
      : { ...booking, state: "booked", markedAt: null, markedBy: null };
  });
}

/** The parts of React it runs on. */
interface ReactState {
  useState<T>(initial: T): [T, (next: T) => void];
  useEffect(effect: () => undefined | (() => void), deps: readonly unknown[]): void;
  useRef<T>(initial: T): { current: T };
}

export interface RollDevice {
  storage?: DeviceStorage | undefined;
  /** Whether the device says it has a signal; left out, it is found out by trying. */
  online?: () => boolean;
  /** Told when the signal is back; answers how to stop being told. */
  onBack?: (listener: () => void) => () => void;
}

/** A class's list and its ticks, on the app's own React. */
export function useRoll(
  { useState, useEffect, useRef }: ReactState,
  bookings: Pick<BookingsHooks, "useRoster" | "useMarkAttended" | "useUndoAttended">,
  classId: string,
  device: RollDevice = {},
) {
  const list = bookings.useRoster({ classId });
  const tick = bookings.useMarkAttended();
  const untick = bookings.useUndoAttended();
  const [kept, setKept] = useState<KeptMark[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  // Read and written between two draws: what is on its way is never sent twice.
  const now = useRef<KeptMark[]>([]);
  // Whose ticks they are: the host says, with the list they are made on.
  const account = list.data?.reader ?? null;
  const whose = useRef(account);
  whose.current = account;
  const sending = useRef(false);
  const flying = useRef(new Set<string>());
  const put = (next: KeptMark[]) => {
    // Somebody else is signed in since: what was kept for the first stays as it was.
    if (whose.current !== account) return;
    now.current = next;
    setKept(next);
    if (!account) return;
    void Promise.resolve()
      .then(() =>
        next.length
          ? device.storage?.setItem(keptKey(account), JSON.stringify(next))
          : device.storage?.removeItem(keptKey(account)),
      )
      .catch(() => undefined);
  };
  const tell = (mark: KeptMark, late: boolean): Promise<MarkResult> =>
    mark.came
      ? tick.mutateAsync({ bookingId: mark.bookingId, ...(late ? { at: mark.at } : {}) })
      : untick.mutateAsync({
          bookingId: mark.bookingId,
          ...(mark.was ? { markedAt: mark.was } : {}),
        });
  const send = async () => {
    if (sending.current || !now.current.length || device.online?.() === false) return;
    sending.current = true;
    const said: string[] = [];
    let sent = 0;
    try {
      for (const mark of [...now.current]) {
        // Taken back while the ones before it were on their way: nothing to send.
        if (whose.current !== account) return;
        if (!now.current.includes(mark) || flying.current.has(mark.bookingId)) continue;
        try {
          const answer = await tell(mark, true);
          if (answer.result === "attended" || answer.result === "booked") sent += 1;
          // Someone ticked them first: they are in, which is what was meant. One taken back that
          // somebody has ticked since stays ticked, and is said.
          else if (!mark.came || answer.result !== "already") said.push(answer.message);
        } catch (error) {
          if (!hostRefused(error)) return;
          said.push(t("gym.roll.notSent"));
        }
        put(now.current.filter((one) => one !== mark));
      }
    } finally {
      sending.current = false;
      if (sent || said.length) {
        setMessage(
          [sent ? t("gym.roll.sent", { count: plural(sent, "tick") }) : "", ...said]
            .filter(Boolean)
            .join(" "),
        );
        await list.refetch?.();
      }
    }
  };
  const latest = useRef(send);
  latest.current = send;
  const { storage, onBack } = device;
  useEffect(() => {
    if (!storage || !account) return undefined;
    let here = true;
    void Promise.resolve()
      .then(() => storage.getItem(keptKey(account)))
      .then((raw) => {
        const read = readKept(raw);
        if (!here || !read.length) return;
        // One pressed before the device's answer was in stands over what it had kept.
        const pressed = now.current;
        now.current = [
          ...read.filter((one) => !pressed.some((p) => p.bookingId === one.bookingId)),
          ...pressed,
        ];
        setKept(now.current);
        void latest.current();
      })
      .catch(() => undefined);
    return () => {
      here = false;
      // Somebody else's list now, or none: what this one kept stays under their own name.
      now.current = [];
      setKept([]);
    };
  }, [storage, account]);
  const waiting = kept.length > 0;
  useEffect(() => {
    if (!waiting) return undefined;
    const again = setInterval(() => void latest.current(), RETRY_MS);
    const stop = onBack?.(() => void latest.current());
    return () => {
      clearInterval(again);
      stop?.();
    };
  }, [waiting, onBack]);

  const press = async (booking: Pick<OnRoll, "id" | "markedAt">, came: boolean) => {
    // Its last press is still on its way: the row says so, and takes no other until it is answered.
    if (flying.current.has(booking.id)) return;
    setMessage(null);
    const mark: KeptMark = {
      bookingId: booking.id,
      came,
      at: new Date().toISOString(),
      ...(!came && booking.markedAt ? { was: booking.markedAt } : {}),
    };
    // One still waiting to be sent, or no signal: kept in the order it was pressed.
    const queued = now.current.some((one) => one.bookingId === booking.id);
    if (queued || device.online?.() === false) {
      put(keepMark(now.current, mark));
      void send();
      return;
    }
    // Drawn as pressed at once, and as the host has it when it answers.
    flying.current.add(booking.id);
    now.current = [...now.current, mark];
    setKept(now.current);
    try {
      const answer = await tell(mark, false);
      if (answer.result !== "attended" && answer.result !== "booked") setMessage(answer.message);
      await list.refetch?.();
      flying.current.delete(booking.id);
      put(now.current.filter((one) => one !== mark));
    } catch (error) {
      flying.current.delete(booking.id);
      if (hostRefused(error)) {
        setMessage(t("gym.roll.notDone"));
        put(now.current.filter((one) => one !== mark));
      } else {
        // The host was not reached: it is kept as it was pressed.
        put(now.current);
      }
    }
  };
  return {
    list,
    bookings: withKept(list.data?.bookings ?? [], kept),
    /** How many ticks wait for a signal: one only on its way is not one of them. */
    waiting: kept.filter((one) => !flying.current.has(one.bookingId)).length,
    /** Whether a booking's last press is still on its way. */
    busy: (bookingId: string) => flying.current.has(bookingId),
    press,
    message,
    setMessage,
  };
}
