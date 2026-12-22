// The blanks of the record a text is about (stage 104 piece S3, ADR 1471).
//
//   text.blanks   staff (texts:read and :send)   what a pack declares for one record, filled
//
// The message writer asks it when a screen opens the chat from a record (a visit, a job): the
// blanks are offered beside the host's own details, each with what would go in. It reads the
// record as the caller and sends nothing; `text.send` fills again in full.
import { z } from "zod";
import { ForbiddenError } from "../errors.ts";
import { defineOperation } from "../operation.ts";
import { holdsPermission } from "../principals.ts";
import { textBlanks } from "../texts/blanks.ts";
import { requireTextPerson, textAboutSchema } from "./text.ts";

export const textBlanksOperation = defineOperation({
  name: "text.blanks",
  description:
    "The blanks a text to one person may hold about one record (a visit's day, a job's " +
    "address), as the pack that owns the record declares them, each with what the host would " +
    "put in for this record and why not when it has nothing. A blank is written in the text " +
    "in braces by its key ({day of the visit}); pass the same record as about to text.send. " +
    "The record is read as the caller and must be this person's. An object that declares no " +
    "blanks answers none. For staff who may send texts. People only. Read-only.",
  input: z
    .object({
      personId: z.string().startsWith("per_").max(64).describe("Person id (per_…)"),
      about: textAboutSchema,
    })
    .strict(),
  output: z.object({
    items: z.array(
      z.object({
        key: z.string().describe("How it is written in a text, in braces"),
        name: z.string().describe("Its name in the pack's declaration: jobs.visit.day"),
        group: z.string().describe("The heading it is offered under"),
        value: z.string().nullable().describe("What goes in for this record"),
        problem: z.string().nullable().describe("Why there is nothing to put in"),
      }),
    ),
  }),
  // A read, so a read permission; the blanks are for writing a text, so `texts:send` as well.
  permission: "texts:read",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  async handler(input, ctx) {
    if (!holdsPermission(ctx.user, ctx.permissionGrants, "texts:send")) {
      throw new ForbiddenError("Only staff who may send texts are offered a text's blanks");
    }
    const person = await requireTextPerson(ctx, input.personId);
    return { items: await textBlanks(ctx, person.id, input.about) };
  },
});

export const textBlanksOperations = [textBlanksOperation] as const;
