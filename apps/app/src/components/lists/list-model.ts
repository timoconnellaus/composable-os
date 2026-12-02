// What an object's list draws, from its role (stage 86 Part G, ADR 1080, U28): a `work` object's
// queue, a `library` object's library (and a `sold` object's catalogue, once its editor is built),
// a `scheduled` object's week calendar, a `log`'s read-only list, and the generic list for `setup`
// and for core objects. The queue's
// grouping and order, the library's filters and their counts, what a duplicate copies, which
// objects use a record ("Used in") and which logs are made on it ("Add a guest"). All of it reads
// the host's answer (`schema.objects`, `record.list`, `record.groups`); nothing here decides what
// a person may see or do. Pure, so it is tested without a browser.
import { SOLD_WAITING_FOR_EDITOR } from "@composable-os/sdk";
import type {
  Facet as SdkFacet,
  MadeOn as SdkMadeOn,
  UseOf as SdkUseOf,
} from "@composable-os/sdk/lists";
import type { FieldInfo, ObjectInfo } from "#/lib/schema";
import { queueField } from "#/lib/slice-map";

// ---------------------------------------------------------------------------------------------
// Which part a list is.

/** The part an object's list route draws. */
export type ListPart = "queue" | "library" | "calendar" | "generic" | "log";

/** What of the URL decides the part: a view type other than the table, or `table` asked for. */
export interface PartSearch {
  vt?: string | undefined;
  table?: boolean | undefined;
}

/**
 * The part `info`'s list draws (Part G). A core object (no role) and a set-up object keep the
 * generic list; a log is the generic list, read-only, with no New button (U31). A work object is
 * its queue when its waiting states can be read from a field (its states, or `queue.field`): a
 * deal, whose queue waits on stage types, keeps its board. A sold object is its catalogue (the
 * library) once its sell editor is built; until then (`SOLD_WAITING_FOR_EDITOR`), and for a
 * child edited inside its parent (`partOf`), today's screens. A scheduled object (a class, an
 * appointment) opens on its week calendar, on today: the generic list's calendar, until its
 * pack's own calendar with its roll is built. A board, a calendar or a gallery the URL names (a
 * saved view's), or the table asked for (`?table=1`), is the generic list.
 */
export function listPart(
  info: Pick<ObjectInfo, "name" | "role" | "partOf" | "queue" | "states"> &
    Partial<Pick<ObjectInfo, "layouts">>,
  search: PartSearch = {},
): ListPart {
  const role = info.role;
  if (role === "log") return "log";
  if (!role || role === "setup") return "generic";
  if (search.table || search.vt) return "generic";
  if (role === "scheduled") return info.layouts?.calendar ? "calendar" : "generic";
  if (role === "work") return info.queue && queueField(info) ? "queue" : "generic";
  if (role === "library") return "library";
  // sold
  if (info.partOf || SOLD_WAITING_FOR_EDITOR.includes(info.name)) return "generic";
  return "library";
}

// ---------------------------------------------------------------------------------------------
// The queue and the library's models are the SDK's (`@composable-os/sdk/lists`), so a pack's own
// screen reads them through `@composable-os/client` and draws the same queue and library. Here
// they are named with the app's own types.

export {
  type Choice,
  type Chosen,
  choicesOf,
  daysWaited,
  duplicateValues,
  type FacetCount,
  facetCounts,
  facetFilter,
  facetsOf,
  filterOfUse,
  groupQueue,
  hasNewButton,
  type LibraryQuery,
  libraryFilter,
  madeOn,
  NONE,
  pictureField,
  type QueueGroup,
  type QueueMode,
  type QueueModel,
  queueModel,
  queueQuery,
  rowDetailFields,
  thumbnailOf,
  usesOf,
} from "@composable-os/sdk/lists";

/** A filter a library offers (L1), over the app's fields. */
export type Facet = SdkFacet<FieldInfo>;
/** A relation of another object to this one: where a record of it may be used. */
export type UseOf = SdkUseOf<ObjectInfo>;
/** A log made by hand on a record's page: the object and the relation its form fills. */
export type MadeOn = SdkMadeOn<ObjectInfo>;
