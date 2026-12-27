// What scripts/check-industry-words.mjs lets a shared module say, and why: a pack's folder or one
// file, with the words (the check's own keys) it may use. Only words the module is about belong
// here; an old word nobody has moved yet is counted in industry-words-left.json instead.
export const ALLOWED = {
  "packs/community": {
    words: ["workout"],
    why: "A challenge that counts the workouts somebody finishes in the app: offered only where Programs is on (stage 184).",
  },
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
  "packages/core/src/operations/outside.ts": {
    words: ["member", "coach"],
    why: "The booking system's file format (stage 65): its lists are called members and timetable, and a class in it has a coach. Only a business with such a system sees them.",
  },
  "packages/core/src/outside/file.ts": {
    words: ["member", "coach"],
    why: "The booking system's file format, as above.",
  },
  "packages/core/src/outside/ingest.ts": {
    words: ["member", "coach"],
    why: "The booking system's file format, as above.",
  },
  "packages/product/src/themes.ts": {
    words: ["gym", "tradie"],
    why: "The names of the looks a product may name, written from design/tokens/tokens.css.",
  },
  "packages/core/src/outside/notices.ts": {
    words: ["member", "coach"],
    why: "The booking system's file format, as above.",
  },
  "packages/core/src/records/erase.ts": {
    words: ["member", "coach"],
    why: "What an erase did to the booking system's copy, in that format's words.",
  },
  "packages/core/src/operations/checklist.ts": {
    words: ["member"],
    why: "The account role `member`, one of who a checklist is for.",
  },
  "packages/core/src/operations/user.ts": {
    words: ["member"],
    why: "The account role `member`.",
  },
  "packages/core/src/operations/user-places.ts": {
    words: ["member"],
    why: "The account role `member`, which a manager holds.",
  },
  "packages/core/src/product.ts": {
    words: ["member"],
    why: "The account role `member`, in the platform's own words for the staff roles.",
  },
  "packages/core/src/operations/invite.ts": {
    words: ["member"],
    why: "The account role `member`.",
  },
  "packages/core/src/operations/inbox.ts": {
    words: ["member"],
    why: "The account role `member`, who may work the inbox.",
  },
  "packages/core/src/operations/build-preview.ts": {
    words: ["member"],
    why: "A staff member, broken over two lines.",
  },
};
