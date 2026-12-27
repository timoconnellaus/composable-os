// me.phone.register, me.phone.remove and me.phone.alerts, and the same three for staff
// (phone.*): the phone a signed-in app is on, so the business's alerts can reach it (stage 148,
// ADR 2080).
//
// - Only the app itself says its phone: a call made with a device session (stage 23) whose
//   account is the caller's. A browser, MCP, the assistant and an automation have none.
// - One phone per session. Signing out, or ending the session from another device, takes it away
//   with the session; `remove` is for a person who turned alerts off in the phone's settings.
// - The token is taken in and never given back: not in an answer, the audit or a log.
import { z } from "zod";
import { ForbiddenError, OperationError, ValidationError } from "../errors.ts";
import { defineOperation, type HandlerContext } from "../operation.ts";
import { pushTarget, registerPhoneStatements } from "../push/devices.ts";

const registerInput = z
  .object({
    platform: z.enum(["ios", "android"]),
    token: z
      .string()
      .min(20)
      .max(4096)
      .regex(/^[A-Za-z0-9_:-]+$/, "the phone platform's own token")
      .describe("The token the phone platform gave the app"),
    appVersion: z.string().trim().min(1).max(40).optional(),
  })
  .strict();
const alertsOutput = z.object({
  available: z.boolean().describe("The business has set up alerts on its app"),
  registered: z.boolean().describe("Alerts can reach the phone this call was made from"),
});

/** The caller's device session, if the call was made with one. */
async function sessionOf(ctx: HandlerContext): Promise<string | null> {
  const id = ctx.origin.sessionId;
  if (!id) return null;
  let query = ctx.db.selectFrom("core_device_session").select("id").where("id", "=", id);
  const principal = ctx.principal;
  if (principal.kind === "customer") query = query.where("customer_id", "=", principal.customerId);
  else if (principal.kind === "staff") query = query.where("user_id", "=", ctx.user.id);
  else throw new OperationError("internal", `${ctx.operation} is for a signed-in caller`);
  return (await query.executeTakeFirst())?.id ?? null;
}

async function register(input: z.output<typeof registerInput>, ctx: HandlerContext) {
  const session = await sessionOf(ctx);
  if (!session) throw new ForbiddenError("Only the app on a phone can turn on its alerts");
  // Apple's tokens are hexadecimal; the gatekeeper refuses anything else, so say so now.
  if (input.platform === "ios" && !/^[0-9a-fA-F]{64,200}$/.test(input.token)) {
    throw new ValidationError("That is not a token of this phone's platform", { field: "token" });
  }
  ctx.write(
    ...(await registerPhoneStatements(
      ctx.db,
      {
        session,
        platform: input.platform,
        token: input.token,
        appVersion: input.appVersion ?? null,
      },
      ctx.now,
    )),
  );
  return { registered: true as const };
}

async function remove(ctx: HandlerContext) {
  const session = await sessionOf(ctx);
  if (!session) return { removed: false };
  const row = await ctx.db
    .selectFrom("core_push_device")
    .select("id")
    .where("session_id", "=", session)
    .executeTakeFirst();
  if (!row) return { removed: false };
  ctx.write(ctx.db.deleteFrom("core_push_device").where("session_id", "=", session));
  return { removed: true };
}

async function alerts(ctx: HandlerContext) {
  const [target, session] = await Promise.all([pushTarget(ctx.db), sessionOf(ctx)]);
  const row = session
    ? await ctx.db
        .selectFrom("core_push_device")
        .select("id")
        .where("session_id", "=", session)
        .executeTakeFirst()
    : undefined;
  return { available: target !== null, registered: Boolean(row) };
}

const customer = {
  permission: "records:write",
  risk: "write",
  audiences: ["customer"],
  hostInternal: true,
  mcp: { expose: false },
} as const;
/** A person's own app only: never an AI or an automation acting for them. */
const staff = {
  permission: "records:read",
  risk: "write",
  bookkeeping: true,
  actors: ["human"],
  mcp: { expose: false },
} as const;

export const mePhoneRegister = defineOperation({
  name: "me.phone.register",
  description:
    "Turns on the business's alerts for the phone the app is on, as a signed-in customer. Called " +
    "by the app itself, once the phone's owner has allowed alerts, and again when the phone " +
    "platform gives it a new token. Signing out turns them off for that phone.",
  input: registerInput,
  output: z.object({ registered: z.literal(true) }),
  ...customer,
  redact: ["token"],
  handler: register,
});

export const mePhoneRemove = defineOperation({
  name: "me.phone.remove",
  description:
    "Turns off the business's alerts for the phone the app is on, as a signed-in customer. Your " +
    "other phones keep theirs.",
  input: z.object({}).strict(),
  output: z.object({ removed: z.boolean() }),
  ...customer,
  handler: (_input, ctx) => remove(ctx),
});

export const mePhoneAlerts = defineOperation({
  name: "me.phone.alerts",
  description:
    "Whether the business sends alerts to its app, and whether they can reach the phone this " +
    "call was made from, as a signed-in customer. Read-only.",
  input: z.object({}).strict(),
  output: alertsOutput,
  ...customer,
  permission: "records:read",
  risk: "read",
  handler: (_input, ctx) => alerts(ctx),
});

export const phoneRegister = defineOperation({
  name: "phone.register",
  description:
    "Turns on your notifications for the phone your app is on. Called by the app itself, once " +
    "you have allowed alerts. Which kinds reach your phone is in notification.setPreferences. " +
    "Signing out turns them off for that phone.",
  input: registerInput,
  output: z.object({ registered: z.literal(true) }),
  ...staff,
  redact: ["token"],
  handler: register,
});

export const phoneRemove = defineOperation({
  name: "phone.remove",
  description:
    "Turns off your notifications for the phone your app is on. Your other phones keep theirs.",
  input: z.object({}).strict(),
  output: z.object({ removed: z.boolean() }),
  ...staff,
  handler: (_input, ctx) => remove(ctx),
});

export const phoneAlerts = defineOperation({
  name: "phone.alerts",
  description:
    "Whether alerts on phones are set up here, and whether they can reach the phone this call was " +
    "made from. Read-only.",
  input: z.object({}).strict(),
  output: alertsOutput,
  permission: "records:read",
  risk: "read",
  actors: ["human"],
  mcp: { expose: false },
  handler: (_input, ctx) => alerts(ctx),
});

export const phoneOperations = [
  mePhoneRegister,
  mePhoneRemove,
  mePhoneAlerts,
  phoneRegister,
  phoneRemove,
  phoneAlerts,
] as const;
