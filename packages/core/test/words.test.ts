// The host's words (stage 86 Part H): core's message file read through the translator with the
// product's glossary, so a client's notices say its terms; and an error's key and parameters
// beside its English message, on the wire and in the HTTP envelope.
import { checkMessages } from "@composable-os/sdk";
import { afterEach, describe, expect, it } from "vitest";
import en from "../messages/en.ts";
import { ConflictError, NotFoundError, toOperationError, ValidationError } from "../src/errors.ts";
import { errorReply } from "../src/http/envelope.ts";
import { NOTIFICATION_TYPES } from "../src/notifications/types.ts";
import { setDeployedProduct } from "../src/product.ts";
import { coreWords, productGlossary } from "../src/words.ts";

afterEach(() => setDeployedProduct(null));

describe("core's message file", () => {
  it("parses, every message", () => {
    expect(checkMessages(en)).toEqual([]);
  });

  it("names each notification type", () => {
    expect(NOTIFICATION_TYPES["approval.pending"].label).toBe("Approvals waiting");
    expect(NOTIFICATION_TYPES.digest.label).toBe(en["notifications.type.digest"]);
  });
});

describe("coreWords", () => {
  it("says the product's terms: the gym's members, the CRM's clients", () => {
    setDeployedProduct({ COS_PRODUCT: "gym" });
    expect(productGlossary().person?.other).toBe("members");
    expect(coreWords()("routineMail.available.body", { label: "Bookings" })).toMatch(
      /^Bookings can send its fixed emails to members \(/,
    );
    setDeployedProduct({ COS_PRODUCT: "crm" });
    expect(coreWords()("routineMail.available.body", { label: "Deals" })).toContain(
      "its fixed emails to clients (",
    );
  });

  it("fills a count", () => {
    expect(coreWords()("routineMail.orgCap.body", { count: 40 })).toMatch(/^40 routine emails/);
  });
});

describe("an error's words", () => {
  it("carries its key and params beside the English message", () => {
    const missing = new NotFoundError("person", "per_1");
    expect(missing.toJSON()).toEqual({
      code: "not_found",
      message: "No person with id per_1",
      key: "errors.notFound",
      details: { object: "person", id: "per_1" },
    });
    const wrong = new ValidationError("Bad", undefined, {
      key: "errors.invalidInput",
      params: { n: 1 },
    });
    expect(wrong.toJSON()).toMatchObject({ key: "errors.invalidInput", params: { n: 1 } });
    // One without a key is as it was.
    expect(new ConflictError("Taken").toJSON()).toEqual({ code: "conflict", message: "Taken" });
  });

  it("keeps it through toOperationError and into the HTTP envelope", () => {
    const stale = toOperationError(new Error("D1_ERROR: core_stock_movement_immutable"));
    expect(stale.key).toBe("errors.stockMovementFixed");
    const reply = errorReply(new NotFoundError("person", "per_1"), false);
    expect(reply.status).toBe(404);
    expect(JSON.parse(reply.body).error).toMatchObject({
      code: "not_found",
      key: "errors.notFound",
      message: "No person with id per_1",
    });
  });

  it("every key an error names is in core's file", () => {
    for (const key of ["errors.notFound", "errors.invalidInput", "errors.forbidden"]) {
      expect(en).toHaveProperty([key]);
    }
  });
});
