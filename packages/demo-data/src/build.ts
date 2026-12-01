// Helpers a dataset is written with: record imports in batches of what `record.import` takes,
// one step per batch, each record keyed so a re-run creates nothing twice.
import type { DemoStep } from "./types.ts";

/** What one `record.import` call takes (core's IMPORT_BATCH_MAX). */
export const IMPORT_BATCH = 25;

export interface ImportRecord {
  key: string;
  values: Record<string, unknown>;
}

/** `record.import` steps for `object`'s records, in batches; each record is made under its key. */
export function imports(
  object: string,
  records: readonly ImportRecord[],
  options: { at?: string } = {},
): DemoStep[] {
  const steps: DemoStep[] = [];
  for (let i = 0; i < records.length; i += IMPORT_BATCH) {
    const batch = records.slice(i, i + IMPORT_BATCH);
    steps.push({
      key: `import:${object}:${batch[0]?.key}`,
      op: "record.import",
      input: { object, records: batch },
      makes: { object },
      ...(options.at ? { at: options.at } : {}),
    });
  }
  return steps;
}

/** Leaves out undefined values, so an input carries only what was given. */
export function defined<T extends Record<string, unknown>>(values: T): T {
  return Object.fromEntries(Object.entries(values).filter(([, v]) => v !== undefined)) as T;
}
