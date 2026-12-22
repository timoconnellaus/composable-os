// The Jobs pack's saved messages for texts (stage 98 step 5, ADR 1320 decision 15): the moments a
// Jobs screen starts the message writer written, and the starters a trades product ships.
//
// A product's setup makes each starter once with `text.saved.starter` (its key is for ever); the
// business rewords them on the Saved messages page and can put an original back. Nothing here
// names a trade: the same words serve a plumber, an electrician and a handyman. The person who
// comes is "{my first name}" when they write it themselves; the office says "we".

/** The moments a Jobs screen starts the box with a saved message. */
export const JOBS_TEXT_MOMENTS = [
  { key: "visit.offer_times", label: "Offering a first visit time" },
  { key: "visit.offer_another", label: "Offering another time" },
  { key: "visit.on_the_way", label: "On the way" },
  { key: "visit.running_late", label: "Running late" },
] as const;

export type JobsTextMoment = (typeof JOBS_TEXT_MOMENTS)[number]["key"];

export interface JobsTextStarter {
  /** Unique for ever: what the business's copy is kept under. */
  key: string;
  name: string;
  words: string;
  readyWhen: JobsTextMoment | null;
}

/** The starters, each one text long with every name at its longest. */
export const JOBS_TEXT_STARTERS: readonly JobsTextStarter[] = [
  {
    key: "jobs:offer_times",
    name: "Offer a visit time",
    words:
      "Hi {first name}, it's {my first name} from {business name}. When suits for us to come? Reply with a day and a time and we'll confirm.",
    readyWhen: "visit.offer_times",
  },
  {
    key: "jobs:offer_another",
    name: "Offer another time",
    words: "No problem {first name}. What other day and time would suit you?",
    readyWhen: "visit.offer_another",
  },
  {
    key: "jobs:on_the_way",
    name: "On the way",
    words: "Hi {first name}, it's {my first name} from {business name}. I'm on my way to you now.",
    readyWhen: "visit.on_the_way",
  },
  {
    key: "jobs:running_late",
    name: "Running late",
    words:
      "Hi {first name}, it's {my first name} from {business name}. Sorry, I'm running about 20 minutes late.",
    readyWhen: "visit.running_late",
  },
  {
    key: "jobs:no_answer",
    name: "Nobody home",
    words:
      "Hi {first name}, we came by today and nobody was home. Reply with a time that suits and we'll come back.",
    readyWhen: null,
  },
];
