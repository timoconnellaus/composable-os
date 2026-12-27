// The demo gym's health form (stage 177): a working copy with questions to look at, and what a yes
// would do for each. Holding people on an answer stays off, as it does in every gym until a lawyer
// has looked, and the form is not published, so the demo asks nobody anything and holds nobody.
import { type DemoStep, ref } from "@composable-os/demo-data";

interface DemoQuestion {
  key: string;
  text: string;
  childText: string;
  does: "tell" | "read" | "letter" | "days";
  days?: number;
}

const FORM = "agreement:health";

const QUESTIONS: readonly DemoQuestion[] = [
  {
    key: "heart",
    text: "Do you have a heart condition, or get chest pain when you exercise?",
    childText: "Does {name} have a heart condition, or get chest pain when they exercise?",
    does: "letter",
  },
  {
    key: "injury",
    text: "Do you have an injury or an operation you're still getting over?",
    childText: "Does {name} have an injury or an operation they're still getting over?",
    does: "read",
  },
  {
    key: "pregnant",
    text: "Are you pregnant, or have you had a baby in the last six months?",
    childText: "Is {name} pregnant, or have they had a baby in the last six months?",
    does: "read",
  },
  {
    key: "head_knock",
    text: "Have you had a head knock in the last two weeks?",
    childText: "Has {name} had a head knock in the last two weeks?",
    does: "days",
    days: 14,
  },
  {
    key: "medicine",
    text: "Do you take any medicine a coach should know about, like an inhaler?",
    childText: "Does {name} take any medicine a coach should know about, like an inhaler?",
    does: "tell",
  },
];

export function healthSteps(): DemoStep[] {
  return [
    {
      key: FORM,
      op: "agreement.create",
      input: { title: "Health questions", kind: "health" },
      makes: { object: "agreementDocument" },
    },
    {
      key: "agreement:health:words",
      op: "agreement.draft.save",
      input: {
        id: ref(FORM),
        body: {
          blocks: [
            {
              type: "paragraph",
              content: [
                {
                  type: "text",
                  text: "Tell us about your health so your coach can keep you safe. Only the staff we name read your answers.",
                },
              ],
            },
          ],
        },
        tickLabel: "My answers are true",
        childTickLabel: "My answers about {name} are true",
        questions: QUESTIONS.map(({ key, text, childText }) => ({
          key,
          text,
          childText,
          noteOnYes: true,
        })),
        askAgainMonths: 12,
      },
    },
    ...QUESTIONS.filter((q) => q.does !== "tell").map(
      (q): DemoStep => ({
        key: `agreement:health:${q.key}`,
        op: "health.questions.set",
        input: {
          documentId: ref(FORM),
          key: q.key,
          does: q.does,
          ...(q.days ? { days: q.days } : {}),
        },
      }),
    ),
  ];
}
