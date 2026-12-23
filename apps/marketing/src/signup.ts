// The landing page's form: ask for a call, stored as a "sales" request (ADR 0465). The
// "waitlist" kind is the first site's (ADR 0191); the page no longer has such a form.
// Submissions go to D1 only; nothing is sent to a third party and no tracking data is kept.
import { z } from "zod";
import { FORM_SOURCES, TEAM_SIZE_VALUES } from "./team-size.ts";

export const SignupInput = z.object({
  kind: z.enum(["waitlist", "sales"]).default("waitlist"),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  name: z.string().trim().max(200).optional(),
  company: z.string().trim().max(200).optional(),
  plan: z.enum(["self-host", "cloud", "enterprise"]).optional(),
  message: z.string().trim().max(2000).optional(),
  /** The optional team-size select on the final waitlist form. */
  team_size: z.enum(TEAM_SIZE_VALUES).optional(),
  /** Which form was used, so a browser without JavaScript returns to it. Not stored. */
  source: z.enum(FORM_SOURCES).optional(),
});
export type SignupInput = z.infer<typeof SignupInput>;

/** The honeypot field: hidden from people, filled in by naive bots. */
export const HONEYPOT = "website";

/**
 * Form fields to a plain object: empty strings are left out, so optional fields stay optional. The
 * form asks for a first and a last name in two boxes; they are kept joined, as `name`.
 */
export function formFields(form: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of form) {
    if (typeof value === "string" && value.trim() !== "") out[key] = value;
  }
  const { first_name, last_name, ...fields } = out;
  const name = [first_name?.trim(), last_name?.trim()].filter(Boolean).join(" ");
  return name ? { ...fields, name } : fields;
}

/** Stores a submission. A repeat for the same email and kind updates it. */
export async function saveSignup(db: D1Database, input: SignupInput, now = new Date()) {
  const at = now.toISOString();
  await db
    .prepare(
      `INSERT INTO marketing_signup
         (kind, email, name, company, plan, message, team_size, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8)
       ON CONFLICT (kind, email) DO UPDATE SET
         name = COALESCE(excluded.name, name),
         company = COALESCE(excluded.company, company),
         plan = COALESCE(excluded.plan, plan),
         message = COALESCE(excluded.message, message),
         team_size = COALESCE(excluded.team_size, team_size),
         updated_at = excluded.updated_at`,
    )
    .bind(
      input.kind,
      input.email,
      input.name ?? null,
      input.company ?? null,
      input.plan ?? null,
      input.message ?? null,
      input.team_size ?? null,
      at,
    )
    .run();
}
