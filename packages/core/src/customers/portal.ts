// Which sections of My account a signed-in customer has (stage 48 step 5, ADR 0710). The base
// sections always (Payment method only for someone who pays a subscription, credit only for someone
// who has some or where there are gift cards, warnings only for someone who was given one, guests only for someone
// whose plan lets them bring one, What's changed only once they were told something);
// a shipped pack's
// section when the pack is installed and active and the caller, or a child linked to them where
// the object opens to guardians, holds a record of one of the objects its `portal` declaration
// names in `has`, read through the seam (`ownReadSource`: their own records, never what is shared
// with every signed-in customer). No pack code runs: the declaration is the pack's manifest, and
// whether a section shows is a count of rows. The client renders the answer.
//
// A pack may also name a form object that lists its forms in Account (ADR 2476): that section shows
// while there is a form the customer may answer, at two reads for each such object.
//
// Cost: six statements whatever is installed: what the business asks about photos and
// emergencies, whether members bring guests (what they hold is read only then), what is rewarded, the installed shipped packs' `portal` declarations,
// which of them have things for a customer's calendar, and one statement of EXISTS checks (one row, a column each) over every named object and the
// subscriptions the caller pays. The checks are split over more statements only past
// `CHECKS_PER_STATEMENT`, which the packs in the repository (seven objects) do not reach.

import { jsonColumn } from "@composable-os/db";
import type { PortalSectionManifest } from "@composable-os/sdk";
import { type RawBuilder, sql } from "kysely";
import { type CareSettings, loadCareSettings } from "../care/settings.ts";
import { OperationError } from "../errors.ts";
import { getObject } from "../fields/index.ts";
import { mayBring } from "../guests/plans.ts";
import { accountForms } from "../intake/forms.ts";
import { toldSince } from "../notices/send.ts";
import type { HandlerContext } from "../operation.ts";
import { inProductWords } from "../product.ts";
import { perksFor } from "../rewards/perks.ts";
import { loadRewards } from "../rewards/settings.ts";
import { bringsFriends } from "../rewards/visits.ts";
import { giftCardsExist } from "../stored-value/gift-cards.ts";
import { dependantsSql } from "../visibility/guardians.ts";
import { ownReadSource } from "../visibility/index.ts";
import { entryObjects } from "./calendar-entries.ts";

/**
 * The base sections and where they sit (the client's `BASE_SECTIONS` holds the same keys, labels
 * and orders): a pack's sit at 1 to 59, after the calendar.
 */
export const BASE_PORTAL_SECTIONS = [
  // Everything booked, first, and its link for a calendar app (stage 142): only where an installed
  // pack has something to put on it (`calendarEntry`).
  { key: "calendar", label: "Calendar", order: 0 },
  { key: "orders", label: "Orders", order: 60 },
  // Only for somebody whose plan lets them bring a guest (stage 181), or who is rewarded for a friend
  // (stage 189).
  { key: "guests", label: "Bring a friend", order: 62 },
  // Somebody with one they may use (stage 189).
  { key: "perks", label: "Perks", order: 63 },
  // Someone with credit, or a business with gift cards whose code could be added (stage 155).
  { key: "credit", label: "{Term:business} credit", order: 65 },
  // Someone who was given one, or whose child was (stage 180).
  { key: "warnings", label: "Warnings", order: 67 },
  { key: "agreements", label: "Agreements", order: 70 },
  // Only where the business asks about photos or whom to call (stage 178).
  { key: "care", label: "Photos and emergencies", order: 75 },
  { key: "family", label: "Family", order: 80 },
  // What the business told them (stage 188): only once there is something to read.
  { key: "changes", label: "What's changed", order: 82 },
  { key: "payment", label: "Payment method", order: 85 },
  { key: "details", label: "Your details", order: 90 },
  { key: "calendarLink", label: "Keep my phone calendar up to date", order: 91 },
  { key: "contact", label: "Contact preferences", order: 92 },
  { key: "devices", label: "Sign-in and devices", order: 95 },
  // Last, for every customer: deleting the account from their own side (stage 48 step 7).
  { key: "delete", label: "Delete my account", order: 99 },
] as const;

export interface PortalSection {
  /** A base section's key (`orders`), or a pack's as `<pack>.<key>` (`memberships.memberships`). */
  key: string;
  /** The pack it is from; null for a base section. */
  pack: string | null;
  label: string;
  order: number;
  /** The blocks that draw it, from the pack's declaration; null for a base section. */
  web: { block: string; export: string } | null;
  native: { block: string; export: string } | null;
}

/**
 * Each check binds at most three values (the caller's id twice and the link's kind, for an object
 * that opens to guardians): 25 stay well under 100 bound variables.
 */
const CHECKS_PER_STATEMENT = 25;

/** Packs whose installed declaration could not be read, said once each per isolate. */
const unreadable = new Set<string>();

/** The sections the installed, active, shipped packs declare, in the business's words. */
export async function declaredSections(
  db: HandlerContext["db"],
): Promise<{ pack: string; key: string; section: PortalSectionManifest }[]> {
  // Shipped packs only: a runtime extension's `portal` is refused at check and install, and
  // ignored here.
  const { rows } = await sql<{ id: string; portal: unknown }>`SELECT id,
      manifest -> 'portal' AS portal
    FROM core_extensions
    WHERE status = 'active' AND source = 'shipped'
      AND manifest ->> 'portal' IS NOT NULL
    ORDER BY id`.execute(db);

  const candidates: { pack: string; key: string; section: PortalSectionManifest }[] = [];
  for (const row of rows) {
    try {
      const declared = inProductWords(
        jsonColumn<Record<string, PortalSectionManifest>>(row.portal),
      );
      for (const [key, section] of Object.entries(declared)) {
        if (Array.isArray(section?.has) && section.has.length) {
          candidates.push({ pack: row.id, key, section });
        }
      }
    } catch {
      // One unreadable row never takes the others' sections away: it adds nothing.
      if (!unreadable.has(row.id)) {
        unreadable.add(row.id);
        console.warn(`me.portal: the installed portal declaration of ${row.id} could not be read`);
      }
    }
  }

  return candidates;
}

/** What the care section is called: only what the business asks about. Null when it asks nothing. */
function careLabel({ photos, emergency }: CareSettings): string | null {
  if (emergency === "off") return photos ? "Photos" : null;
  return photos ? "Photos and emergencies" : "In an emergency";
}

export async function portalOf(
  ctx: HandlerContext,
): Promise<{ sections: PortalSection[]; paysSubscription: boolean }> {
  if (ctx.principal.kind !== "customer") {
    throw new OperationError("internal", `${ctx.operation} is for a customer's call`);
  }
  const me = ctx.principal.personId;
  const candidates = await declaredSections(ctx.db);

  // One check per object named, each read through the seam; the subscriptions the caller pays
  // last (ADR 0487: a subscription is its payer's).
  const objects = [
    ...new Set(
      candidates.flatMap((c) => c.section.has.filter((name) => name.startsWith(`${c.pack}.`))),
    ),
  ];
  const checks: { name: string; query: RawBuilder<unknown> }[] = [];
  for (const name of objects) {
    const definition = getObject(name);
    // Their own records only (and a child's where the object opens to guardians): an object
    // without a customer declaration holds none of theirs.
    if (!definition?.customer) continue;
    const source = ownReadSource(ctx, definition, "held");
    checks.push({ name, query: sql`EXISTS (SELECT 1 FROM ${source})` });
  }
  checks.push({
    name: "",
    query: sql`EXISTS (SELECT 1 FROM core_subscription
      WHERE payer_person_id = ${me} AND state NOT IN ('ended', 'expired'))`,
  });
  checks.push({
    name: "credit",
    query: sql`(EXISTS (SELECT 1 FROM core_stored_value
        WHERE kind = 'credit' AND (person_id = ${me} OR person_id IN (${dependantsSql(me)})))
      OR ${giftCardsExist})`,
  });
  checks.push({
    name: "changes",
    query: sql`EXISTS (SELECT 1 FROM core_notice n
      WHERE n.state = 'sent' AND n.sent_at > ${toldSince(ctx.now)}
        AND ((n.what <> 'price' AND n.audience ->> 'kind' = 'everyone') OR EXISTS (
          SELECT 1 FROM core_notice_person p WHERE p.notice_id = n.id AND p.person_id = ${me}
            AND (CASE WHEN p.facts IS NULL THEN p.state IN ('queued', 'told', 'not_told')
              ELSE p.state = 'told' AND p.reason IS NULL END))))`,
  });
  checks.push({
    name: "warnings",
    query: sql`EXISTS (SELECT 1 FROM core_warning
      WHERE does != 'note' AND (person_id = ${me} OR person_id IN (${dependantsSql(me)})))`,
  });
  const held = new Set<string>();
  // A pack's forms listed in Account (ADR 2476) are nobody's records: the section shows while
  // there is one this customer may answer.
  for (const name of objects) {
    const { intake } = getObject(name) ?? {};
    if (intake?.role !== "form" || !intake.account) continue;
    if ((await accountForms(ctx, name)).length) held.add(name);
  }
  let hasChanges = false;
  let hasCredit = false;
  let hasWarnings = false;
  let paysSubscription = false;
  for (let at = 0; at < checks.length; at += CHECKS_PER_STATEMENT) {
    const part = checks.slice(at, at + CHECKS_PER_STATEMENT);
    // One row of EXISTS columns, not a compound SELECT: SQLite limited a compound's terms.
    const row = (
      await sql<Record<string, number>>`SELECT ${sql.join(
        part.map((check, i) => sql`${check.query} AS ${sql.ref(`c${i}`)}`),
      )}`.execute(ctx.db)
    ).rows[0];
    part.forEach((check, i) => {
      if (!row?.[`c${i}`]) return;
      if (check.name === "") paysSubscription = true;
      else if (check.name === "credit") hasCredit = true;
      else if (check.name === "changes") hasChanges = true;
      else if (check.name === "warnings") hasWarnings = true;
      else held.add(check.name);
    });
  }

  const rewards = loadRewards(ctx.db);
  const [entries, asked, brings, refers, perks] = await Promise.all([
    entryObjects(ctx.db),
    loadCareSettings(ctx.db),
    mayBring(ctx, me),
    rewards.then((set) => bringsFriends(ctx, me, set)),
    rewards.then((set) => perksFor(ctx.db, me, ctx.now, set)),
  ]);
  const books = entries.length > 0;
  const care = careLabel(asked);
  const sections: PortalSection[] = BASE_PORTAL_SECTIONS.filter((s) =>
    s.key === "payment"
      ? paysSubscription
      : s.key === "calendar" || s.key === "calendarLink"
        ? books
        : s.key === "care"
          ? care !== null
          : s.key === "changes"
            ? hasChanges
            : s.key === "warnings"
              ? hasWarnings
              : s.key === "guests"
                ? brings || refers
                : s.key === "perks"
                  ? perks.length > 0
                  : s.key !== "credit" || hasCredit,
  ).map((s) => ({
    ...s,
    label: s.key === "care" && care ? care : inProductWords(s.label),
    pack: null,
    web: null,
    native: null,
  }));
  for (const { pack, key, section } of candidates) {
    if (!section.has.some((name) => held.has(name))) continue;
    sections.push({
      key: `${pack}.${key}`,
      pack,
      label: section.label,
      order: section.order,
      web: section.web ? { block: section.web.block, export: section.web.export } : null,
      native: section.native
        ? { block: section.native.block, export: section.native.export }
        : null,
    });
  }
  sections.sort((a, b) => a.order - b.order || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  return { sections, paysSubscription };
}
