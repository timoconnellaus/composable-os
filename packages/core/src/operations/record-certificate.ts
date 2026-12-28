// A certificate somebody keeps (stage 175, ADR 2351).
//
//   record.certificate   staff and customers: what the certificate of one record says
//
// The record says it, and an object declares which records do (`certificate`, sdk/certificate.ts).
// It is read each time: the name is the Person's today, and it opens for whoever may read the
// record now, by the visibility seam: its customer, a guardian while their link is live and the
// business shows it to parents, and staff. Nothing is stored. The host draws it as a PDF
// (`/api/v1/certificates/<object>/<id>.pdf`).
import { certificateFits } from "@composable-os/pdf";
import { formatDay } from "@composable-os/sdk/display";
import type { Kysely } from "kysely";
import { z } from "zod";
import { businessName } from "../agreements/copy.ts";
import { NotFoundError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { viewColumnOf } from "../records/columns.ts";
import { idIn, textIn } from "../records/entry-asked.ts";
import { pathReader } from "../records/windows.ts";
import { loadGeneralSettings } from "../settings.ts";
import { orgReader, visibleSource } from "../visibility/index.ts";

/** What the certificate of a record says; null when it has none, or the caller may not read it. */
async function certificateOf(ctx: HandlerContext, name: string, id: string) {
  const object = getObject(name);
  const spec = object?.certificate;
  const state = object?.states?.field;
  const holder = object?.customer?.field;
  if (!object || !spec || !state || !holder) return null;
  // biome-ignore lint/suspicious/noExplicitAny: extension views are not in the typed schema.
  const db = ctx.db as Kysely<any>;
  const seen = await db
    .selectFrom(visibleSource(ctx, object))
    .select("id")
    .where("id", "=", id)
    .executeTakeFirst();
  if (!seen) return null;
  // Who may open it is settled; the rest is read as the host, a set's switch included.
  const host = orgReader(ctx.db);
  const row = (await db
    .selectFrom(visibleSource(host, object))
    .selectAll()
    .where("id", "=", id)
    .executeTakeFirst()) as Record<string, unknown> | undefined;
  if (!row) return null;
  const values: Record<string, unknown> = {};
  for (const field of object.fields) {
    const column = viewColumnOf(field);
    if (column) values[field.name] = row[column];
  }
  const paths = pathReader(host, object, values);
  const text = async (path: string | undefined) => (path ? textIn(await paths.read(path)) : null);
  if (!spec.states.includes(textIn(values[state]) ?? "")) return null;
  if (spec.when && !spec.when.in.includes((await text(spec.when.path)) ?? "")) return null;
  const how = textIn(values[spec.says.field]) ?? "";
  const says = Object.hasOwn(spec.says.words, how) ? spec.says.words[how] : undefined;
  const personId = idIn(values[holder]);
  const what = await text(spec.what);
  if (!says || !personId || !what) return null;
  const person = await ctx.db
    .selectFrom("core_person")
    .select(["given_name", "family_name", "display_name"])
    .where("id", "=", personId)
    .executeTakeFirst();
  const named = [person?.given_name, person?.family_name].map((part) => part?.trim());
  return {
    name: named.every(Boolean) ? named.join(" ") : (person?.display_name?.trim() ?? ""),
    says,
    what,
    on: formatDay(textIn(values[spec.on])?.slice(0, 10)),
    by: await text(spec.by),
    colour: await text(spec.colour),
  };
}

export const recordCertificate = defineOperation({
  name: "record.certificate",
  description:
    "The certificate of one record, such as a level somebody reached: the business's name and " +
    "logo, the person's name as it is today, what they reached, the day and who gave it. A " +
    "customer opens their own, and a child's while they are linked. Not found when the business " +
    "gives no certificate for it. The host draws it as a PDF " +
    "(`/api/v1/certificates/<object>/<id>.pdf`). Read-only.",
  input: z
    .object({
      object: z.string().min(1).max(81).describe("The object: levels.standing"),
      id: z.string().min(1).max(64),
    })
    .strict(),
  output: z.object({
    filename: z.string(),
    logo: z.string().nullable().describe("The business's logo as a data: URL"),
    pdf: z
      .boolean()
      .describe("Whether it can be saved as a PDF. False: it has letters a PDF's fonts lack"),
    certificate: z.object({
      business: z.string(),
      name: z.string(),
      says: z.string().describe('"has passed the grading for"'),
      what: z.string(),
      on: z.string().describe("The day, in words"),
      by: z.string().nullable(),
      colour: z.string().nullable(),
    }),
  }),
  permission: "records:read",
  risk: "read",
  audiences: ["staff", "customer"],
  hostInternal: true,
  mcp: { idempotent: true },
  redactResult: ["logo", "certificate"],
  async handler(input, ctx) {
    const found = await certificateOf(ctx, input.object, input.id);
    if (!found) throw new NotFoundError("certificate", input.id);
    const [business, { logo }] = await Promise.all([
      businessName(ctx.db),
      loadGeneralSettings(ctx.db),
    ]);
    const certificate = { business: business.name, ...found };
    return {
      filename: "certificate.pdf",
      logo,
      pdf: certificateFits(certificate),
      certificate,
    };
  },
});

export const recordCertificateOperations = [recordCertificate] as const;
