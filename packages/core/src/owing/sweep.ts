// The cron's steps for money owed (stage 160, ADRs 2201 and 2202): each minute the emails and the
// charges to give the provider, when the one read for all host mail says there are any; once an
// hour the charges whose subscription is over, and staff told about money owed for too long.
import type { CoreDatabase, CrmDb } from "@composable-os/db";
import { formatDay, formatMinor } from "@composable-os/sdk/display";
import type { Compilable, Kysely } from "kysely";
import { businessName } from "../agreements/copy.ts";
import type { EventSink } from "../automations/types.ts";
import type { GateFloor } from "../gate.ts";
import type { IntegrationRuntime } from "../integrations/runtime.ts";
import { invokeByName } from "../invoke.ts";
import { notifyStatements } from "../notifications/send.ts";
import { SYSTEM_USER } from "../users.ts";
import { giveCharges, strandedCharges } from "./charges.ts";
import { sendOwingMail } from "./mail.ts";
import { debts } from "./owed.ts";
import { loadOwingSettings } from "./settings.ts";

const DAY = 86_400_000;

export interface OwingSweepDeps {
  crm: CrmDb;
  integrations?: IntegrationRuntime | undefined;
  floor?: GateFloor | undefined;
  events?: EventSink | undefined;
  clock?: () => Date;
}

/** The minute step. `waiting`: what the one read for all host mail said; false reads nothing. */
export async function runOwingDue(
  deps: OwingSweepDeps,
  { waiting }: { waiting?: boolean | undefined } = {},
): Promise<{ given: number; stuck: number; sent: number }> {
  if (waiting === false) return { given: 0, stuck: 0, sent: 0 };
  const charges = await giveCharges(deps);
  const mail = await sendOwingMail({
    db: deps.crm.query,
    integrations: deps.integrations,
    clock: deps.clock,
  });
  return { ...charges, sent: mail.sent };
}

/** Admins are told once for each debt that has been owed for as long as the business set. */
async function tellStaff(crm: CrmDb, now: string): Promise<number> {
  const db = crm.query as Kysely<CoreDatabase>;
  const { tellStaffDays: days } = await loadOwingSettings(db);
  if (days === null) return 0;
  const from = new Date(Date.parse(now) - days * DAY).toISOString();
  const late = (await debts(db, now)).filter((debt) => debt.since <= from);
  if (!late.length) return 0;
  const told = new Set(
    (
      await db
        .selectFrom("core_owed_payment")
        .select("id")
        .where("settled_at", "is", null)
        .where("staff_told_at", "is not", null)
        .execute()
    ).map((row) => row.id),
  );
  const { timezone } = await businessName(db);
  // An order or an older subscription keeps no mark of its own: it is told on the day it gets there.
  const day = new Date(Date.parse(from) - DAY).toISOString();
  const due = late.filter((d) => (d.kind === "payment" ? !told.has(d.id) : d.since > day));
  const names = new Map(
    due.length
      ? (
          await db
            .selectFrom("core_person")
            .select(["id", "display_name"])
            .where(
              "id",
              "in",
              due.map((d) => d.personId),
            )
            .execute()
        ).map((p) => [p.id, p.display_name] as const)
      : [],
  );
  const statements: Compilable[] = [];
  for (const debt of due) {
    const plan = await notifyStatements(
      db,
      {
        to: [{ role: "admin" }],
        type: "system.message",
        title: `${names.get(debt.personId) ?? "Someone"} has owed money for ${days} ${days === 1 ? "day" : "days"}`,
        body:
          `${formatMinor(debt.amount, debt.currency)} for ${debt.title}, since ` +
          `${formatDay(debt.since, { zone: timezone })}. Send a message from Payments, Owes money.`,
        link: { kind: "record", object: "person", id: debt.personId },
        dedupeKey: `owing.staff:${debt.kind}:${debt.id}`,
        source: { actor: "system" },
      },
      now,
    );
    statements.push(...plan.statements);
    if (debt.kind === "payment") {
      statements.push(
        db.updateTable("core_owed_payment").set({ staff_told_at: now }).where("id", "=", debt.id),
      );
    }
  }
  if (statements.length) await crm.batch(statements);
  return due.length;
}

/** The hourly step. */
export async function runOwingHour(deps: OwingSweepDeps): Promise<{ told: number; moved: number }> {
  const now = (deps.clock?.() ?? new Date()).toISOString();
  const told = await tellStaff(deps.crm, now);
  // Its operation runs, and is written to the audit log, only when there is something to move.
  const stranded = await strandedCharges(deps.crm.query as Kysely<CoreDatabase>).execute();
  if (!stranded.length) return { told, moved: 0 };
  const { moved } = (await invokeByName(
    "charge.sweep",
    {},
    {
      actor: "automation",
      user: SYSTEM_USER,
      origin: { surface: "system", automationId: "system.orders" },
      db: deps.crm,
      ...(deps.integrations ? { integrations: deps.integrations } : {}),
      ...(deps.floor ? { floor: deps.floor } : {}),
      ...(deps.events ? { events: deps.events } : {}),
      ...(deps.clock ? { clock: deps.clock } : {}),
    },
  )) as { moved: number };
  return { told, moved };
}
