// The parts checks' preview of PartyCard (design/tools/parts-styles.mjs, parts-pictures.mjs): the part
// with what its design's variant holds.
import { Button } from "../../../packages/ui/src/components/button.tsx";
import { PartyCard } from "../../../packages/ui/src/components/party-card.tsx";

// The part's "role" is the party's (the design's property), not an ARIA role: given in an object.
const WORDS = { role: "Tenant", name: "Amy Tran", detail: "0412 555 018" };

export default function Preview({ values }: { values: Record<string, string> }) {
  return (
    <PartyCard
      frame={values.frame as "plain" | "card"}
      {...WORDS}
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
