import { SettingSentence } from "../../../blocks/ui-setting-sentence/setting-sentence.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="flex flex-col gap-3">
      <SettingSentence
        before="Remind people"
        selectTriggerChildren="2 hours"
        hasAfter
        after="before their class"
      />
      <SettingSentence
        control="switch"
        before="Ask for a card when someone books"
        hasSays
        says="On"
      />
    </div>
  );
}
