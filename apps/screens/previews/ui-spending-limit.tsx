import { Button } from "../../../blocks/ui-button/button.tsx";
import { SpendingLimit } from "../../../blocks/ui-spending-limit/spending-limit.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="flex flex-col gap-3">
      <SpendingLimit
        limitLabel="Your limit"
        limit="$500.00"
        costLabel="This order"
        cost="$320.00"
      />
      <SpendingLimit
        state="over"
        limitLabel="Your limit"
        limit="$500.00"
        costLabel="This order"
        cost="$640.00"
        hasDiff
        diffLabel="Over by"
        diff="$140.00"
        hasMessage
        message="The office approves an order over your limit."
        action={<Button>Ask the office</Button>}
      />
    </div>
  );
}
