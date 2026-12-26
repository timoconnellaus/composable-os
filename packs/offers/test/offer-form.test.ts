// The offer editor's form (stage 170): what is typed comes back from what is saved, what is missing
// is said before it is sent, and an offer's words never leave out what follows a low price.
import { describe, expect, it } from "vitest";
import {
  blankOffer,
  exampleOf,
  givesOf,
  type Offer,
  type OfferForm,
  offerFormOf,
  offerInput,
  offerProblems,
  onOf,
  planExamples,
  whenOf,
  whoOf,
} from "../client/index.ts";

const SOLD = ["memberships.plan", "memberships.passtype", "ticketing.tickettype"] as const;
const names = {
  proofs: new Map([["student", "Student"]]),
  plans: new Map([["unlimited", "Unlimited"]]),
  passes: new Map([["ten", "10 classes"]]),
};
const form = (change: Partial<OfferForm> = {}): OfferForm => ({
  ...blankOffer([...SOLD]),
  name: "Spring intro",
  percent: "72",
  ...change,
});
/** An offer as the host answers it after a save. */
const saved = (input: ReturnType<typeof offerInput>): Offer =>
  ({
    ...Object.fromEntries(Object.entries(input).map(([k, v]) => [k, v ?? null])),
    id: input.offerId ?? "o1",
    state: input.live ? "active" : "draft",
    who: "anyone",
    organisations: [],
    tag: null,
    plans: input.plans ?? [],
    appliesTo: input.appliesTo ?? [],
    used: 0,
    held: 0,
    given: 0,
    paidAfter: 0,
  }) as unknown as Offer;

describe("the offer editor's form", () => {
  it("starts at a percentage off a plan's first payment, for new people, once each, by itself", () => {
    expect(offerInput(form(), true)).toMatchObject({
      live: true,
      kind: "percent",
      percent: 72,
      appliesTo: ["memberships.plan"],
      payments: 1,
      whoCan: ["new"],
      perPerson: 1,
      automatic: true,
      code: null,
      amount: null,
      gift: null,
    });
  });

  it("holds an offer it saved as it was typed", () => {
    const typed = form({
      gives: "percent",
      percent: "",
      second: "20",
      third: "30",
      later: "40",
      payments: "",
      somePlans: true,
      plans: ["unlimited"],
      who: { ...form().who, whoCan: ["families"] },
      ages: { from: 5, to: 12, in: "years" },
      from: "2027-01-01",
      until: "2027-01-31",
      byCode: true,
      code: "FAMILY27",
      totalUses: "100",
      minSpend: "20",
      note: "Term one",
    });
    const input = offerInput(typed, false);
    // Chosen plans are named by themselves: with the kind of thing too it would be on every plan.
    expect(input).toMatchObject({ appliesTo: [], plans: ["unlimited"], second: 20 });
    expect(offerFormOf(saved(input))).toEqual({ ...typed, offerId: "o1" });
  });

  it("saves only what goes with what is picked", () => {
    const input = offerInput(
      form({ gives: "free", giftPass: "ten", second: "20", on: ["memberships.passtype"] }),
      false,
    );
    expect(input).toMatchObject({
      kind: "free",
      giftPass: "ten",
      percent: null,
      payments: null,
      second: null,
    });
  });

  it("says what is missing; a draft needs only its name and what it's on", () => {
    expect(offerProblems(form({ percent: "" }), false)).toBeNull();
    expect(offerProblems(form({ percent: "" }), true)).toMatchObject({
      gives: expect.stringContaining("percentage"),
    });
    expect(offerProblems(form({ name: " ", on: [] }), false)).toMatchObject({
      name: "Add a name",
      on: "Pick what it's on",
    });
    expect(offerProblems(form({ percent: "100", payments: "" }), true)).toMatchObject({
      payments: expect.stringContaining("Every payment would be free"),
    });
    expect(offerProblems(form({ percent: "120" }), false)).toHaveProperty("gives");
    expect(offerProblems(form({ from: "2027-02-01", until: "2027-01-01" }), false)).toHaveProperty(
      "dates",
    );
    expect(offerProblems(form({ byCode: true, code: "ab-12" }), false)).toHaveProperty("code");
    expect(offerProblems(form({ byCode: true }), true)).toBeNull();
    expect(offerProblems(form({ gives: "free" }), true)).toHaveProperty("gives");
    expect(offerProblems(form({ somePlans: true }), false)).toHaveProperty("plans");
  });

  it("words an offer, and shows an example with what follows it", () => {
    const f = form({ payments: "2" });
    expect(givesOf(f, names, "AUD")).toBe("72% off the first 2 payments");
    expect(whoOf(f, names)).toBe("New people");
    expect(onOf(form({ somePlans: true, plans: ["unlimited"] }), names)).toBe("Unlimited");
    expect(whenOf(form({ until: "2027-01-31" }))).toBe("Until 31 Jan 2027");
    const example = planExamples(
      [{ id: "unlimited", values: { title: "Unlimited" } }],
      [{ id: "p", values: { plan: "unlimited", amount: 50, unit: "week", count: 2 } }],
    )[0];
    if (!example) throw new Error("no example");
    expect(exampleOf(f, example, "AUD")).toEqual({
      usual: "$50.00 every 2 weeks",
      now: "$14.00 every 2 weeks for 2 payments, then $50.00",
    });
    expect(exampleOf(form({ percent: "" }), example, "AUD")).toBeNull();
    expect(
      givesOf(
        form({
          percent: "",
          second: "20",
          third: "30",
          who: { ...f.who, whoCan: ["families"] },
        }),
        names,
        "AUD",
      ),
    ).toBe("2nd child 20% off, 3rd child 30% off");
  });
});
