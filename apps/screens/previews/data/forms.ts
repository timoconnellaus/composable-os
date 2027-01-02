// Dummy data for the Forms blocks' pictures: a gym's "ask about a trial" form, with a question of
// most kinds, and its feedback form, as `x.forms.form` answers them.
import type { FormsOperations } from "@composable-os/pack-forms/client";

type Opened = FormsOperations["x.forms.form"]["output"];

export const trialForm: Opened = {
  id: "rec_trial",
  version: 3,
  title: "Ask about a free trial",
  intro: "Tell us a little about you and we'll be in touch.",
  picture: { id: "med_rack", alt: "" },
  sendLabel: "Ask for a trial",
  questions: {
    items: [
      {
        kind: "text",
        key: "name",
        label: "Your name",
        required: true,
        map: { to: "person", field: "name" },
      },
      {
        kind: "email",
        key: "email",
        label: "Email",
        required: true,
        map: { to: "person", field: "email" },
      },
      { kind: "phone", key: "phone", label: "Phone", help: "Only if you would like a call" },
      {
        kind: "choice",
        key: "classes",
        label: "Which classes interest you?",
        options: ["Strength", "HIIT", "Mobility", "Kids' classes"],
        multiple: true,
      },
      { kind: "date", key: "start", label: "When could you start?" },
      { kind: "yesNo", key: "before", label: "Have you trained at a gym before?" },
      {
        kind: "consent",
        key: "news",
        words: "Keep me updated by email about new classes and events",
        purpose: "marketing",
      },
    ],
  },
  thanks: "We'll be in touch within a day.",
  nextStep: true,
  anonymous: false,
  turnstile: true,
  shown: "v1.0000000000000.preview",
};

export const feedbackForm: Opened = {
  id: "rec_feedback",
  version: 1,
  title: "How was Morning HIIT?",
  intro: null,
  picture: null,
  sendLabel: null,
  questions: {
    items: [
      {
        kind: "rating",
        key: "score",
        label: "How was the class?",
        scale: "stars",
        required: true,
      },
      {
        kind: "rating",
        key: "recommend",
        label: "How likely are you to recommend us to a friend?",
        scale: "ten",
      },
      { kind: "text", key: "why", label: "Anything to tell the coach?", long: true },
    ],
  },
  thanks: "Your coach will read it.",
  nextStep: false,
  anonymous: false,
  turnstile: false,
  shown: null,
};

/** A gym's "Ask us anything": what, who and how to answer them, and offers asked as yes or no. */
export const questionForm: Opened = {
  id: "rec_question",
  version: 1,
  title: "Ask us anything",
  intro: "We'll text you back within a day.",
  picture: { id: "med_rack", alt: "" },
  questions: {
    items: [
      {
        kind: "choice",
        key: "about",
        label: "What's it about?",
        options: ["Classes", "Memberships", "Private coaching", "Something else"],
      },
      { kind: "text", key: "message", label: "Your question", long: true, required: true },
      {
        kind: "text",
        key: "name",
        label: "Your name",
        required: true,
        map: { to: "person", field: "name" },
      },
      {
        kind: "phone",
        key: "mobile",
        label: "Mobile",
        required: true,
        map: { to: "person", field: "phone" },
      },
      {
        kind: "email",
        key: "email",
        label: "Email",
        required: true,
        map: { to: "person", field: "email" },
      },
      {
        kind: "yesNo",
        key: "offers",
        label: "Want free trials and offers by text?",
        required: true,
        offers: true,
      },
    ],
  },
  sendLabel: "Send question",
  thanks: "We'll text you back within a day.",
  nextStep: true,
  anonymous: false,
  turnstile: false,
  shown: "v1.0000000000000.preview",
};
