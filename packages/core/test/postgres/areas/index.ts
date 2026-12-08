// Every area's list of test files on Postgres (stage 67 step 5, ./README.md). An area edits only
// its own file; this index is the foundation's, and lists every area once.

import { area as ai } from "./ai.ts";
import type { PostgresArea } from "./area.ts";
import { area as bookings } from "./bookings.ts";
import { area as commerce } from "./commerce.ts";
import { area as extensions } from "./extensions.ts";
import { area as finance } from "./finance.ts";
import { area as foundation } from "./foundation.ts";
import { area as messaging } from "./messaging.ts";
import { area as outside } from "./outside.ts";
import { area as platform } from "./platform.ts";
import { area as records } from "./records.ts";
import { area as staffing } from "./staffing.ts";

export const POSTGRES_AREAS: Record<string, PostgresArea> = {
  foundation,
  records,
  staffing,
  commerce,
  finance,
  outside,
  bookings,
  ai,
  messaging,
  extensions,
  platform,
};
