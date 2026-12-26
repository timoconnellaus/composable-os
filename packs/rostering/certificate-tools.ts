// The Rostering pack's certificate tools (stage 186, ADR 2460): what the business asks its staff
// for, what each person holds, and who can't work what. As the pack's other tools they hold no
// rule: who may read whose, what counts, what one that has run out does and who is reminded are the
// host's (`staffing.certificates.*`).
//
// Who may call which:
// - the team's tools (`rostering:team`, `rostering:roster`): what the business asks for, and one's
//   own certificates to read, add, show on one's page and delete;
// - the rosterers' (`rostering:manage`): what is asked for, how everyone stands, and checking one.
// A certificate's number, dates and file are a person's to read and write at the screen
// (`humanOnly`): no assistant reads or adds one. Saying what is asked for waits for a person
// (`personApproves`).
import { defineTool, z } from "@composable-os/sdk";

const TEAM_TOOL = {
  permission: ["rostering:team", "rostering:roster"],
  grantLiftsRoleLimits: true,
};
const MANAGE = "rostering:manage";

const certificateId = z.string().startsWith("crt_").max(64);
const heldId = z.string().startsWith("sct_").max(64);
const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "a date, YYYY-MM-DD");

const need = z.object({
  object: z.string().min(1).max(81).describe('A kind of work\'s object, or "role"'),
  id: z.string().min(1).max(90),
});

const asked = z.object({
  id: z.string(),
  name: z.string(),
  needed: z.boolean(),
  lastsMonths: z.number().int().nullable(),
  needs: z.array(need),
});

const standing = z.object({
  certificate: z.string(),
  name: z.string(),
  needed: z.boolean(),
  state: z.enum(["fine", "soon", "ran_out", "missing", "unchecked", "not_started"]),
  until: z.string().nullable(),
});

const standIn = z.object({
  object: z.string(),
  id: z.string(),
  title: z.string(),
  startsAt: z.string(),
  endsAt: z.string().nullable(),
  account: z.string(),
  name: z.string(),
  why: z.array(z.string()),
});

export const certificatesAsked = defineTool({
  description:
    "The certificates the business asks its staff for (first aid, a working with children check): " +
    "each one's name, whether it is needed or nice to have, how long it lasts and who needs it.",
  input: z.object({}),
  output: z.object({
    certificates: z.array(asked),
    rosters: z.boolean(),
    maySet: z.boolean(),
    rule: z.enum(["warn", "block"]),
    remindDays: z.array(z.number()),
    kinds: z.array(
      z.object({
        object: z.string(),
        objectLabel: z.string(),
        id: z.string(),
        name: z.string(),
        children: z.boolean(),
      }),
    ),
    roles: z.array(z.object({ id: z.string(), label: z.string() })),
  }),
  risk: "read",
  ...TEAM_TOOL,
  handler: async (_input, ctx) => (await ctx.ops.call("staffing.certificates.asked", {})) as never,
});

export const certificateSave = defineTool({
  description:
    "Add a certificate the business asks its staff for, or change one: its name, whether it is " +
    "needed, how many months it lasts and who needs it (kinds of work, staff roles; the whole list " +
    "each time). Whoever rosters; an assistant may ask, and a person applies it.",
  input: z.object({
    id: certificateId.optional(),
    name: z.string().trim().min(1).max(80),
    needed: z.boolean(),
    lastsMonths: z.number().int().min(1).max(240).nullable(),
    needs: z.array(need).max(300),
  }),
  output: asked,
  risk: "write",
  permission: MANAGE,
  personApproves: true,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.certificates.save", input)) as never,
});

export const certificateRemove = defineTool({
  description:
    "Stop asking for a certificate: nobody needs it from then on, and nobody is reminded of it. " +
    "Whoever rosters; an assistant may ask, and a person applies it.",
  input: z.object({ id: certificateId }),
  output: z.object({ id: z.string() }),
  risk: "write",
  permission: MANAGE,
  personApproves: true,
  handler: async (input, ctx) =>
    (await ctx.ops.call("staffing.certificates.remove", input)) as never,
});

export const certificatesTeam = defineTool({
  description:
    "How the staff stand on the certificates the business asks for (fine, runs out soon, ran out, " +
    "missing, waiting to be checked), and the work ahead whose person lacks one it needs. Whoever " +
    "rosters.",
  input: z.object({}),
  output: z.object({
    people: z.array(
      z.object({ account: z.string(), name: z.string(), certificates: z.array(standing) }),
    ),
    standIns: z.array(standIn),
    truncated: z.boolean(),
  }),
  risk: "read",
  permission: MANAGE,
  humanOnly: true,
  handler: async (_input, ctx) => (await ctx.ops.call("staffing.certificates.team", {})) as never,
});

export const certificatesPerson = defineTool({
  description:
    "One member of staff's certificates: how they stand on each, what they hold with its number, " +
    "dates, file and who checked it, and their work ahead that needs a stand-in. Your own; whoever " +
    "rosters reads anybody's, and that is recorded.",
  input: z.object({ account: z.string().min(1).max(64).optional() }),
  output: z.object({
    account: z.string(),
    name: z.string(),
    own: z.boolean(),
    mayCheck: z.boolean(),
    standing: z.array(standing),
    held: z.array(
      z.object({
        id: z.string(),
        certificate: z.string(),
        name: z.string(),
        number: z.string().nullable(),
        from: z.string().nullable(),
        until: z.string().nullable(),
        file: z.object({ id: z.string(), name: z.string(), type: z.string() }).nullable(),
        shown: z.boolean(),
        checkedBy: z.string().nullable(),
        checkedAt: z.string().nullable(),
      }),
    ),
    asked: z.array(
      z.object({ id: z.string(), name: z.string(), lastsMonths: z.number().nullable() }),
    ),
    standIns: z.array(standIn),
  }),
  risk: "read",
  humanOnly: true,
  ...TEAM_TOOL,
  handler: async (input, ctx) =>
    (await ctx.ops.call("staffing.certificates.person", input)) as never,
});

export const certificateHold = defineTool({
  description:
    "Add a certificate a member of staff holds, with its number, the dates it covers and a photo " +
    "or file of it you uploaded, or correct one nobody has checked yet. Your own, or anybody's if " +
    "you roster. Your own counts once whoever rosters has checked it.",
  input: z.object({
    id: heldId.optional(),
    account: z.string().min(1).max(64).optional(),
    certificate: certificateId,
    number: z.string().trim().min(1).max(80).nullable().default(null),
    from: localDate.nullable().default(null),
    until: localDate.nullable().default(null),
    file: z.string().startsWith("fil_").max(64).nullable().optional(),
  }),
  output: z.object({ id: z.string(), checked: z.boolean() }),
  risk: "write",
  humanOnly: true,
  ...TEAM_TOOL,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.certificates.hold", input)) as never,
});

export const certificateCheck = defineTool({
  description:
    "Say you have checked a certificate a member of staff holds, so it counts, or that it no " +
    "longer does. Whoever rosters, never their own.",
  input: z.object({ id: heldId, checked: z.boolean().default(true) }),
  output: z.object({ id: z.string(), checked: z.boolean() }),
  risk: "write",
  permission: MANAGE,
  humanOnly: true,
  handler: async (input, ctx) =>
    (await ctx.ops.call("staffing.certificates.check", input)) as never,
});

export const certificateShow = defineTool({
  description:
    "Whether a certificate of your own is named on your page. Customers read its name and nothing " +
    "else, and only while it is checked and in date.",
  input: z.object({ id: heldId, shown: z.boolean() }),
  output: z.object({ id: z.string(), shown: z.boolean() }),
  risk: "write",
  humanOnly: true,
  ...TEAM_TOOL,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.certificates.show", input)) as never,
});

export const certificateDrop = defineTool({
  description:
    "Delete a certificate a member of staff holds, with its file. Your own while nobody has " +
    "checked it, or anybody's if you roster. It can't be brought back.",
  input: z.object({ id: heldId }),
  output: z.object({ id: z.string() }),
  risk: "write",
  humanOnly: true,
  ...TEAM_TOOL,
  handler: async (input, ctx) => (await ctx.ops.call("staffing.certificates.drop", input)) as never,
});
