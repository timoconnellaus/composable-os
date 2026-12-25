// Reviews (stage 54, step 4, first part; ADRs 0810 to 0812, 1720): a business asks the right
// people for a review, and shows only what its author agreed to show and a person approved.
// Any product can turn it on; it needs no other pack (its one Bookings automation waits for
// Bookings, `onlyWith`).
//
// Everything that is a rule is the host's, declared here as behaviours (ADR 0404):
//   - a review is its author's (`customer`): staff and every AI are refused any change to its
//     rating, words, shown name, contact tick and private feedback (author-only fields, ADR 0810);
//   - consent is the review's state: `private` (not agreed) or `consented`, moved by the author
//     only. Approval is publishing by a person with `records:publish`, refused outside
//     `consented` (`publishIn`); the public reads the published version of a consented review and
//     nothing else (`public.when`). Leaving `consented` unpublishes in the same batch;
//   - `withdrawn` is final: the author's move, or a person's on the staff through `withdrawFor`;
//   - private feedback is a restricted field (ADR 0811): kept by the host out of every view,
//     search, export and dashboard, read only by a person holding `reviews:feedback`, every read
//     audited;
//   - one live ask per Person (`unique` over `pending` and `sent`): the database refuses a second.
//
// Not built yet (docs/overview.md, "What is built"): answering an ask. The host's one door for
// the public's writes (`intake.submit`, stage 29) takes answers to a published form only, and a
// personal link is made for a form only; stage 54 needs both for a declared intake with no form.
// Until then nothing makes a review, so the pack is left out of every product.
import { defineExtension } from "@composable-os/sdk";
import { reviewsAutomations } from "./automations.ts";
import {
  ASK,
  ASKS,
  ask,
  cancelAsk,
  FEEDBACK,
  feedback,
  links,
  list,
  REVIEW,
  withdraw,
  withdrawFor,
} from "./tools.ts";

const REVIEW_COLUMNS = ["shownName", "rating", "about", "state", "publishState", "createdAt"];

const linkSettings = (n: number) => ({
  [`link${n}Label`]: {
    type: "text" as const,
    label: `Review site ${n}: name`,
    description: "What the link says, such as the site's name.",
    personApproves: true,
  },
  [`link${n}Url`]: {
    type: "text" as const,
    label: `Review site ${n}: address`,
    description: "The page where people leave a review there. It must start with https://.",
    personApproves: true,
  },
});

export default defineExtension({
  id: "reviews",
  version: "0.1.0",
  contractVersion: 1,
  tier: "general",
  label: "Reviews",
  description:
    "Asks people for a review at the right moment, shows only the reviews their authors agreed " +
    "to show and a person approved, exactly as written, and keeps what an unhappy customer " +
    "says privately to the people the business chose.",
  permissions: {
    // person: an ask needs to know they have an email address. agreement.person: whether they
    // are a child, who is never asked. content.list: the published reviews, as the public reads
    // them. record.readRestricted: the private feedback, from the `feedback` tool only.
    // bookings.*: the count of attended classes and the class type's name, for the one
    // automation that waits for Bookings (`onlyWith`).
    read: ["person", "bookings.booking", "bookings.classtype"],
    write: ["task"],
    operations: [
      "agreement.person",
      "content.list",
      "extensionSettings.list",
      "notification.send",
      "record.readRestricted",
    ],
    modules: ["ops"],
  },
  // Asking is every staff member's, and a coach's when an admin grants it. Reading private
  // feedback is restricted (decision 5): admins hold it, and whoever an admin grants it to.
  grantable: [ASKS, FEEDBACK],
  restricted: [FEEDBACK],
  grantableLabels: {
    [ASKS]: "Reviews: ask people for a review, cancel an ask and record a withdrawal",
    [FEEDBACK]: "Reviews: read what unhappy reviewers told the business privately",
  },
  settingsPlace: "website",
  settings: {
    askAfterClasses: {
      type: "number",
      label: "Ask after this many classes",
      description:
        "A {term:customer} is asked for a review when they attend this many classes. 0 turns it off. " +
        "Needs Bookings.",
      default: 10,
      min: 0,
      max: 500,
    },
    cooldownDays: {
      type: "number",
      label: "Days between two asks",
      description: "Nobody is asked again until this many days after they were last asked.",
      default: 180,
      min: 30,
      max: 730,
    },
    unhappyAtOrBelow: {
      type: "number",
      label: "Follow up ratings of this many stars or fewer",
      description: "A review at or below this rating tells the admins and makes a follow-up task.",
      default: 3,
      min: 1,
      max: 5,
    },
    ...linkSettings(1),
    ...linkSettings(2),
    ...linkSettings(3),
  },
  objects: {
    ask: {
      label: "Review ask",
      plural: "Review asks",
      icon: "send",
      titleField: "about",
      titleDefault: { from: ["person"] },
      description:
        "An invitation to one Person to review the business, with the moment it was made for. " +
        "Made by the ask tool or an automation, never by hand.",
      fields: {
        // Who was asked never changes (ADR 0865): only the pack's own tools set it, at the create.
        person: {
          type: "relation",
          label: "Person",
          to: "person",
          required: true,
          lockedIn: ["pending", "sent", "answered", "expired", "cancelled"],
        },
        moment: {
          type: "select",
          label: "Moment",
          readOnly: true,
          options: [
            { value: "by_hand", label: "Asked by staff" },
            { value: "classes", label: "After a number of classes" },
          ],
        },
        about: {
          type: "text",
          label: "About",
          readOnly: true,
          description: "What the review is about: a class type or a service.",
        },
        askedBy: { type: "user", label: "Asked by", readOnly: true },
        askedAt: { type: "datetime", label: "Asked", readOnly: true },
        sentAt: { type: "datetime", label: "Sent", readOnly: true },
        answeredAt: { type: "datetime", label: "Answered", readOnly: true },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "pending", label: "Not sent yet" },
            { value: "sent", label: "Sent" },
            { value: "answered", label: "Answered" },
            { value: "expired", label: "Expired" },
            { value: "cancelled", label: "Cancelled" },
          ],
        },
      },
      states: {
        field: "state",
        initial: "pending",
        moves: [
          { from: "pending", to: "sent", by: ["host"] },
          { from: ["pending", "sent"], to: "answered", by: ["host"], final: true },
          { from: ["pending", "sent"], to: "expired", by: ["host"], final: true },
          { from: ["pending", "sent"], to: "cancelled", by: ["staff"], final: true },
        ],
      },
      unique: [{ fields: ["person"], states: ["pending", "sent"] }],
      indexes: [["person"], ["state"], ["askedAt"]],
    },
    review: {
      label: "Review",
      plural: "Reviews",
      icon: "star",
      titleField: "shownName",
      titleDefault: { from: ["person"] },
      description:
        "A Person's rating and words about the business. Shown only when its author agreed and " +
        "a person approved it, as written.",
      place: { key: "website", order: 60 },
      fields: {
        person: { type: "relation", label: "Person", to: "person", required: true },
        ask: { type: "relation", label: "Ask", to: ASK, readOnly: true },
        rating: { type: "number", label: "Rating", required: true, min: 1, max: 5, step: 1 },
        words: { type: "longText", label: "Words" },
        shownName: {
          type: "text",
          label: "Name shown",
          description: "The name the author chose to show with their review.",
        },
        about: {
          type: "text",
          label: "About",
          readOnly: true,
          description: "What the review is about, from the ask.",
        },
        date: { type: "datetime", label: "Shown since", readOnly: true },
        consentWording: {
          type: "longText",
          label: "What they agreed to",
          readOnly: true,
          description: "The words shown beside the tick when they answered.",
        },
        consentAt: { type: "datetime", label: "Agreed", readOnly: true },
        contactMe: { type: "boolean", label: "May be contacted" },
        privateFeedback: {
          type: "longText",
          label: "Private feedback",
          restricted: FEEDBACK,
        },
        withdrawnReason: {
          type: "text",
          label: "Why it was withdrawn",
          readOnly: true,
          description: "Set when staff record a withdrawal the author asked for.",
        },
        state: {
          type: "select",
          label: "State",
          options: [
            { value: "private", label: "Not to be shown" },
            { value: "consented", label: "May be shown" },
            { value: "withdrawn", label: "Withdrawn" },
          ],
        },
      },
      states: {
        field: "state",
        initial: "private",
        moves: [
          { from: "private", to: "consented", by: ["customer"] },
          { from: "consented", to: "private", by: ["customer"] },
          { from: ["private", "consented"], to: "withdrawn", by: ["customer"], final: true },
        ],
      },
      customer: {
        field: "person",
        read: [
          "rating",
          "words",
          "shownName",
          "about",
          "date",
          "consentWording",
          "consentAt",
          "contactMe",
          "privateFeedback",
          "state",
        ],
        write: ["rating", "words", "shownName", "contactMe", "privateFeedback", "state"],
      },
      publishable: {
        content: ["rating", "words", "shownName", "about", "date"],
        date: "date",
        publishIn: ["consented"],
      },
      public: {
        read: ["rating", "words", "shownName", "about", "date", "publishedAt"],
        when: { field: "state", in: ["consented"] },
      },
      indexes: [["person"], ["state"], ["about"]],
    },
  },
  views: {
    reviewsWaiting: {
      label: "Waiting for approval",
      object: REVIEW,
      filter: {
        and: [
          { field: "state", op: "eq", value: "consented" },
          { field: "publishState", op: "in", value: ["draft", "unpublished"] },
        ],
      },
      sort: { field: "createdAt", direction: "desc" },
      columns: REVIEW_COLUMNS,
    },
    reviewsShown: {
      label: "Shown",
      object: REVIEW,
      filter: {
        and: [
          { field: "state", op: "eq", value: "consented" },
          { field: "publishState", op: "eq", value: "published" },
        ],
      },
      sort: { field: "createdAt", direction: "desc" },
      columns: REVIEW_COLUMNS,
    },
    reviewsPrivate: {
      label: "Not to be shown",
      object: REVIEW,
      filter: { field: "state", op: "eq", value: "private" },
      sort: { field: "createdAt", direction: "desc" },
      columns: REVIEW_COLUMNS,
    },
    reviewsWithdrawn: {
      label: "Withdrawn",
      object: REVIEW,
      filter: { field: "state", op: "eq", value: "withdrawn" },
      sort: { field: "createdAt", direction: "desc" },
      columns: REVIEW_COLUMNS,
    },
    asksOpen: {
      label: "Asks not answered",
      object: ASK,
      filter: { field: "state", op: "in", value: ["pending", "sent"] },
      sort: { field: "askedAt", direction: "desc" },
      columns: ["person", "about", "moment", "state", "askedAt"],
    },
  },
  tools: { ask, cancelAsk, links, list, withdraw, withdrawFor, feedback },
  automations: reviewsAutomations,
});
