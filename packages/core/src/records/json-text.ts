// A JSON array of text (or numbers) as rows with one column, `value`, for a FROM or a JOIN
// (stage 67 step 5): Postgres's `jsonb_array_elements_text`, whose element is text.
// `jsonRows` (`@composable-os/db`) is for an array of objects read with `->>`.
import { type RawBuilder, sql } from "kysely";

/** `values`, or their JSON, as rows of `value` (text): alias it with `.as("r")`, read `r.value`. */
export function textRows(
  values: readonly (string | number)[] | string,
): RawBuilder<{ value: string }> {
  const json = typeof values === "string" ? values : JSON.stringify(values);
  return sql`(SELECT t.value FROM jsonb_array_elements_text(CAST(${json} AS jsonb)) AS t(value))`;
}
