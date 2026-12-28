// What brings somebody in and their first weeks, in the demo gym (stage 187): a free visit and a free
// assessment taken with no card, and a feedback form in Account with an answer to read. The free
// class on the website stays off, and setup's own feedback form a draft: clearing the demo would leave
// both as the demo set them. Last, so what everybody else holds is as it was.
import {
  addDays,
  type DemoOptions,
  type DemoStep,
  imports,
  localInstant,
  ref,
} from "@composable-os/demo-data";

export function firstWeeksSteps(o: DemoOptions): DemoStep[] {
  const form = ref("form:feedback");
  return [
    ...imports("memberships.passtype", [
      {
        key: "passtype:free-visit",
        values: {
          title: "Free visit",
          summary: "One free day to look around and train",
          price: 0,
          validDays: 1,
          startsOn: "visit",
          startWithinMonths: 1,
          covers: ["classes", "rooms"],
          onePerPerson: true,
          onceEveryMonths: 12,
          whoCan: ["new"],
          status: "on_sale",
        },
      },
      {
        key: "passtype:assessment",
        values: {
          title: "Free assessment",
          summary: "45 minutes with a coach to see where you are now",
          price: 0,
          uses: 1,
          validDays: 60,
          startsOn: "bought",
          covers: ["sessions"],
          services: [ref("service:assessment")],
          onePerPerson: true,
          status: "on_sale",
        },
      },
    ]),
    ...imports("forms.form", [
      {
        key: "form:feedback",
        values: {
          title: "Tell us how we're going",
          kind: "feedback",
          answeredBy: "customers",
          inAccount: true,
          makesTask: true,
          thanks: "Thank you. One of us will read this today.",
          questions: {
            items: [
              {
                kind: "text",
                key: "said",
                label: "What would you like to tell us?",
                required: true,
                long: true,
              },
              { kind: "yesNo", key: "reply", label: "Would you like a reply?", required: true },
            ],
          },
        },
      },
    ]),
    {
      key: "feedback:open",
      op: "record.update",
      input: { object: "forms.form", id: form, values: { status: "open" } },
    },
    {
      key: "feedback:publish",
      op: "record.publish",
      input: { object: "forms.form", id: form, note: "Published" },
    },
    {
      key: "feedback:answer",
      op: "x.forms.enter",
      input: {
        formId: form,
        answers: {
          said: "The evening classes are great, but the showers run cold after 7pm.",
          reply: true,
        },
      },
      at: localInstant(addDays(o.anchor, -2), "19:40", o.timeZone),
      tolerate: ["refused"],
    },
  ];
}
