// The numbers a business's own words state (stage 179, ADR 2392): `{free cancel time}` in a house
// rule, a "Good to know" line or a paper people sign is the setting's number, so a change to the
// setting changes the words. A pack names its settings that may be stated (`says`); the host answers
// what they say now, for everything or for one record that has a number of its own.
import { type CoreDatabase, jsonColumn } from "@composable-os/db";
import { type SaidNumber, type SettingManifest, saidAs } from "@composable-os/sdk";
import { type Kysely, sql } from "kysely";
import { valuesAt } from "../locations/values.ts";
import { extensionSettingValues } from "../records/windows.ts";
import type { BringSource } from "./gear.ts";

type Says = NonNullable<SettingManifest["says"]>;

const numberIn = (value: unknown): number | null => {
  const n = typeof value === "string" && value.trim() ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

/** The label as a person reads it: a setting's "Late cancel from (minutes before)" without its unit. */
const plain = (label: string) => label.replace(/\s*\([^)]*\)\s*$/, "");

/**
 * Every number that can be stated and what it says now. `of`: records with numbers of their own,
 * the first that has one winning (a class type's own free cancel time on its page). `location`: where
 * it is said of, whose own settings come before the usual ones (ADR 2280); the records are given as
 * they are there.
 */
export async function numbersSaid(
  db: Kysely<CoreDatabase>,
  of: readonly Pick<BringSource, "object" | "values">[] = [],
  location: string | null = null,
): Promise<SaidNumber[]> {
  const rows = await db
    .selectFrom("core_extensions")
    .select(["id", sql<unknown>`manifest -> 'settings'`.as("settings")])
    .where("status", "=", "active")
    .orderBy("id")
    .execute();
  const out = new Map<string, SaidNumber>();
  for (const row of rows) {
    const declared =
      row.settings == null
        ? {}
        : jsonColumn<Record<string, { label: string; says?: Says }>>(row.settings);
    const said = Object.entries(declared).filter(
      (entry): entry is [string, { label: string; says: Says }] => Boolean(entry[1].says),
    );
    if (!said.length) continue;
    const values = {
      ...(await extensionSettingValues(db, row.id)),
      ...(await valuesAt(db, { owner: row.id, record: "" }, location)),
    };
    for (const [name, { label, says }] of said) {
      if (out.has(says.name)) continue;
      let value: number | null = null;
      for (const record of of) {
        const field = says.fields?.find(
          (f) => `${row.id}.${f.split(".")[0]}` === record.object.name,
        );
        value ??= field ? numberIn(record.values[field.split(".")[1] as string]) : null;
      }
      value ??= numberIn(values[name]);
      if (value === null) continue;
      out.set(says.name, { name: says.name, words: saidAs(value, says.as), label: plain(label) });
    }
  }
  return [...out.values()];
}
