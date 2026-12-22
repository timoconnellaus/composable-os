import { Button } from "../../../blocks/ui-button/button.tsx";
import { MessageDraft, TextMessage } from "../../../blocks/ui-messages/messages.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="flex flex-col gap-3">
      <TextMessage
        from="them"
        text="Running ten minutes late, sorry."
        hasMeta
        meta="Sam Example · 7:52 am"
      />
      <TextMessage from="us" text="No worries, see you soon." hasMeta meta="Sent 7:53 am" />
      <MessageDraft
        to="Alex Example"
        hasSubject
        subject="Your quote for the bathroom"
        text="Hi Alex, the quote is attached. It holds for 30 days."
        hasAttached
        attached="Quote Q-1042.pdf"
        actions={<Button>Send</Button>}
      />
    </div>
  );
}
