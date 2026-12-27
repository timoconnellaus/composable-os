// Field registry for a kind of proof (stage 170, ADR 2301): Student, Senior, a company the business
// has an arrangement with. A base record in core with its own proof.kind.* operations, because an
// offer, a plan, a price, a pass and a ticket all name them, in different packs. One person's own
// proof is not here: `core_person_proof` is read only by proof.* and me.proof.*.
import { defineObject } from "./types.ts";

export const PROOF_KIND_STATES = ["open", "closed"] as const;
export type ProofKindState = (typeof PROOF_KIND_STATES)[number];

export const PROOF_LASTS = ["months", "until"] as const;
export type ProofLasts = (typeof PROOF_LASTS)[number];

export const proofObject = defineObject({
  name: "proof",
  label: "Kind of proof",
  plural: "Kinds of proof",
  source: "rec_proof_kind",
  titleField: "name",
  defaultSort: { field: "name", direction: "asc" },
  public: { read: ["name", "ask"], when: { field: "state", in: ["open"] } },
  fields: [
    { name: "id", label: "ID", type: "id", column: "id", filterable: true, sortable: true },
    {
      name: "name",
      label: "Name",
      type: "text",
      column: "name",
      filterable: true,
      sortable: true,
      required: true,
    },
    {
      name: "ask",
      label: "What to show",
      type: "text",
      column: "ask",
      filterable: false,
      sortable: false,
    },
    {
      name: "lasts",
      label: "How long a yes lasts",
      type: "enum",
      enumValues: PROOF_LASTS,
      column: "lasts",
      filterable: true,
      sortable: false,
    },
    {
      name: "months",
      label: "Months",
      type: "number",
      column: "months",
      filterable: false,
      sortable: false,
    },
    {
      name: "untilMonth",
      label: "Until, month",
      type: "number",
      column: "until_month",
      filterable: false,
      sortable: false,
    },
    {
      name: "untilDay",
      label: "Until, day",
      type: "number",
      column: "until_day",
      filterable: false,
      sortable: false,
    },
    {
      name: "state",
      label: "State",
      type: "enum",
      enumValues: PROOF_KIND_STATES,
      column: "state",
      filterable: true,
      sortable: true,
    },
    {
      name: "createdAt",
      label: "Created",
      type: "datetime",
      column: "created_at",
      filterable: true,
      sortable: true,
    },
    {
      name: "updatedAt",
      label: "Updated",
      type: "datetime",
      column: "updated_at",
      filterable: true,
      sortable: true,
    },
  ],
});
