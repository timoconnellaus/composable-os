// Public holidays, as data (stage 145, ADR 2052). Dates only, copied by hand from the government
// pages named beside each country; nothing here is fetched. A date a government has not yet
// published, or that is held in one town only, is left out: a business adds its own special day.
//
// `until` is the last date a region's list is known to. Each list is brought up to date once a
// year, when the next year's dates are published; past its end nothing is listed, never guessed.
//
// Australia: https://www.fairwork.gov.au/employment-conditions/public-holidays/2026-public-holidays,
//   the same page for 2027, and each state's page: nsw.gov.au/about-nsw/public-holidays; business.vic.gov.au, Victorian
//   public holidays 2028; qld.gov.au/recreation/travel/holidays/public; wa.gov.au, Public holidays
//   in Western Australia; safework.sa.gov.au, Public holidays 2025 to 2028;
//   nt.gov.au/nt-public-holidays; worksafe.tas.gov.au, Public holidays; act.gov.au, ACT public
//   holidays 2028.
// New Zealand: https://www.employment.govt.nz/leave-and-holidays/public-holidays
//   (national days; a province's anniversary day is left out).
// United Kingdom: https://www.gov.uk/bank-holidays
// Read 25 December 2026.

/** A set of public holidays: a state's, a nation's or a country's. */
export interface HolidayRegion {
  id: string;
  /** ISO 3166-1 alpha-2. */
  country: string;
  name: string;
  /** The last date its list is known to, `YYYY-MM-DD`. */
  until: string;
}

export const HOLIDAY_REGIONS: readonly HolidayRegion[] = [
  { id: "AU-ACT", country: "AU", name: "Australian Capital Territory", until: "2028-12-31" },
  { id: "AU-NSW", country: "AU", name: "New South Wales", until: "2027-12-31" },
  { id: "AU-NT", country: "AU", name: "Northern Territory", until: "2028-12-31" },
  { id: "AU-QLD", country: "AU", name: "Queensland", until: "2028-12-31" },
  { id: "AU-SA", country: "AU", name: "South Australia", until: "2028-12-31" },
  { id: "AU-TAS", country: "AU", name: "Tasmania", until: "2027-12-31" },
  { id: "AU-VIC", country: "AU", name: "Victoria", until: "2028-12-31" },
  { id: "AU-WA", country: "AU", name: "Western Australia", until: "2028-12-31" },
  { id: "NZ", country: "NZ", name: "New Zealand", until: "2027-12-31" },
  { id: "GB-EAW", country: "GB", name: "England and Wales", until: "2028-12-31" },
  { id: "GB-NIR", country: "GB", name: "Northern Ireland", until: "2028-12-31" },
  { id: "GB-SCT", country: "GB", name: "Scotland", until: "2028-12-31" },
];

/** `[date, name, regions]`: the regions' ids, a country's own id for all of its regions. */
type Row = readonly [date: string, name: string, regions: string];

const AU = "ACT NSW NT QLD SA TAS VIC WA";
const au = (codes: string) =>
  codes
    .split(" ")
    .map((c) => `AU-${c}`)
    .join(" ");
const except = (...codes: string[]) =>
  au(
    AU.split(" ")
      .filter((c) => !codes.includes(c))
      .join(" "),
  );

const AUSTRALIA: readonly Row[] = [
  ["2026-12-24", "Christmas Eve, from 7:00 pm", au("NT SA")],
  ["2026-12-24", "Christmas Eve, from 6:00 pm", au("QLD")],
  ["2026-12-25", "Christmas Day", au(AU)],
  ["2026-12-26", "Boxing Day", except("SA", "TAS")],
  ["2026-12-26", "Proclamation Day", au("SA")],
  ["2026-12-28", "Boxing Day (extra day)", except("SA", "TAS")],
  ["2026-12-28", "Proclamation Day (extra day)", au("SA")],
  ["2026-12-28", "Boxing Day", au("TAS")],
  ["2026-12-31", "New Year's Eve, from 7:00 pm", au("NT SA")],

  ["2027-01-01", "New Year's Day", au(AU)],
  ["2027-01-26", "Australia Day", au(AU)],
  ["2027-03-01", "Labour Day", au("WA")],
  ["2027-03-08", "Canberra Day", au("ACT")],
  ["2027-03-08", "Adelaide Cup Day", au("SA")],
  ["2027-03-08", "Eight Hours Day", au("TAS")],
  ["2027-03-08", "Labour Day", au("VIC")],
  ["2027-03-26", "Good Friday", au(AU)],
  ["2027-03-27", "Easter Saturday", except("TAS", "WA")],
  ["2027-03-28", "Easter Sunday", except("TAS")],
  ["2027-03-29", "Easter Monday", au(AU)],
  ["2027-04-25", "Anzac Day", au("ACT NSW SA TAS VIC WA")],
  ["2027-04-26", "Anzac Day (extra day)", au("ACT NSW WA")],
  ["2027-04-26", "Anzac Day", au("NT QLD")],
  ["2027-05-03", "May Day", au("NT")],
  ["2027-05-03", "Labour Day", au("QLD")],
  ["2027-05-31", "Reconciliation Day", au("ACT")],
  ["2027-06-07", "Western Australia Day", au("WA")],
  ["2027-06-14", "King's Birthday", except("QLD", "WA")],
  ["2027-08-02", "Picnic Day", au("NT")],
  ["2027-09-27", "King's Birthday", au("WA")],
  ["2027-10-04", "Labour Day", au("ACT NSW SA")],
  ["2027-10-04", "King's Birthday", au("QLD")],
  ["2027-11-02", "Melbourne Cup Day", au("VIC")],
  ["2027-12-24", "Christmas Eve, from 7:00 pm", au("NT SA")],
  ["2027-12-24", "Christmas Eve, from 6:00 pm", au("QLD")],
  ["2027-12-25", "Christmas Day", au(AU)],
  ["2027-12-26", "Boxing Day", except("SA", "TAS")],
  ["2027-12-26", "Proclamation Day", au("SA")],
  ["2027-12-27", "Christmas Day (extra day)", au(AU)],
  ["2027-12-28", "Boxing Day (extra day)", except("SA", "TAS")],
  ["2027-12-28", "Proclamation Day (extra day)", au("SA")],
  ["2027-12-28", "Boxing Day", au("TAS")],
  ["2027-12-31", "New Year's Eve, from 7:00 pm", au("NT SA")],

  ["2028-01-01", "New Year's Day", except("NSW", "TAS")],
  ["2028-01-03", "New Year's Day (extra day)", except("NSW", "TAS")],
  ["2028-01-26", "Australia Day", except("NSW", "TAS")],
  ["2028-03-13", "Canberra Day", au("ACT")],
  ["2028-03-13", "Adelaide Cup Day", au("SA")],
  ["2028-03-13", "Labour Day", au("VIC WA")],
  ["2028-04-14", "Good Friday", except("NSW", "TAS")],
  ["2028-04-15", "Easter Saturday", except("NSW", "TAS")],
  ["2028-04-16", "Easter Sunday", except("NSW", "TAS")],
  ["2028-04-17", "Easter Monday", except("NSW", "TAS")],
  ["2028-04-25", "Anzac Day", except("NSW", "TAS")],
  ["2028-05-01", "May Day", au("NT")],
  ["2028-05-01", "Labour Day", au("QLD")],
  ["2028-05-29", "Reconciliation Day", au("ACT")],
  ["2028-06-12", "King's Birthday", except("NSW", "TAS", "QLD")],
  ["2028-08-07", "Picnic Day", au("NT")],
  ["2028-10-02", "Labour Day", au("ACT SA")],
  ["2028-10-02", "King's Birthday", au("QLD")],
  ["2028-11-07", "Melbourne Cup Day", au("VIC")],
  ["2028-11-13", "Western Australia Day", au("WA")],
  ["2028-12-24", "Christmas Eve, from 7:00 pm", au("NT SA")],
  ["2028-12-24", "Christmas Eve, from 6:00 pm", au("QLD")],
  ["2028-12-25", "Christmas Day", except("NSW", "TAS")],
  ["2028-12-26", "Boxing Day", except("NSW", "TAS", "SA")],
  ["2028-12-26", "Proclamation Day", au("SA")],
  ["2028-12-31", "New Year's Eve, from 7:00 pm", au("NT SA")],
];

// A day that moves to the Monday for some people and not others is listed on both dates.
const NEW_ZEALAND: readonly Row[] = [
  ["2026-12-25", "Christmas Day", "NZ"],
  ["2026-12-26", "Boxing Day", "NZ"],
  ["2026-12-28", "Boxing Day (observed)", "NZ"],
  ["2027-01-01", "New Year's Day", "NZ"],
  ["2027-01-02", "Day after New Year's Day", "NZ"],
  ["2027-01-04", "Day after New Year's Day (observed)", "NZ"],
  ["2027-02-06", "Waitangi Day", "NZ"],
  ["2027-02-08", "Waitangi Day (observed)", "NZ"],
  ["2027-03-26", "Good Friday", "NZ"],
  ["2027-03-29", "Easter Monday", "NZ"],
  ["2027-04-25", "Anzac Day", "NZ"],
  ["2027-04-26", "Anzac Day (observed)", "NZ"],
  ["2027-06-07", "King's Birthday", "NZ"],
  ["2027-06-25", "Matariki", "NZ"],
  ["2027-10-25", "Labour Day", "NZ"],
  ["2027-12-25", "Christmas Day", "NZ"],
  ["2027-12-26", "Boxing Day", "NZ"],
  ["2027-12-27", "Christmas Day (observed)", "NZ"],
  ["2027-12-28", "Boxing Day (observed)", "NZ"],
];

const EAW = "GB-EAW";
const NIR = "GB-NIR";
const SCT = "GB-SCT";
const UK = `${EAW} ${NIR} ${SCT}`;

const UNITED_KINGDOM: readonly Row[] = [
  ["2026-12-25", "Christmas Day", UK],
  ["2026-12-28", "Boxing Day (substitute day)", UK],
  ["2027-01-01", "New Year's Day", UK],
  ["2027-01-04", "2nd January (substitute day)", SCT],
  ["2027-03-17", "St Patrick's Day", NIR],
  ["2027-03-26", "Good Friday", UK],
  ["2027-03-29", "Easter Monday", `${EAW} ${NIR}`],
  ["2027-05-03", "Early May bank holiday", UK],
  ["2027-05-31", "Spring bank holiday", UK],
  ["2027-07-12", "Battle of the Boyne", NIR],
  ["2027-08-02", "Summer bank holiday", SCT],
  ["2027-08-30", "Summer bank holiday", `${EAW} ${NIR}`],
  ["2027-11-30", "St Andrew's Day", SCT],
  ["2027-12-27", "Christmas Day (substitute day)", UK],
  ["2027-12-28", "Boxing Day (substitute day)", UK],
  ["2028-01-03", "New Year's Day (substitute day)", UK],
  ["2028-01-04", "2nd January (substitute day)", SCT],
  ["2028-03-17", "St Patrick's Day", NIR],
  ["2028-04-14", "Good Friday", UK],
  ["2028-04-17", "Easter Monday", `${EAW} ${NIR}`],
  ["2028-05-01", "Early May bank holiday", UK],
  ["2028-05-29", "Spring bank holiday", UK],
  ["2028-07-12", "Battle of the Boyne", NIR],
  ["2028-08-07", "Summer bank holiday", SCT],
  ["2028-08-28", "Summer bank holiday", `${EAW} ${NIR}`],
  ["2028-11-30", "St Andrew's Day", SCT],
  ["2028-12-25", "Christmas Day", UK],
  ["2028-12-26", "Boxing Day", UK],
];

const ROWS: readonly Row[] = [...AUSTRALIA, ...NEW_ZEALAND, ...UNITED_KINGDOM];

export interface Holiday {
  date: string;
  name: string;
}

/** The region with this id, or undefined. */
export const holidayRegion = (id: string | null | undefined): HolidayRegion | undefined =>
  HOLIDAY_REGIONS.find((r) => r.id === id);

/** A region's public holidays from `from` to `until` (local dates, inclusive), in order. */
export function holidaysOf(region: string, from: string, until: string): Holiday[] {
  return ROWS.filter(
    ([date, , regions]) => date >= from && date <= until && regions.split(" ").includes(region),
  ).map(([date, name]) => ({ date, name }));
}

// How a state is written at the end of an Australian address: "Fitzroy VIC 3065".
const AU_STATE = /\b(ACT|NSW|NT|QLD|SA|TAS|VIC|WA)\b(?=\s*,?\s*(\d{4})?\s*(,?\s*Australia)?\s*$)/i;

/**
 * The region to start with when nobody has picked one: a country's only one, or, in Australia, the
 * state its address ends with. Null when that is not certain, and the person picks.
 */
export function guessRegion(country: string | null, address: string | null): string | null {
  const own = HOLIDAY_REGIONS.filter((r) => r.country === country);
  if (own.length === 1) return own[0]?.id ?? null;
  if (country !== "AU" || !address) return null;
  const state = AU_STATE.exec(address.trim())?.[1]?.toUpperCase();
  return state ? `AU-${state}` : null;
}
