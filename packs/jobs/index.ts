// Jobs (stage 39, step 5; ADR 0756): a trades or services business runs its work in one record,
// the job, from the first call to what is owed; a business with no site visits uses the same
// record as a plain project. Any product can turn it on (`packs` in its product.ts); it needs no
// other pack, and works beside Rostering (the shared roster) when that is installed.
//
// Everything that is a rule is the host's, declared here as behaviours (ADR 0404):
//   - a job moves through stages an admin edits (`stages`, ADR 0100), seeded as a Trades and a
//     Projects pipeline. Accepted, Signed off and Invoiced need a fact only the host or a person's
//     own act sets (`acceptedAt`, `signedOffAt`, `invoicedAt`, read-only; ADR 0750): nobody, an AI
//     included, drags a job into Accepted, and the stages that wait on a fact are an admin's, in
//     person, to change;
//   - a visit is one booked time at the site; each crew member's place on it is a shift (`staffed`,
//     ADR 0621): its times are the visit's, copied by the host in the visit's own batch
//     (`timesFrom`, ADR 0751), so a visit moved by any path moves its crew, and a move that would
//     put anyone in two places at once is refused whole, naming them. A crew place is cancelled
//     with its visit (`states.follows`, ADR 0507), carries the visit type's checklist (ADR 0650),
//     and with Rostering installed only a rosterer says who works it (ADR 0626);
//   - a crew account (`jobs.crew`) reaches only the jobs, visits and crew places of its own live
//     crew places, from a week before the visit to a week after (`mine`, ADR 0755), and reads no
//     line, rate or price; of those jobs' People, the customer's and the tenant's name and primary
//     phone only (`contacts`, record.contacts; the owner, 2026-12-10);
//   - a line's money and what it belongs to are written only by the pack's tools (`readOnly`), and
//     only while it is a draft; approving, voiding and billing it are moves only tools or the host
//     make (ADR 0513), so an approved line cannot be edited, re-pointed or put in the Trash by a
//     record write (ADR 0863);
//   - a variation is approved before the work: by the job's customer on the business's phone or
//     by the office on their word (a person's own act, recorded as the office's), its lines
//     approved or voided with it by the host;
//   - the customer approves a variation and signs finished work off at two record points
//     (`agreements.record`, stage 39 step 4, ADR 0753), asked for each record: the host keeps a
//     fingerprint of exactly what was shown, sets the decision's facts in the same write, holds
//     what was accepted against every writer, and emails the customer a copy.
// The pipeline, the stage and a job's stage fields are the staged archetype's (stage 89, ADR 1140),
// which Deals takes too. The tools in tools.ts compose the host's operations and add no rule of their own.
//
// Not in this step: the time tools and `workedOn`/`partOf` (stage 58 step 7), the customer's link
// and anything open to customers (step 6), blocks, screens, mail and photos (step 7). Access
// notes wait for a field only some staff read (ADR 0756).
// Lines are `billable` (step 8, ADR 0757): stage 35's invoices take approved lines, once.
import { adopt, adoptAlongside, archetypes, defineExtension } from "@composable-os/sdk";
import { jobAutomations } from "./automations.ts";
import { SETTINGS } from "./settings.ts";
import {
  addLine,
  addMaterial,
  addPhoto,
  addPriceListLine,
  approveLine,
  approveVariation,
  assignCrew,
  assignCrewTeam,
  bookDays,
  bookVisit,
  CREW,
  CREW_MEMBER,
  CREW_TEAM,
  cancelVisit,
  clockIn,
  clockOut,
  crewDays,
  declineVariation,
  draftLabour,
  editLine,
  enquire,
  exportUnbilled,
  importJob,
  importVisit,
  JOB,
  jobPhotos,
  jobPrice,
  jobQuote,
  jobSummary,
  jobTime,
  LINE,
  MANAGE,
  MY_MOVE_AHEAD_DAYS,
  markDone,
  markMissed,
  markOnSite,
  markOnTheWay,
  moveMyVisit,
  moveTimes,
  moveVisit,
  myJob,
  myVisits,
  ORDER,
  PLACE,
  PRICE,
  PRICES,
  priceJob,
  proposeVariation,
  quoteFor,
  recordAcceptance,
  removeCrew,
  removeMaterial,
  removePhoto,
  SITE,
  setPricing,
  startApproval,
  startSignOff,
  unbilled,
  VARIATION,
  VISIT,
  VISIT_TYPE,
  visitsToArrange,
  voidLine,
  withdrawVariation,
  writeWorkDone,
} from "./tools.ts";

/** Job fields a stage can require on entering it (the stage's `requiredFields` options). */
const REQUIRABLE = [
  { value: "acceptedAt", label: "Accepted (a quote accepted, or the office's record of it)" },
  { value: "signedOffAt", label: "Signed off by the customer" },
  { value: "invoicedAt", label: "Invoiced" },
  { value: "customer", label: "Customer" },
  { value: "site", label: "Site" },
  { value: "owner", label: "Owner" },
  { value: "description", label: "Description" },
  { value: "lostReason", label: "Lost reason" },
];

const stage = (
  pipeline: string,
  name: string,
  position: number,
  type: "open" | "won" | "lost",
  requiredFields: string[] = [],
) => ({ name, pipeline: { seed: pipeline }, position, type, requiredFields });

/** A crew place counts (on the roster, and for the crew's reach) while it is booked. */
const PLACE_LIVE = ["booked"];

/** The crew's reach: through their own booked crew places, a week either side of the visit. */
const crewReach = (path?: string) => ({
  through: PLACE,
  who: "staff",
  ...(path ? { path } : {}),
  live: PLACE_LIVE,
  within: { from: "starts", to: "ends", days: 7 },
});

const VISIT_OPEN = ["booked", "on_the_way", "on_site"];

/** A job moves through pipelines of stages (the staged archetype, ADR 1140). */
const staged = archetypes.staged({
  object: JOB,
  noun: "job",
  defaultPipeline: "Trades",
  lostReasons: [
    { value: "price", label: "Price" },
    { value: "competitor", label: "Went with someone else" },
    { value: "timing", label: "Timing" },
    { value: "noResponse", label: "No response" },
    { value: "cancelledByCustomer", label: "Cancelled by the customer" },
    { value: "notForUs", label: "Not work we do" },
    { value: "other", label: "Other" },
  ],
  requirable: REQUIRABLE,
});

/**
 * A visit is a booked time its crew works (the scheduled archetype, ADR 1140): its own states,
 * booked, on the way and on site its scheduled, done and missed (its time gone by, its crew
 * kept) done, cancelled cancelled; its times, type and crew a person's to change.
 */
const scheduled = archetypes.scheduled({
  object: VISIT,
  type: { to: "jobs.visittype", label: "Visit type" },
  staff: { crew: "assignment", tools: ["removeCrew"] },
  personApproves: true,
  fields: { type: "visitType" },
  states: {
    booked: "scheduled",
    on_the_way: "scheduled",
    on_site: "scheduled",
    done: "done",
    missed: "done",
    cancelled: "cancelled",
  },
});

/**
 * A crew member's place on a visit, as the archetype gives it: a shift at the visit's time,
 * copied by the host (ADR 0751), cancelled with its visit (ADR 0507), one place a person.
 */
const crew = adoptAlongside(scheduled, {
  objects: {
    assignment: {
      icon: "user-check",
      description:
        "One person's place on a visit: a shift at the visit's time, on the roster and in their " +
        "calendar. Cancelled with its visit, or when the person is taken off it.",
      fields: {
        lead: {
          type: "boolean",
          label: "Leads the visit",
          description: "The person the customer deals with on the day.",
        },
      },
      staffed: {
        // Its title names the customer's job: other staff see the visit type on the roster.
        private: true,
      },
      // Time recorded on a visit is against the person's place on it, and counts to the
      // visit's job (stage 58 step 7): a visit moved to another job takes its time with it.
      workedOn: { live: PLACE_LIVE, title: "title", readers: MANAGE, partOf: "visit.job" },
      checklists: {
        template: "visitType.checklist",
        who: "staff",
        opens: "starts",
        closes: "ends",
        live: PLACE_LIVE,
      },
      order: ["title", "visit", "staff", "lead", "visitType", "starts", "ends", "zone", "state"],
    },
  },
});

const setup = adoptAlongside(staged, {
  objects: {
    pipeline: {
      label: "Pipeline",
      plural: "Pipelines",
      description: "A kind of job: an ordered set of stages its jobs move through.",
      place: { key: "jobs" },
      // In the pack until the product's setup holds them (stage 91).
      seed: {
        trades: {
          name: "Trades",
          position: 1,
          description: "Work at a customer's site: enquiry, quote, visits, sign-off, invoice.",
        },
        projects: {
          name: "Projects",
          position: 2,
          description: "A plain project with tasks and time, and no site or visits.",
        },
      },
    },
    stage: {
      label: "Job stage",
      plural: "Job stages",
      description:
        "One step of a pipeline: its order, whether jobs in it are open, won or lost, and what " +
        "a job needs to enter it. Stages that wait on a fact only the host sets (Accepted, " +
        "Signed off, Invoiced) are changed by an admin in person.",
      place: { key: "jobs" },
      seed: {
        trEnquiry: stage("trades", "Enquiry", 1, "open"),
        trSiteVisit: stage("trades", "Site visit", 2, "open"),
        trQuoting: stage("trades", "Quoting", 3, "open"),
        trQuoteSent: stage("trades", "Quote sent", 4, "open"),
        trAccepted: stage("trades", "Accepted", 5, "open", ["acceptedAt"]),
        trScheduled: stage("trades", "Scheduled", 6, "open"),
        trInProgress: stage("trades", "In progress", 7, "open"),
        trComplete: stage("trades", "Complete", 8, "open"),
        trSignedOff: stage("trades", "Signed off", 9, "open", ["signedOffAt"]),
        trInvoiced: stage("trades", "Invoiced", 10, "open", ["invoicedAt"]),
        trPaid: stage("trades", "Paid", 11, "won"),
        trLost: stage("trades", "Lost", 12, "lost"),
        trCancelled: stage("trades", "Cancelled", 13, "lost"),
        prPlanning: stage("projects", "Planning", 1, "open"),
        prInProgress: stage("projects", "In progress", 2, "open"),
        prReview: stage("projects", "Review", 3, "open"),
        prDone: stage("projects", "Done", 4, "won"),
        prCancelled: stage("projects", "Cancelled", 5, "lost"),
      },
    },
  },
  views: {
    board: {
      key: "jobsBoard",
      label: "Jobs board",
      cardFields: ["customer", "site", "owner", "billing", "urgent"],
      sort: { field: "updatedAt", direction: "desc" },
    },
    open: {
      key: "openJobs",
      label: "Open jobs",
      sort: { field: "updatedAt", direction: "desc" },
      columns: ["title", "urgent", "stage", "customer", "site", "owner", "billing"],
    },
    mine: {
      key: "myJobs",
      label: "My jobs",
      sort: { field: "updatedAt", direction: "desc" },
      columns: ["title", "urgent", "stage", "customer", "site", "billing"],
    },
  },
});

export default defineExtension({
  id: "jobs",
  version: "0.1.0",
  contractVersion: 1,
  tier: "general",
  label: "Jobs",
  description:
    "Jobs and projects moving through pipelines of stages, with sites, visits booked with a " +
    "crew (each place a shift on the roster), lines of what is quoted, added and used, " +
    "variations, charge-out rates and a download of what is unbilled.",
  permissions: {
    // query.sql: what is unbilled, over the rec_* views (one statement). person and
    // organisation: a job's customer and organisation.
    read: ["person", "organisation"],
    // A new customer typed in with a new job (enquire): made by the host with the job,
    // after its check for someone already on file.
    operations: [
      "person.createWith",
      "query.sql",
      "agreement.record.handover",
      "agreement.record.office",
      "agreement.record.acceptances",
      // The client's name and phone on the crew's day (myVisits).
      "record.contacts",
      // The call-out fee and what it includes (priceJob, jobPrice), from Jobs' own settings.
      "extensionSettings.list",
      // A job's quote is core's (stage 104 step 5): found by what it is about and read, never
      // written, sent or decided here. A person who may write quotes does that in core.
      "quote.get",
      "quote.list",
      // Which of the business's tax rates a line's tax code names (quoteFor).
      "invoice.settings.get",
      // Time on a job (stage 104 step 10): stage 58's time entries, through the Jobs seam.
      "staffing.time.clockIn",
      "staffing.time.clockOut",
      "staffing.time.forRecord",
      // A crew follows its people's hours (stage 104 step 8, ADR 1389): who works the day a
      // visit is booked for, in the organisation's zone.
      "staffing.hours.list",
      "staffing.me",
      // The times a visit can move to (moveTimes, moveVisit): the crew's other shifts, and
      // whether everyone is working then (ADR 1780).
      "staffing.fit",
      // The business's time zone, for a visit that carries none (moveTimes).
      "settings.timezone",
    ],
    modules: ["ops"],
  },
  // Prices, costs and margins are the office's (decision 5): admins, and whoever an admin grants
  // (ADR 0625). Everything else every admin and member holds; a crew account holds jobs:crew.
  restricted: [PRICES],
  grantable: [PRICES],
  grantableLabels: {
    [PRICES]:
      "Jobs: see and set prices, costs and rates on jobs, approve and void lines, and download " +
      "what is unbilled",
  },
  roles: {
    crew: {
      label: "Crew",
      description:
        "Works on customers' jobs: sees the jobs, visits and sites they have a place on, from a " +
        "week before the visit to a week after, and the name and phone of the customer and the " +
        "tenant there, marks a visit on the way, on site and done, records materials and " +
        "proposes extra work. Sees no prices.",
      permissions: [CREW],
      read: [JOB, VISIT, PLACE, VISIT_TYPE],
      // A photo taken on a visit (addPhoto). What is uploaded is not read back by the role.
      uploads: true,
      mine: {
        // The client's name and phone for its own visits (the owner, 2026-12-10): the job's
        // customer and its tenant, through record.contacts. Nothing else of them, and no price.
        [JOB]: {
          ...crewReach("visit.job"),
          contacts: { fields: ["customer"], parties: ["tenant"] },
        },
        // A tradie moves a visit they are on (the owner, 2026-12-24): the one tool that may,
        // recorded as theirs (ADR 1840).
        [VISIT]: {
          ...crewReach("visit"),
          retime: {
            tools: ["moveMyVisit"],
            by: "movedBy",
            at: "movedAt",
            aheadDays: MY_MOVE_AHEAD_DAYS,
          },
        },
        [PLACE]: crewReach(),
      },
    },
  },
  objects: {
    ...setup.objects,
    job: adopt(staged, {
      label: "Job",
      plural: "Jobs",
      icon: "hard-hat",
      titleField: "title",
      description:
        "A piece of work for a customer, or an internal project, moving through the stages of " +
        "its pipeline. Charged at a fixed price (the accepted estimate and approved variations) " +
        "or by the time and materials used.",
      place: { key: "jobs", order: 30 },
      // Time is recorded against a job while its stage is open (stage 58 step 7); whoever
      // manages jobs reads it. The job keeps no hours of its own.
      workedOn: { live: ["open"], title: "title", readers: MANAGE },
      // The customer accepting the job's quote accepts the job, and the estimate lines the quote
      // carried (stage 104 step 18, ADR 1850): written by the host as they accept.
      quoted: {
        acceptedAt: "acceptedAt",
        acceptedBy: { field: "acceptedBy", value: "quote" },
        acceptedHow: "acceptedHow",
        lines: { object: "line", from: "draft", only: { field: "kind", value: "estimate" } },
      },
      // The customer signs the finished work off (stage 39 step 4, ADR 0753): asked for each job,
      // on the business's phone (whoever is there for them) or by their link. It covers what was
      // done, where and when, and the changes they approved: no prices, no lines.
      agreements: {
        point: "signoff",
        label: "Signing off finished work",
        suggests: ["terms"],
        record: {
          customer: "customer",
          shows: {
            fields: ["title", "workDone"],
            from: [
              { relation: "site", fields: ["line1", "line2", "suburb", "region", "postcode"] },
            ],
            lists: [
              {
                name: "visits",
                object: "jobs.visit",
                via: "job",
                states: ["done"],
                fields: ["starts", "ends"],
              },
              {
                name: "variations",
                object: "jobs.variation",
                via: "job",
                states: ["approved"],
                fields: ["title"],
              },
            ],
          },
          holds: { fields: ["title", "workDone"] },
          accept: { at: "signedOffAt" },
          onSite: "present",
        },
      },
      // Who else is on a job besides its customer (ADR 1141, the trades brief): the agency or
      // property manager who sent it, the landlord who pays, the tenant who lets the crew in.
      parties: {
        roles: [
          { value: "agency", label: "Agency" },
          { value: "propertyManager", label: "Property manager" },
          { value: "landlord", label: "Landlord" },
          { value: "tenant", label: "Tenant" },
        ],
      },
      fields: {
        title: { type: "text", label: "Title", required: true },
        customer: {
          type: "relation",
          label: "Customer",
          to: "person",
          description: "Who the work is for. Empty for an internal project.",
        },
        organisation: { type: "relation", label: "Organisation", to: "organisation" },
        site: {
          type: "relation",
          label: "Site",
          to: "jobs.site",
          description: "Where the work is. Empty for a plain project.",
        },
        billing: {
          type: "select",
          label: "Charged",
          required: true,
          default: "fixed",
          description:
            "Fixed price: the accepted estimate plus approved variations, with time and " +
            "materials as cost only. Time and materials: the labour and materials used.",
          options: [
            { value: "fixed", label: "Fixed price" },
            { value: "time_and_materials", label: "Time and materials" },
          ],
        },
        // How the job is priced (stage 104 step 2). Set by enquire and setPricing, which keep
        // `billing` in step with it (pricing.ts, BILLING_OF): call-out then by the hour is time
        // and materials, a fixed price and a quote are fixed. Empty on a plain project and on a
        // job made before this field, which `billing` alone describes.
        pricing: {
          type: "select",
          label: "Priced by",
          readOnly: true,
          description:
            "The call-out fee then the hourly rate, the type of work's fixed price, or a quote " +
            "first. Starts as the type of work's own way; the office changes it on one job " +
            "with setPricing.",
          options: [
            { value: "callout", label: "Call-out, then by the hour" },
            { value: "fixed", label: "Fixed price" },
            { value: "quote", label: "Quote first" },
          ],
        },
        workType: {
          type: "relation",
          label: "Type of work",
          to: "jobs.visittype",
          readOnly: true,
          description:
            "What the job is, from the price list: it gives the way the job is priced and, at " +
            "a fixed price, the price. Set by enquire and setPricing.",
        },
        outOfHours: {
          type: "boolean",
          label: "Out of hours",
          readOnly: true,
          description:
            "The work is done out of hours: its call-out is the out-of-hours one where the " +
            "business has out-of-hours prices. Set by enquire and setPricing.",
        },
        urgent: {
          type: "boolean",
          label: "Urgent",
          default: false,
          description:
            "First in its group in every list of jobs, and marked for the crew. The office " +
            "sets it when the job is taken or at any time after.",
        },
        defaultRate: {
          type: "relation",
          label: "Default rate",
          to: "jobs.rate",
          description: "The charge-out rate its labour is priced at unless changed.",
        },
        description: { type: "longText", label: "Description" },
        workDone: {
          type: "longText",
          label: "Work done",
          description:
            "What was done, in the customer's words: written by the crew or the office before " +
            "the customer signs the work off, and held once they have.",
        },
        // The host's facts (ADR 0750): set by the act they record, never by a move or a form.
        acceptedAt: {
          type: "datetime",
          label: "Accepted at",
          readOnly: true,
          description:
            "When the customer accepted the work: their quote, or the office's record of it " +
            "(recordAcceptance). The Accepted stage needs it.",
        },
        acceptedBy: {
          type: "select",
          label: "Accepted by",
          readOnly: true,
          description: "A quote the customer accepted, or the office on the customer's word.",
          options: [
            { value: "quote", label: "Quote accepted" },
            { value: "office", label: "Office, on the customer's word" },
          ],
        },
        acceptedHow: {
          type: "text",
          label: "How it was accepted",
          readOnly: true,
          description:
            "The quote's number, or what the office recorded (a signed paper estimate, a phone call).",
        },
        acceptedByName: { type: "text", label: "Acceptance recorded by", readOnly: true },
        signedOffAt: {
          type: "datetime",
          label: "Signed off at",
          readOnly: true,
          description: "When the customer signed the work off. The Signed off stage needs it.",
        },
        invoicedAt: {
          type: "datetime",
          label: "Invoiced at",
          readOnly: true,
          description: "When an invoice was issued for it. The Invoiced stage needs it.",
        },
        // A booking made on a form on the website (stage 29's destination, `intake` below): where
        // the job came from, and the address as it was typed, which `bookingSite` makes a site of.
        source: {
          type: "select",
          label: "Came from",
          readOnly: true,
          description:
            "Website: a booking form made the job. Empty for a job the office took. Set by the host.",
          options: [{ value: "website", label: "Website" }],
        },
        // What the office and the customer call it: the host numbers each job (ADR 1870).
        number: {
          type: "text",
          label: "Job number",
          readOnly: true,
          numbered: { prefix: "J-", from: 1001 },
          description: "Given to each new job in turn. Set by the host.",
        },
        addressGiven: {
          type: "text",
          label: "Address given",
          description:
            "The address the customer typed on the booking form. The job's site is made from it.",
        },
        requestKey: {
          type: "text",
          label: "Request key",
          readOnly: true,
          description: "Set by enquire: the same enquiry sent again finds this job.",
        },
        importWritten: {
          type: "longText",
          label: "Import record",
          readOnly: true,
          description:
            "Set by importJob: what an import last wrote on a job it brought in from another " +
            "system, so its next run changes the job only while it is still as it left it.",
        },
      },
      order: [
        "number",
        "title",
        "customer",
        "organisation",
        "site",
        "pipeline",
        "stage",
        "status",
        "billing",
        "pricing",
        "workType",
        "outOfHours",
        "urgent",
        "defaultRate",
        "owner",
        "description",
        "workDone",
        "lostReason",
        "closedAt",
        "acceptedAt",
        "acceptedBy",
        "acceptedHow",
        "acceptedByName",
        "signedOffAt",
        "invoicedAt",
        "source",
        "addressGiven",
        "requestKey",
        "importWritten",
      ],
      // A form on the website may also make a job (stage 29's destination, ADR 1860): for whoever
      // answered, at its pipeline's first stage. These are all a form may fill: never a price, a
      // stage or whose job it is.
      intake: {
        role: "destination",
        person: "customer",
        fields: ["title", "description", "addressGiven"],
        source: "source",
        history: "Booking request from the website",
      },
      // Its page (ADR 1880): the job in one look first, then its visits, quote, invoices and
      // photos, with its stage beside its name and Work orders to go back to.
      recordPage: {
        tabs: [
          {
            key: "overview",
            holds: { fields: "Details", timeline: "History", history: "Changes" },
          },
          { key: "visits" },
          { key: "quote" },
          { key: "invoice" },
          { key: "photos" },
        ],
        badge: "stage",
        list: "workOrders",
      },
      // A card on a board says its number, and its next visit with who goes (ADR 1870).
      brief: {
        number: "number",
        next: {
          object: VISIT,
          by: "job",
          starts: "starts",
          ends: "ends",
          zone: "zone",
          states: ["booked", "on_the_way", "on_site"],
          who: {
            object: "jobs.assignment",
            by: "visit",
            user: "staff",
            lead: "lead",
            states: ["booked"],
          },
        },
      },
      unique: [{ fields: ["requestKey"] }],
      timelineLinks: ["organisation"],
      // Besides the archetype's (board columns, a pipeline's open jobs).
      indexes: [
        ["status", "updatedAt"],
        ["customer"],
        ["site"],
        ["organisation"],
        ["owner", "status"],
      ],
    }),
    site: {
      label: "Site",
      plural: "Sites",
      icon: "map-pin",
      titleField: "name",
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: {
        label: "New site",
        fields: ["name", "customer", "line1", "suburb", "region", "postcode"],
      },
      description:
        "Where work is done: a customer's home, a shop, a block of flats. Its address and any " +
        "hazards the crew should know of.",
      place: { key: "jobs", order: 31 },
      fields: {
        name: {
          type: "text",
          label: "Name",
          required: true,
          description: "How the office knows it: the street address, or a name.",
        },
        customer: { type: "relation", label: "Customer", to: "person" },
        // One address, drawn as the one address field (ADR 1690): this is its first line, and
        // the fields below are its other parts.
        line1: {
          type: "text",
          label: "Address",
          format: "address",
          addressFields: {
            line2: "line2",
            city: "suburb",
            region: "region",
            postalCode: "postcode",
            country: "country",
          },
        },
        line2: { type: "text", label: "Address line 2" },
        suburb: { type: "text", label: "Suburb or town" },
        region: { type: "text", label: "State or region" },
        postcode: { type: "text", label: "Postcode" },
        country: { type: "text", label: "Country" },
        gettingIn: {
          type: "longText",
          label: "Getting in",
          description:
            "How the crew finds the place and gets in (up the back stairs, the third lot on the " +
            "left). No access codes: they are not kept here.",
        },
        hazards: {
          type: "longText",
          label: "Hazards",
          description:
            "What the crew must know to work safely (asbestos, a steep roof, a dog). No access " +
            "codes: they are not kept here.",
        },
      },
      indexes: [["customer"], ["postcode"]],
    },
    visittype: {
      label: "Visit type",
      plural: "Visit types",
      icon: "clipboard-list",
      titleField: "name",
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: { label: "New visit type", fields: ["name", "defaultMinutes"] },
      description:
        "A kind of visit (a site visit, electrical work, a clean): how long it usually takes, " +
        "the checklist the crew ticks, and what a person must be qualified for to be on it.",
      navigation: "settings",
      place: { key: "jobs" },
      fields: {
        name: { type: "text", label: "Name", required: true },
        defaultMinutes: {
          type: "number",
          label: "Usual length (minutes)",
          min: 15,
          max: 1440,
          step: 1,
          default: 60,
        },
        checklist: {
          type: "checklist",
          label: "Checklist",
          description: "Ticked off by each person on a visit of this type (a safety check).",
          personApproves: true,
        },
        // The price list (stage 104 step 1): how work of this type is priced. No price is kept
        // here, because a crew account reads visit types; a fixed price is its own record
        // (`price`), which a crew account does not read.
        pricing: {
          type: "select",
          label: "Priced by",
          default: "callout",
          description:
            "How a job of this type is priced unless the office changes it on the job: the " +
            "call-out fee then the hourly rate, the type's fixed price, or a quote first.",
          options: [
            { value: "callout", label: "Call-out, then by the hour" },
            { value: "fixed", label: "Fixed price" },
            { value: "quote", label: "Quote first" },
          ],
        },
        // Stage 104 step 18: what makes a customer's next one due (`servicesDue`).
        dueAgainMonths: {
          type: "number",
          label: "Due again after (months)",
          min: 1,
          max: 120,
          step: 1,
          description:
            "For work a customer needs again (a yearly service): how long after the job is paid " +
            "the next one is due. Empty: never.",
        },
        doneBy: {
          type: "text",
          label: "Done by",
          description:
            "Who does it, where it takes a licence or a ticket (Gasfitter). Words only: who is " +
            "qualified for a visit type is kept with the roster.",
        },
      },
      seed: {
        siteVisit: { name: "Site visit", defaultMinutes: 60 },
        electrical: { name: "Electrical", defaultMinutes: 240 },
        plumbing: { name: "Plumbing", defaultMinutes: 240 },
        clean: { name: "Clean", defaultMinutes: 180 },
      },
    },
    // A booked time at a job's site with its crew (the scheduled archetype, ADR 1140): its title,
    // times, zone, visit type and calendar; each crew place a shift at its time (`crew`). It keeps
    // its own states, each mapped onto the archetype's (booked, on the way and on site scheduled).
    visit: adopt(scheduled, {
      label: "Visit",
      plural: "Visits",
      icon: "calendar-clock",
      titleDefault: { from: ["job"], suffix: " visit" },
      description:
        "One booked time at a job's site, with its crew. Moving it moves everyone on it; it is " +
        "marked on the way, on site and done by the crew, or cancelled by the office.",
      place: { key: "jobs", order: 32 },
      fields: {
        // What decides a crew account's reach (ADR 0755): the job a visit is for and its times
        // are a person's to change, and the job is set only when the visit is booked.
        job: {
          type: "relation",
          label: "Job",
          to: "jobs.job",
          readOnly: true,
          personApproves: true,
        },
        arrivalWindow: {
          type: "text",
          label: "Arrival window",
          description: "What the customer is told (between 8 and 10).",
        },
        crewNotes: { type: "longText", label: "Notes for the crew" },
        // The visit's last move, written with the move (moveVisit, moveMyVisit).
        movedAt: { type: "datetime", label: "Last moved", readOnly: true },
        movedBy: { type: "user", label: "Moved by", readOnly: true },
        movedByName: { type: "text", label: "Moved by (name)", readOnly: true },
        movedVia: {
          type: "select",
          label: "Moved from",
          readOnly: true,
          options: [
            { value: "office", label: "The office" },
            { value: "phone", label: "The phone app" },
          ],
        },
        movedReason: { type: "text", label: "Reason for the move", readOnly: true },
        movedFromStarts: { type: "datetime", label: "Was to start", readOnly: true },
        movedFromEnds: { type: "datetime", label: "Was to end", readOnly: true },
        state: {
          type: "select",
          label: "State",
          default: "booked",
          track: "timeline",
          options: [
            { value: "booked", label: "Booked", color: "blue" },
            { value: "on_the_way", label: "On the way", color: "orange" },
            { value: "on_site", label: "On site", color: "orange" },
            { value: "done", label: "Done", color: "green" },
            { value: "missed", label: "Missed", color: "red" },
            { value: "cancelled", label: "Cancelled", color: "gray" },
          ],
        },
        wholeDay: {
          type: "boolean",
          label: "A whole day",
          readOnly: true,
          description:
            "Booked for the working day, not a window: the schedule draws it across the day.",
        },
        span: {
          type: "text",
          label: "Booked together",
          readOnly: true,
          description:
            "Shared by the visits of one booking over several days (set by bookDays): the " +
            "schedule draws them as one bar. Each day can still be moved or cancelled alone.",
        },
        requestKey: {
          type: "text",
          label: "Request key",
          readOnly: true,
          description: "Set by bookVisit: the same booking sent again finds this visit.",
        },
      },
      indexes: [["job", "starts"], ["state", "starts"], ["starts"]],
      // One open visit per booking request: one refused whole (a clash) leaves it to be sent again.
      unique: [{ fields: ["requestKey"], states: VISIT_OPEN }],
      // Every move is a tool's, a person's own act or one a person approves (ADR 0513): a record
      // write cannot mark a visit done, and a live visit is out of the Trash but for those tools'
      // holders, in person (ADR 0863).
      states: {
        field: "state",
        initial: "booked",
        // Made by bookVisit for a job, never by a record write (its job is the tool's to set).
        create: { requires: ["job"] },
        moves: [
          { from: "booked", to: "on_the_way", by: ["host"], tools: ["markOnTheWay"] },
          { from: ["booked", "on_the_way"], to: "on_site", by: ["host"], tools: ["markOnSite"] },
          { from: VISIT_OPEN, to: "done", by: ["host"], tools: ["markDone"], final: true },
          {
            from: ["booked", "on_the_way"],
            to: "missed",
            by: ["host"],
            tools: ["markMissed"],
            final: true,
          },
          // bookVisit, bookDays and importVisit cancel a visit they just made when its crew cannot all be on it.
          {
            from: VISIT_OPEN,
            to: "cancelled",
            by: ["host"],
            tools: ["cancelVisit", "bookVisit", "bookDays", "importVisit"],
            final: true,
          },
        ],
      },
      order: [
        "title",
        "job",
        "visitType",
        "starts",
        "ends",
        "zone",
        "arrivalWindow",
        "crewNotes",
        "movedAt",
        "movedBy",
        "movedByName",
        "movedVia",
        "movedReason",
        "movedFromStarts",
        "movedFromEnds",
        "state",
        "wholeDay",
        "span",
        "requestKey",
      ],
    }),
    // Each crew member's place on a visit, the archetype's crew (`staff.crew`).
    ...crew.objects,
    photo: {
      label: "Job photo",
      plural: "Job photos",
      icon: "camera",
      titleField: "name",
      description:
        "A photo taken on a visit, kept on its job: the picture, who took it and when. Added " +
        "by the pack's tool from the phone; read by the office with the job.",
      navigation: "none",
      fields: {
        name: { type: "text", label: "Name", readOnly: true },
        job: { type: "relation", label: "Job", to: "jobs.job", readOnly: true },
        visit: { type: "relation", label: "Visit", to: "jobs.visit", readOnly: true },
        // A record file (ADR 0834): the host attaches the taker's own upload when addPhoto
        // writes its id, serves it to whoever may read the photo, and deletes it with it.
        picture: { type: "file", label: "Picture", readOnly: true },
        takenBy: { type: "user", label: "Taken by", readOnly: true },
        takenByName: { type: "text", label: "Taken by (name)", readOnly: true },
        takenAt: { type: "datetime", label: "Taken", readOnly: true },
        // What `takenAt` is for a picture that did not say when it was taken: when it was sent.
        // Empty on a photo from before this was kept, which reads as taken.
        timeIs: {
          type: "select",
          label: "Time is",
          readOnly: true,
          options: [
            { value: "taken", label: "When it was taken" },
            { value: "sent", label: "When it was sent" },
          ],
        },
        // Taken off the visit by the one who took it (removePhoto): its picture is deleted.
        state: {
          type: "select",
          label: "State",
          readOnly: true,
          default: "kept",
          options: [
            { value: "kept", label: "Kept" },
            { value: "removed", label: "Removed", color: "gray" },
          ],
        },
        requestKey: { type: "text", label: "Request key", readOnly: true, internal: true },
      },
      indexes: [["job", "takenAt"], ["visit"]],
      // A press sent twice (poor signal) makes one.
      unique: [{ fields: ["requestKey"] }],
      order: ["name", "job", "visit", "picture", "takenByName", "takenAt", "timeIs", "state"],
    },
    line: {
      label: "Job line",
      plural: "Job lines",
      icon: "receipt",
      titleField: "description",
      description:
        "Something quoted, added, used or owed on a job: an estimate line, a variation's line, a " +
        "material used or labour. Written by the pack's tools while a draft; approved, voided " +
        "and billed only by its tools and the host.",
      navigation: "none",
      fields: {
        description: { type: "text", label: "Description", readOnly: true },
        job: { type: "relation", label: "Job", to: "jobs.job", readOnly: true },
        kind: {
          type: "select",
          label: "Kind",
          readOnly: true,
          options: [
            { value: "estimate", label: "Estimate" },
            { value: "variation", label: "Variation" },
            { value: "material", label: "Material" },
            { value: "labour", label: "Labour" },
          ],
        },
        variation: {
          type: "relation",
          label: "Variation",
          to: "jobs.variation",
          readOnly: true,
          description: "The variation a variation line belongs to.",
        },
        quantity: {
          type: "number",
          label: "Quantity",
          readOnly: true,
          min: 0,
          max: 1_000_000,
        },
        unit: {
          type: "text",
          label: "Unit",
          readOnly: true,
          description: "What the quantity counts (m, each, hours).",
        },
        unitPrice: {
          type: "currency",
          label: "Unit price",
          readOnly: true,
          min: 0,
          max: 10_000_000,
          description: "In the base currency, before tax. Set by someone who sees prices.",
        },
        cost: {
          type: "currency",
          label: "Cost",
          readOnly: true,
          min: 0,
          max: 10_000_000,
          description: "What it cost the business, in total.",
        },
        itemCode: {
          type: "text",
          label: "Item",
          readOnly: true,
          description: "A catalogue or price-list item's code it names, if any.",
        },
        taxCode: { type: "text", label: "Tax code", readOnly: true },
        replaces: {
          type: "relation",
          label: "Replaces",
          to: "jobs.line",
          readOnly: true,
          description: "The draft this line corrected (a line's words and numbers never change).",
        },
        voidReason: {
          type: "select",
          label: "Why void",
          readOnly: true,
          options: [
            { value: "voided", label: "Voided" },
            { value: "replaced", label: "Replaced by a corrected line" },
          ],
        },
        recordedBy: { type: "user", label: "Recorded by", readOnly: true },
        recordedByName: { type: "text", label: "Recorded by (name)", readOnly: true },
        // A labour line drafted from approved time (draftLabour, ADR 1384): whose time, how
        // much and at which rate. The entries themselves are the line's jobs.labourtime records.
        worker: {
          type: "user",
          label: "Whose time",
          readOnly: true,
          description: "On a labour line made from recorded time: the person who worked it.",
        },
        minutes: {
          type: "number",
          label: "Minutes",
          readOnly: true,
          min: 0,
          max: 6_000_000,
          description:
            "On a labour line made from recorded time: the approved minutes it stands for.",
        },
        coveredMinutes: {
          type: "number",
          label: "Minutes the call-out covers",
          readOnly: true,
          min: 0,
          max: 6_000_000,
          description:
            "On a labour line made from recorded time, on a job priced by call-out: the minutes " +
            "of it the call-out fee includes for this person, left out of the hours charged.",
        },
        rate: {
          type: "relation",
          label: "Rate",
          to: "jobs.rate",
          readOnly: true,
          description: "On a labour line made from recorded time: the rate it was priced at.",
        },
        invoice: {
          type: "text",
          label: "Invoice",
          readOnly: true,
          format: "record",
          refersTo: ["invoice"],
          description:
            "The invoice holding the line, a draft or issued one. Set by the host when the line " +
            "is put on an invoice, cleared when it is taken off or the invoice is voided.",
        },
        requestKey: {
          type: "text",
          label: "Request key",
          readOnly: true,
          description: "Set by the tool that added it: the same request again finds this line.",
        },
        state: {
          type: "select",
          label: "State",
          default: "draft",
          options: [
            { value: "draft", label: "Draft", color: "gray" },
            { value: "approved", label: "Approved", color: "green" },
            { value: "billed", label: "Billed", color: "blue" },
            { value: "void", label: "Void", color: "red" },
          ],
        },
      },
      indexes: [["job", "kind", "state"], ["variation"], ["state", "kind"]],
      unique: [{ fields: ["requestKey"] }],
      // What an invoice takes (ADR 0757): an approved line, once. A fixed-price job bills its
      // estimate and variation lines, a time and materials job its labour and material lines.
      // The host claims the line when it is put on a draft invoice, bills it when the invoice is
      // issued (setting the job's invoicedAt), and gives it back when the invoice is voided.
      billable: {
        of: "job",
        billTo: { person: "customer", organisation: "organisation" },
        invoicedAt: "invoicedAt",
        description: "description",
        quantity: "quantity",
        unit: "unit",
        unitPrice: "unitPrice",
        taxCode: "taxCode",
        claimable: "approved",
        billed: "billed",
        invoice: "invoice",
        takes: {
          by: "billing",
          field: "kind",
          when: {
            fixed: ["estimate", "variation"],
            time_and_materials: ["labour", "material"],
          },
        },
        permission: PRICES,
      },
      states: {
        field: "state",
        initial: "draft",
        // Made by the pack's tools only: what it is, for which job and how many.
        create: { requires: ["description", "job", "kind", "quantity"] },
        moves: [
          {
            from: "draft",
            to: "approved",
            by: ["host"],
            tools: ["approveLine", "recordAcceptance"],
          },
          // Billed is the host's, by an invoice (step 8); a voided invoice gives it back.
          { from: "approved", to: "billed", by: ["host"] },
          { from: "billed", to: "approved", by: ["host"] },
          // The crew takes back only its own draft (removeMaterial). An approved line is left
          // by the office's tools alone, so only someone who may call those puts one in the
          // Trash (ADR 0863).
          {
            from: "draft",
            to: "void",
            by: ["host"],
            tools: ["voidLine", "editLine", "removeMaterial"],
            final: true,
          },
          {
            from: "approved",
            to: "void",
            by: ["host"],
            tools: ["voidLine", "editLine"],
            final: true,
          },
        ],
        // A variation's lines are approved, or voided, with it (in its batch).
        follows: {
          relation: "variation",
          when: { approved: "approved", declined: "void", withdrawn: "void" },
          from: ["draft"],
        },
      },
    },
    variation: {
      label: "Variation",
      plural: "Variations",
      icon: "file-diff",
      titleField: "title",
      description:
        "A change to agreed work: why, who asked, and its lines. Approved before the work is " +
        "done, by the customer or by the office on the customer's word (recorded as which).",
      navigation: "none",
      // The customer approves extra cost before the work (stage 39 step 4, ADR 0753): asked for
      // each variation, only of the job's customer, on the business's phone or by their link, or
      // recorded by the office on their word. What they approved is then held.
      agreements: {
        point: "variation",
        label: "Approving a change to the work",
        suggests: ["terms"],
        record: {
          customer: "job.customer",
          shows: {
            fields: ["title", "why", "askedBy"],
            from: [{ relation: "job", fields: ["title"] }],
            lists: [
              {
                name: "lines",
                object: "jobs.line",
                via: "variation",
                states: ["draft", "approved"],
                fields: ["description", "quantity", "unit", "unitPrice"],
                total: { quantity: "quantity", price: "unitPrice" },
              },
            ],
          },
          holds: { fields: ["title", "why", "askedBy"], lists: ["lines"] },
          while: ["proposed"],
          accept: {
            state: "approved",
            at: "decidedAt",
            by: "decidedBy",
            name: "decidedByName",
            note: "decisionNote",
          },
          decline: {
            state: "declined",
            at: "decidedAt",
            by: "decidedBy",
            name: "decidedByName",
            note: "decisionNote",
          },
          onSite: "customer",
          office: true,
        },
      },
      fields: {
        title: { type: "text", label: "Title", required: true },
        job: { type: "relation", label: "Job", to: "jobs.job", readOnly: true },
        why: { type: "longText", label: "Why", required: true },
        askedBy: {
          type: "select",
          label: "Asked by",
          options: [
            { value: "customer", label: "The customer" },
            { value: "crew", label: "The crew (found on site)" },
            { value: "office", label: "The office" },
          ],
        },
        proposedBy: { type: "user", label: "Proposed by", readOnly: true },
        proposedByName: { type: "text", label: "Proposed by (name)", readOnly: true },
        decidedBy: {
          type: "select",
          label: "Decided by",
          readOnly: true,
          options: [
            { value: "customer", label: "The customer" },
            { value: "office", label: "The office, on the customer's word" },
          ],
        },
        decidedAt: { type: "datetime", label: "Decided at", readOnly: true },
        decidedByName: { type: "text", label: "Recorded by", readOnly: true },
        decisionNote: {
          type: "text",
          label: "Decision note",
          readOnly: true,
          description: "What the office recorded: how the customer agreed or declined.",
        },
        requestKey: { type: "text", label: "Request key", readOnly: true },
        state: {
          type: "select",
          label: "State",
          default: "proposed",
          track: "timeline",
          options: [
            { value: "proposed", label: "Proposed", color: "orange" },
            { value: "approved", label: "Approved", color: "green" },
            { value: "declined", label: "Declined", color: "red" },
            { value: "withdrawn", label: "Withdrawn", color: "gray" },
          ],
        },
      },
      indexes: [["job", "state"]],
      unique: [{ fields: ["requestKey"] }],
      states: {
        field: "state",
        initial: "proposed",
        create: { requires: ["job"] },
        moves: [
          {
            from: "proposed",
            to: "approved",
            by: ["host"],
            tools: ["approveVariation"],
            requires: ["decidedBy", "decidedAt"],
            final: true,
          },
          {
            from: "proposed",
            to: "declined",
            by: ["host"],
            tools: ["declineVariation"],
            requires: ["decidedBy", "decidedAt"],
            final: true,
          },
          {
            from: "proposed",
            to: "withdrawn",
            by: ["host"],
            tools: ["withdrawVariation"],
            final: true,
          },
        ],
      },
    },
    // A type of work's fixed price (stage 104 step 1): one price a visit type, in the price list.
    // Its own object and not a field of the visit type, which a crew account reads: the host
    // hides by object, and no price reaches the crew.
    price: {
      label: "Fixed price",
      plural: "Fixed prices",
      icon: "tag",
      titleField: "name",
      byHand: { label: "New fixed price", fields: ["name", "visitType", "amount"] },
      description:
        "The price of a type of work that is charged at a fixed price (a gas appliance " +
        "service, a ceiling fan install): one price for each visit type.",
      navigation: "settings",
      place: { key: "jobs" },
      fields: {
        name: {
          type: "text",
          label: "Name",
          required: true,
          description: "What is priced: usually the type of work's own name.",
        },
        visitType: {
          type: "relation",
          label: "Type of work",
          to: "jobs.visittype",
          required: true,
        },
        amount: {
          type: "currency",
          label: "Price",
          required: true,
          min: 0,
          max: 10_000_000,
          description: "In the base currency, before tax.",
        },
      },
      unique: [{ fields: ["visitType"] }],
    },
    order: {
      label: "Work order",
      plural: "Work orders",
      icon: "clipboard-list",
      titleField: "title",
      titleDefault: { from: ["job"], suffix: "work order" },
      description:
        "What another business sent when it ordered a job (an agency, a strata manager, a " +
        "builder): its own number for the work and the most it lets be spent without asking. " +
        "One for a job. The business itself is the job's organisation, and its people are the " +
        "job's parties. The crew does not read it.",
      // On its job's page, not a list in the menu.
      fields: {
        title: { type: "text", label: "Title" },
        job: { type: "relation", label: "Job", to: "jobs.job", required: true },
        number: {
          type: "text",
          label: "Their number",
          description: "The ordering business's own reference, quoted on the invoice.",
        },
        spendingLimit: {
          type: "currency",
          label: "Spending limit",
          min: 0,
          max: 10_000_000,
          description:
            "The most the work may cost before the ordering business is asked, in the base " +
            "currency, before tax. Empty: it gave none.",
        },
        received: {
          type: "select",
          label: "How it came",
          options: [
            { value: "typed", label: "Typed in" },
            { value: "phone", label: "By phone" },
            { value: "email", label: "By email" },
          ],
          default: "typed",
        },
      },
      unique: [{ fields: ["job"] }],
    },
    // A customer's next one of work that comes round again (stage 104 step 18): made by the daily
    // check when its type's months have passed (`servicesDue`), so a board and its reminder can
    // act on it. One for a job, and the crew does not read it.
    service: {
      label: "Service due",
      plural: "Services due",
      icon: "calendar-sync",
      titleField: "title",
      description:
        "Work a customer had done that is due again (a yearly hot water service), counted from " +
        "the job it was last done on. Booked once they have a visit for it, or have had it done " +
        "since. Not needed when the office says so.",
      navigation: "none",
      fields: {
        title: { type: "text", label: "Title", readOnly: true },
        customer: { type: "relation", label: "Customer", to: "person", readOnly: true },
        workType: {
          type: "relation",
          label: "Type of work",
          to: "jobs.visittype",
          readOnly: true,
        },
        job: { type: "relation", label: "Last job", to: "jobs.job", readOnly: true },
        // Set with Booked: the job their next one is.
        nextJob: { type: "relation", label: "Next job", to: "jobs.job", readOnly: true },
        dueOn: { type: "date", label: "Due", readOnly: true },
        state: {
          type: "select",
          label: "State",
          default: "due",
          options: [
            { value: "due", label: "Due", color: "orange" },
            { value: "booked", label: "Booked", color: "green" },
            { value: "notNeeded", label: "Not needed", color: "gray" },
          ],
        },
      },
      indexes: [["customer", "state"], ["state"]],
      brief: { about: ["nextJob", "job"] },
      unique: [{ fields: ["job"] }],
      states: {
        field: "state",
        initial: "due",
        create: { requires: ["customer", "workType", "job"] },
        moves: [
          { from: "due", to: "booked", by: ["staff"], final: true },
          { from: "due", to: "notNeeded", by: ["staff"], final: true },
        ],
      },
    },
    crewteam: {
      label: "Crew",
      plural: "Crews",
      icon: "truck",
      titleField: "name",
      byHand: { label: "New crew", fields: ["name"] },
      description:
        "The people who usually go out together, named for their vehicle (Van 2) or, for " +
        "someone who works alone, for the person. The schedule has a row for each. A visit is " +
        "still booked to people: a crew only says who is offered together.",
      navigation: "settings",
      place: { key: "jobs" },
      fields: {
        name: {
          type: "text",
          label: "Name",
          required: true,
          description: "What the office calls it: the vehicle, or the person.",
        },
        vehicle: {
          type: "text",
          label: "Vehicle",
          description: "Its registration or what it is, when the name does not say.",
        },
        sort: {
          type: "number",
          label: "Order",
          min: 0,
          max: 10_000,
          description: "Where its row sits on the schedule: lowest first, then by name.",
        },
      },
      unique: [{ fields: ["name"] }],
    },
    crewmember: {
      label: "Crew member",
      plural: "Crew members",
      icon: "user",
      titleField: "title",
      titleDefault: { from: ["crew"], suffix: "member" },
      byHand: { label: "Add to a crew", fields: ["crew", "staff", "lead"] },
      description:
        "One person usually on a crew. A person is usually on one crew; the one who leads it " +
        "is who the customer deals with on the day.",
      navigation: "settings",
      place: { key: "jobs" },
      fields: {
        title: { type: "text", label: "Title" },
        crew: { type: "relation", label: "Crew", to: "jobs.crewteam", required: true },
        staff: { type: "user", label: "Who", required: true },
        lead: {
          type: "boolean",
          label: "Leads the crew",
          description: "Leads each visit the crew is booked on.",
        },
        rate: {
          type: "relation",
          label: "Usual rate",
          to: "jobs.rate",
          description:
            "The rate this person's time on a job is charged at (Standard, Apprentice). Left " +
            "empty, the job's default rate is used.",
        },
      },
      unique: [{ fields: ["staff"] }],
      indexes: [["crew"]],
    },
    // The approved time a labour line stands for, one record an entry (stage 104 step 10, ADR
    // 1384): an entry is on one live labour line at a time, refused by the database, so nobody's
    // hours are charged twice. Made by draftLabour, released when its line is voided.
    labourtime: {
      label: "Time on a labour line",
      plural: "Time on labour lines",
      icon: "clock",
      titleField: "entry",
      description:
        "One approved time entry a labour line stands for. An entry is on one labour line at a " +
        "time; voiding the line frees it to be put on another.",
      navigation: "none",
      fields: {
        entry: {
          type: "text",
          label: "Time entry",
          readOnly: true,
          description: "The time entry's id (the host keeps the entry itself).",
        },
        line: { type: "relation", label: "Labour line", to: "jobs.line", readOnly: true },
        worker: { type: "user", label: "Whose time", readOnly: true },
        minutes: { type: "number", label: "Minutes", readOnly: true, min: 0, max: 100_000 },
        state: {
          type: "select",
          label: "State",
          default: "counted",
          options: [
            { value: "counted", label: "On the line", color: "green" },
            { value: "released", label: "Released", color: "gray" },
          ],
        },
      },
      indexes: [["line", "state"]],
      unique: [{ fields: ["entry"], states: ["counted"] }],
      states: {
        field: "state",
        initial: "counted",
        create: { requires: ["entry", "line", "minutes"] },
        moves: [
          {
            from: "counted",
            to: "released",
            by: ["host"],
            tools: ["voidLine", "draftLabour"],
            final: true,
          },
        ],
      },
    },
    rate: {
      label: "Rate",
      plural: "Rates",
      icon: "badge-dollar-sign",
      titleField: "name",
      // Made by hand in the admin (ADR 1050): the New button's words and what it asks.
      byHand: { label: "New rate", fields: ["name", "perHour"] },
      description: "A charge-out rate for labour (standard, after hours, an apprentice's).",
      navigation: "settings",
      place: { key: "jobs" },
      fields: {
        name: { type: "text", label: "Name", required: true },
        perHour: {
          type: "currency",
          label: "Per hour",
          min: 0,
          max: 100_000,
          description: "In the base currency, before tax.",
        },
        active: { type: "boolean", label: "In use", default: true },
      },
      seed: {
        standard: { name: "Standard", active: true },
        afterHours: { name: "After hours", active: true },
        apprentice: { name: "Apprentice", active: true },
      },
    },
  },
  views: {
    jobsBoard: setup.views.jobsBoard,
    openJobs: setup.views.openJobs,
    myJobs: setup.views.myJobs,
    schedule: {
      label: "Schedule",
      type: "calendar",
      object: VISIT,
      dateField: "starts",
      mode: "week",
      filter: { field: "state", op: "in", value: VISIT_OPEN },
    },
    upcomingVisits: {
      label: "Upcoming visits",
      object: VISIT,
      filter: {
        and: [
          { field: "state", op: "in", value: VISIT_OPEN },
          { field: "starts", op: "gte", value: { $relative: "today" } },
        ],
      },
      sort: { field: "starts", direction: "asc" },
      columns: ["title", "job", "visitType", "starts", "ends", "arrivalWindow", "state"],
    },
    variationsWaiting: {
      label: "Variations waiting",
      object: VARIATION,
      filter: { field: "state", op: "eq", value: "proposed" },
      sort: { field: "createdAt", direction: "asc" },
      columns: ["title", "job", "askedBy", "proposedByName", "createdAt"],
    },
  },
  recordTabs: {
    jobVisits: {
      label: "Visits",
      on: JOB,
      tab: "visits",
      view: {
        type: "table",
        object: VISIT,
        relation: "job",
        columns: ["title", "visitType", "starts", "ends", "arrivalWindow", "state"],
        sort: { field: "starts", direction: "asc" },
      },
      order: 10,
    },
    jobOrder: {
      label: "Work order",
      on: JOB,
      tab: "quote",
      view: {
        type: "table",
        object: ORDER,
        relation: "job",
        columns: ["number", "spendingLimit", "received"],
        sort: { field: "createdAt", direction: "asc" },
      },
      order: 15,
    },
    jobLines: {
      label: "Lines",
      on: JOB,
      tab: "quote",
      view: {
        type: "table",
        object: LINE,
        relation: "job",
        columns: ["description", "kind", "quantity", "unit", "state", "recordedByName"],
        sort: { field: "createdAt", direction: "asc" },
      },
      order: 20,
    },
    jobVariations: {
      label: "Variations",
      on: JOB,
      tab: "quote",
      view: {
        type: "table",
        object: VARIATION,
        relation: "job",
        columns: ["title", "askedBy", "state", "decidedBy", "decidedAt"],
        sort: { field: "createdAt", direction: "desc" },
      },
      order: 30,
    },
    visitCrew: {
      label: "Crew",
      on: VISIT,
      tab: "crew",
      view: {
        type: "table",
        object: PLACE,
        relation: "visit",
        columns: ["staff", "lead", "state"],
        sort: { field: "createdAt", direction: "asc" },
      },
      order: 10,
    },
    crewMembers: {
      label: "Members",
      on: CREW_TEAM,
      tab: "members",
      view: {
        type: "table",
        object: CREW_MEMBER,
        relation: "crew",
        columns: ["staff", "lead"],
        sort: { field: "createdAt", direction: "asc" },
      },
      order: 10,
    },
    visitTypePrice: {
      label: "Fixed price",
      on: VISIT_TYPE,
      tab: "price",
      view: {
        type: "table",
        object: PRICE,
        relation: "visitType",
        columns: ["name", "amount"],
        sort: { field: "createdAt", direction: "asc" },
      },
      order: 10,
    },
    siteJobs: {
      label: "Jobs",
      on: SITE,
      tab: "jobs",
      view: {
        type: "table",
        object: JOB,
        relation: "site",
        columns: ["title", "stage", "customer", "status"],
        sort: { field: "updatedAt", direction: "desc" },
      },
      order: 10,
    },
    personJobs: {
      label: "Jobs",
      on: "person",
      tab: "jobs",
      view: {
        type: "table",
        object: JOB,
        relation: "customer",
        columns: ["title", "stage", "site", "status"],
        sort: { field: "updatedAt", direction: "desc" },
      },
      order: 40,
    },
    organisationJobs: {
      label: "Jobs",
      on: "organisation",
      tab: "jobs",
      view: {
        type: "table",
        object: JOB,
        relation: "organisation",
        columns: ["title", "stage", "customer", "status"],
        sort: { field: "updatedAt", direction: "desc" },
      },
      order: 40,
    },
  },
  settingsPlace: "jobs",
  // The pipeline a new job goes in (the staged archetype's), then how a trade business works
  // (stage 104 step 1, settings.ts).
  settings: { ...setup.settings, ...SETTINGS },
  tools: {
    enquire,
    importJob,
    importVisit,
    jobPhotos,
    jobSummary,
    recordAcceptance,
    bookVisit,
    bookDays,
    crewDays,
    moveMyVisit,
    moveTimes,
    moveVisit,
    cancelVisit,
    assignCrew,
    assignCrewTeam,
    removeCrew,
    myVisits,
    myJob,
    markOnTheWay,
    markOnSite,
    markDone,
    markMissed,
    addMaterial,
    removeMaterial,
    addPhoto,
    removePhoto,
    addLine,
    editLine,
    approveLine,
    voidLine,
    setPricing,
    priceJob,
    jobPrice,
    addPriceListLine,
    quoteFor,
    jobQuote,
    clockIn,
    clockOut,
    jobTime,
    draftLabour,
    proposeVariation,
    approveVariation,
    declineVariation,
    withdrawVariation,
    writeWorkDone,
    startApproval,
    startSignOff,
    visitsToArrange,
    unbilled,
    exportUnbilled,
  },
  automations: jobAutomations,
  // What moves a customer's card by itself on a board (stage 104 step 18): each says what is due
  // in its own words, which a text sent for it may hold too (`messageBlanks`).
  journeySignals: {
    serviceDue: {
      label: "Service due",
      description: "Work a customer had done is due again, by its visit type's months.",
      object: "service",
      person: "customer",
      says: "title",
      startsOver: true,
    },
    serviceBooked: {
      label: "Service booked",
      description: "A customer whose work was due again has a visit booked for it.",
      object: "service",
      person: "customer",
      enters: ["booked"],
      created: false,
      sameRecord: true,
    },
  },
  messageBlanks: {
    service: {
      label: "The service due",
      person: "customer",
      over: ["notNeeded"],
      blanks: { type: { label: "Type of service", field: "workType.name" } },
    },
  },
  // The Jobs office's screens (stage 96 step 2), generated from the trades designs: the work orders
  // list, the open jobs by stage. Gated by the office's read of a job (jobSummary, staff who manage
  // jobs); the host refuses anything else the screen asks.
  screens: {
    // The office's schedule (stage 104 step 7): the week by crew, with booking and moving. The
    // week is the roster's, so the screen is given Rostering's hooks too and is listed only where
    // Rostering is installed (`uses`, ADR 1385). Gated by booking and moving a visit.
    schedule: {
      label: "Schedule",
      block: "jobs-schedule",
      export: "Schedule",
      width: "wide",
      skeleton: "calendar",
      place: { key: "jobs", order: 3 },
      opens: ["bookVisit", "moveVisit"],
      uses: ["rostering"],
    },
    // The job's customer on its page (stage 104 step 18): who they are, and their answer to
    // marketing or the button that records it, in the Pipelines pack's own part. Listed only where Pipelines is installed
    // (`uses`, ADR 1385).
    customer: {
      label: "Customer",
      block: "jobs-job",
      export: "JobCustomer",
      width: "standard",
      skeleton: "list",
      record: { object: "jobs.job", as: "jobId", tab: "overview", order: -40 },
      opens: ["jobSummary"],
      uses: ["pipelines"],
    },
    // A job's quote on its own page (stage 104 step 18): its lines and total. Gated by reading
    // what the job is priced at (jobs:prices).
    quote: {
      label: "Quote",
      block: "jobs-job",
      export: "JobQuoteSection",
      width: "standard",
      skeleton: "table",
      record: { object: "jobs.job", as: "jobId", tab: "overview", order: -30 },
      opens: ["jobQuote"],
    },
    // Where the job's quote stands on the business's pipelines, with a link to its card. Listed
    // only where Pipelines is installed (`uses`, ADR 1385).
    pipelines: {
      label: "Pipelines",
      block: "jobs-job",
      export: "JobPipelines",
      width: "standard",
      skeleton: "list",
      record: { object: "jobs.job", as: "jobId", tab: "overview", order: -20 },
      opens: ["jobQuote"],
      uses: ["pipelines"],
    },
    // The job's visits in short: when each is and who goes. Its Visits tab lists them in full.
    visits: {
      label: "Visits",
      block: "jobs-job",
      export: "JobVisits",
      width: "standard",
      skeleton: "list",
      record: { object: "jobs.job", as: "jobId", tab: "overview", order: -10 },
      opens: ["jobSummary"],
    },
    // The photos the crew took, on a tab of their own: under each visit's day and who took them,
    // a photo opened with Download and the next and previous one.
    photos: {
      label: "Photos",
      block: "jobs-job",
      export: "JobPhotos",
      width: "standard",
      skeleton: "cards",
      record: { object: "jobs.job", as: "jobId", tab: "photos" },
      opens: ["jobPhotos"],
    },
    // The invoices core keeps about the job: its quote's deposit and the rest of what is owed.
    invoices: {
      label: "Invoices",
      block: "jobs-job",
      export: "JobInvoices",
      width: "standard",
      skeleton: "list",
      record: { object: "jobs.job", as: "jobId", tab: "invoice" },
      opens: ["jobQuote"],
    },
    // What to do next with the job, beside its name (ADR 1880): send its quote, or book its first
    // visit. Gated as the quote is; writing and sending it are core's, for whoever holds them.
    header: {
      label: "Next step",
      block: "jobs-job",
      export: "JobHeader",
      width: "standard",
      skeleton: "list",
      record: { object: "jobs.job", as: "jobId", at: "header" },
      opens: ["jobQuote"],
    },
    workOrders: {
      label: "Work orders",
      block: "jobs-work-orders",
      export: "WorkOrders",
      width: "wide",
      skeleton: "table",
      place: { key: "jobs", order: 5 },
      opens: ["jobSummary"],
    },
    // The office's texts with customers and tenants, and the page its saved messages are edited
    // on (stage 98 step 5, ADR 1320): the shared conversation block. The host decides who reads
    // and sends (`texts:read`, `texts:send`: admins and members).
    texts: {
      label: "Texts",
      block: "jobs-texts",
      export: "JobsTexts",
      width: "wide",
      skeleton: "list",
      place: { key: "jobs", order: 6 },
      opens: ["jobSummary"],
    },
    savedMessages: {
      label: "Saved messages",
      block: "jobs-texts",
      export: "JobsSavedMessages",
      width: "standard",
      skeleton: "list",
      place: { key: "jobs", order: 90 },
      opens: ["jobSummary"],
    },
  },
});
