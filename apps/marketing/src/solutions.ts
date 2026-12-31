// Solutions: the whole system for one kind of business, each on its own page at
// /solutions/<slug>/ (src/pages/solutions/[slug].astro), and listed on the home page
// (Solutions.astro). Every piece carries a status word from status.ts, as true of the repository
// today; SITE.md says what each page claims and where it comes from. Only solutions that exist
// are listed: no placeholders.
import type { Status } from "./status.ts";

export interface SolutionPiece {
  title: string;
  body: string;
  status: Status;
}

export interface Solution {
  slug: string;
  /** The name on the site: the home page's card, the page's eyebrow. */
  label: string;
  /** The home page's card. */
  summary: string;
  /** The home page card's link. */
  linkLabel: string;
  /** The page's <title> (50 to 60 characters) and meta description (150 to 160). */
  title: string;
  description: string;
  heading: string;
  lead: string;
  facts: readonly string[];
  problem: { heading: string; pains: readonly { title: string; body: string }[] };
  pieces: {
    heading: string;
    lead: string;
    /** What is built, ready or not yet live. */
    built: readonly SolutionPiece[];
    /** What is being built, in design or planned. */
    notYet: readonly SolutionPiece[];
    /** What the reader keeps until the pieces still to come exist. */
    notYetNote: string;
    /** The last built card: the piece only this business has. */
    own: string;
  };
  /** The first business of this kind being moved onto the platform: its name only. */
  first?: { eyebrow: string; name: string; heading: string; body: string };
  questions: readonly { q: string; a: string }[];
  call: { heading: string; lead: string };
}

export const SOLUTIONS: readonly Solution[] = [
  {
    slug: "gyms",
    label: "For gyms and studios",
    summary:
      "Class bookings, memberships, events, online courses, training programs and your blog in one system. Each piece says how far along it is.",
    linkLabel: "See the system for gyms",
    title: "Gym and studio software, looked after · Composable OS",
    description:
      "One system for your gym or studio: class bookings, memberships, events, online courses, programs and your blog. Built for you, looked after. Book a call.",
    heading: "Gym and studio software, built around how you run yours",
    lead: "Class bookings, memberships, rostering, events, online courses, training programs and your blog in one system, on your own site and app. Zero BS AI composes it for your gym, then looks after it on one subscription.",
    facts: [
      "Every member is one record, not five",
      "Your own site and app",
      "Looked after by us, on one subscription",
      "Your data stays yours",
    ],
    problem: {
      heading:
        "A booking system, a course platform, ticketing, a website and a programming app. None of them talk to each other.",
      pains: [
        {
          title: "A bill for every job",
          body: "Each tool does one thing and charges for it. Add a camp or a course and there is another subscription.",
        },
        {
          title: "The same member, five times",
          body: "Someone who comes to classes, buys a course and books a camp is a different record in each tool. Nobody sees the whole person.",
        },
        {
          title: "Gaps filled by hand",
          body: "Who paid, who has access and who is coming gets copied between systems and checked in a spreadsheet.",
        },
      ],
    },
    pieces: {
      heading: "The whole system, and how far along each piece is.",
      lead: "Every piece works on the same members, payments and rules. The built ones are tested and can go into your system now. None is live at a gym yet, and card payments and video have so far run only against stand-ins, not the real payment or video service.",
      built: [
        {
          title: "Members and enquiries",
          body: "Every member, ticket buyer, student and enquiry is one person, with their history and emails in one place.",
          status: "ready",
        },
        {
          title: "Members' own account",
          body: "One place on your site and in your app where a member first sees what needs them, or their child: a waiver to sign, a card payment that failed, a pass running out. Then one calendar with everything booked for them and their children: classes, one to ones and event tickets, with a private link their phone's calendar can follow. Then their orders, where they pay what is still owed on one, their tickets, courses, bookings and memberships, and their details. They see their gym credit, money from a refund, a gift from you or a gift card, and it comes off the next thing they buy that is not a membership. They change the address they sign in with, or delete their account after seeing exactly what that does. They cancel a membership on your site or in the app, after reading their last day and what is still to pay. In the app, the card and paying open your website. The app's screens are not yet tried on phones.",
          status: "built",
        },
        {
          title: "Class bookings",
          body: "Classes made from your weekly timetable, booked and cancelled on your site and app within each class type's rules: when booking opens and closes, when a cancel is late, and classes only staff book. You choose what a late cancel or a no-show costs: the class, or a fee too on the next payment, with some free ones a year, and no booking ahead for a while after too many. Members see what it costs before they confirm, and your staff can let anyone off. Fees start switched off. On the day, you can close check-in at a set time, give away the place of someone who has not come, call off a class with too few people, and set how many people each coach can take. A full class has a waiting list: a place freed in time goes to the first person waiting who has a membership or pass to pay with, moved in on their own and paid from it then. Parents the gym has linked to their children book, cancel and join the waiting list for them, paid from the child's own membership or pass. Under an age you choose, a child is only booked with an adult: the parent says who is staying, and your class list shows it. A visitor, or a member with nothing to book with, pays for a single class on your website, no account needed, their place held while they pay and booked once the payment goes through; cancelled in time, the money goes back to their card once a member of staff approves it, and cancelled late, it is kept. Staff book anyone, walk-ins too, move a member to another class with the class it used, and cancel a class before it ends, giving everyone who booked it with a membership or pass that class back, including anyone already ticked or who cancelled late, and refunding anyone who paid for it on your website to their card once a member of staff approves it. Your staff put someone's bookings on hold until a day, with a reason they read, and limit what one person can book. When someone breaks a rule, staff give a warning, and your own steps say when it becomes a suspension; the person reads why and can answer. A class type can say what to bring: members say as they book that they have grip socks, borrow them or buy them, and read what is good to know and your house rules. A member who cancels in time can get a make-up class instead of the class going back on their pass, to use on the class types you pick by a day you set. A member can bring a friend to a class, a room they booked or a visit. The friend signs on a page of their own before they come, with no app. You set how often the same person can come, whoever brings them, which plans get free ones, what it costs after that, and whether the member has to be there. The app's screens for it are not yet tried on phones. A member can have the same class every week, booked for them just before booking opens, and can change a booking to another time of that class while cancelling is still free. With a keypad on the door and one code, members see the code in their app when they may come in, and why not when they can't. The code is never sent in a message. A check-in tablet or your staff can let people in instead, and each visit is kept once. The app's button is not yet tried on phones, nor the tablet at a real door; nothing here opens a door by itself. Members, and parents about their children, are emailed when they book, with a file that adds the class to their calendar, when the gym changes the time or room or cancels their class, and with a reminder a few hours before it (3 by default, set per class type), by default your staff approve each one until the gym turns automatic emails on, and an admin can turn any of these emails off. Coaches tick who came on the class list in your app; a no-show keeps the class used. On the web, your staff work the front desk and the class list in the product's admin, and a coach signs in there to their own menu: today, the whole timetable with booking someone in and ticking today's class list, members found by name with what they hold and their bookings, their own shifts and, with Programs, their own clients, whose programs they build and assign, adding exercises to the bank; the web screens are not yet tried on a live host. Members book their own one-to-one sessions, like personal training with one of your coaches, on your site and app: the kind, how long, a coach or anyone free, and a time, told what pays and until when cancelling is free before they press Book. A pass or membership for sessions pays, or they pay at the gym if you allow it, and a parent books for their child. Your staff book them for a member too; a coach is never booked over a class or another session, a private room is never taken twice, and a no-show uses the session unless your staff give it back. A late cancel costs what you choose, in up to three steps: the session, a share of the price or a set amount. Two people can share a session, a coach can keep someone the same time every week, and when a coach is away you hand their sessions to someone free who gives them, and the member may say no. Members book a room of yours themselves, a sauna, a studio or a court, whole or by the place: how many people, how long and a time, inside the room's hours and limits. Their plan includes it, or they see the price and pay when they come; staff see each day of the rooms and keep one free for something else.",
          status: "built",
        },
        {
          title: "Memberships and passes",
          body: "Memberships paid every week, 2 weeks, 4 weeks, month, 3 months or year, or once upfront, with a contract or without, at as many prices as you like, and a joining fee with the first payment if you charge one. Unlimited classes or a number a week or month, and passes bought once: class packs that expire, drop-ins, day passes, an intro offer one per person, and packs of one-to-one sessions. A pass's days start when it is bought, at the first booking, at the first visit or when staff say. Offers for new people, students or families, and prices only some people can have. Members see what they have left, used up as they book classes, and change plan on your website: a dearer plan at once, a cheaper one from the next billing period. Members pause their own membership, within the limits you set, and see any fee and the next payment first. A plan can include every online course, online programs too, at no extra cost. A member can send a friend a link, and once the friend has joined and stayed, each gets what you choose: money off the next payment, credit or free weeks. Members can also be thanked at 50 and 100 visits, and see offers from businesses nearby.",
          status: "built",
        },
        {
          title: "Rostering",
          body: "Which coach takes each class, and who does each shift that is not a class, like the clean after the last class. A weekly pattern makes the shifts eight weeks ahead and you change single dates; nobody is ever on two shifts at once. Staff say when they are away and offer a shift they cannot work: a colleague who may coach that class type takes it with nobody approving, and you are told. A duty like the closing clean can carry a checklist the person on the shift ticks off. Checklists also work on their own, before any roster: opening, closing and cleaning, due on set days by a set time, ticked off by whoever you choose (a cleaner or a coach too); you see how each day went, who ticked what and when, and you are told when one is missed. You keep each coach's certificates, like first aid and a working with children check: you are told 60 and 14 days before one runs out, and you choose whether a coach without one can still be put on a class that needs it. Members read a page about each coach: a photo, a few words, what they teach, their next classes and the names of the certificates they choose to show, never a date or a file. For staff paid by the hour or by the class, each pay period's hours and classes are totalled from the roster and locked, with a file for payroll, and each of them can see their own; no pay rates are kept. Staff see their own shifts, take offered ones, say when they are away and get a private calendar address for their phone's calendar; you see the roster week, put people on shifts, set the regular week, who may coach what, everyone's time off and pay. Staff use the screens on the web in the product's admin, each person seeing only the ones they may use, and in the app (not yet tried on phones); the web screens are not yet tried on a live host, and the calendar address is not yet tried in phone calendars.",
          status: "built",
        },
        {
          title: "Waivers and agreements",
          body: "Your membership terms, waiver, health questions and a parent's consent, in your own words. Members read and agree on your site or in your app, by ticking and typing their name or by drawing a signature, as you choose for each document. A visitor agrees on the way to paying for a class, and a parent agrees for their child. Nobody books a class or buys a membership or pass without agreeing first, and when you change a document you choose whether everyone agrees again before their next booking. A waiver can last for ever or for a number of months, and members are emailed two weeks before it runs out. You can email a guest a link to sign before they arrive. Photos have two questions of their own, one for your app and one for ads and social media, and your class list shows who said no. It also has who to call in an emergency. A copy goes by email to whoever agrees online, and you can download the signed PDF at any time. Health answers are read only by the staff you allow; a coach sees a mark beside the name, never the answers. You can choose what a yes on each question does: tell those staff, or hold bookings until they have read it or a doctor's letter is in, which the member sends from the app. That part is switched off until your lawyer has looked. The screens in your app are built but not yet tried on phones. You can set a cooling-off period: a new member can end their membership on your website inside it, once, and what they paid in that period is refunded once a member of staff approves it (not for members moving over from another system). A member can also sign at your desk, on the gym's own tablet: someone on your staff starts a session for them, the tablet holds no sign-in, and the copy is emailed to them (not yet tried on a real tablet or a live host).",
          status: "built",
        },
        {
          title: "Procedures and help pages",
          body: "How your gym does things, written down once: opening up, cleaning, what to do when someone is hurt. Your staff read each procedure on the web and in your app, always in the wording last published, never a draft. Whoever must read one (everyone, or some roles like your coaches or cleaners) confirms it with one tap, and is asked again when you publish a change that matters; you see who has confirmed and who has not, and anyone still to read one is reminded after a week. Help pages answer your members' common questions (parking, pausing a membership) on your own website and app, with a search box. Your staff use the screens in the product's admin, a coach or a cleaner too, though they see a procedure's words and not yet its pictures, and in your app (not yet tried on phones); the web screens are not yet tried on a live host. Not built yet: a warning on the roster for a coach still to read one, the assistant answering from your procedures, and training courses for staff.",
          status: "built",
        },
        {
          title: "Screens on your walls",
          body: "The TVs on your gym's walls. Pair a TV once with the code it shows, then choose from the web or through the assistant what each one shows: today's classes with their coaches, a class's workout block by block, a timer for intervals, a countdown or a stopwatch, slides you write about what is on, a message, a clock. Coaches change it from the TV's remote too. Slides are checked when they are saved, and anything a screen never shows is refused with the reason. Not yet tried on a real TV or a live host.",
          status: "built",
        },
        {
          title: "Events and camps",
          body: "Ticket types with their own places, paying in full or by deposit, tickets in your app, and scanning at the door. An event can be free for members and paid for everyone else, or pay what you like. A member books for their children and the friends they bring, by name, and each friend gets their own link to sign the waiver. You choose what giving a place up gives back, money, gym credit or nothing, and they are told before they pay. You see who is coming, send everyone a message, and call it off with the money going back once you say yes. The app's screens are not yet tried on real phones.",
          status: "built",
        },
        {
          title: "Online courses",
          body: "Video lessons sold one at a time or in bundles, on your site and in your app, with progress. Only people who paid can play them. Your courses and students come across with an import. A training program can be sold as a course too.",
          status: "built",
        },
        {
          title: "Course subscriptions",
          body: "One monthly subscription to every course, including ones added later, with a free trial for each person, paid through your own Stripe account. Members cancel and update their card on your website.",
          status: "built",
        },
        {
          title: "Moving your course subscribers",
          body: "Your current subscribers sign in on your site and continue, free until the date they have already paid up to, then charged. A list shows who has moved, so you end exactly those old subscriptions.",
          status: "built",
        },
        {
          title: "Training programs",
          body: "Programs built from your exercise bank, given to a member or a whole class, with every set logged against its target. Members can record their own workouts in the app too, which only they and their coach can see. A coach can ask clients a few questions each week and reply, and nobody else at the gym reads the answers. They see their best lifts, how they did in your gym's tests, and how far along a goal is. Your coaches' existing programs are loaded from their documents. A program can also be sold online, as a course: each member does its numbered sessions in order and picks their own starting level. The screens for setting one up and for picking a level are not built yet.",
          status: "built",
        },
        {
          title: "Your blog",
          body: "Posts with drafts, preview links and scheduled publishing, on your own site. Your old posts come across with an import.",
          status: "built",
        },
      ],
      notYet: [
        {
          title: "Moving from your booking system",
          body: "Your clients, visit history, passes and schedules brought across, with a time when both run side by side.",
          status: "planned",
        },
      ],
      notYetNote:
        "Class bookings and memberships are built but not yet live at a gym, and moving your clients and passes across from your booking system is not built yet. Until it is, your booking system stays.",
      own: "The thing no software does the way your gym does it. We build that piece for you.",
    },
    first: {
      eyebrow: "The first gym",
      name: "Ghetto Movement",
      heading: "Ghetto Movement is being moved onto it.",
      body: "It is the first gym moving onto Composable OS, and it is not live yet.",
    },
    questions: [
      {
        q: "Can we keep our booking system for now?",
        a: "Yes. Class bookings and memberships are built but not yet live at a gym, and moving your members across from your booking system is not built yet, so it stays while the rest moves.",
      },
      {
        q: "Can members use it on their phones?",
        a: "Yes. Class bookings, tickets, courses, training programs and their own account each have screens for your own app as well as your website. Most of the app's screens are not yet tried on real phones.",
      },
      {
        q: "Who takes the payments?",
        a: "Your own Stripe account. Nothing on the platform charges a card on its own.",
      },
      {
        q: "What does it cost?",
        a: "Once it's built, one subscription that covers hosting, updates, fixes, changes and support. The figure depends on what we compose for your gym, so you get it after the call.",
      },
    ],
    call: {
      heading: "Tell us how your gym runs.",
      lead: "Zero BS AI will tell you what we'd compose for it, what is built and what it would take.",
    },
  },
];
