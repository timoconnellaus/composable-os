// The builder's preview (stage 87 step 2, ADR 1091): a preview ticket is good only for its client,
// its key and 15 minutes; the copy's sample viewers are made once, and are plainly samples.
import { describe, expect, it } from "vitest";
import {
  makePreviewViewers,
  PREVIEW_TICKET_TTL_MS,
  previewTicketKey,
  previewViewersOf,
  readPreviewTicket,
  SAMPLE_CUSTOMER,
  SAMPLE_STAFF,
  signPreviewTicket,
  verifyPreviewTicket,
} from "../src/index.ts";
import { db, rawSql } from "./database.ts";

describe("preview tickets", () => {
  it("are good for their client, under their key, until they lapse", async () => {
    const key = await previewTicketKey("gym-a-staff-secret");
    const now = Date.parse("2026-12-02T10:00:00Z");
    const { ticket, expiresAt } = await signPreviewTicket(key, {
      client: "gym-a",
      viewer: "staff",
      subject: "usr_1",
      now,
    });
    expect(Date.parse(expiresAt) - now).toBe(PREVIEW_TICKET_TTL_MS);
    expect(await verifyPreviewTicket(key, ticket, "gym-a", now + 1_000)).toMatchObject({
      c: "gym-a",
      w: "staff",
      u: "usr_1",
    });
    // Another client's preview hostname, another client's key, too late, or changed: nothing.
    expect(await verifyPreviewTicket(key, ticket, "gym-b", now)).toBeNull();
    const other = await previewTicketKey("gym-b-staff-secret");
    expect(await verifyPreviewTicket(other, ticket, "gym-a", now)).toBeNull();
    expect(await verifyPreviewTicket(key, ticket, "gym-a", now + PREVIEW_TICKET_TTL_MS)).toBeNull();
    const [body, signature] = ticket.split(".") as [string, string];
    const forged = `${btoa(JSON.stringify({ ...readPreviewTicket(ticket), w: "owner" }))}.${signature}`;
    expect(await verifyPreviewTicket(key, forged, "gym-a", now)).toBeNull();
    expect(await verifyPreviewTicket(key, `${body}.${signature}.x`, "gym-a", now)).toBeNull();
    expect(readPreviewTicket({ not: "a ticket" })).toBeNull();
  });
});

describe("the copy's sample viewers", () => {
  it("are a sample staff member and a sample customer, made once, also by two calls at once", async () => {
    expect(await previewViewersOf(db)).toBeNull();
    const [viewers, together] = await Promise.all([makePreviewViewers(db), makePreviewViewers(db)]);
    expect(together).toEqual(viewers);
    expect(await makePreviewViewers(db)).toEqual(viewers);
    expect(
      await rawSql.all("SELECT id FROM core_user WHERE email = ?", SAMPLE_STAFF.email),
    ).toHaveLength(1);
    expect(await previewViewersOf(db)).toEqual(viewers);
    const staff = await rawSql.first(
      "SELECT name, email, role FROM core_user WHERE id = ?",
      viewers.staff,
    );
    expect(staff).toEqual({ name: SAMPLE_STAFF.name, email: SAMPLE_STAFF.email, role: "member" });
    const customer = await rawSql.first(
      "SELECT c.email, p.display_name FROM core_customer c JOIN core_person p ON p.id = c.person_id WHERE c.id = ?",
      viewers.customer.customerId,
    );
    expect(customer).toEqual({ email: SAMPLE_CUSTOMER.email, display_name: "Sample Customer" });
  });
});
