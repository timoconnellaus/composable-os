import { jsonColumn } from "@composable-os/db";
import { channelsOf, essentialOf, type RoutineMailKindManifest } from "@composable-os/sdk";
import { sql } from "kysely";
import { extensionLabel } from "../extensions/label.ts";
import { inProductWords } from "../product.ts";
import { HOST_KINDS_EXTENSION, hostRoutineKinds } from "./host-kinds.ts";
import type { Db } from "./records.ts";
import { loadRoutineMailSettings, type RoutineMailSettings } from "./settings.ts";

// ---------------------------------------------------------------------------------------------
// The declared kinds

export interface RoutineKind {
  /** `<extension>.<kind>`. */
  id: string;
  extensionId: string;
  extensionLabel: string;
  name: string;
  spec: RoutineMailKindManifest;
  /** The kind's own switch. */
  on: boolean;
  /** The extension's routine email turned on by a human admin (D1). Always true for a host kind. */
  packOn: boolean;
  /** Declared by the host itself (ADR 0670): asked for by host code, off until an admin turns it on. */
  host: boolean;
  /**
   * Text and push, each declared by the kind and switched on by a human admin; email, unless one
   * switched it off for an optional kind that goes by text or push instead.
   */
  channels: { email: boolean; text: boolean; push: boolean };
}

/**
 * A kind's text and push: declared, and switched on in the settings. Its email is on unless the
 * settings switch it off, the kind is optional, and it still goes one other way.
 */
export function channelSwitches(
  id: string,
  spec: RoutineMailKindManifest,
  settings: RoutineMailSettings,
): { email: boolean; text: boolean; push: boolean } {
  const declared = new Set(channelsOf(spec));
  const on = settings.channels[id] ?? {};
  const text = declared.has("text") && on.text === true;
  const push = declared.has("push") && on.push === true;
  return { email: on.email !== false || essentialOf(spec) || !(text || push), text, push };
}

/** Every kind a shipped, active extension declares, and the host's own, with whether it is on now. */
export async function routineKinds(db: Db): Promise<RoutineKind[]> {
  const [rows, settings] = await Promise.all([
    // Only the label and the routine-mail kinds, not the whole manifest: this runs every minute
    // (the notifications step), and the packs' manifests are hundreds of kilobytes together.
    db
      .selectFrom("core_extensions")
      .select([
        "id",
        sql<string | null>`manifest ->> 'label'`.as("label"),
        sql<unknown>`manifest -> 'routineMail'`.as("routineMail"),
      ])
      .where("source", "=", "shipped")
      .where("status", "=", "active")
      .orderBy("id")
      .execute(),
    loadRoutineMailSettings(db),
  ]);
  const out: RoutineKind[] = [];
  for (const row of rows) {
    let manifest: { label?: string; routineMail?: Record<string, RoutineMailKindManifest> };
    try {
      manifest = {
        label: row.label ?? undefined,
        routineMail:
          row.routineMail == null
            ? undefined
            : jsonColumn<Record<string, RoutineMailKindManifest>>(row.routineMail),
      };
    } catch {
      continue;
    }
    for (const [name, spec] of Object.entries(inProductWords(manifest.routineMail ?? {}))) {
      const id = `${row.id}.${name}`;
      out.push({
        id,
        extensionId: row.id,
        extensionLabel: inProductWords(extensionLabel(manifest.label)),
        name,
        spec,
        on: settings.kinds[id] ?? spec.on !== false,
        packOn: settings.packs[row.id] === true,
        host: false,
        channels: channelSwitches(id, spec, settings),
      });
    }
  }
  for (const [name, declared] of hostRoutineKinds()) {
    const spec = inProductWords(declared);
    const id = `${HOST_KINDS_EXTENSION}.${name}`;
    out.push({
      id,
      extensionId: HOST_KINDS_EXTENSION,
      extensionLabel: "The host",
      name,
      spec,
      // Off until a human admin turns it on, whatever the declaration says (ADR 0670).
      on: settings.kinds[id] === true,
      packOn: true,
      host: true,
      channels: channelSwitches(id, spec, settings),
    });
  }
  return out;
}
