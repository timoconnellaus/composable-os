import { useState } from "react";
import { Button } from "../../../blocks/ui-button/button.tsx";
import { Field, FieldDescription, FieldLabel } from "../../../blocks/ui-field/field.tsx";
import { Input } from "../../../blocks/ui-input/input.tsx";
import { ItemSheet } from "../../../blocks/ui-item-sheet/item-sheet.tsx";

export const width = 1024;
// The sheet open on an order, then expanded: the order's sections, and the action at the foot.
export const click = [
  { role: "button", name: "Mark sent with tracking" },
  { role: "button", name: "Show the whole order" },
];

export default function Preview() {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="h-[720px]">
      <Button variant="outline" onClick={() => setOpen(true)}>
        Mark sent with tracking
      </Button>
      <ItemSheet
        open={open}
        onOpenChange={setOpen}
        title="#1042 · Jess Tan · Club tee (M)"
        closeLabel="Close"
        expanded={expanded}
        onExpandedChange={setExpanded}
        expandLabel="Show the whole order"
        collapseLabel="Show less"
        pageHref="#order"
        pageLabel="Open order page"
        actionTitle="Mark sent"
        sections={[
          {
            key: "order",
            label: "Order",
            content: (
              <p className="text-sm">
                Club tee · M · black, 1 × $35.00. Postage $9.00. Paid by card.
              </p>
            ),
          },
          { key: "buyer", label: "Buyer", content: <p className="text-sm">Jess Tan</p> },
          { key: "history", label: "History", content: <p className="text-sm">Packed by Sam</p> },
        ]}
        footer={<Button className="w-full">Mark sent</Button>}
        className="top-0 right-auto bottom-auto left-[340px] h-[720px] sm:w-[684px]"
      >
        <Field>
          <FieldLabel htmlFor="tracking">Tracking number</FieldLabel>
          <Input id="tracking" placeholder="e.g. 33AB12345678" />
          <FieldDescription>Jess gets an email with the tracking number.</FieldDescription>
        </Field>
      </ItemSheet>
    </div>
  );
}
