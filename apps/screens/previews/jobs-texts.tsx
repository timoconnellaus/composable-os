import { createTextsHooks, TEXTS_HOOKS_CALL, type TextsOperations } from "@composable-os/client";
import { JobsSavedMessages } from "../../../packs/jobs/blocks/jobs-texts/texts.tsx";
import { at, dayAfter, fakeClient, react } from "../src/fake.ts";

const texts = createTextsHooks(
  react as never,
  fakeClient<TextsOperations>(TEXTS_HOOKS_CALL, {
    "text.saved.list": {
      details: [
        { key: "first name", value: null },
        { key: "business name", value: "Example Trades" },
        { key: "my first name", value: "Jo" },
      ],
      items: [
        {
          id: "svr_late",
          name: "Running late",
          words:
            "Hi {first name}, it's {my first name} from {business name}. Sorry, I'm running about 20 minutes late.",
          starter: true,
          reworded: false,
          readyWhen: "visit.running_late",
          version: 0,
          updatedAt: at("09:00", dayAfter(-30)),
        },
        {
          id: "svr_gate",
          name: "Side gate",
          words: "Hi {first name}, could you leave the side gate unlocked for us? Thanks.",
          starter: false,
          reworded: false,
          readyWhen: null,
          version: 0,
          updatedAt: at("09:00", dayAfter(-3)),
        },
      ],
    },
  }),
);

export const width = 900;

export default function Preview() {
  return <JobsSavedMessages texts={texts} />;
}

/** The office opens the starter to reword it. */
export const click = "Running late";
