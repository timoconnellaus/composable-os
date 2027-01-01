// Acceptance criterion 2: every operation has a description, zod schemas, a permission and a risk
// class. This test covers every registered operation, so new ones are checked automatically.
import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  ACTORS,
  coreOperations,
  coreRegistry,
  createRegistry,
  defineOperation,
  OPERATION_NAME_RE,
  operationProblems,
  PERMISSIONS,
  RISK_CLASSES,
} from "../src/index.ts";

describe("core registry", () => {
  it("registers every operation once", () => {
    const names = coreOperations.map((op) => op.name);
    expect(new Set(names).size).toBe(names.length);
    expect(coreRegistry.names().sort()).toEqual([...names].sort());
  });

  for (const op of coreOperations) {
    describe(op.name, () => {
      it("is complete", () => {
        expect(operationProblems(op)).toEqual([]);
        expect(op.name).toMatch(OPERATION_NAME_RE);
        expect(op.description.trim().length).toBeGreaterThanOrEqual(20);
        expect(op.input).toBeInstanceOf(z.ZodType);
        expect(op.output).toBeInstanceOf(z.ZodType);
        expect(PERMISSIONS).toContain(op.permission);
        expect(RISK_CLASSES).toContain(op.risk);
        for (const actor of op.actors ?? []) expect(ACTORS).toContain(actor);
      });

      it("has JSON-Schema-convertible input and output (for MCP tools)", () => {
        expect(() => z.toJSONSchema(op.input, { unrepresentable: "any" })).not.toThrow();
        expect(() => z.toJSONSchema(op.output, { unrepresentable: "any" })).not.toThrow();
      });

      it("read operations use a read permission", () => {
        // extension.check runs extension source in the sandbox, so it stays admin-only; the
        // update.* reads (Settings → Updates) and Settings → AI (ai.settings, ai.testRole,
        // ai.usage) are admin-only too, as are the policy adjudicator's settings and agreement
        // rate (adjudicator.get, adjudicator.agreement: policy:manage). A health form's answers
        // are read only with agreements:health (stage 44, ADR 0643), and the address a paper
        // form's copy would go to only by whoever may send it, agreements:paper (ADR 0645). An
        // acceptance kept after its person was erased is found only with agreements:manage
        // (agreement.kept.find, ADR 0646). A person's check-in cards are listed only with
        // people:cards (personCode.list, ADR 0783). Journeys are read with journeys:read (stage
        // 53, ADR 0800): members hold it, viewers do not; their settings (staff addresses) with
        // journeys:manage. Who may be signed at the desk, and on which tablet, is read by whoever
        // may start a desk session, agreements:desk (ADR 0649).
        // The finance months and figures are read only with finance:read (stage 52, ADR 0794).
        // The booking system's copy, its lists and To match with bookingSystem:manage (stage 65,
        // ADR 0922). The invoice event log is read with invoices:payments (stage 35 decision 11,
        // ADR 0730): what was paid, by which method, is that permission's. The accounting sync's
        // settings and mapping with accounting:manage (stage 61).
        // The shared inbox is read with inbox:read (ADR 0740). By name only: saved replies, which
        // only those who work the inbox use, with inbox:work, and its settings with inbox:manage
        // (ADR 0749).
        // Whom a checklist done on its own can be for (checklist.whoChoices, ADR 0651: the
        // grantable permissions among them) is read by whoever writes checklists.
        // Outside practitioners' accounts are listed with practitioners:manage (stage 43, ADR 0581).
        // Screen versions are read with screens:upload (stage 75 step 3, ADR 0961).
        // The screens on the wall are listed with screens:control (stage 83 step 4, ADR 1032).
        // The photos a member asked to be taken down are listed with photos:check (ADR 2100).
        // A person's holds, with why and the private note, and what one person can book, with
        // people:hold (stage 146, ADR 2060).
        // Who owes money, and the message to write to them, with subscriptions:manage (stage 160,
        // ADR 2203), who asked to leave (stage 161, ADR 2212) and who asked to pause (stage 162,
        // ADR 2224). The door code is read with settings:manage (stage 169, ADR 2292).
        const readsByName: Record<string, string> = {
          "door.code.get": "settings:manage",
          "owing.list": "subscriptions:manage",
          "subscription.leavingRequests": "subscriptions:manage",
          "subscription.pauseAsks": "subscriptions:manage",
          "owing.message": "subscriptions:manage",
          "savedReply.list": "inbox:work",
          "savedReply.fill": "inbox:work",
          "inbox.settings.get": "inbox:manage",
          // Who a campaign's text would go to is read by whoever may send it (ADR 1370).
          "campaign.check": "texts:send",
          // A private chat is read by its two people, or by an admin who opened it (ADR 2194).
          "chat.get": "chat:private",
          "chat.list": "chat:private",
          "chat.between": "chat:open",
          "chat.readOpened": "chat:open",
          "chat.reports": "chat:open",
        };
        if (op.risk === "read" && readsByName[op.name]) {
          expect(op.permission).toBe(readsByName[op.name]);
        } else if (op.risk === "read") {
          expect([
            "photos:check",
            "people:hold",
            "proof:check",
            "practitioners:manage",
            "screens:upload",
            "screens:control",
            "accounting:manage",
            "bookingSystem:manage",
            "invoices:payments",
            "checklists:write",
            "journeys:read",
            "journeys:manage",
            "agreements:desk",
            "agreements:health",
            "people:cards",
            "agreements:manage",
            "agreements:paper",
            "inbox:read",
            "texts:read",
            "finance:read",
            "records:read",
            "audit:read",
            "users:manage",
            "policy:manage",
            "extensions:manage",
            "settings:manage",
            // Who a notice would reach, and who opened it (stage 188, ADR 2480).
            "notices:send",
          ]).toContain(op.permission);
        }
      });

      it("is not both curated for MCP and hidden from it", () => {
        if (op.mcp?.curated) expect(op.mcp.expose).not.toBe(false);
      });
    });
  }

  it("curates about 20 MCP tools, each with a model-facing description", () => {
    const curated = coreOperations.filter((op) => op.mcp?.curated);
    expect(curated.length).toBeGreaterThanOrEqual(12);
    // Stage 2's ~15, the extension authoring tools and Code Mode (stage 3b), and connections,
    // integration.call and suggested contacts (stage 6a), and the assistant's cards (stage 17;
    // show_card is the assistant's only, so external clients gain one), the assistant's two offers
    // (stage 17 W4), and agents and approvals (stage 17 W5: five tools). None of the last seven is
    // listed to external clients: createCrmMcpServer leaves out what their actor cannot call.
    expect(curated.length).toBeLessThanOrEqual(39);
    for (const op of curated) expect(op.description.trim().length).toBeGreaterThanOrEqual(60);
  });

  it("hides erase, role changes, purge, policy changes and approvals from MCP", () => {
    for (const name of [
      "person.erase",
      "organisation.erase",
      "user.updateRole",
      "trash.purge",
      "policy.update",
      "approval.approve",
      "approval.reject",
      "connectedApp.revoke",
      "connectedApp.register",
    ]) {
      expect(coreRegistry.get(name)?.mcp?.expose, name).toBe(false);
    }
  });

  it("can look operations up by name", () => {
    expect(coreRegistry.get("person.create")?.name).toBe("person.create");
    expect(coreRegistry.require("person.list").risk).toBe("read");
    expect(coreRegistry.get("nope.nothing")).toBeUndefined();
  });
});

describe("defineOperation", () => {
  const valid = {
    name: "thing.do",
    description: "Does the thing, for tests. Has no side effects at all.",
    input: z.object({}),
    output: z.object({}),
    permission: "records:read",
    risk: "read",
    handler: async () => ({}),
  } as const;

  it("accepts a complete definition", () => {
    expect(defineOperation(valid).name).toBe("thing.do");
  });

  it.each([
    ["name", { name: "Thing" }],
    ["description", { description: "short" }],
    ["input", { input: undefined }],
    ["output", { output: undefined }],
    ["permission", { permission: undefined }],
    ["risk", { risk: "spicy" }],
    ["handler", { handler: undefined }],
  ])("rejects a definition with a bad %s", (_what, patch) => {
    // biome-ignore lint/suspicious/noExplicitAny: deliberately malformed definitions.
    expect(() => defineOperation({ ...valid, ...patch } as any)).toThrow();
  });

  it("rejects duplicate names in a registry", () => {
    const op = defineOperation(valid);
    expect(() => createRegistry([op, op])).toThrow(/Duplicate/);
  });
});
