// The parts checks' preview of PartyCard (design/tools/parts-styles.mjs, parts-pictures.mjs): the part
// with what its design's variant holds.
import { Button } from "../../../packages/ui/src/components/button.tsx";
import { PartyCard } from "../../../packages/ui/src/components/party-card.tsx";

export default function Preview({ values }: { values: Record<string, string> }) {
  return (
    <PartyCard
      frame={values.frame as "plain" | "card"}
      partyRole="Tenant"
      name="Amy Tran"
      detail="0412 555 018"
      actions={
        <>
          <Button variant="outline" size="sm">
            Text
          </Button>
          <Button variant="outline" size="sm">
            Call
          </Button>
        </>
      }
    />
  );
}
