// What a preset is (stage 79, ADR 1000): the menu of one kind of business, as a typed value in the
// repository. It says which places the business has and in what order, what each holds as tabs,
// which role sees which place, where each pack's settings and set-up lists sit in Settings, and
// the order and labels of a record page's tabs. It is named for a kind of business (`gym`,
// `crm`), never for a client. Its words and its structure are the preset's: nothing of it is stored
// per client (the owner withdrew a client's own words on 2026-12-01, ADR 1000 as amended).
//
// A preset names what packs offer; it declares nothing. The check (check.ts) holds it to what the
// release's packs really declare.
import type { CorePageId } from "./core-pages.ts";

/**
 * One thing a tab shows:
 *   - `screen`: a pack's staff screen, `<pack>/<key>` (`bookings/desk`; core's own is `core/desk`);
 *   - `list`: the list of one kind of record, `<pack>.<object>`, optionally opened on one of its
 *     pack's saved views (`view`, the view's key);
 *   - `core`: one of the host's own pages (`CORE_PAGES`).
 */
export type PlaceItem = { screen: string } | { list: string; view?: string } | { core: CorePageId };

/**
 * One tab of a place. Usually one item, named by `label` or, left out, by the item's own name
 * (the screen's label, the object's plural, the core page's label). A tab of several `parts` is
 * one tab showing them one under another, and needs a label ("To review": suggested contacts and
 * duplicates).
 */
export type PlaceTab = (PlaceItem & { label?: string }) | { label: string; parts: PlaceItem[] };

/** One place: an entry of the menu, in the business's words. */
export interface PresetPlace {
  /** The place's key in this preset: one camelCase word (`classes`, `myShifts`). */
  key: string;
  /** Its name in the menu, in the words of this kind of business: "Classes". */
  label: string;
  /** A lucide icon name: `calendar-days`. */
  icon: string;
  /**
   * A heading the menu shows over this place and the others that name it (an area of the
   * business: "Sales"). ADR 1000 decision 8: the format allows it and no preset uses it yet.
   */
  group?: string;
  /** Its tabs, in order. The first is what the menu entry opens. */
  holds: PlaceTab[];
}

/** What of Settings → Your business sits under one place. */
export interface PresetPlaceSettings {
  /** Packs whose typed settings are edited here. */
  packs?: string[];
  /** Lists set up here, `<pack>.<object>`: set-up objects, and lists that are set-up to this business. */
  lists?: string[];
}

/** One tab of a record page: a question about the record (U26). */
export interface PresetRecordTab {
  /** The tab key packs join (step 9). */
  key: string;
  label: string;
}

export interface Preset {
  /** `gym`, `crm`: what `COS_PRESET` names. */
  id: string;
  /** The kind of business, for an operator choosing one: "Gym". */
  label: string;
  /** The places, in menu order. A role's menu is some of these, in this order. */
  places: PresetPlace[];
  /**
   * Each role's menu, by role key: core's (`admin`, `member`, `viewer`) and pack role keys
   * (`coach`, `door`, `team`, `stockroom`; ADR 0990). The value is the place keys that role sees.
   * A place is still shown only when it holds something the person may open.
   */
  menus: Record<string, string[]>;
  /**
   * How a pack's suggested place key maps onto this preset's places, for a screen or a list the
   * preset does not hold (an uncovered pack's, an organisation's own extension's): suggested key
   * to place key. A suggested key that is a place's own key needs no entry.
   */
  absorbs?: Record<string, string>;
  /** Where each pack's settings and set-up lists sit in Settings → Your business, by place key. */
  settings?: Record<string, PresetPlaceSettings>;
  /**
   * The packs this preset answers for. For each, every screen and list that suggests a place,
   * every set-up list and the pack's settings must be held here or named in `leaves`: a pack that
   * adds a screen fails the check until the preset says where it goes.
   */
  covers: string[];
  /**
   * What a covered pack offers that this preset puts in no place, reached by links and search
   * only: `<pack>/<screen>` or `<pack>.<object>`.
   */
  leaves?: string[];
  /**
   * The order and labels of a record page's tabs, by object (`person`, `<pack>.<object>`): each a
   * tab key core or packs name (step 9). A page the preset orders lists every key core and its
   * covered packs add to it; a key an uncovered pack brings follows, labelled by its words.
   */
  recordTabs?: Record<string, PresetRecordTab[]>;
}

/** Declares a preset. The check, not this, holds it to the packs. */
export function definePreset<const P extends Preset>(preset: P): P {
  return preset;
}

/** The items of a tab, whether it has one or several parts. */
export function tabItems(tab: PlaceTab): PlaceItem[] {
  return "parts" in tab ? tab.parts : [tab];
}

/** An item as one string, for messages and for telling two apart: `screen bookings/desk`. */
export function itemRef(item: PlaceItem): string {
  if ("screen" in item) return `screen ${item.screen}`;
  if ("list" in item) return `list ${item.list}`;
  return `core ${item.core}`;
}

/** The place of this preset a pack's suggested key lands in, or null when it has none for it. */
export function placeForSuggestion(preset: Preset, suggested: string): string | null {
  const key = preset.absorbs?.[suggested] ?? suggested;
  return preset.places.some((p) => p.key === key) ? key : null;
}
