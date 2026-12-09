import { Button } from "../../../blocks/ui-button/button.tsx";
import { PartyCard } from "../../../blocks/ui-party-card/party-card.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="flex flex-col gap-3">
      {/* biome-ignore lint/a11y/useValidAriaRole: PartyCard's role is the party's (Customer), not an ARIA role. */}
      <PartyCard
        role="Customer"
        name="Alex Example"
        hasDetail
        detail="12 Sample Street, Sampletown"
      />
      {/* biome-ignore lint/a11y/useValidAriaRole: PartyCard's role is the party's (Customer), not an ARIA role. */}
      <PartyCard
        frame="card"
        role="Site contact"
        name="Sam Example"
        hasDetail
        detail="0400 000 000"
        hasNote
        note="Gate code 1234"
        hasActions
        actions={<Button variant="outline">Call</Button>}
      />
    </div>
  );
}
