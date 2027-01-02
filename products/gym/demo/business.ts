// The rest of the demo gym: an event with its ticket types, the shop's items, stock and suppliers,
// the team's duties and roster, equipment with a few faults, procedures to read, help pages and
// posts, a form with answers, daily checklists with their history, and the day's tasks, notes on
// members and a couple of changes waiting for a person.
import {
  addDays,
  type DemoOptions,
  type DemoStep,
  imports,
  localInstant,
  me,
  type Random,
  ref,
  setup,
  WEEKDAY_KEYS,
  weekday,
} from "@composable-os/demo-data";
import type { Member } from "./members.ts";

const doc = (...paragraphs: string[]) => ({
  blocks: paragraphs.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })),
});

export function eventSteps(o: DemoOptions): DemoStep[] {
  const at = (days: number, time = "10:00") =>
    localInstant(addDays(o.anchor, days), time, o.timeZone);
  return [
    ...imports(
      "ticketing.event",
      [
        {
          key: "event:workshop",
          values: {
            name: "Handstand workshop with Dana",
            startsAt: at(19, "13:00"),
            endsAt: at(19, "16:00"),
            timezone: o.timeZone,
            venue: "Main floor",
            description: "Three hours on balance, shapes and kicking up, for every level.",
            status: "on_sale",
            places: 24,
          },
        },
        // Free for members and their children, $15 for a guest (stage 183).
        {
          key: "event:barbecue",
          values: {
            name: "Sunset barbecue",
            startsAt: at(26, "18:00"),
            endsAt: at(26, "21:00"),
            timezone: o.timeZone,
            venue: "The yard out the back",
            description: "Bring the family. We cook, you bring something to drink.",
            status: "on_sale",
            places: 60,
            goodToKnow: { lines: [{ text: "Bring a chair and something to drink." }] },
          },
        },
        {
          key: "event:open-day",
          values: {
            name: "Winter open day",
            startsAt: at(-21, "09:00"),
            endsAt: at(-21, "13:00"),
            timezone: o.timeZone,
            venue: "Main floor and studio",
            description: "Free taster classes all morning.",
            status: "on_sale",
            places: 80,
          },
        },
      ],
      { at: at(-40) },
    ),
    ...imports(
      "ticketing.tickettype",
      [
        {
          key: "tickettype:workshop",
          values: {
            event: ref("event:workshop"),
            name: "General",
            price: 65,
            memberPrice: 45,
            maxPerOrder: 2,
          },
        },
        {
          key: "tickettype:barbecue",
          values: { event: ref("event:barbecue"), name: "Place", price: 15, memberPrice: 0 },
        },
        {
          key: "tickettype:open-day",
          values: {
            event: ref("event:open-day"),
            name: "Free entry",
            price: 0,
            places: 80,
            maxPerOrder: 4,
          },
        },
      ],
      { at: at(-40) },
    ),
    // The open day is over.
    {
      key: "ended:open-day",
      op: "record.update",
      input: { object: "ticketing.event", id: ref("event:open-day"), values: { status: "ended" } },
      at: at(-20),
    },
  ];
}

export const SUPPLIERS = [
  {
    key: "supplier:ironworks",
    name: "Northbank Ironworks (demo)",
    domain: "ironworks.example.com",
    industry: "Fitness equipment",
  },
  {
    key: "supplier:threads",
    name: "Saltwater Threads (demo)",
    domain: "threads.example.com",
    industry: "Apparel",
  },
  {
    key: "supplier:chalk",
    name: "Highline Chalk Co. (demo)",
    domain: "chalk.example.com",
    industry: "Sporting goods",
  },
] as const;

export function shopSteps(o: DemoOptions): DemoStep[] {
  const at = localInstant(addDays(o.anchor, -50), "10:00", o.timeZone);
  const steps: DemoStep[] = SUPPLIERS.map((s) => ({
    key: s.key,
    op: "organisation.create",
    input: { name: s.name, domains: [{ domain: s.domain }], industry: s.industry },
    at,
    makes: { object: "organisation" },
  }));
  const items = [
    {
      key: "tee",
      name: "Gym tee",
      category: "Apparel",
      supplier: "threads",
      options: "Size",
      variants: [
        ["S", 35, 12],
        ["M", 35, 3],
        ["L", 35, 9],
        ["XL", 35, 0],
      ],
    },
    {
      key: "chalk",
      name: "Block chalk",
      category: "Training",
      supplier: "chalk",
      options: null,
      variants: [["Single", 6, 40]],
    },
    {
      key: "socks",
      name: "Grip socks",
      category: "Apparel",
      supplier: "threads",
      options: null,
      variants: [["Pair", 15, 24]],
    },
    {
      key: "bands",
      name: "Resistance band set",
      category: "Training",
      supplier: "ironworks",
      options: "Strength",
      variants: [
        ["Light", 29, 8],
        ["Heavy", 34, 2],
      ],
    },
    {
      key: "rings",
      name: "Wooden gymnastic rings",
      category: "Training",
      supplier: "ironworks",
      options: null,
      variants: [["Pair", 89, 6]],
    },
    {
      key: "bottle",
      name: "Steel water bottle",
      category: "Accessories",
      supplier: "threads",
      options: null,
      variants: [["750 ml", 32, 15]],
    },
  ] as const;
  steps.push(
    ...imports(
      "shop.item",
      items.map((i) => ({
        key: `item:${i.key}`,
        values: {
          name: i.name,
          category: i.category,
          description: doc(`${i.name}, sold at the front desk and online.`),
          whereSold: "both",
          ...(i.options ? { option1Name: i.options } : {}),
        },
      })),
      { at },
    ),
  );
  for (const i of items) {
    steps.push({
      key: `publish:item:${i.key}`,
      op: "record.publish",
      input: { object: "shop.item", id: ref(`item:${i.key}`), note: "On sale" },
      at,
    });
  }
  const variants = items.flatMap((i) =>
    i.variants.map(([name, price, stock]) => ({
      key: `variant:${i.key}:${name}`,
      stock,
      values: {
        item: ref(`item:${i.key}`),
        name,
        ...(i.options ? { option1: name } : {}),
        price,
        reorderAt: 4,
        reorderQty: 12,
        supplier: ref(`supplier:${i.supplier}`),
        state: "active",
      },
    })),
  );
  steps.push(
    ...imports(
      "shop.variant",
      variants.map(({ key, values }) => ({ key, values })),
      { at },
    ),
  );
  for (const v of variants) {
    if (!v.stock) {
      // Counted, with none there: sold out, not a thing nobody counts.
      steps.push({
        key: `stock:${v.key}`,
        op: "stock.count",
        input: { object: "shop.variant", id: ref(v.key), counted: true, onHand: 0 },
        at,
        tolerate: ["conflict"],
      });
      continue;
    }
    steps.push({
      key: `stock:${v.key}`,
      op: "stock.opening",
      input: { object: "shop.variant", id: ref(v.key), quantity: v.stock, note: "First count" },
      at,
      tolerate: ["conflict"],
    });
  }
  return steps;
}

export function teamSteps(o: DemoOptions, r: Random): DemoStep[] {
  const at = (days: number, time = "08:00") =>
    localInstant(addDays(o.anchor, days), time, o.timeZone);
  const first = addDays(o.anchor, -28);
  const duties = [
    {
      key: "open",
      name: "Opening up",
      colour: "green",
      minutes: 45,
      place: "Front desk",
      days: [0, 1, 2, 3, 4, 5],
      time: "05:30",
    },
    {
      key: "close",
      name: "Close-down clean",
      colour: "blue",
      minutes: 60,
      place: "Main floor",
      days: [0, 1, 2, 3],
      time: "20:30",
    },
    {
      key: "desk",
      name: "Front desk",
      colour: "amber",
      minutes: 180,
      place: "Front desk",
      days: [5],
      time: "08:30",
    },
  ] as const;
  const steps: DemoStep[] = [
    ...imports(
      "rostering.duty",
      duties.map((d) => ({
        key: `duty:${d.key}`,
        values: {
          name: d.name,
          colour: d.colour,
          lengthMinutes: d.minutes,
          place: d.place,
          active: true,
        },
      })),
      { at: at(-30) },
    ),
    ...imports(
      "rostering.dutyseries",
      duties.map((d) => ({
        key: `dutyseries:${d.key}`,
        values: {
          duty: ref(`duty:${d.key}`),
          weekdays: d.days.map((n) => WEEKDAY_KEYS[n]),
          time: d.time,
          length: d.minutes,
          firstDate: first,
          timezone: o.timeZone,
          state: "active",
        },
      })),
      { at: at(-29) },
    ),
    // Beside the first aid and CPR every gym starts with (setup.ts): a list to choose from, that
    // nobody needs until the gym says so. The demo's coaches have no account, so none holds one.
    {
      key: "certificates",
      op: "staffing.certificates.start",
      input: { names: ["Working with children check", "Coaching certificate"] },
    },
  ];
  for (const d of duties) {
    for (const when of [at(-29, "05:00"), undefined]) {
      steps.push({
        key: `generate:duty:${d.key}:${when ? "past" : "now"}`,
        op: "recurring.generate",
        input: { object: "rostering.dutyseries", id: ref(`dutyseries:${d.key}`) },
        actor: "host",
        ...(when ? { at: when } : {}),
      });
    }
  }
  // Daily checklists done on their own, with a few weeks of history.
  const lists = [
    {
      key: "opening",
      name: "Opening checks",
      steps: [
        "Lights and air on",
        "Floor clear and dry",
        "First aid kit stocked",
        "Rings and bars checked",
      ],
      due: "06:00",
    },
    {
      key: "closing",
      name: "Closing checks",
      steps: [
        "Equipment back on the racks",
        "Mats wiped down",
        "Bins out",
        "Doors locked and alarm set",
      ],
      due: "21:30",
    },
  ];
  for (const l of lists) {
    steps.push({
      key: `checklist:${l.key}`,
      op: "checklist.save",
      input: {
        name: l.name,
        purpose: "Done every day by whoever is on.",
        steps: l.steps.map((text) => ({ text })),
        schedule: { days: [1, 2, 3, 4, 5, 6, 7], dueBy: l.due, who: { kind: "staff" } },
      },
      at: at(-22),
      makes: { object: "checklist", idField: "id" },
    });
    for (let day = -21; day <= -1; day++) {
      // Most days done in full, the odd one missed.
      if (r.chance(0.1)) continue;
      const date = addDays(o.anchor, day);
      for (const [step] of l.steps.entries()) {
        steps.push({
          key: `tick:${l.key}:${date}:${step}`,
          op: "x.dailychecks.tick",
          input: { template: ref(`checklist:${l.key}`), date, step, state: "done" },
          at: localInstant(date, l.key === "opening" ? "05:50" : "21:10", o.timeZone),
          tolerate: ["refused"],
        });
      }
    }
  }
  return steps;
}

/** The gym's equipment locations, added to the Location field's options before the items. */
const LOCATIONS = ["Main floor", "Rig room", "Studio"] as const;

export function equipmentSteps(o: DemoOptions): DemoStep[] {
  const at = (days: number) => localInstant(addDays(o.anchor, days), "11:00", o.timeZone);
  const items = [
    {
      key: "rower1",
      name: "Rowing machine 1",
      category: "cardio",
      tag: "EQ-001",
      location: "main_floor",
      make: "Concept",
      model: "Model D",
      cost: 1650,
    },
    {
      key: "rower2",
      name: "Rowing machine 2",
      category: "cardio",
      tag: "EQ-002",
      location: "main_floor",
      make: "Concept",
      model: "Model D",
      cost: 1650,
    },
    {
      key: "rings",
      name: "Ceiling rings, bay 1",
      category: "strength",
      tag: "EQ-010",
      location: "rig_room",
      make: "",
      model: "",
      cost: 140,
    },
    {
      key: "rig",
      name: "Pull up rig",
      category: "strength",
      tag: "EQ-011",
      location: "rig_room",
      make: "",
      model: "",
      cost: 4200,
    },
    {
      key: "kbs",
      name: "Kettlebell rack (8-32 kg)",
      category: "free_weights",
      tag: "EQ-020",
      location: "studio",
      make: "",
      model: "",
      cost: 1900,
    },
    {
      key: "mats",
      name: "Floor mats",
      category: "studio",
      tag: "EQ-030",
      location: "studio",
      make: "",
      model: "",
      cost: 600,
    },
    {
      key: "speaker",
      name: "Studio speaker",
      category: "other",
      tag: "EQ-040",
      location: "studio",
      make: "",
      model: "",
      cost: 380,
    },
  ];
  return [
    // Where they are: Location is a pick-or-add list, each added as a person adds one from the
    // field's picker (the value is the host's, made from the name).
    ...LOCATIONS.map((label) => ({
      key: `equipment:location:${label.toLowerCase().replace(/ /g, "-")}`,
      op: "fieldOptions.add",
      input: { object: "equipment.item", field: "location", label },
      at: at(-61),
    })),
    ...imports(
      "equipment.item",
      items.map((i) => ({
        key: `equipment:${i.key}`,
        values: {
          name: i.name,
          category: i.category,
          tag: i.tag,
          location: i.location,
          ...(i.make ? { make: i.make, model: i.model } : {}),
          cost: i.cost,
          boughtOn: addDays(o.anchor, -400),
          supplier: ref("supplier:ironworks"),
          listForMembers: "not_listed",
          state: "in_service",
        },
      })),
      { at: at(-60) },
    ),
    {
      key: "fault:rower2",
      op: "x.equipment.reportFault",
      input: {
        itemId: ref("equipment:rower2"),
        description: "Seat catches halfway along the rail.",
        severity: "not_working",
        takeOut: { reason: "Seat sticks on the rail" },
      },
      at: at(-3),
      makes: { object: "equipment.fault", idField: "faultId" },
      tolerate: ["refused"],
    },
    {
      key: "fault:mats",
      op: "x.equipment.reportFaultOnly",
      input: {
        itemId: ref("equipment:mats"),
        description: "Two mats are splitting at the corners.",
        severity: "worn",
      },
      at: at(-9),
      makes: { object: "equipment.fault", idField: "faultId" },
      tolerate: ["refused"],
    },
    {
      key: "fault:speaker",
      op: "x.equipment.reportFaultOnly",
      input: {
        itemId: ref("equipment:speaker"),
        description: "Crackles at high volume.",
        severity: "worn",
      },
      at: at(-15),
      makes: { object: "equipment.fault", idField: "faultId" },
      tolerate: ["refused"],
    },
  ];
}

export function websiteSteps(o: DemoOptions): DemoStep[] {
  const at = (days: number) => localInstant(addDays(o.anchor, days), "09:30", o.timeZone);
  const steps: DemoStep[] = [
    // The procedures' sections, the help pages' topics and the posts' category are the gym
    // product's setup (products/gym/setup.ts): the demo files under them and makes none.
    ...imports(
      "knowledge.procedure",
      [
        {
          key: "procedure:incident",
          values: {
            title: "If someone is hurt",
            summary: "First aid, the incident form and who to call.",
            section: setup("knowledge:section:safety"),
            body: doc(
              "Stop the class. Send someone for the first aid kit at the front desk.",
              "Fill in the incident form the same day.",
            ),
            reviewEvery: 12,
          },
        },
        {
          key: "procedure:open",
          values: {
            title: "Opening the gym",
            summary: "From the alarm to the first class.",
            section: setup("knowledge:section:desk"),
            body: doc("Disarm the alarm, lights and air on, then the opening checks."),
            reviewEvery: 12,
          },
        },
        {
          key: "procedure:trial",
          values: {
            title: "Booking a trial",
            summary: "How to book someone's intro week.",
            section: setup("knowledge:section:desk"),
            body: doc("Give the intro week pass, then book their first class."),
            reviewEvery: 6,
          },
        },
      ],
      { at: at(-35) },
    ),
    ...imports(
      "knowledge.helppage",
      [
        {
          key: "helppage:cancel",
          values: {
            title: "Cancelling a class",
            summary: "Up to three hours before, your class comes back.",
            topic: setup("knowledge:helptopic:bookings"),
            body: doc(
              "Cancel from the app up to three hours before the class and the class is returned.",
            ),
          },
        },
        {
          key: "helppage:pause",
          values: {
            title: "Pausing your membership",
            summary: "Away for a while? Pause for one week to two months.",
            topic: setup("knowledge:helptopic:memberships"),
            body: doc("Ask at the desk or in the app to pause from one week to two months."),
          },
        },
      ],
      { at: at(-30) },
    ),
    ...imports(
      "content.post",
      [
        {
          key: "post:timetable",
          values: {
            title: "New Saturday handstand class",
            excerpt: "From this month, handstands every Saturday at 11:30.",
            body: doc(
              "From this month there is a handstand class every Saturday at 11:30 in the rig room.",
            ),
            byline: "The coaches",
            category: setup("content:category:news"),
            date: at(-20),
          },
        },
        {
          key: "post:workshop",
          values: {
            title: "Handstand workshop coming up",
            excerpt: "Three hours with Dana, all levels.",
            body: doc(
              "Book your place in the handstand workshop: three hours on balance and shapes.",
            ),
            byline: "The coaches",
            category: setup("content:category:news"),
            date: at(-4),
          },
        },
        {
          key: "post:rings",
          values: {
            title: "New rings in the rig room",
            excerpt: "Six new pairs are up. Ask a coach to set the height for you.",
            body: doc(
              "Six new pairs of rings are up in the rig room. Ask a coach to set the height for you before class.",
            ),
            byline: "The coaches",
            category: setup("content:category:news"),
            date: at(-1),
          },
        },
      ],
      { at: at(-20) },
    ),
    ...imports(
      "forms.form",
      [
        {
          key: "form:enquiry",
          values: {
            title: "Ask us anything",
            kind: "enquiry",
            answeredBy: "public",
            intro: "We'll text you back within a day.",
            sendLabel: "Send question",
            thanks: "We'll text you back within a day.",
            nextStep: true,
            questions: {
              items: [
                {
                  kind: "choice",
                  key: "about",
                  label: "What's it about?",
                  options: ["Classes", "Memberships", "Private coaching", "Something else"],
                },
                {
                  kind: "text",
                  key: "message",
                  label: "Your question",
                  long: true,
                  required: true,
                },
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
          },
        },
      ],
      { at: at(-40) },
    ),
  ];
  for (const [object, key] of [
    ["knowledge.procedure", "procedure:incident"],
    ["knowledge.procedure", "procedure:open"],
    ["knowledge.procedure", "procedure:trial"],
    ["knowledge.helppage", "helppage:cancel"],
    ["knowledge.helppage", "helppage:pause"],
    ["content.post", "post:timetable"],
    ["content.post", "post:workshop"],
    ["content.post", "post:rings"],
    ["forms.form", "form:enquiry"],
  ] as const) {
    steps.push({
      key: `publish:${key}`,
      op: "record.publish",
      input: { object, id: ref(key), note: "Published" },
      at: at(-19),
    });
  }
  return steps;
}

/** Answers to the enquiry form, entered by staff from phone calls and the desk: none said yes to offers. */
export function formAnswerSteps(o: DemoOptions, r: Random, list: Member[]): DemoStep[] {
  const asks = [
    ["Classes", "0491 570 006", "Do you have anything for complete beginners on weekday evenings?"],
    ["Memberships", "0491 570 156", "Can I pause my membership while I travel for three weeks?"],
    ["Private coaching", "0491 570 157", "I'd like some one-on-one help with my first pull up."],
    ["Classes", "0491 570 158", "Is the Saturday open gym suitable for teenagers?"],
    ["Something else", "0491 570 159", "Do you sell gift cards?"],
    ["Memberships", "0491 570 110", "What's the difference between three a week and unlimited?"],
  ];
  return asks.map(([about, mobile, message], i) => {
    const m = list[(i * 17 + 5) % list.length] as Member;
    return {
      key: `answer:${i}`,
      op: "x.forms.enter",
      input: {
        formId: ref("form:enquiry"),
        answers: {
          about,
          message,
          name: `${m.given} ${m.family}`,
          mobile,
          email: m.email,
          offers: false,
        },
      },
      at: localInstant(addDays(o.anchor, -r.int(1, 18)), "14:00", o.timeZone),
      tolerate: ["refused"],
    };
  });
}

/**
 * One to ones: two that members book themselves (coaching in two lengths, and a first assessment)
 * and a massage the desk books. The admin who loaded the demo gives the first two (a one to one
 * needs someone with a staff account, and the demo's own coaches have none), with hours on the
 * next two weeks' weekdays so there are times to pick: a few done in the last fortnight, a few to
 * come.
 */
export function appointmentSteps(o: DemoOptions, r: Random, list: Member[]): DemoStep[] {
  const steps: DemoStep[] = [
    ...imports("bookings.service", [
      {
        key: "service:pt",
        values: {
          title: "Private coaching",
          description: "One-to-one on whatever you are working towards.",
          length: 60,
          price: 85,
          payThere: true,
          active: true,
        },
      },
      {
        key: "service:assessment",
        values: {
          title: "First assessment",
          description:
            "Where you are now, and a plan for your first month. Wear what you train in.",
          length: 45,
          price: 60,
          payThere: true,
          active: true,
        },
      },
      {
        key: "service:massage",
        values: {
          title: "Massage",
          description: "Remedial massage in the quiet room. Call the desk to book.",
          length: 60,
          price: 110,
          bufferAfter: 15,
          whoBooks: "staff",
          active: true,
        },
      },
    ]),
    ...imports("bookings.servicelength", [
      {
        key: "length:pt90",
        values: {
          title: "Private coaching, 90 min",
          service: ref("service:pt"),
          minutes: 90,
          price: 120,
          uses: 2,
        },
      },
    ]),
    ...imports("bookings.staffmember", [
      { key: "coach:me", values: { name: "You (private coaching)", user: me, active: true } },
    ]),
    // Opened to members from their set-up screen, as a person does it.
    ...(
      [
        ["pt", "Private coaching", "One-to-one on whatever you are working towards.", 60, 85],
        [
          "assessment",
          "First assessment",
          "Where you are now, and a plan for your first month. Wear what you train in.",
          45,
          60,
        ],
      ] as const
    ).map(([key, title, description, minutes, price]) => ({
      key: `open:${key}`,
      op: "x.bookings.oneToOneSave",
      input: {
        serviceId: ref(`service:${key}`),
        title,
        description,
        lengths: [
          { minutes, price, ...(key === "pt" ? { each: 55 } : {}) },
          ...(key === "pt" ? [{ id: ref("length:pt90"), minutes: 90, price: 120, uses: 2 }] : []),
        ],
        staff: [{ staffMemberId: ref("coach:me") }],
        payThere: true,
        online: true,
        // What the extras for one to ones look like in use (stage 174): two together at $55 each,
        // half the price from a day before and the session from 4 hours before, and an assessment
        // again every 5 weeks for people on Unlimited.
        ...(key === "pt"
          ? {
              forTwo: "may",
              pairSplit: true,
              freeOnUs: true,
              cancel: {
                at: null,
                days: null,
                costs: "share",
                share: 50,
                amount: null,
                steps: [
                  { minutes: 240, at: null, days: null, costs: "uses", share: null, amount: null },
                ],
                moveMinutes: null,
              },
            }
          : { reviewWeeks: 5, reviewPlans: [ref("plan:unlimited")] }),
      },
    })),
  ];
  // Hours of their own on those days only: they pass by themselves and nothing is left behind.
  for (let day = 1; day <= 14; day++) {
    const date = addDays(o.anchor, day);
    if (weekday(date) > 4) continue;
    steps.push({
      key: `hours:${date}`,
      op: "x.rostering.addException",
      input: {
        account: me,
        date,
        startsAt: localInstant(date, "07:00", o.timeZone),
        endsAt: localInstant(date, "18:00", o.timeZone),
        anyway: true,
      },
      tolerate: ["refused"],
    });
  }
  const clients = list.filter((m) => m.habit === "regular").slice(20, 26);
  // Whose coach some of them have, as staff set it on their page.
  for (const m of clients.slice(0, 3)) {
    steps.push({
      key: `theircoach:${m.n}`,
      op: "x.bookings.personCoachSave",
      input: { personId: ref(m.key), staffMemberId: ref("coach:me") },
    });
  }
  for (const [i, m] of clients.entries()) {
    const day = i < 3 ? -r.int(2, 13) : r.int(1, 12);
    const startsAt = localInstant(
      addDays(o.anchor, day),
      r.pick(["07:30", "10:00", "16:00"]),
      o.timeZone,
    );
    steps.push({
      key: `appointment:${m.n}`,
      op: "x.bookings.bookAppointment",
      input: {
        serviceId: ref("service:pt"),
        startsAt,
        personId: ref(m.key),
        staffMemberId: ref("coach:me"),
        paidAtDesk: true,
      },
      ...(day < 0 ? { at: localInstant(addDays(o.anchor, day - 3), "12:00", o.timeZone) } : {}),
      makes: { object: "bookings.appointment", idField: "appointmentId" },
      tolerate: ["refused"],
    });
    if (day < 0) {
      steps.push({
        key: `attended:${m.n}`,
        op: "x.bookings.markAppointment",
        input: { appointmentId: ref(`appointment:${m.n}`), mark: "attended" },
        at: new Date(Date.parse(startsAt) + 15 * 60_000).toISOString(),
        tolerate: ["refused"],
      });
    }
  }
  return steps;
}

/** Two people who are probably one: someone joined twice, with a typo. */
export function duplicateSteps(o: DemoOptions): DemoStep[] {
  return [
    {
      key: "duplicate:a",
      op: "person.create",
      input: {
        givenName: "Jordan",
        familyName: "Ellwood",
        emails: [{ email: "jordan.ellwood@example.com" }],
        phones: [{ number: "+61 412 555 019" }],
      },
      at: localInstant(addDays(o.anchor, -12), "17:00", o.timeZone),
      makes: { object: "person" },
    },
    {
      key: "duplicate:b",
      op: "person.create",
      input: { givenName: "Jordan", familyName: "Elwood", phones: [{ number: "+61 412 555 019" }] },
      at: localInstant(addDays(o.anchor, -2), "09:15", o.timeZone),
      makes: { object: "person" },
    },
    // A full scan, carried on until done (each call does a bounded part).
    { key: "duplicate:scan", op: "duplicate.scan", input: { mode: "full" } },
    ...Array.from({ length: 8 }, (_, i) => ({
      key: `duplicate:scan:${i}`,
      op: "duplicate.scan",
      input: { mode: "continue" },
    })),
  ];
}

/** Changes the assistant was asked to make that wait for a person (Today, "Waiting for you"). */
export function waitingSteps(): DemoStep[] {
  return [
    {
      key: "waiting:stock",
      op: "stock.adjust",
      input: {
        object: "shop.variant",
        id: ref("variant:tee:M"),
        quantity: 12,
        reason: "A box of 12 arrived from the supplier",
      },
      actor: "assistant",
      reason: "The delivery of M tees arrived; add them to the stock.",
      makes: { object: "approval" },
    },
    {
      key: "waiting:checklist",
      op: "checklist.save",
      input: {
        name: "Monthly deep clean",
        purpose: "First Sunday of the month, after the last class.",
        steps: [
          { text: "Mats washed both sides" },
          { text: "Chalk bins emptied" },
          { text: "Rings and straps checked for wear" },
        ],
      },
      actor: "assistant",
      reason: "You asked for a monthly deep-clean checklist.",
      makes: { object: "approval" },
    },
  ];
}

/** The day's work: tasks, notes on members, and changes the assistant proposed, waiting. */
export function todaySteps(o: DemoOptions, r: Random, list: Member[]): DemoStep[] {
  const steps: DemoStep[] = [];
  const pick = (i: number) => list[(i * 23 + 7) % list.length] as Member;
  const tasks = [
    ["Call about their paused membership", 0],
    ["Follow up on the trial: did they enjoy it?", 1],
    ["Send the workshop details", 2],
    ["Check their health form before Saturday", 0],
    ["Order more Gym tees in M", 3],
    ["Book a goal-setting chat", 5],
    ["Return the deposit for the open day", -2],
  ] as const;
  for (const [i, [title, due]] of tasks.entries()) {
    const m = pick(i);
    steps.push({
      key: `task:${i}`,
      op: "task.create",
      input: {
        title,
        dueAt: addDays(o.anchor, due),
        links: [{ object: "person", id: ref(m.key) }],
      },
      makes: { object: "task" },
    });
  }
  const notes = [
    "Shoulder niggle on the left side: keep overhead work light for two weeks.",
    "Training for a hike in March; wants more leg work.",
    "Asked about bringing a friend to Saturday open gym.",
    "Prefers early classes; shift work on Thursdays.",
    "First pull up today! Celebrated at the end of class.",
    "Wrist sore after handstands, suggested the wrist prep circuit.",
  ];
  for (const [i, body] of notes.entries()) {
    const m = pick(i + 10);
    steps.push({
      key: `note:${i}`,
      op: "activity.log",
      input: {
        type: "note",
        body,
        occurredAt: localInstant(addDays(o.anchor, -r.int(1, 30)), "18:45", o.timeZone),
        links: [{ object: "person", id: ref(m.key) }],
      },
      makes: { object: "activity" },
    });
  }
  return steps;
}
