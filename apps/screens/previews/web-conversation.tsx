import { createTextsHooks, TEXTS_HOOKS_CALL, type TextsOperations } from "@composable-os/client";
import { PersonTexts } from "../../../blocks/web-conversation/person-texts.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { saved, thread } from "./data/texts.ts";

const texts = createTextsHooks(
  react as never,
  fakeClient<TextsOperations>(TEXTS_HOOKS_CALL, {
    "text.thread": thread,
    "text.saved.list": { items: saved, details: [] },
  }),
);

export const width = 560;

export default function Preview() {
  return (
    <div className="h-[640px] overflow-hidden rounded-md border">
      <PersonTexts
        texts={texts}
        personId={thread.person.id}
        detail="Enquiries: Came to trial"
        start="Hi {first name}, yes of course. I've saved you both a place 💪"
        onEditSaved={() => undefined}
      />
    </div>
  );
}
