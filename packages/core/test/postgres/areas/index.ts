// Every area's list of test files on Postgres (stage 67 step 5, ./README.md). An area edits only
// its own file; this index is the foundation's.
import type { PostgresArea } from "./area.ts";
import { area as foundation } from "./foundation.ts";

export const POSTGRES_AREAS: Record<string, PostgresArea> = {
  foundation,
};
