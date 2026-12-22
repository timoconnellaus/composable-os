// Stage 104 step 1: the trade's settings. The Jobs pack still passes the contract checks with its
// trade settings, the price list's fields and the fixed price record; every trade has a word for
// its people and a starter list a visit type can hold; and what a screen reads from the settings
// (the kinds of account, a deposit's legal limit, a row of the price list) follows them.
import { createTestHost } from "@composable-os/sdk/testing";
import { describe, expect, it } from "vitest";
import { depositLimit, lengthWords, orderKinds, workTypeOf } from "../client/settings.ts";
import extension from "../index.ts";
import { SETTINGS } from "../settings.ts";
import { PRICING, TRADES } from "../trades.ts";

const hostWith = () => createTestHost(extension, {});

describe("the trade's settings (stage 104 step 1)", () => {
  it("passes the contract checks with the settings, the price list and the fixed price", () => {
    const host = hostWith();
    expect(host.issues).toEqual([]);
    const { settings, objects } = host.manifest;
    for (const name of Object.keys(SETTINGS)) expect(settings[name], name).toBeDefined();
    // The archetype's own setting is still there.
    expect(settings.defaultPipeline).toBeDefined();
    // What a new business starts with (the plan's table of defaults).
    expect(settings.trade?.default).toBeUndefined();
    expect(settings.ordersWork?.default).toBe(false);
    expect(settings.firstContact?.default).toBe("text");
    expect(settings.visitWindow?.default).toBe("120");
    expect(settings.quoteValidDays?.default).toBe(30);
    expect(settings.deposit?.default).toBe("10");
    expect(settings.stagedPayments?.default).toBe(false);
    expect(settings.variationsWait?.default).toBe(true);
    expect(settings.callOutIncludesMinutes?.default).toBe(30);
    expect(settings.afterHours?.default).toBe(false);
    expect(settings.textsNamePerson?.default).toBe(false);
    // Money and what a customer is told wait for a person when anyone else changes them.
    for (const name of ["callOutFee", "afterHoursCallOutFee", "deposit", "ordersWork"]) {
      expect(settings[name]?.personApproves, name).toBe(true);
    }
    expect(settings.trade?.options?.map((o) => o.value)).toEqual(TRADES.map((t) => t.value));
    // A type of work says how it is priced and holds no price: a crew account reads visit types.
    const visitType = objects.visittype;
    expect(visitType?.fields.pricing?.options?.map((o) => o.value)).toEqual([...PRICING]);
    expect(visitType?.fields.pricing?.default).toBe("callout");
    for (const field of Object.values(visitType?.fields ?? {})) {
      expect(field.type).not.toBe("currency");
    }
    expect(host.manifest.roles.crew?.read).not.toContain("jobs.price");
    expect(host.manifest.roles.crew?.read).not.toContain("jobs.rate");
    expect(objects.price?.fields.amount?.type).toBe("currency");
    expect(objects.price?.unique).toEqual([{ fields: ["visitType"] }]);
  });

  it("gives every trade a word for its people and a starter list a visit type can hold", () => {
    expect(new Set(TRADES.map((t) => t.value)).size).toBe(TRADES.length);
    expect(TRADES.at(-1)?.value).toBe("other");
    const max = extension.objects?.visittype?.fields?.defaultMinutes as {
      min: number;
      max: number;
    };
    for (const trade of TRADES) {
      expect(trade.worker, trade.value).toMatch(/^[a-z][a-z ]+$/);
      expect(trade.workers, trade.value).toMatch(/^[a-z][a-z ]+$/);
      expect(trade.workers, trade.value).not.toBe(trade.worker);
      expect(trade.work.length, trade.value).toBeGreaterThanOrEqual(4);
      expect(new Set(trade.work.map((w) => w.key)).size, trade.value).toBe(trade.work.length);
      expect(new Set(trade.work.map((w) => w.name)).size, trade.value).toBe(trade.work.length);
      for (const work of trade.work) {
        expect(work.key, `${trade.value}.${work.key}`).toMatch(/^[a-z][a-z0-9-]*$/);
        expect(PRICING, work.name).toContain(work.pricing);
        expect(work.minutes, work.name).toBeGreaterThanOrEqual(max.min);
        expect(work.minutes, work.name).toBeLessThanOrEqual(max.max);
        expect(work.minutes % 15, work.name).toBe(0);
      }
    }
  });

  it("lists the kinds of business that order work only while any does", () => {
    // A business with customers only has no kinds, whatever the switches say.
    expect(orderKinds({ ordersFromAgencies: true })).toEqual([]);
    expect(orderKinds({ ordersWork: true, ordersFromAgencies: true })).toEqual(["agency"]);
    expect(
      orderKinds({ ordersWork: true, ordersFromAgencies: true, ordersFromBuilders: true }),
    ).toEqual(["agency", "builder"]);
    expect(orderKinds({ ordersWork: true })).toEqual([]);
  });

  it("says a deposit's legal limit only for a state it has a figure for", () => {
    expect(depositLimit("NSW")?.percent).toBe(10);
    expect(depositLimit("QLD")?.percent).toBe(20);
    expect(depositLimit("WA")?.percent).toBe(6.5);
    for (const state of ["VIC", "SA", "TAS", "ACT", "NT", "", null, undefined]) {
      expect(depositLimit(state), String(state)).toBeNull();
    }
  });

  it("reads a visit type as a row of the price list", () => {
    expect(
      workTypeOf({ id: "vt_1", values: { name: "Rewire", defaultMinutes: 480, pricing: "quote" } }),
    ).toEqual({
      id: "vt_1",
      name: "Rewire",
      minutes: 480,
      pricing: "quote",
      doneBy: null,
    });
    // A visit type from before the price list is priced by call-out.
    expect(workTypeOf({ id: "vt_2", title: "Clean", values: {} }).pricing).toBe("callout");
    expect([30, 60, 90, 480, 960].map(lengthWords)).toEqual([
      "30 min",
      "1 h",
      "1 h 30 min",
      "1 day",
      "2 days",
    ]);
  });
});
