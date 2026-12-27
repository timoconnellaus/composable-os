// The page a person takes to their doctor (stage 177, ADR 2372): the same bytes for the same form,
// who it is for and what the letter should say, in one page however long the business's words are.
import { describe, expect, it } from "vitest";
import { doctorFormPdf } from "../src/doctor-form.ts";
import { drawnText } from "./read.ts";

const form = {
  business: "Fixture Studio",
  name: "Fixture Person",
  says: "Say they are OK to train.",
};
const text = (bytes: Uint8Array) => new TextDecoder("latin1").decode(bytes);

describe("the form for a doctor", () => {
  it("is a PDF, the same each time", () => {
    const file = doctorFormPdf(form);
    expect(text(file)).toMatch(/^%PDF-/);
    expect(doctorFormPdf(form)).toEqual(file);
  });

  it("says who it is for, what the letter should say and what a doctor can choose", () => {
    const words = drawnText(doctorFormPdf(form));
    for (const said of ["Fixture Person", "OK to train", "Yes, with limits", "What to avoid"]) {
      expect(words).toContain(said);
    }
  });

  it("takes words as long as the setting allows", () => {
    expect(text(doctorFormPdf({ ...form, says: "Fixture words. ".repeat(40) }))).toMatch(/^%PDF-/);
  });
});
