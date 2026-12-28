// The Shop's routine mail (ADR 0590): a thing back in stock that somebody asked about, an order ready
// to collect, and something hired that is late. The host decides who each goes to (the record's own
// person), fills every slot from the record and sends each once. Each has an alert for the phone and
// words for a text.
import type { RoutineMailSpec } from "@composable-os/sdk";

const CHANNELS = ["email", "text", "push"] as const;

export const shopRoutineMail = {
  backInStock: {
    label: "Back in stock",
    description:
      "When something sold out is back, to each {term:customer} who asked to be told. Once each.",
    about: "wanted",
    channels: CHANNELS,
    open: { screen: "shop" },
    slots: {
      what: { field: "variant.name" },
      short: { field: "variant.name", max: 60 },
    },
    messages: {
      back: {
        subject: "Back in stock: {what}",
        text: [
          "{what} is back in stock.",
          "We can't keep one for you, so it may sell out again.",
        ].join("\n"),
        textMessage: "{short} is back in stock.",
        push: { title: "Back in stock", body: "{short}" },
      },
    },
  },
  readyToCollect: {
    label: "Ready to collect",
    description: "When staff mark an order ready to collect, to the {term:customer} who bought it.",
    about: "shipment",
    channels: CHANNELS,
    open: { screen: "shop" },
    // The delivery option's own words: a person wrote them.
    slots: { place: { field: "option.collectAt", max: 60, optional: true } },
    messages: {
      ready: {
        subject: "Your order is ready to collect",
        text: "Your order is ready to collect[: {place}].",
        textMessage: "Your order is ready to collect[: {place}].",
        push: { title: "Ready to collect", body: "Your order is ready[: {place}]." },
      },
    },
  },
  hireLate: {
    label: "Hire not given back",
    description:
      "An hour after something hired was due back, to the {term:customer} who has it. Once: nothing " +
      "is charged by itself.",
    about: "loan",
    channels: CHANNELS,
    open: { screen: "shop" },
    slots: {
      // The thing's own name, which staff gave it ("Locker 12").
      what: { field: "unit.name" },
      short: { field: "unit.name", max: 60 },
      // The host worked out when it is due: the pack passes it.
      when: { at: true },
    },
    messages: {
      late: {
        subject: "Please bring back: {what}",
        text: "{what} was due back on {when}. Please bring it to the front desk.",
        textMessage: "{short} was due back on {when}. Please bring it to the front desk.",
        push: { title: "Please bring it back", body: "{short} was due back." },
      },
    },
  },
} satisfies Record<string, RoutineMailSpec>;
