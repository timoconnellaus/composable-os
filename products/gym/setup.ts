// The gym product's setup (stage 91 Part B, ADR 1160): the set-up records every gym starts with,
// in a gym's words, made once by the host at its first install (step 2). Its demo
// (products/gym/demo) files its procedures, help pages and posts under these, by
// `{ $setup }`, and makes none of its own (step 6). What one gym has and another does not (its
// rooms, class types, plans and prices) is the business's, made in the app, and the demo's.
import type { SetupEntry } from "../src/setup.ts";

export const setup = [
  // The members' app starts dark, as the gym's design draws it (stage 141, ADR 2011). The gym changes
  // it in Settings, General. A gym already running has none chosen, and its app stays as it was built.
  {
    key: "core:member-app",
    settings: { pack: "core", values: { memberApp: "dark" } },
  },
  // A new gym's parents add their own children (stage 163, ADR 2230). The gym changes it in Settings,
  // Ages and families. A gym already running keeps adding them at the desk until it turns this on.
  {
    key: "core:parents-add",
    call: { op: "ages.updateSettings", input: { parentsAdd: true } },
  },
  // When a payment fails (stage 160, ADR 2202): bookings and getting in go on hold after 7 days
  // owed, and staff are told after 14. No fee. The gym changes them in Settings, Orders. A gym
  // already running has none of them set, and nothing new happens there until it sets one.
  {
    key: "core:owing-hold",
    call: {
      op: "person.hold.settings.update",
      input: { owingDays: 7, owingChildren: false, owingEntry: true },
    },
  },
  {
    key: "core:owing-tell-staff",
    call: { op: "owing.settings.update", input: { failedFee: null, tellStaffDays: 14 } },
  },
  // Forms: feedback and complaints (stage 187, ADR 2476). A draft: nobody sees it until the gym has
  // read it, said who is told, and opened it.
  {
    key: "forms:form:feedback",
    record: {
      object: "forms.form",
      values: {
        title: "Feedback or a complaint",
        kind: "feedback",
        answeredBy: "customers",
        inAccount: true,
        makesTask: true,
        thanks: "Thank you. One of us will read this and get back to you if you asked us to.",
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
  },
  // Photos, emergencies and accidents (stage 178, ADRs 2382 and 2383): members are asked whether
  // photos of them may be used and whom to call, and an accident has a kind of note of its own, for
  // staff only. The gym changes them in Settings, Waivers and photos. A gym already running has none
  // of them until it turns them on.
  {
    key: "core:accident-kind",
    call: {
      op: "note.kinds.save",
      input: {
        name: "Accident or near miss",
        defaultLevel: "staff",
        lowestLevel: "staff",
        sections: [
          { label: "What happened" },
          { label: "Who was hurt, and where on the body" },
          { label: "What was done at the time" },
          { label: "Who saw it" },
        ],
      },
    },
  },
  {
    key: "core:photos-and-emergencies",
    call: {
      op: "care.updateSettings",
      input: {
        photos: true,
        emergency: "asked",
        accidentKind: { $ref: "core:accident-kind" },
      },
    },
  },
  // Knowledge: the sections staff procedures are filed under.
  {
    key: "knowledge:section:safety",
    record: { object: "knowledge.section", values: { name: "Safety", order: 1 } },
  },
  {
    key: "knowledge:section:desk",
    record: { object: "knowledge.section", values: { name: "Front desk", order: 2 } },
  },
  // Knowledge: the topics members' help pages are under.
  {
    key: "knowledge:helptopic:bookings",
    record: {
      object: "knowledge.helptopic",
      values: { name: "Booking classes", order: 1, icon: "calendar" },
    },
  },
  {
    key: "knowledge:helptopic:memberships",
    record: {
      object: "knowledge.helptopic",
      values: { name: "Memberships and passes", order: 2, icon: "credit-card" },
    },
  },
  // Equipment 0.2.0: an item's Place became Location, a pick-or-add list (the owner, 2026-12-11).
  // A running gym's places are copied in once, each its own location, written one way; a new gym
  // has none and this makes nothing. Safe to run again: an item with a location is left alone.
  {
    key: "equipment:location-from-place",
    upgrade: true,
    call: {
      op: "fieldOptions.carry",
      input: { object: "equipment.item", from: "place", to: "location" },
    },
  },
  // Content: the category the website's posts start in.
  {
    key: "content:category:news",
    record: { object: "content.category", values: { name: "News" } },
  },
  // Bookings: a member is not booked into two classes at the same time (stage 153, ADR 2131). New
  // gyms only: one already running keeps what it had, and changes it in Class settings.
  {
    key: "bookings:settings:overlap",
    settings: { pack: "bookings", values: { overlapAllowed: false } },
  },
  // Ten people at most wait for a class, and someone who gets a place once cancelling is no longer
  // free has half an hour to give it back (stage 165, ADRs 2252 and 2253). New gyms only, as above.
  {
    key: "bookings:settings:waitlist",
    settings: { pack: "bookings", values: { waitlistMost: 10, dropFreeMinutes: 30 } },
  },
  // Checking in closes 15 minutes after a class starts, and Today names somebody with a plan who has
  // not been in for 10 days (stage 173, ADRs 2331 and 2334). New gyms only: a running one has neither.
  {
    key: "bookings:settings:onTheDay",
    settings: { pack: "bookings", values: { checkInClosesMinutes: 15, stoppedDays: 10 } },
  },
  // Free to cancel until 4 hours before (stage 164, ADR 2240). New gyms only: a running one keeps
  // the hour it had. Fees and stops stay off until the gym turns them on.
  {
    key: "bookings:settings:cancelling",
    settings: { pack: "bookings", values: { lateMinutes: 240 } },
  },
  // Rostering: the certificates every gym asks its coaches for (stage 186, ADR 2460). New gyms only,
  // and nobody has to hold one until the gym says who needs it.
  {
    key: "rostering:certificates:start",
    call: { op: "staffing.certificates.start", input: { names: ["First aid", "CPR"] } },
  },
  // Pipelines (stage 103, ADR 1370 as amended 2026-12-22): what a gym's boards start from. Each
  // is an ordinary record the gym changes or removes in Pipeline settings; none is made again.
  // What moves a card by itself, in a gym's words, and the signals of Bookings and Memberships
  // that count as it.
  {
    key: "pipelines:move:trialBooked",
    upgrade: true,
    record: {
      object: "pipelines.move",
      find: { key: "trialBooked" },
      values: {
        key: "trialBooked",
        name: "when they book a free trial class",
        signals: { items: ["bookings.booked"] },
        position: 1,
      },
    },
  },
  {
    key: "pipelines:move:trialAttended",
    upgrade: true,
    record: {
      object: "pipelines.move",
      find: { key: "trialAttended" },
      values: {
        key: "trialAttended",
        name: "when they come to their trial class",
        signals: { items: ["bookings.attended"] },
        position: 2,
      },
    },
  },
  {
    key: "pipelines:move:classBooked",
    upgrade: true,
    record: {
      object: "pipelines.move",
      find: { key: "classBooked" },
      values: {
        key: "classBooked",
        name: "when they book any class",
        signals: { items: ["bookings.booked"] },
        position: 3,
      },
    },
  },
  {
    key: "pipelines:move:appointmentBooked",
    upgrade: true,
    record: {
      object: "pipelines.move",
      find: { key: "appointmentBooked" },
      values: {
        key: "appointmentBooked",
        name: "when they book an appointment",
        signals: { items: ["bookings.appointmentBooked"] },
        position: 4,
      },
    },
  },
  {
    key: "pipelines:move:joined",
    upgrade: true,
    record: {
      object: "pipelines.move",
      find: { key: "joined" },
      values: {
        key: "joined",
        name: "when they start a membership or buy a pass",
        signals: { items: ["memberships.started", "memberships.passStarted"] },
        position: 5,
      },
    },
  },
  {
    key: "pipelines:move:membershipEnded",
    upgrade: true,
    record: {
      object: "pipelines.move",
      find: { key: "membershipEnded" },
      values: {
        key: "membershipEnded",
        name: "when their membership ends",
        signals: { items: ["memberships.ended"] },
        position: 6,
      },
    },
  },
  {
    key: "pipelines:move:getInTouch",
    upgrade: true,
    record: {
      object: "pipelines.move",
      find: { key: "getInTouch" },
      values: {
        key: "getInTouch",
        name: "when they send an enquiry or a first message",
        signals: { items: ["forms.enquired", "chat.started"] },
        position: 7,
      },
    },
  },
  {
    key: "pipelines:move:membershipStarted",
    upgrade: true,
    record: {
      object: "pipelines.move",
      find: { key: "membershipStarted" },
      values: {
        key: "membershipStarted",
        name: "when they start a membership",
        signals: { items: ["memberships.started"] },
        position: 8,
      },
    },
  },
  // The pipelines a gym may start from. A step's `move` is the key of what moves a card to it.
  {
    key: "pipelines:template:enquiries",
    upgrade: true,
    record: {
      object: "pipelines.template",
      find: { name: "Enquiries" },
      values: {
        name: "Enquiries",
        position: 1,
        outline: {
          steps: [
            {
              name: "New",
              move: "getInTouch",
              quietDays: 2,
              followUps: [
                {
                  after: 0,
                  kind: "text",
                  words:
                    "Hi {first name}, thanks for getting in touch. One of us will call you today. Any questions, just reply here.",
                },
                {
                  after: 1440,
                  kind: "task",
                  words: "Follow up with {first name}",
                },
                {
                  after: 2880,
                  kind: "text",
                  words:
                    "Hi {first name}, your first class with us is free. Reply here to book it.",
                },
              ],
            },
            {
              name: "Contacted",
              quietDays: 5,
            },
            {
              name: "Trial booked",
              move: "trialBooked",
            },
            {
              name: "Came to trial",
              move: "trialAttended",
              quietDays: 3,
              followUps: [
                {
                  after: 120,
                  kind: "text",
                  words: "How was your first class, {first name}? Any questions, just reply here.",
                },
                {
                  after: 2880,
                  kind: "task",
                  words: "Call {first name} about joining",
                },
                {
                  after: 10080,
                  kind: "text",
                  words: "Ready to join, {first name}? Reply here and we'll help you pick a plan.",
                },
              ],
            },
          ],
          ends: [
            {
              name: "Joined",
              type: "won",
              move: "joined",
            },
            {
              name: "Not now",
              type: "lost",
            },
          ],
        },
      },
    },
  },
  {
    key: "pipelines:template:onlineCoaching",
    upgrade: true,
    record: {
      object: "pipelines.template",
      find: { name: "Online coaching" },
      values: {
        name: "Online coaching",
        position: 2,
        outline: {
          steps: [
            {
              name: "Enquiry",
              quietDays: 3,
            },
            {
              name: "Discovery call booked",
              move: "appointmentBooked",
            },
            {
              name: "Plan sent",
              quietDays: 5,
            },
          ],
          ends: [
            {
              name: "Signed up",
              type: "won",
              move: "joined",
            },
            {
              name: "Not a fit",
              type: "lost",
            },
          ],
        },
      },
    },
  },
  {
    key: "pipelines:template:winBack",
    upgrade: true,
    record: {
      object: "pipelines.template",
      find: { name: "Win back" },
      values: {
        name: "Win back",
        position: 3,
        outline: {
          steps: [
            {
              name: "Membership ended",
              move: "membershipEnded",
            },
            {
              name: "Contacted",
              quietDays: 5,
            },
            {
              name: "Booked a class",
              move: "classBooked",
            },
          ],
          ends: [
            {
              name: "Back",
              type: "won",
              move: "joined",
            },
            {
              name: "Not coming back",
              type: "lost",
            },
          ],
        },
      },
    },
  },
  {
    key: "pipelines:template:memberCheckIn",
    upgrade: true,
    record: {
      object: "pipelines.template",
      find: { name: "Member check-in" },
      values: {
        name: "Member check-in",
        position: 4,
        outline: {
          steps: [
            {
              name: "To contact",
              quietDays: 3,
            },
            {
              name: "Contacted",
              quietDays: 5,
            },
            {
              name: "Booked in",
              move: "classBooked",
            },
          ],
          ends: [
            {
              name: "Back",
              type: "won",
            },
            {
              name: "Not coming back",
              type: "lost",
            },
          ],
        },
      },
    },
  },
  // A new member's first weeks (stage 187, ADR 2475). Nothing is sent until a gym makes the
  // pipeline from it and reads its messages; leaving stops what is left.
  {
    key: "pipelines:template:firstWeeks",
    upgrade: true,
    record: {
      object: "pipelines.template",
      find: { name: "First weeks" },
      values: {
        name: "First weeks",
        position: 5,
        outline: {
          steps: [
            {
              name: "New member",
              move: "membershipStarted",
              ownMatter: true,
              followUps: [
                {
                  after: 1440,
                  kind: "text",
                  words:
                    "Hi {first name}, it's good to have you with us. Not sure what to book next? Reply here and we'll help.",
                },
                {
                  after: 10080,
                  kind: "text",
                  words:
                    "Hi {first name}, how was your first week? If anything wasn't clear, reply here and we'll sort it out.",
                },
                {
                  after: 43200,
                  kind: "text",
                  words:
                    "Hi {first name}, that's a month with us. How is it going? Reply here any time.",
                },
                {
                  after: 43200,
                  kind: "task",
                  words: "Ask {first name} how their first month went",
                },
              ],
            },
          ],
          ends: [
            {
              name: "Settled in",
              type: "won",
            },
            {
              name: "Left",
              type: "lost",
              move: "membershipEnded",
            },
          ],
        },
      },
    },
  },
  // How people arrive at a gym: added by staff, or arriving by themselves.
  {
    key: "pipelines:source:websiteForm",
    upgrade: true,
    record: {
      object: "pipelines.source",
      find: { name: "Website form" },
      values: { name: "Website form", how: "itself", position: 1 },
    },
  },
  {
    key: "pipelines:source:freeTrialBooking",
    upgrade: true,
    record: {
      object: "pipelines.source",
      find: { name: "Free trial booking" },
      values: { name: "Free trial booking", how: "itself", position: 2 },
    },
  },
  {
    key: "pipelines:source:walkIn",
    upgrade: true,
    record: {
      object: "pipelines.source",
      find: { name: "Walk-in" },
      values: { name: "Walk-in", how: "staff", position: 3 },
    },
  },
  {
    key: "pipelines:source:phoneCall",
    upgrade: true,
    record: {
      object: "pipelines.source",
      find: { name: "Phone call" },
      values: { name: "Phone call", how: "staff", position: 4 },
    },
  },
  {
    key: "pipelines:source:instagramMessage",
    upgrade: true,
    record: {
      object: "pipelines.source",
      find: { name: "Instagram message" },
      values: { name: "Instagram message", how: "staff", position: 5 },
    },
  },
  {
    key: "pipelines:source:referral",
    upgrade: true,
    record: {
      object: "pipelines.source",
      find: { name: "Referral" },
      values: { name: "Referral", how: "staff", position: 6 },
    },
  },
] as const satisfies readonly SetupEntry[];
