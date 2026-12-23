// The `quoted` declaration (stage 104 step 18, ADR 1850): a customer accepting a quote about a
// record is a fact of that record, and the lines the quote carried are approved. It is the other
// half of `billable`: that seam puts a pack's approved lines on an invoice, this one approves them
// when the customer says yes. Its manifest schema and contract checks live here; the host's side,
// in the acceptance's own batch, is packages/core/src/invoices/quoted.ts.
import { z } from "zod";
import type { ExtensionManifest, FieldManifest, ObjectManifest } from "./manifest.ts";
import { moveOrigins } from "./states.ts";

/**
 * A quote (stage 35) about one of this object's records changes the record when its customer
 * accepts it (ADR 1850): a job. The host writes it in the acceptance's own batch, so a stage may
 * wait on the fact and nobody types it. A record already accepted another way is left as it is.
 *
 * - `acceptedAt`: a read-only datetime field of this object: when the customer accepted.
 * - `acceptedBy` (optional): a read-only select field and the option the host sets it to, for an
 *   object that also keeps acceptances its staff record.
 * - `acceptedHow` (optional): a read-only text field set to the quote's number ("Quote Q-0041").
 * - `lines` (optional): the lines a quote for the record is written from. `object` is another of
 *   this extension's objects, `billable` with this object as what its lines belong to; those in
 *   the state `from` (and, with `only`, those whose select field has that value) that say what a
 *   line of the accepted quote says (the same words, quantity and price) move to its `billable`'s
 *   `claimable` state. Other lines stay as they are. The move must be the host's.
 *
 * Declining, withdrawing and expiry change nothing: what a lost quote means is the staff's to say.
 * Only shipped packs and the org's own extensions declare it.
 */
export interface QuotedSpec {
  acceptedAt: string;
  acceptedBy?: { field: string; value: string };
  acceptedHow?: string;
  lines?: { object: string; from: string; only?: { field: string; value: string } };
}

const fieldName = z.string().min(1).max(40);
const value = z.string().min(1).max(100);
const chosen = z.object({ field: fieldName, value }).strict();

export const quotedManifestSchema = z
  .object({
    acceptedAt: fieldName,
    acceptedBy: chosen.optional(),
    acceptedHow: fieldName.optional(),
    lines: z
      .object({ object: fieldName, from: value, only: chosen.optional() })
      .strict()
      .optional(),
  })
  .strict();
export type QuotedManifest = z.infer<typeof quotedManifestSchema>;

/** Reports problems with `objects.<name>.quoted` through `contract`. */
export function checkObjectQuoted(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const declared = object.quoted;
  if (!declared) return;
  const at = `objects.${name}.quoted`;
  const own = (o: ObjectManifest, local: string): FieldManifest | undefined =>
    Object.hasOwn(o.fields, local) ? o.fields[local] : undefined;
  const hasOption = (f: FieldManifest | undefined, v: string) =>
    f?.type === "select" && !f.many && (f.options ?? []).some((o) => o.value === v);

  const accepted = own(object, declared.acceptedAt);
  if (accepted?.type !== "datetime" || !accepted.readOnly) {
    contract(
      `${at}.acceptedAt`,
      `"${declared.acceptedAt}" must be a read-only datetime field of ${name}: the host sets it`,
    );
  }
  if (declared.acceptedBy) {
    const { field, value: option } = declared.acceptedBy;
    const by = own(object, field);
    if (!by?.readOnly || !hasOption(by, option)) {
      contract(
        `${at}.acceptedBy`,
        `"${field}" must be a read-only select field of ${name} with the option "${option}": the host sets it`,
      );
    }
  }
  if (declared.acceptedHow !== undefined) {
    const how = own(object, declared.acceptedHow);
    if (how?.type !== "text" || !how.readOnly) {
      contract(
        `${at}.acceptedHow`,
        `"${declared.acceptedHow}" must be a read-only text field of ${name}: the host sets it`,
      );
    }
  }

  const lines = declared.lines;
  if (!lines) return;
  const line = Object.hasOwn(m.objects, lines.object) ? m.objects[lines.object] : undefined;
  const billable = line?.billable;
  const via = line && billable ? own(line, billable.of) : undefined;
  if (!line || !billable || via?.type !== "relation" || via.to !== `${m.id}.${name}`) {
    contract(
      `${at}.lines.object`,
      `"${lines.object}" must be another of this extension's objects, billable with ${name} as what its lines belong to`,
    );
    return;
  }
  if (lines.only && !hasOption(own(line, lines.only.field), lines.only.value)) {
    contract(
      `${at}.lines.only`,
      `"${lines.only.field}" must be a select field of ${lines.object} with the option "${lines.only.value}"`,
    );
  }
  const hostMove = (line.states?.moves ?? []).some(
    (move) =>
      move.to === billable.claimable &&
      moveOrigins(move).includes(lines.from) &&
      move.by.includes("host"),
  );
  if (!hostMove) {
    contract(
      `${at}.lines.from`,
      `${lines.object} must let the host move a line from "${lines.from}" to "${billable.claimable}"`,
    );
  }
}
