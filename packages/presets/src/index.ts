// Presets (stage 79, ADR 1000): the menu of one kind of business, in code. The host reads the
// client's preset (`COS_PRESET`, step 4) per request; the app renders what `places.mine` gives it
// (step 5). Nothing here is stored per client.
import { crm } from "./crm.ts";
import { gym } from "./gym.ts";
import type { Preset } from "./preset.ts";

export { type Catalog, catalogOf, type PackFacts, packFacts } from "./catalog.ts";
export { checkPreset, type PresetIssue } from "./check.ts";
export {
  CORE_PAGES,
  CORE_RECORD_SECTIONS,
  CORE_ROLE_KEYS,
  CORE_SCREEN_KEYS,
  CORE_SCREEN_PACK,
  type CorePageId,
  type CoreRecordSection,
  coreRecordSections,
} from "./core-pages.ts";
export { crm } from "./crm.ts";
export { gym } from "./gym.ts";
export {
  definePreset,
  itemRef,
  type PlaceItem,
  type PlaceTab,
  type Preset,
  type PresetPlace,
  type PresetPlaceSettings,
  type PresetRecordTab,
  placeForSuggestion,
  tabItems,
} from "./preset.ts";

/** Every preset the release ships, by id: what `COS_PRESET` may name. */
export const PRESETS: Readonly<Record<string, Preset>> = Object.freeze({
  [gym.id]: gym,
  [crm.id]: crm,
});

/** The ids `COS_PRESET` accepts, sorted. */
export const PRESET_IDS: readonly string[] = Object.keys(PRESETS).sort();

/** The preset `id` names, or null when no preset has that id. */
export function presetById(id: string | null | undefined): Preset | null {
  return id && Object.hasOwn(PRESETS, id) ? (PRESETS[id] as Preset) : null;
}
