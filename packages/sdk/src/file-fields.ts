// File fields (ADR 0834, amended 2026-12-16): a field of type `file` holds a record file's id
// (`fil_…`), a photo or PDF a person uploaded, which the host attaches to the record when the value
// is written. The file then belongs to the record: its readers are exactly the record's (staff who
// may read it, at that moment), and it goes with the record. Its contract checks live here; the
// host's side is packages/core/src/records/record-files.ts.
import type { ExtensionManifest, FieldManifest } from "./manifest.ts";

/** Where an agent may read a file field's bytes: on a test environment only (ADR 1332). */
export const FILE_AGENT_READS = ["testEnvironment"] as const;
export type FileAgentReads = (typeof FILE_AGENT_READS)[number];

/** Whether `field` is a file field an agent may read on a test environment. */
export function agentReadsOnTest(field: Pick<FieldManifest, "type" | "agentReads">): boolean {
  return field.type === "file" && field.agentReads === "testEnvironment";
}

/**
 * Reports problems with file fields through `contract`: each is a field of one of the extension's
 * own objects (a file belongs to the record it was attached to), single-valued, with no default
 * and nothing of a text field's; a customer never writes one (no customer uploads a record file);
 * no title, index or uniqueness rule names one; `agentReads` is a file field's alone; and a role
 * that uploads is of an extension with one.
 */
export function checkFileFields(
  m: ExtensionManifest,
  contract: (path: string, message: string) => void,
): void {
  for (const [target, fields] of Object.entries(m.fields)) {
    for (const [name, field] of Object.entries(fields)) {
      if (field.type === "file") {
        contract(
          `fields.${target}.${name}.type`,
          "A file field is a field of one of this extension's own objects, never one added to another object",
        );
      }
      if (field.agentReads !== undefined) {
        contract(`fields.${target}.${name}.agentReads`, "Only a file field declares agentReads");
      }
    }
  }
  for (const [objectName, object] of Object.entries(m.objects)) {
    const path = `objects.${objectName}`;
    for (const [name, field] of Object.entries(object.fields)) {
      const at = `${path}.fields.${name}`;
      if (field.type !== "file") {
        if (field.agentReads !== undefined) {
          contract(`${at}.agentReads`, "Only a file field declares agentReads");
        }
        continue;
      }
      for (const key of [
        "many",
        "default",
        "defaultSetting",
        "track",
        "personApproves",
        "restricted",
        "options",
        "format",
        "to",
        "schema",
        "maxBytes",
        "paths",
        "snapshotOf",
      ] as const) {
        if (field[key] !== undefined) {
          contract(
            `${at}.${key}`,
            `A file field takes no ${key}: it holds one uploaded file's id, set when it is written`,
          );
        }
      }
      if (object.titleField === name) {
        contract(`${path}.titleField`, "A file field is not a record's title");
      }
      if (object.customer?.write.includes(name)) {
        contract(
          `${path}.customer.write`,
          `"${name}" is a file field: a customer does not upload a record's files`,
        );
      }
      for (const [i, index] of (object.indexes ?? []).entries()) {
        if (index.includes(name)) {
          contract(`${path}.indexes.${i}`, `"${name}" is a file field: it is not indexed`);
        }
      }
    }
  }
  // A role that uploads (ADR 0834, amended 2026-12-23) does so for a file field of this
  // extension: with none, nothing could take what its holder uploaded.
  const takesFiles = Object.values(m.objects).some((object) =>
    Object.values(object.fields).some((f) => f.type === "file"),
  );
  // Or for its holder's own certificates (ADR 2460), which the pack with the roster's rules asks for.
  const takesCertificates = m.staffing?.settings?.certificateRule !== undefined;
  for (const [key, role] of Object.entries(m.roles ?? {})) {
    if (role.uploads === true && !takesFiles && !takesCertificates) {
      contract(
        `roles.${key}.uploads`,
        "A role that uploads needs an object of this extension with a file field: the file goes on its record",
      );
    }
  }
}
