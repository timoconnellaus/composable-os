// File fields (ADR 0834, amended 2026-12-16): a field of type `file` holds a record file's id
// (`fil_…`), a photo or PDF a person uploaded, which the host attaches to the record when the value
// is written. The file then belongs to the record: its readers are exactly the record's (staff who
// may read it, at that moment), and it goes with the record. Its contract checks live here; the
// host's side is packages/core/src/records/record-files.ts.
//
// Declared `members` (stage 150, ADR 2100), it holds a member's file instead (`mfl_…`), a picture or
// a private file a customer adds from their own app: `shared` is seen by whoever may read the
// record, `private` by the person it belongs to and by staff who hold the permission `readers` names.
import type { ExtensionManifest, FieldManifest } from "./manifest.ts";

/** Who a member's file is for: whoever reads its record, or the person and the staff named. */
export const FILE_MEMBERS = ["shared", "private"] as const;
export type FileMembers = (typeof FILE_MEMBERS)[number];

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
 * and nothing of a text field's; a customer never writes one (no customer uploads a record file),
 * unless it is declared `members`, which the customer reads and its `readers` are held to;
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
      for (const key of ["members", "readers"] as const) {
        if (field[key] !== undefined) {
          contract(`fields.${target}.${name}.${key}`, `Only a file field declares ${key}`);
        }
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
        for (const key of ["members", "readers"] as const) {
          if (field[key] !== undefined) {
            contract(`${at}.${key}`, `Only a file field declares ${key}`);
          }
        }
        continue;
      }
      for (const key of [
        "many",
        "default",
        "defaultSetting",
        "track",
        "personApproves",
        "byLocation",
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
      if (field.members !== undefined) {
        checkMembersField(m, object, name, field, (key, message) =>
          contract(`${at}.${key}`, message),
        );
      } else if (field.readers !== undefined) {
        contract(`${at}.readers`, "Only a private file a customer adds names its readers");
      }
      if (object.customer?.write.includes(name) && field.members === undefined) {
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
    Object.values(object.fields).some((f) => f.type === "file" && f.members === undefined),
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

/** What a file field for members' files is held to (ADR 2100). */
function checkMembersField(
  m: ExtensionManifest,
  object: ExtensionManifest["objects"][string],
  name: string,
  field: FieldManifest,
  problem: (key: string, message: string) => void,
): void {
  if (field.agentReads !== undefined) {
    problem("agentReads", "No AI reads a customer's file: it takes no agentReads");
  }
  if (object.public?.read.includes(name)) {
    problem("members", "A customer's file has no public address: public.read may not name it");
  }
  if (field.members === "shared") {
    const readers = [object.customer, object.signedIn, object.customerVia];
    if (!readers.some((declared) => declared?.read.includes(name))) {
      problem(
        "members",
        `A shared file is on an object customers read, and its field with it: name "${name}" in customer.read, signedIn.read or customerVia.read`,
      );
    }
    if (field.readers !== undefined) {
      problem(
        "readers",
        "A shared file is seen by whoever may read its record: it names no readers",
      );
    }
    return;
  }
  if (!object.customer?.read.includes(name)) {
    problem(
      "members",
      `A private file is on an object that declares a customer, whose file it is: name "${name}" in customer.read`,
    );
  }
  for (const key of ["signedIn", "customerVia"] as const) {
    if (object[key]?.read.includes(name)) {
      problem("members", `A private file is its person's alone: ${key}.read may not name it`);
    }
  }
  // Every record private (ADR 2320): who reads the record is settled, so the file names nobody.
  if (object.customer?.private === true && field.readers !== undefined) {
    problem("readers", "Every record is private: its readers are the file's, so name none");
  }
  if (object.customer?.private === true) return;
  if (!field.readers || !(m.restricted ?? []).includes(field.readers)) {
    problem(
      "readers",
      "A private file names who among the staff may open it: one of this extension's restricted permissions (restricted)",
    );
  }
}
