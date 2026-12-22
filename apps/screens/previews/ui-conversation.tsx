import { Conversation } from "../../../blocks/ui-conversation/conversation.tsx";

export const width = 520;

export default function Preview() {
  return (
    <div className="grid gap-4">
      <div className="flex h-[420px] flex-col overflow-hidden rounded-md border">
        <Conversation
          empty="No texts with Sam yet"
          texts={[
            {
              id: "1",
              from: "us",
              text: "Your visit is booked for Wed 4 Mar, 2 to 4 pm.",
              day: "Fri 27 Feb",
              time: "9:07 am",
              sentBy: { kind: "automatic", name: "Visit booked" },
            },
            {
              id: "2",
              from: "them",
              text: "The side gate is unlocked.",
              day: "Yesterday",
              time: "5:40 pm",
            },
            {
              id: "3",
              from: "us",
              text: "Thanks Sam, see you Wednesday.",
              day: "Yesterday",
              time: "5:52 pm",
              sentBy: { kind: "person", name: "Jo" },
            },
            {
              id: "4",
              from: "us",
              text: "Hi Sam, I'm about 20 minutes away.",
              day: "Today",
              time: "1:38 pm",
              sentBy: { kind: "person", name: "Jo" },
              state: "Not sent",
              failed: true,
              why: "It did not go: the number is one digit short.",
            },
          ]}
          draft="Hi Sam, running about 15 minutes late. Jo"
        />
      </div>
      <div className="flex h-24 flex-col overflow-hidden rounded-md border">
        <Conversation empty="No texts with Sam yet" texts={[]} />
      </div>
    </div>
  );
}
