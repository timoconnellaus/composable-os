// Names: the patterns, reserved names and core object names a manifest is checked against. Part of the extension manifest (`../manifest.ts`).

import type { FieldTypeName } from "../field-types.ts";
import { LOCATION_OBJECT } from "../located.ts";
import { PROOF_OBJECT } from "../who-can.ts";

export const EXTENSION_ID_RE = /^[a-z][a-z0-9]{1,29}$/;
export const OBJECT_NAME_RE = /^[a-z][a-z0-9]{0,29}$/;
export const FIELD_NAME_RE = /^[a-z][a-zA-Z0-9]{0,39}$/;
export const TOOL_NAME_RE = /^[a-z][a-zA-Z0-9]{0,39}$/;
export const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
export const OPERATION_RE = /^[a-z][a-zA-Z0-9]*(\.[a-z][a-zA-Z0-9]*)+$/;

/** Core objects extension fields can target, and which extension objects may not be named. */
export const CORE_OBJECT_NAMES = ["person", "organisation", "activity", "task"] as const;
export const RESERVED_OBJECT_NAMES = new Set([
  ...CORE_OBJECT_NAMES,
  "affiliation",
  "user",
  "users",
  "tag",
  "tags",
  "view",
  "audit",
  "record",
]);
export const RESERVED_EXTENSION_IDS = new Set([
  "core",
  "ops",
  "rec",
  "x",
  "sdk",
  "system",
  "host",
  "record",
  "extension",
]);
/** Field names every record already has. */
export const RESERVED_FIELD_NAMES = new Set([
  "id",
  "createdAt",
  "updatedAt",
  "deletedAt",
  "createdBy",
  "deletedBy",
  "tags",
]);
// The record's own times: fields every record has, set by the host, that a customer
// declaration's read may list beside its own fields (when their record was made or changed).
export const CUSTOMER_READ_HOST_FIELDS: ReadonlySet<string> = new Set(["createdAt", "updatedAt"]);
/** Operation prefixes no extension may be granted. */
export const FORBIDDEN_OPERATION_PREFIXES = ["extension.", "policy.", "user.", "audit."] as const;
export const TEXT_LIKE: FieldTypeName[] = ["text", "email", "phone", "url", "select"];
/** Objects relations may point at. */
export const RELATION_CORE_TARGETS = [
  "person",
  "organisation",
  "task",
  LOCATION_OBJECT,
  PROOF_OBJECT,
] as const;
