// The parts checks' preview of MessageDraft (design/tools/parts-styles.mjs, parts-pictures.mjs): the part
// with what its design's variant holds.
import { Button } from "../../../packages/ui/src/components/button.tsx";
import { MessageDraft } from "../../../packages/ui/src/components/messages.tsx";

export default function Preview({ values }: { values: Record<string, string> }) {
  // On a phone the buttons are stacked at their touch size, the one that sends first.
  const phone = values.breakpoint === "phone";
  const send = (
    <Button className={phone ? "h-11 self-stretch" : undefined}>Send text to Amy Tran</Button>
  );
  const other = (
    <Button variant="outline" className={phone ? "h-11 self-stretch" : undefined}>
      Offer other times
    </Button>
  );
  return (
    <MessageDraft
      to="Text to Amy Tran, 0412 555 018"
      text="Hi Amy, it's Jo from Marsh Plumbing & Gas. Cooks River Realty asked us to fix your toilet cistern. Can Dale come Wed 9 Dec between 8 and 10 am, or Thu 10 Dec between 12 and 2 pm?"
      actions={
        phone ? (
          <>
            {send}
            {other}
          </>
        ) : (
          <>
            {other}
            {send}
          </>
        )
      }
    />
  );
}
