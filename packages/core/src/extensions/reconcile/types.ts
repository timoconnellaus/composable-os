// What a reconcile plan is made of (ADR 0024): the changes, the issues and the plan itself.
// Split out of `../reconciler.ts`, which still exports each of these.
import type { CompiledQuery } from "kysely";
import type { SchemaState } from "../schema.ts";

export const HIDDEN_RETENTION_DAYS = 30;

export type SchemaChangeKind =
  | "create_object"
  | "rename_object"
  | "hide_object"
  | "restore_object"
  | "update_object"
  | "add_field"
  | "rename_field"
  | "hide_field"
  | "restore_field"
  | "update_field"
  | "change_type"
  | "drop_field"
  | "drop_object"
  | "add_index"
  | "drop_index"
  | "seed_records"
  | "skip_claims"
  | "fill_main_location"
  | "carry_parties";

export interface SchemaChange {
  kind: SchemaChangeKind;
  object: string;
  field?: string;
  from?: string;
  detail?: string;
}

export interface ReconcileIssue {
  code:
    | "lossy_type_change"
    | "rename_conflict"
    | "hidden_conflict"
    | "unknown_target"
    | "formula"
    | "foreign_object"
    | "seed"
    | "unique_conflict"
    | "code_word_conflict"
    | "unique_fold_rows"
    | "claims_conflict"
    | "grants_conflict"
    | "staffed_conflict"
    | "occupies_conflict"
    | "agree_conflict"
    | "stock_change"
    | "restricted_change"
    | "parties_carry";
  path: string;
  message: string;
  suggestion?: string;
}

export interface ReconcilePlan {
  extension: string;
  /** The schema DDL, in order (drop views → tables and columns → create views). For display. */
  ddl: string[];
  /** Everything to run in one batch: DDL and state-row writes. */
  statements: CompiledQuery[];
  changes: SchemaChange[];
  /** Refusals. A plan with issues must not be applied. */
  issues: ReconcileIssue[];
  /** The schema state after the plan. */
  next: SchemaState;
  /**
   * The located columns this plan fills with the main location (ADR 0911): `added` when the
   * column is new in this plan (every row is filled), else a field newly declared located (its
   * empty rows are).
   */
  locationFills?: LocationFill[];
}

/** A located column a plan fills with the main location (ADR 0911). */
export interface LocationFill {
  object: string;
  field: string;
  table: string;
  column: string;
  added: boolean;
}
