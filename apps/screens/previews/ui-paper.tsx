import { MoneyLine, Paper, PaperHead, PaperText } from "../../../blocks/ui-paper/paper.tsx";

export const width = 640;

export default function Preview() {
  return (
    <Paper
      content={
        <>
          <PaperHead
            className="self-stretch"
            from="Northside Plumbing"
            fromLines={"ABN 00 000 000 000\n12 Example Road, Sampletown"}
            title="Tax invoice"
            number="INV-1042 · 8 December 2026"
          />
          <PaperText className="self-stretch" kind="heading" text="What we did" />
          <PaperText
            className="self-stretch"
            text="The garden tap was dripping at the spindle. We replaced the washer and tested it for 10 minutes."
          />
          <MoneyLine
            className="self-stretch"
            what="Call-out and first half hour"
            amount="1 × standard"
          />
          <MoneyLine className="self-stretch" kind="total" what="Total" amount="See invoice" />
        </>
      }
    />
  );
}
