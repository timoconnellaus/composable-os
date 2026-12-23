// Jobs' settings for a trade business (stage 104 step 1): how each business says which trade it
// is and how it works. Declared here and checked by the host (`extensionSettings.update`); read by
// the pack's screens and, from the steps that use them, its tools. Every default is what a new
// business starts with (the plan's table "The settings that let each business choose"). Money is
// in the base currency, before tax, as a currency field is.
import type { SettingSpec } from "@composable-os/sdk";
import { TRADES } from "./trades.ts";

/** The states and territories a deposit's legal limit is looked up by. */
export const STATES = [
  { value: "NSW", label: "New South Wales" },
  { value: "VIC", label: "Victoria" },
  { value: "QLD", label: "Queensland" },
  { value: "WA", label: "Western Australia" },
  { value: "SA", label: "South Australia" },
  { value: "TAS", label: "Tasmania" },
  { value: "ACT", label: "Australian Capital Territory" },
  { value: "NT", label: "Northern Territory" },
] as const;

/** The kinds of business that order work, each a switch (a setting holds no list). */
export const ORDER_KINDS = [
  { setting: "ordersFromAgencies", kind: "agency", one: "Agency", many: "Agencies" },
  { setting: "ordersFromStrata", kind: "strata", one: "Strata manager", many: "Strata managers" },
  { setting: "ordersFromBuilders", kind: "builder", one: "Builder", many: "Builders" },
  { setting: "ordersFromInsurers", kind: "insurer", one: "Insurer", many: "Insurers" },
  {
    setting: "ordersFromFacilities",
    kind: "facilities",
    one: "Facilities manager",
    many: "Facilities managers",
  },
] as const;

/** A visit's window, as the customer is told it. */
export const VISIT_WINDOWS = [
  { value: "60", label: "1 hour" },
  { value: "120", label: "2 hours" },
  { value: "240", label: "4 hours" },
  { value: "halfDay", label: "The morning or the afternoon" },
  { value: "exact", label: "An exact time" },
  { value: "day", label: "A whole day" },
] as const;

/** How the office first asks for a time. */
export const FIRST_CONTACTS = [
  { value: "text", label: "Text" },
  { value: "call", label: "Call" },
  { value: "email", label: "Email" },
  { value: "none", label: "No contact: book straight away" },
] as const;

/** The deposit asked for when a quote is accepted. */
export const DEPOSITS = [
  { value: "none", label: "No deposit" },
  { value: "5", label: "5%" },
  { value: "10", label: "10%" },
  { value: "20", label: "20%" },
  { value: "30", label: "30%" },
  { value: "50", label: "50%" },
  { value: "amount", label: "An amount" },
] as const;

/**
 * The legal limit on a deposit for home building work, where the business's state has one this
 * knows: the most it can be as a share of the price, and the sentence that says it. The figures
 * are each state's own (NSW Fair Trading, the QBCC, WA Consumer Protection), read 22 December
 * 2026. A state not listed has no figure here, which is not a statement that it has no limit.
 */
export function depositLimit(state: unknown): { percent: number; words: string } | null {
  switch (state) {
    case "NSW":
      return {
        percent: 10,
        words: "In New South Wales a deposit for home building work can be no more than 10%.",
      };
    case "QLD":
      return {
        percent: 20,
        words:
          "In Queensland a deposit for home building work can be no more than 20% up to " +
          "$3,300, 10% up to $19,999 and 5% from $20,000.",
      };
    case "WA":
      return {
        percent: 6.5,
        words:
          "In Western Australia a deposit for home building work between $7,500 and $500,000 " +
          "can be no more than 6.5%.",
      };
    default:
      return null;
  }
}

/** When the out-of-hours prices apply. Before 7 am counts as out of hours in each. */
export const OUT_OF_HOURS = [
  { value: "17", label: "After 5 pm" },
  { value: "17w", label: "After 5 pm and weekends" },
  { value: "17wh", label: "After 5 pm, weekends and public holidays" },
  { value: "18", label: "After 6 pm" },
  { value: "18w", label: "After 6 pm and weekends" },
  { value: "18wh", label: "After 6 pm, weekends and public holidays" },
] as const;

const money = (label: string, description: string, fallback = 0): SettingSpec => ({
  type: "number",
  label,
  description,
  default: fallback,
  min: 0,
  max: 100_000,
  personApproves: true,
});

const orderKind = (many: string, on: boolean): SettingSpec => ({
  type: "boolean",
  label: `${many} order work from us`,
  description: `Counts only while other businesses order work. ${many} are then a kind of account.`,
  default: on,
});

export const SETTINGS = {
  // The business.
  trade: {
    type: "select",
    label: "Trade",
    description:
      "The business's trade. It gives the word for the people who do the work and the " +
      "types of work a new business starts with; nothing else depends on it.",
    options: TRADES.map((t) => ({ value: t.value, label: t.label })),
  },
  workerWord: {
    type: "text",
    label: "The word for a person who does the work",
    description:
      'Singular and lower case ("plumber"). Empty: the trade\'s own word, or "technician" ' +
      "where no trade is set.",
  },
  state: {
    type: "select",
    label: "State or territory",
    description:
      "Where the business works. Used to say the legal limit on a deposit for home building work.",
    options: [...STATES],
  },
  // Work ordered by other businesses.
  ordersWork: {
    type: "boolean",
    label: "Other businesses order work from us",
    description:
      "On: work orders, spending limits and the people on a job besides its customer (a tenant, " +
      "a site supervisor). Off: the business has customers' jobs only.",
    default: false,
    personApproves: true,
  },
  ordersFromAgencies: orderKind("Agencies", true),
  ordersFromStrata: orderKind("Strata managers", false),
  ordersFromBuilders: orderKind("Builders", false),
  ordersFromInsurers: orderKind("Insurers", false),
  ordersFromFacilities: orderKind("Facilities managers", false),
  usualLimit: money(
    "Spending limit where an account has none",
    "What a work order may cost without asking, where the business that ordered it has no " +
      "limit of its own.",
    300,
  ),
  noAnswerTries: {
    type: "number",
    label: "Tries before a person is marked as not answering",
    default: 2,
    min: 1,
    max: 10,
  },
  approvalLateDays: {
    type: "number",
    label: "Days before an approval is marked late",
    description: "Counted from when the business that ordered the work was asked.",
    default: 3,
    min: 1,
    max: 30,
  },
  // Visits.
  firstContact: {
    type: "select",
    label: "First ask for a time by",
    description:
      "How the office first asks the customer or the person at the place for a time. With no " +
      "contact, a new job goes straight to booking.",
    options: [...FIRST_CONTACTS],
    default: "text",
  },
  visitWindow: {
    type: "select",
    label: "A visit's window",
    description: "What the customer is told: a window of hours, half a day, a time or a day.",
    options: [...VISIT_WINDOWS],
    default: "120",
  },
  travelGapMinutes: {
    type: "number",
    label: "Minutes between visits at different sites",
    description:
      "Kept clear either side of a visit when the times it can move to are worked out. Two " +
      "visits at the same site need none.",
    default: 30,
    min: 0,
    max: 240,
  },
  textDayBefore: {
    type: "boolean",
    label: "Text the customer the day before a visit",
    default: true,
    personApproves: true,
  },
  textOnTheWay: {
    type: "boolean",
    label: "Text the customer when the crew is on the way",
    default: true,
    personApproves: true,
  },
  textsNamePerson: {
    type: "boolean",
    label: "Texts name the person coming",
    default: false,
    personApproves: true,
  },
  tellOnCrewChange: {
    type: "boolean",
    label: "Tell the customer when only the crew changes",
    description: "Off unless texts name the person coming.",
    default: false,
    personApproves: true,
  },
  // Quotes.
  quoteValidDays: {
    type: "number",
    label: "Days a quote is valid for",
    default: 30,
    min: 1,
    max: 365,
    personApproves: true,
  },
  deposit: {
    type: "select",
    label: "Deposit when a quote is accepted",
    description:
      "The usual deposit, as a share of the quote or an amount (depositAmount). It can be " +
      "changed on one quote. Home building law limits a deposit in most states.",
    options: [...DEPOSITS],
    default: "10",
    personApproves: true,
  },
  depositAmount: money("Deposit amount", "Asked for when the deposit is an amount."),
  stagedPayments: {
    type: "boolean",
    label: "A bigger job can be paid in stages",
    description: "The stages are set on the job's quote. Off: one invoice when the work is done.",
    default: false,
    personApproves: true,
  },
  variationsWait: {
    type: "boolean",
    label: "Work that is not on the quote waits until the customer accepts it",
    description: "Off: the work goes ahead and the job is marked for the office.",
    default: true,
    personApproves: true,
  },
  // Prices. The hourly rates are the Rates list.
  callOutFee: money("Call-out fee", "Charged on a job priced by call-out, then by the hour."),
  callOutIncludesMinutes: {
    type: "number",
    label: "Minutes the call-out includes for each tradie",
    default: 30,
    min: 0,
    max: 240,
    personApproves: true,
  },
  afterHours: {
    type: "boolean",
    label: "Out-of-hours prices",
    description: "On: a job done out of hours takes the out-of-hours call-out and hourly rate.",
    default: false,
    personApproves: true,
  },
  afterHoursCallOutFee: money("Out-of-hours call-out fee", "Charged in place of the call-out."),
  outOfHours: {
    type: "select",
    label: "Out of hours is",
    description: "Before 7 am counts as out of hours in each.",
    options: [...OUT_OF_HOURS],
    default: "17wh",
    personApproves: true,
  },
} as const satisfies Record<string, SettingSpec>;

/** The name of one of the settings above. */
export type JobsSetting = keyof typeof SETTINGS;
