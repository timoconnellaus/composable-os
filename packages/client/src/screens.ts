/**
 * Where a pack's staff screen may send someone (stage 96 step 7): the admin gives a screen these
 * as its `links` prop, so a block opens a class, its pack's other screens or a record's page
 * without knowing the admin's routes. The addresses are the admin's; the host still decides what
 * each shows and to whom (ADR 0660).
 */
export interface ScreenLinks {
  /** The address of one of this pack's screens, on a record when given (`?record=`). */
  screen(key: string, record?: string): string;
  /** The address of a record's page. */
  record(object: string, id: string): string;
  /** The address of an object's list (a class's settings: `bookings.class`). */
  list(object: string): string;
  /** Goes to an address these gave, in the admin. */
  go(href: string): void;
  /**
   * Reads again what the page's other screens show, for one that has found it out of date (a write
   * does so by itself). Not there in an app that shows one screen at a time.
   */
  refresh?(): Promise<void>;
}
