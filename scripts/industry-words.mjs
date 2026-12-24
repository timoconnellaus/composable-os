// What scripts/check-industry-words.mjs lets a shared module say, and why: a pack's folder or one
// file, with the words (the check's own keys) it may use. Only words the module is about belong
// here; an old word nobody has moved yet is counted in industry-words-left.json instead.
export const ALLOWED = {
  "packs/memberships": {
    words: ["member"],
    why: "A membership has members, in any business that sells one. Who bought a pass or signed in is {term:customer}.",
  },
  "packs/offers": {
    words: ["member"],
    why: "A members' price is for whoever holds a membership.",
  },
  "packs/courses": {
    words: ["student"],
    why: "Whoever takes a course is its student, whatever the business.",
  },
  "packs/jobs": {
    words: ["member", "tradie", "plumber", "electrician"],
    why: "Jobs is for trade businesses: its trades and their starter work are its content, and a crew has members. A line every trade reads names none of them.",
  },
  "packs/rostering": {
    words: ["tafe"],
    why: "TAFE is where Australian apprentices of every trade train: a reason to be away, offered to any employer.",
  },
  "packs/feedback": {
    words: ["member"],
    why: "The account role Member (Settings, Users), not a customer.",
  },
  "apps/app/src/routes/_app/settings/users.tsx": {
    words: ["member"],
    why: "The account role Member.",
  },
  "apps/app/src/routes/_app/inbox/saved-messages.tsx": {
    words: ["member"],
    why: "The account role Member.",
  },
  "apps/app/src/routes/_app/inbox/texts.tsx": {
    words: ["member"],
    why: "The account role Member.",
  },
  "apps/app/src/routes/_app/subscriptions/$id.tsx": {
    words: ["member"],
    why: "Whoever holds the membership the page is about.",
  },
  "apps/app/src/routes/_app/settings/agreements.acceptances.tsx": {
    words: ["member"],
    why: "The mark on someone who holds a membership.",
  },
  "apps/app/src/components/dev-quick-sign-in.tsx": {
    words: ["coach", "gym"],
    why: "A developer's own sign-in to the demo gym, never in a deployed host.",
  },
};
