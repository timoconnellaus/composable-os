import { useState } from "react";
import { Button } from "../../../blocks/ui-button/button.tsx";
import { MessageWriter } from "../../../blocks/ui-message-writer/message-writer.tsx";

export const width = 520;

const details = [
  { key: "first name", value: "Sam", group: "The person" },
  { key: "business name", value: "Example Trades", group: "The business" },
];

export default function Preview() {
  const [one, setOne] = useState("Hi {first name}, we can come Wed 4 Mar, 2 to 4 pm.");
  const [two, setTwo] = useState(
    "Hi {first name}, thanks for having us today. The tap is fixed and the invoice is on its way 💪",
  );
  return (
    <div className="grid gap-5">
      <div className="rounded-md border">
        <MessageWriter
          value={one}
          onValueChange={setOne}
          label="Text to Sam Example"
          placeholder="Text Sam"
          onSend={() => undefined}
          count={{ units: 46, perText: 160, texts: 1, odd: [], leanTexts: 1 }}
          details={details}
          saved={[]}
        />
      </div>
      <div className="rounded-md border">
        <MessageWriter
          value={two}
          onValueChange={setTwo}
          label="Text to Sam Example"
          onSend={() => undefined}
          onTakeOut={() => undefined}
          count={{ units: 86, perText: 70, texts: 2, odd: ["💪"], leanTexts: 1 }}
          details={details}
        />
      </div>
      <div className="rounded-md border">
        <MessageWriter
          value=""
          onValueChange={() => undefined}
          label="Text to Sam Example"
          blocked={{
            words: "Sam replied STOP, so texts to this number are off.",
            action: (
              <Button variant="outline" size="sm">
                Call
              </Button>
            ),
          }}
        />
      </div>
    </div>
  );
}
