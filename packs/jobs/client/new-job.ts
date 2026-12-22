// The New job form (stage 104 step 3): what the office types after a call, as the host's enquire
// takes it, and who the host says the customer may already be. No rule is here: the host checks
// for someone on file and refuses; the form shows who and the office chooses.
import type { Pricing } from "../pricing.ts";

/** What the form holds. */
export interface NewJobForm {
  firstName: string;
  lastName: string;
  mobile: string;
  email: string;
  address: {
    line1: string;
    line2: string;
    city: string;
    region: string;
    postalCode: string;
    country: string;
  };
  work: string;
  urgent: boolean;
  workTypeId: string;
  pricing: Pricing | "";
}

export const EMPTY_NEW_JOB: NewJobForm = {
  firstName: "",
  lastName: "",
  mobile: "",
  email: "",
  address: { line1: "", line2: "", city: "", region: "", postalCode: "", country: "" },
  work: "",
  urgent: false,
  workTypeId: "",
  pricing: "",
};

const filled = (values: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(values)
      .map(([key, value]) => [key, value.trim()])
      .filter(([, value]) => value),
  );

/**
 * The form as `x.jobs.enquire` takes it. `as` says who the customer is once the host has said
 * they may be on file: that person, or someone new all the same.
 */
export function newJobInput(
  form: NewJobForm,
  requestId: string,
  as?: { customerId: string } | { confirmNew: true },
) {
  const { line1, line2, city, region, postalCode, country } = form.address;
  return {
    title: form.work.trim(),
    ...(as && "customerId" in as
      ? { customerId: as.customerId }
      : {
          customer: {
            firstName: form.firstName.trim(),
            ...filled({ lastName: form.lastName, mobile: form.mobile, email: form.email }),
          },
          ...(as ? { confirmNew: true } : {}),
        }),
    site: {
      line1: line1.trim(),
      ...filled({ line2, suburb: city, region, postcode: postalCode, country }),
    },
    ...(form.urgent ? { urgent: true } : {}),
    ...(form.workTypeId ? { workTypeId: form.workTypeId } : {}),
    ...(form.pricing ? { pricing: form.pricing } : {}),
    requestId,
  };
}

/** Someone the host says a new customer may already be. */
export interface PersonOnFile {
  id: string;
  name: string;
  /** Why the host says so, in its words ("Same phone number"). */
  reasons: string[];
  /** They hold the email typed: the host adds nobody new with it, whatever the office says. */
  holds: boolean;
}

/**
 * Who the host says a new customer may already be, from its refusal (`possible_duplicates`, or
 * `person_exists` for an email someone holds). The staff app lifts a tool's own details; a
 * plain client leaves them one level down. Nobody: the refusal was about something else.
 */
export function peopleOnFile(error: unknown): PersonOnFile[] {
  const outer = (error as { details?: unknown } | null)?.details as
    | { rule?: unknown; people?: unknown; details?: unknown }
    | undefined;
  const inner = outer?.details as { rule?: unknown; people?: unknown } | undefined;
  const details = Array.isArray(outer?.people) ? outer : inner;
  if (details?.rule !== "possible_duplicates" && details?.rule !== "person_exists") return [];
  const people = Array.isArray(details.people) ? details.people : [];
  const holds = details.rule === "person_exists";
  return people
    .filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
    .map((p) => ({
      id: String(p.id ?? p.personId ?? ""),
      name: String(p.title ?? p.name ?? p.displayName ?? ""),
      reasons: Array.isArray(p.reasons) ? p.reasons.map(String).filter(Boolean) : [],
      holds,
    }))
    .filter((p) => p.id);
}
