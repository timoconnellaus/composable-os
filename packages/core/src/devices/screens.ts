// Screens (stage 83 step 4; ADRs 1030 and 1032): an enrolled device of use `screen`, the TV on a
// wall, and the views packs declare for it (`screenViews`).
//
// What a screen shows is one row of state on the device (`showing`, migration 1630): a view key
// (`<pack>.<view>`) and its arguments. Staff set it (`screen.show`); since 2026-12-09 the screen may
// also set it itself, for a view that declares `selfSelect` (`screen.select`, the TV's remote:
// ADR 0781's note of that date). The device check (caller.ts) holds the screen to it on every call:
// `device.heartbeat`, `screen.current`, `screen.select`, and the read tool of the view it shows,
// called with exactly the arguments it shows; and, when a view runs over it (`over`, migration
// 1880: a timer over a class's program), that view's read with exactly its arguments. Nothing else.
//
// A view's arguments are its read tool's input: the host parses them with that tool's own schema,
// and keeps what the parse gave, so the screen sends back exactly what it was told it shows.
import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import type { ExtensionManifest, ScreenViewManifest } from "@composable-os/sdk";
import type { Kysely } from "kysely";
import { ValidationError } from "../errors.ts";
import { resolveExtensionOperation } from "../extensions/tools.ts";
import { inProductWords } from "../product.ts";

export { screenTopic } from "../live/topics.ts";

type Db = Kysely<CoreDatabase>;

/** The core operations a screen reaches whatever it shows. */
export const SCREEN_CORE: readonly string[] = [
  "device.heartbeat",
  "screen.current",
  "screen.select",
  // The pictures its slides name (issue #851): the slide's frame loads nothing itself.
  "screen.picture",
];

/** A view's key: `<pack>.<view>`. */
export const SCREEN_VIEW_KEY_RE = /^([a-z][a-z0-9]{1,29})\.([a-z][a-zA-Z0-9]{0,39})$/;

/** A view as an installed, active, shipped pack declares it now. */
export interface ScreenView {
  /** `<pack>.<view>`. */
  readonly key: string;
  readonly extension: string;
  readonly label: string;
  readonly description: string | null;
  /** The web block that draws it, and the component it exports. */
  readonly block: string;
  readonly export: string;
  /** The read tool's operation, `x.<pack>.<tool>`. */
  readonly read: string;
  /** The screen may choose it itself. */
  readonly selfSelect: boolean;
  /** It may run over the view the screen shows (a timer; migration 1880). */
  readonly over: boolean;
}

function viewOf(extension: string, local: string, view: ScreenViewManifest): ScreenView {
  return Object.freeze({
    key: `${extension}.${local}`,
    extension,
    label: view.label,
    description: view.description ?? null,
    block: view.block,
    export: view.export,
    read: `x.${extension}.${view.read}`,
    selfSelect: view.selfSelect === true,
    over: view.over === true && view.selfSelect === true,
  });
}

/** A pack's manifest: SQLite's text, or Postgres's `jsonb` as the driver parsed it. */
function parseManifest(value: unknown): Partial<ExtensionManifest> | null {
  try {
    return inProductWords(jsonColumn<Partial<ExtensionManifest>>(value));
  } catch {
    return null;
  }
}

/**
 * The view `key` an installed, active, shipped pack declares now, or null (fail closed: a view of
 * a disabled, removed, runtime or changed pack shows nothing). One read, by primary key.
 */
export async function loadScreenView(db: Db, key: string): Promise<ScreenView | null> {
  const match = SCREEN_VIEW_KEY_RE.exec(key);
  if (!match) return null;
  const extension = match[1] as string;
  const local = match[2] as string;
  const row = await db
    .selectFrom("core_extensions")
    .select(["manifest", "status", "source"])
    .where("id", "=", extension)
    .executeTakeFirst();
  if (!row?.manifest || row.status !== "active" || row.source !== "shipped") return null;
  const views = parseManifest(row.manifest)?.screenViews ?? {};
  const view = Object.hasOwn(views, local) ? views[local] : undefined;
  return view ? viewOf(extension, local, view) : null;
}

/** Every view installed, active, shipped packs declare now, by key. */
export async function listScreenViews(db: Db): Promise<ScreenView[]> {
  const rows = await db
    .selectFrom("core_extensions")
    .select(["id", "manifest"])
    .where("status", "=", "active")
    .where("source", "=", "shipped")
    .execute();
  return rows
    .flatMap((row) =>
      Object.entries(parseManifest(row.manifest)?.screenViews ?? {}).map(([local, view]) =>
        viewOf(row.id, local, view),
      ),
    )
    .sort((a, b) => a.key.localeCompare(b.key));
}

/** JSON with its object keys sorted, so two equal argument sets compare as equal text. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort()
        .map((k) => [k, sortKeys((value as Record<string, unknown>)[k])]),
    );
  }
  return value;
}

/** The most a view's arguments may take, as JSON (the column's own bound). */
export const SCREEN_ARGS_MAX = 4000;

/**
 * A view's arguments, parsed with its read tool's input (what the screen will send it), as the
 * canonical JSON the device keeps; or a validation error naming the view.
 */
export async function parseViewArgs(db: Db, view: ScreenView, args: unknown): Promise<string> {
  const op = await resolveExtensionOperation(db, view.read);
  if (!op) {
    throw new ValidationError(`The view ${view.key} has no read tool installed`, {
      field: "view",
      rule: "screen_view",
    });
  }
  const parsed = op.input.safeParse(args ?? {});
  if (!parsed.success) {
    throw new ValidationError(`These are not the arguments ${view.key} takes`, {
      field: "args",
      rule: "screen_args",
      issues: parsed.error.issues,
    });
  }
  const json = canonicalJson(parsed.data ?? {});
  if (json.length > SCREEN_ARGS_MAX || !json.startsWith("{")) {
    throw new ValidationError(`The arguments of ${view.key} are too long, or not an object`, {
      field: "args",
      rule: "screen_args",
    });
  }
  return json;
}
