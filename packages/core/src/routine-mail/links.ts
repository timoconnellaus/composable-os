import { type FormLinkSlotSpec, PERSONAL_LINK_DAYS } from "@composable-os/sdk";
import { NotFoundError } from "../errors.ts";
import { formIdBySlug, openForm } from "../intake/forms.ts";
import { linkedSince } from "../intake/links.ts";
import { type Db, text } from "./records.ts";
import type { Prepare } from "./rows.ts";
import { siteOriginOf } from "./settings.ts";

/** Where a prepared email's personal link goes, until the email is sent (ADR 0723). */
export const PERSONAL_LINK_PLACEHOLDER = "[[cos:personal-link]]";

/** Why an email with a personal link is not sent while the pack's routine email is off. */
export const LINK_NEEDS_ROUTINE =
  "a personal link goes only in an email the host sends on its own: turn routine email on for this pack (Settings → Routine email)";

/** What a form-link slot's link is made for when its email is sent: kept on the row, no token. */
export interface FormLinkPlan {
  formObject: string;
  formId: string;
  personId: string;
  recordObject: string;
  recordId: string;
  madeFor: string;
  days: number;
  once?: number;
  /** Who the email goes to (the member, or a guardian): who will answer by its token. */
  sentTo?: string;
}

/**
 * The form a form-link slot may send by personal link, now (ADR 0723): published, open, within its
 * dates, not anonymous, and answered by personal link only (`links`), so a link never makes a
 * record elsewhere a form open to the public would (a Lead). Null with why, else its id.
 */
export async function linkFormNow(
  db: Db,
  now: string,
  object: string,
  formId: string,
): Promise<string | null> {
  try {
    const form = await openForm({ db, now }, object, formId, "public", { byLink: true });
    if (form.answeredBy !== "links") {
      return "the form chosen is not one answered by personal link (Who may answer: By personal link)";
    }
    return null;
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
    return "the form chosen does not take answers by personal link now";
  }
}

/**
 * What a send's form-link slot will carry (ADR 0723): the form the pack's setting names, open to
 * answers by link now. No link is made here: it is made when the email is sent. `skip`: not sent
 * at all (asked about this record already, or within the slot's `once` days). `failed`: the email
 * cannot carry a link (no site, no form, a form not for links).
 */
export async function planLink(
  db: Db,
  p: Prepare,
  [, slot]: [string, FormLinkSlotSpec],
  personId: string,
): Promise<{ plan: FormLinkPlan } | { skip: true } | { failed: string }> {
  const site = siteOriginOf(p.settings.siteOrigin);
  if (!site) {
    return {
      failed: "a personal link is on the business's site: set it in Settings → Routine email",
    };
  }
  const slug = text(p.packSettings[slot.setting]);
  if (!slug) return { failed: `no form is chosen (the ${slot.setting} setting)` };
  let formId: string;
  try {
    formId = await formIdBySlug({ db }, slot.object, slug);
  } catch (error) {
    if (!(error instanceof NotFoundError)) throw error;
    return { failed: "the form chosen does not take answers by personal link now" };
  }
  const problem = await linkFormNow(db, p.now, slot.object, formId);
  if (problem) return { failed: problem };
  const plan: FormLinkPlan = {
    formObject: slot.object,
    formId,
    personId,
    recordObject: p.object,
    recordId: p.record,
    madeFor: `${p.kindId}:${p.keyPrefix}`.slice(0, 200),
    days: slot.days ?? PERSONAL_LINK_DAYS,
    ...(slot.once ? { once: slot.once } : {}),
  };
  // Asked about this record already (another send made its link): nothing more.
  const asked = await priorLink(db, plan);
  if (asked && (asked.made_for !== plan.madeFor || asked.used_at !== null)) return { skip: true };
  if (slot.once && !asked) {
    const since = new Date(Date.parse(p.now) - slot.once * 86_400_000).toISOString();
    if (await linkedSince(db, plan, since)) return { skip: true };
  }
  return { plan };
}

/** The link already made for a plan's Person, form and record, if any. */
function priorLink(db: Db, plan: FormLinkPlan) {
  return db
    .selectFrom("core_intake_link")
    .select(["made_for", "used_at"])
    .where("form_object", "=", plan.formObject)
    .where("form_id", "=", plan.formId)
    .where("person_id", "=", plan.personId)
    .where("record_object", "=", plan.recordObject)
    .where("record_id", "=", plan.recordId)
    .executeTakeFirst();
}
