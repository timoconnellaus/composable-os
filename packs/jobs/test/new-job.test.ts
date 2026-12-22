// The New job form's own logic (stage 104 step 3): what it sends the host, and who the host says
// a new customer may already be.
import { describe, expect, it } from "vitest";
import { EMPTY_NEW_JOB, newJobInput, peopleOnFile } from "../client/new-job.ts";

const typed = {
  ...EMPTY_NEW_JOB,
  firstName: " Mel ",
  mobile: "0400 000 001",
  address: { ...EMPTY_NEW_JOB.address, line1: "9 Example Rd", city: "Newtown", postalCode: "2042" },
  work: "Power point not working ",
};

describe("what the form sends", () => {
  it("a new customer with what was typed, and nothing for what was left empty", () => {
    expect(newJobInput(typed, "new-1")).toEqual({
      title: "Power point not working",
      customer: { firstName: "Mel", mobile: "0400 000 001" },
      site: { line1: "9 Example Rd", suburb: "Newtown", postcode: "2042" },
      requestId: "new-1",
    });
    expect(
      newJobInput(
        { ...typed, lastName: "Tran", email: "mel@example.com", urgent: true, pricing: "fixed" },
        "new-1",
      ),
    ).toMatchObject({
      customer: { firstName: "Mel", lastName: "Tran", email: "mel@example.com" },
      urgent: true,
      pricing: "fixed",
    });
  });

  it("someone on file is named by id; someone new all the same says so", () => {
    const theirs = newJobInput(typed, "new-1", { customerId: "per_1" });
    expect(theirs).toMatchObject({ customerId: "per_1" });
    expect(theirs).not.toHaveProperty("customer");
    expect(newJobInput(typed, "new-1", { confirmNew: true })).toMatchObject({
      customer: { firstName: "Mel" },
      confirmNew: true,
    });
  });
});

describe("who the host says they may be", () => {
  const people = [{ id: "per_1", title: "Mel Tran", reasons: ["Same phone number"] }];
  it("reads the refusal as the staff app gives it and as a plain client does", () => {
    const lifted = { details: { rule: "possible_duplicates", people } };
    const nested = { details: { code: "conflict", details: { rule: "person_exists", people } } };
    const mel = { id: "per_1", name: "Mel Tran", reasons: ["Same phone number"] };
    expect(peopleOnFile(lifted)).toEqual([{ ...mel, holds: false }]);
    // Someone who holds the email typed: the host adds nobody new with it.
    expect(peopleOnFile(nested)).toEqual([{ ...mel, holds: true }]);
  });

  it("another refusal names nobody", () => {
    expect(peopleOnFile(new Error("no"))).toEqual([]);
    expect(peopleOnFile({ details: { rule: "crew_empty", people } })).toEqual([]);
  });
});
