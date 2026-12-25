// A page a person takes to their doctor (stage 177, ADR 2372): who it is for, what the letter
// should say, and room for the doctor to say it. It holds nothing of what they answered.
import { BODY_SIZE, type Font, Layout, LEFT, pdfFile, RIGHT } from "./core.ts";

export interface DoctorForm {
  /** The business's name. */
  business: string;
  /** Who would train. */
  name: string;
  /** What the letter should say, in the business's words. */
  says: string;
}

const LINE = "______________________________________________";

/** The PDF file of `form`. The same form always gives the same bytes. */
export function doctorFormPdf(form: DoctorForm): Uint8Array<ArrayBuffer> {
  const layout = new Layout("This form is too long for a PDF");
  const say = (text: string, font: Font = "F1", size = BODY_SIZE) => {
    layout.paragraph([[{ font, text }]], LEFT, size, { leading: size * 1.4 });
    layout.space(6);
  };
  const choice = (text: string) => {
    layout.ensure(24);
    layout.box(LEFT, layout.y - BODY_SIZE, false);
    layout.paragraph([[{ font: "F1", text }]], LEFT + 18, BODY_SIZE);
    layout.space(8);
  };
  say(form.business, "F1", 10);
  say("For your doctor", "F2", 18);
  layout.rule(LEFT, RIGHT, 0.75);
  layout.space(10);
  say(`${form.name} would like to train at ${form.business}, and we need a letter first.`);
  say(form.says);
  say("Your doctor can write their own letter, or fill this in.");
  layout.space(8);
  say("Can they train?", "F2", 12);
  choice("Yes");
  choice("Yes, with limits");
  choice("Not yet");
  for (const label of ["What to avoid", "Good until", "Doctor's name", "Signature", "Date"]) {
    layout.space(12);
    say(`${label}: ${LINE}`);
  }
  return pdfFile(
    layout.pages.map((ops) => `${ops.join("\n")}\n`),
    { title: "For your doctor", producer: "Composable OS health" },
  );
}
