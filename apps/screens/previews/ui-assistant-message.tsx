import { AssistantMessage } from "../../../blocks/ui-assistant-message/assistant-message.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="flex flex-col gap-3 p-4">
      <AssistantMessage
        from="you"
        text="Draft a six-week strength program, three sessions a week."
      />
      <AssistantMessage
        from="assistant"
        text="The draft is six weeks and eighteen sessions. One item needs your check."
      />
    </div>
  );
}
