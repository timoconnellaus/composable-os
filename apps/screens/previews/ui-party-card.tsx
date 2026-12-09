import { Button } from "../../../blocks/ui-button/button.tsx";
import { PartyCard } from "../../../blocks/ui-party-card/party-card.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="flex flex-col gap-3">
      <PartyCard
        partyRole="Customer"
        name="Alex Example"
        hasDetail
        detail="12 Sample Street, Sampletown"
      />
      <PartyCard
        frame="card"
        partyRole="Site contact"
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
