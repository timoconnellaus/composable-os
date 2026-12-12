// The Postgres files the operator's Worker carries (stage 67 step 11): the baseline a client's
// schema is made from and the registry's schema, bundled as text (wrangler.jsonc's `Text` rule for
// `.sql`), since a Worker reads no file. The order a schema is built in is `baselineFrom`'s
// (packages/db/postgres/README.md); a new file of triggers in packages/db/postgres/triggers is added
// here too, and `baselineFrom` refuses a baseline without the base files.

import baselineSql from "@composable-os/db/postgres/baseline.sql";
import registrySql from "@composable-os/db/postgres/registry.sql";
import searchSql from "@composable-os/db/postgres/search.sql";
import seedsSql from "@composable-os/db/postgres/seeds.sql";
import agreements from "@composable-os/db/postgres/triggers/agreements.sql";
import audit from "@composable-os/db/postgres/triggers/audit.sql";
import capacity from "@composable-os/db/postgres/triggers/capacity.sql";
import checklists from "@composable-os/db/postgres/triggers/checklists.sql";
import commerce from "@composable-os/db/postgres/triggers/commerce.sql";
import content from "@composable-os/db/postgres/triggers/content.sql";
import finance from "@composable-os/db/postgres/triggers/finance.sql";
import records from "@composable-os/db/postgres/triggers/records.sql";
import rostering from "@composable-os/db/postgres/triggers/rostering.sql";
import subscriptions from "@composable-os/db/postgres/triggers/subscriptions.sql";
import viewsSql from "@composable-os/db/postgres/views.sql";
import type { PostgresBaseline } from "@composable-os/db/postgres-files";
import { baselineFrom } from "@composable-os/db/postgres-files";

/** Every file by its name under packages/db/postgres, as `baselineFrom` reads them. */
export const POSTGRES_FILES: Readonly<Record<string, string>> = {
  "baseline.sql": baselineSql,
  "seeds.sql": seedsSql,
  "search.sql": searchSql,
  "views.sql": viewsSql,
  "triggers/agreements.sql": agreements,
  "triggers/audit.sql": audit,
  "triggers/capacity.sql": capacity,
  "triggers/checklists.sql": checklists,
  "triggers/commerce.sql": commerce,
  "triggers/content.sql": content,
  "triggers/finance.sql": finance,
  "triggers/records.sql": records,
  "triggers/rostering.sql": rostering,
  "triggers/subscriptions.sql": subscriptions,
};

let baseline: PostgresBaseline | undefined;

/** What the operator's Worker makes a client's schema and the registry from, split once. */
export function postgresFiles(): { baseline: PostgresBaseline; registrySql: string } {
  baseline ??= baselineFrom(POSTGRES_FILES);
  return { baseline, registrySql };
}
