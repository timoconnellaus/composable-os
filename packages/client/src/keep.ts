// The last answer an app read, kept on the device for when there is no signal (stages 142 and 156).
// The app gives the storage and takes it all away when the person signs out: what is kept is one
// person's, and nobody is shown another's.
import { ApiError } from "./errors.ts";

/** Somewhere to keep the last answers: AsyncStorage's shape, and localStorage's. */
export interface DeviceStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem(key: string): void | Promise<void>;
}

/** Where an app keeps an answer. */
export interface DeviceKeep {
  storage: DeviceStorage;
  /** The storage key: one for each signed-in person and host, so nobody is shown another's. */
  key: string;
}

/** The host judged the call and turned it down (signed out, not allowed): nothing kept is shown. */
export const hostRefused = (error: unknown) =>
  error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 429;

/**
 * One read, kept on the device when it answers, and answered from the device when the host cannot
 * be reached: `keptAt` then says since when. A refusal is a refusal, never answered from what was
 * kept.
 */
export async function readKeeping<Answer extends object>(
  read: () => Promise<Answer>,
  { storage, key }: DeviceKeep,
): Promise<Answer & { keptAt: string | null }> {
  let answer: Answer;
  try {
    answer = await read();
  } catch (error) {
    if (hostRefused(error)) throw error;
    let kept: { at?: unknown; answer?: unknown } | null = null;
    try {
      kept = JSON.parse((await storage.getItem(key)) ?? "null");
    } catch {
      // Nothing that can be read is kept.
    }
    if (typeof kept?.at !== "string" || !kept.answer) throw error;
    return { ...(kept.answer as Answer), keptAt: kept.at };
  }
  try {
    await storage.setItem(key, JSON.stringify({ at: new Date().toISOString(), answer }));
  } catch {
    // A device with no room keeps nothing; what was just read is still shown.
  }
  return { ...answer, keptAt: null };
}
