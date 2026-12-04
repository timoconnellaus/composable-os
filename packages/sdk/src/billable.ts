// The `billable` declaration (stage 39 step 8, ADR 0757): an object's records are lines an invoice
// can take, once. It is the seam between a pack that keeps lines (Jobs: a job's estimate,
// variation, material and labour lines) and stage 35's invoices, so neither writes the other's
// records and no line is billed twice. Its manifest schema and contract checks live here; the
// host's side (the claim, refused by the database when a line is taken twice, and the invoice
// operations that take, bill and release lines) is packages/core/src/invoices/billable.ts.
import { z } from "zod";
import type { ExtensionManifest, FieldManifest, ObjectManifest } from "./manifest.ts";
import { moveOrigins } from "./states.ts";

/**
 * This object's records are lines an invoice can take (ADR 0757): a job's lines. Staff with the
 * invoice permission and `permission` put them on a draft invoice ("Invoice this job",
 * `invoice.fromRecord`, or one at a time, `invoice.addLine`); the host writes the invoice line from
 * the record and claims the record in the same batch, so two drafts never hold one record (the
 * database refuses the second). Issuing the invoice moves the record to `billed`; voiding it, or a
 * credit note for the whole line, moves it back to `claimable`. Whole records only: no part of a
 * line is billed.
 *
 * - `of`: a relation (one record) of this object to another of this extension's objects: what the
 *   lines belong to (the job). An invoice made from it is about that record.
 * - `billTo`: relation fields of that record: the Person billed (`person`, a relation to a person)
 *   and, when set, the Organisation (`organisation`), with the Person as its contact.
 * - `invoicedAt` (optional): a read-only datetime field of that record. The host sets it when an
 *   invoice holding one of its lines is issued (if it is empty), and clears it once no issued
 *   invoice that is not void or credited in full holds any of them.
 * - `description`, `quantity`, `unit` (optional), `unitPrice`, `taxCode` (optional): this object's
 *   fields the invoice line is written from. `unitPrice` (a currency or number field) is the price
 *   of one before tax, in the currency's major unit; `taxCode` names one of the business's tax
 *   rates (its key), the default rate when it names none.
 * - `claimable`, `billed`: states of this object's `states`. Only a record in `claimable` is taken.
 *   Both moves between them must be the host's (`by` includes `host`). While a record is on an
 *   invoice, no write moves it out of `claimable` but the host's move to `billed`.
 * - `invoice`: a read-only text field of this object the host sets to the invoice holding the
 *   record, and clears when it is released. Nobody else writes it, the extension's own code
 *   included. Its own screens and tools read it ("on a draft invoice").
 * - `takes` (optional): which records may be taken, by a select field of the record they belong
 *   to. `by` is that select field, `field` a select field of this object, and `when` maps each
 *   value of `by` to the values of `field` taken (a fixed-price job's estimate and variation
 *   lines; a time and materials job's labour and material lines). A value `when` does not name
 *   takes nothing.
 * - `permission`: a restricted permission of this extension's tools (ADR 0625), needed besides the
 *   invoice permission to put these records on an invoice (who sees prices): an admin holds it,
 *   anyone else by an admin's grant.
 *
 * Only shipped packs and the org's own extensions declare it: it writes invoices.
 */
export interface BillableSpec {
  of: string;
  billTo: { person: string; organisation?: string };
  invoicedAt?: string;
  description: string;
  quantity: string;
  unit?: string;
  unitPrice: string;
  taxCode?: string;
  claimable: string;
  billed: string;
  invoice: string;
  takes?: { by: string; field: string; when: Readonly<Record<string, readonly string[]>> };
  permission: string;
}

const fieldName = z.string().min(1).max(40);
const value = z.string().min(1).max(100);

export const billableManifestSchema = z
  .object({
    of: fieldName,
    billTo: z.object({ person: fieldName, organisation: fieldName.optional() }).strict(),
    invoicedAt: fieldName.optional(),
    description: fieldName,
    quantity: fieldName,
    unit: fieldName.optional(),
    unitPrice: fieldName,
    taxCode: fieldName.optional(),
    claimable: value,
    billed: value,
    invoice: fieldName,
    takes: z
      .object({
        by: fieldName,
        field: fieldName,
        when: z.record(value, z.array(value).min(1).max(20)),
      })
      .strict()
      .optional(),
    permission: z.string().min(1).max(80),
  })
  .strict();
export type BillableManifest = z.infer<typeof billableManifestSchema>;

/** Reports problems with `objects.<name>.billable` through `contract`. */
export function checkObjectBillable(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const declared = object.billable;
  if (!declared) return;
  const at = `objects.${name}.billable`;
  const own = (o: ObjectManifest, local: string): FieldManifest | undefined =>
    Object.hasOwn(o.fields, local) ? o.fields[local] : undefined;
  const one = (f: FieldManifest | undefined) => f !== undefined && !f.many;

  // What the lines belong to: another of this extension's objects.
  const via = own(object, declared.of);
  const target = via?.type === "relation" && !via.many ? via.to : undefined;
  const local = target?.startsWith(`${m.id}.`) ? target.slice(m.id.length + 1) : undefined;
  const parent =
    local && local !== name && Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
  if (!parent) {
    contract(
      `${at}.of`,
      `"${declared.of}" must be a relation field (one record) of ${name} to another of this extension's objects`,
    );
  }

  if (parent) {
    const person = own(parent, declared.billTo.person);
    if (person?.type !== "relation" || person.to !== "person" || person.many) {
      contract(
        `${at}.billTo.person`,
        `"${declared.billTo.person}" must be a relation field (one record) to person of ${local}`,
      );
    }
    if (declared.billTo.organisation !== undefined) {
      const org = own(parent, declared.billTo.organisation);
      if (org?.type !== "relation" || org.to !== "organisation" || org.many) {
        contract(
          `${at}.billTo.organisation`,
          `"${declared.billTo.organisation}" must be a relation field (one record) to organisation of ${local}`,
        );
      }
    }
    if (declared.invoicedAt !== undefined) {
      const invoiced = own(parent, declared.invoicedAt);
      if (invoiced?.type !== "datetime" || !invoiced.readOnly) {
        contract(
          `${at}.invoicedAt`,
          `"${declared.invoicedAt}" must be a read-only datetime field of ${local}: the host sets it`,
        );
      }
    }
  }

  // The fields an invoice line is written from.
  const typed = (key: string, field: string | undefined, types: readonly string[]) => {
    if (field === undefined) return;
    const f = own(object, field);
    if (!one(f) || !types.includes(f?.type ?? "")) {
      contract(`${at}.${key}`, `"${field}" must be a ${types.join(" or ")} field of ${name}`);
    }
  };
  typed("description", declared.description, ["text", "longText"]);
  typed("quantity", declared.quantity, ["number"]);
  typed("unit", declared.unit, ["text"]);
  typed("unitPrice", declared.unitPrice, ["currency", "number"]);
  typed("taxCode", declared.taxCode, ["text"]);
  const invoice = own(object, declared.invoice);
  if (invoice?.type !== "text" || !invoice.readOnly) {
    contract(
      `${at}.invoice`,
      `"${declared.invoice}" must be a read-only text field of ${name}: the host sets it`,
    );
  }

  // The states it is taken in and billed in, both moves between them the host's.
  const states = object.states;
  if (!states) {
    contract(`${at}.claimable`, `${name} must declare states: a line is taken in one of them`);
  } else {
    const field = own(object, states.field);
    const values = new Set((field?.options ?? []).map((o) => o.value));
    for (const key of ["claimable", "billed"] as const) {
      if (!values.has(declared[key])) {
        contract(`${at}.${key}`, `"${declared[key]}" is not a state of ${name}`);
      }
    }
    if (declared.claimable === declared.billed) {
      contract(`${at}.billed`, "A line is billed in another state than it is taken in");
    }
    const hostMove = (from: string, to: string) =>
      states.moves.some(
        (move) => move.to === to && moveOrigins(move).includes(from) && move.by.includes("host"),
      );
    if (!hostMove(declared.claimable, declared.billed)) {
      contract(
        `${at}.billed`,
        `${name} must let the host move a line from "${declared.claimable}" to "${declared.billed}"`,
      );
    }
    if (!hostMove(declared.billed, declared.claimable)) {
      contract(
        `${at}.claimable`,
        `${name} must let the host move a line back from "${declared.billed}" to "${declared.claimable}" (a voided invoice gives it back)`,
      );
    }
  }

  // Which lines may be taken, by the kind of what they belong to.
  if (declared.takes) {
    const by = parent ? own(parent, declared.takes.by) : undefined;
    const field = own(object, declared.takes.field);
    if (by?.type !== "select") {
      contract(`${at}.takes.by`, `"${declared.takes.by}" must be a select field of ${local}`);
    }
    if (field?.type !== "select") {
      contract(`${at}.takes.field`, `"${declared.takes.field}" must be a select field of ${name}`);
    }
    const byValues = new Set((by?.options ?? []).map((o) => o.value));
    const fieldValues = new Set((field?.options ?? []).map((o) => o.value));
    for (const [key, taken] of Object.entries(declared.takes.when)) {
      if (by && !byValues.has(key)) {
        contract(`${at}.takes.when.${key}`, `"${key}" is not an option of ${declared.takes.by}`);
      }
      for (const v of taken) {
        if (field && !fieldValues.has(v)) {
          contract(`${at}.takes.when.${key}`, `"${v}" is not an option of ${declared.takes.field}`);
        }
      }
    }
  }

  // Who may put them on an invoice: a permission this extension's tools declare.
  const permissions = new Set(
    Object.values(m.tools).flatMap((t) =>
      t.permission === undefined
        ? []
        : typeof t.permission === "string"
          ? [t.permission]
          : t.permission,
    ),
  );
  if (
    !declared.permission.startsWith(`${m.id}:`) ||
    !permissions.has(declared.permission) ||
    !(m.restricted ?? []).includes(declared.permission)
  ) {
    contract(
      `${at}.permission`,
      `"${declared.permission}" must be a restricted permission of this extension's tools (${m.id}:<word>, in restricted): who sees prices`,
    );
  }
}
