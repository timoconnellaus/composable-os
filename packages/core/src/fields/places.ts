// Where something is, as the host checks it (ADR 0023, amended 2026-12-01): a country by its ISO
// 3166-1 alpha-2 code, a state or region by its ISO 3166-2 code where the country's list is
// known, and a postcode by its country's format where that is known. A caller that writes a
// country or a region by its name ("Australia", "New South Wales", "nsw") has it stored as the
// code (`countryCodeOf`, `regionCodeOf`); only what matches nothing is refused. Kept small because
// the host and the runner carry it: the regions' names (about 1.5 KiB), no country names (those
// are the runtime's, `Intl.DisplayNames`). Browser-safe: the staff app's inputs use the same lists.

/** Every assigned ISO 3166-1 alpha-2 code, two letters each, in order. */
const COUNTRIES =
  "ADAEAFAGAIALAMAOAQARASATAUAWAXAZBABBBDBEBFBGBHBIBJBLBMBNBOBQBRBSBTBVBWBYBZCACCCDCFCGCHCICKCLCM" +
  "CNCOCRCUCVCWCXCYCZDEDJDKDMDODZECEEEGEHERESETFIFJFKFMFOFRGAGBGDGEGFGGGHGIGLGMGNGPGQGRGSGTGUGWGY" +
  "HKHMHNHRHTHUIDIEILIMINIOIQIRISITJEJMJOJPKEKGKHKIKMKNKPKRKWKYKZLALBLCLILKLRLSLTLULVLYMAMCMDMEMF" +
  "MGMHMKMLMMMNMOMPMQMRMSMTMUMVMWMXMYMZNANCNENFNGNINLNONPNRNUNZOMPAPEPFPGPHPKPLPMPNPRPSPTPWPYQARE" +
  "RORSRURWSASBSCSDSESGSHSISJSKSLSMSNSOSRSSSTSVSXSYSZTCTDTFTGTHTJTKTLTMTNTOTRTTTVTWTZUAUGUMUSUYUZ" +
  "VAVCVEVGVIVNVUWFWSYEYTZAZMZW";

/** The ISO 3166-1 alpha-2 codes, in order (249). */
export const COUNTRY_CODES: readonly string[] = COUNTRIES.match(/../g) ?? [];
const countrySet = new Set(COUNTRY_CODES);

/** Whether `code` is an assigned ISO 3166-1 alpha-2 code, in capitals (`AU`, never `au`). */
export function isCountryCode(code: string): boolean {
  return countrySet.has(code);
}

/** Words folded for matching: lower case, no accents, letters and digits only. */
function fold(words: string): string {
  return words
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/** Common names a country goes by that are not its English name in the runtime. */
const COUNTRY_ALIASES: Readonly<Record<string, string>> = {
  usa: "US",
  unitedstatesofamerica: "US",
  uk: "GB",
  greatbritain: "GB",
};

/**
 * The country code a caller meant: a code in any case (`au`), the country's English name
 * (`Australia`, as `Intl.DisplayNames` names it) or a common short form (`USA`, `UK`); null when it
 * names none. Only an exact name matches, never a part of one.
 */
export function countryCodeOf(value: string): string | null {
  const text = value.trim();
  if (isCountryCode(text.toUpperCase())) return text.toUpperCase();
  const wanted = fold(text);
  if (!wanted) return null;
  const alias = COUNTRY_ALIASES[wanted];
  if (alias) return alias;
  let names: Intl.DisplayNames;
  try {
    names = new Intl.DisplayNames(["en"], { type: "region" });
  } catch {
    return null;
  }
  return COUNTRY_CODES.find((code) => fold(names.of(code) ?? "") === wanted) ?? null;
}

/**
 * The states, territories, provinces or regions a country's addresses are picked from, by their
 * ISO 3166-2 code without the country (`NSW`, `CA`, `ON`, `AUK`), with their names. Elsewhere
 * (the United Kingdom among them: a UK address names no region, and tax does not ask for one) a
 * region is free text.
 */
export const REGION_NAMES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  AU: {
    ACT: "Australian Capital Territory",
    NSW: "New South Wales",
    NT: "Northern Territory",
    QLD: "Queensland",
    SA: "South Australia",
    TAS: "Tasmania",
    VIC: "Victoria",
    WA: "Western Australia",
  },
  CA: {
    AB: "Alberta",
    BC: "British Columbia",
    MB: "Manitoba",
    NB: "New Brunswick",
    NL: "Newfoundland and Labrador",
    NS: "Nova Scotia",
    NT: "Northwest Territories",
    NU: "Nunavut",
    ON: "Ontario",
    PE: "Prince Edward Island",
    QC: "Quebec",
    SK: "Saskatchewan",
    YT: "Yukon",
  },
  NZ: {
    AUK: "Auckland",
    BOP: "Bay of Plenty",
    CAN: "Canterbury",
    CIT: "Chatham Islands",
    GIS: "Gisborne",
    HKB: "Hawke's Bay",
    MBH: "Marlborough",
    MWT: "Manawatū-Whanganui",
    NSN: "Nelson",
    NTL: "Northland",
    OTA: "Otago",
    STL: "Southland",
    TAS: "Tasman",
    TKI: "Taranaki",
    WGN: "Wellington",
    WKO: "Waikato",
    WTC: "West Coast",
  },
  US: {
    AL: "Alabama",
    AK: "Alaska",
    AZ: "Arizona",
    AR: "Arkansas",
    CA: "California",
    CO: "Colorado",
    CT: "Connecticut",
    DE: "Delaware",
    DC: "District of Columbia",
    FL: "Florida",
    GA: "Georgia",
    HI: "Hawaii",
    ID: "Idaho",
    IL: "Illinois",
    IN: "Indiana",
    IA: "Iowa",
    KS: "Kansas",
    KY: "Kentucky",
    LA: "Louisiana",
    ME: "Maine",
    MD: "Maryland",
    MA: "Massachusetts",
    MI: "Michigan",
    MN: "Minnesota",
    MS: "Mississippi",
    MO: "Missouri",
    MT: "Montana",
    NE: "Nebraska",
    NV: "Nevada",
    NH: "New Hampshire",
    NJ: "New Jersey",
    NM: "New Mexico",
    NY: "New York",
    NC: "North Carolina",
    ND: "North Dakota",
    OH: "Ohio",
    OK: "Oklahoma",
    OR: "Oregon",
    PA: "Pennsylvania",
    RI: "Rhode Island",
    SC: "South Carolina",
    SD: "South Dakota",
    TN: "Tennessee",
    TX: "Texas",
    UT: "Utah",
    VT: "Vermont",
    VA: "Virginia",
    WA: "Washington",
    WV: "West Virginia",
    WI: "Wisconsin",
    WY: "Wyoming",
    AS: "American Samoa",
    GU: "Guam",
    MP: "Northern Mariana Islands",
    PR: "Puerto Rico",
    VI: "U.S. Virgin Islands",
  },
};

/** Each listed country's region codes, in the order above. */
export const REGION_CODES: Readonly<Record<string, readonly string[]>> = Object.fromEntries(
  Object.entries(REGION_NAMES).map(([country, names]) => [country, Object.keys(names)]),
);

/** A country's region codes, or null where a region is free text. */
export function regionCodesOf(country: string | null | undefined): readonly string[] | null {
  return (country && REGION_CODES[country.toUpperCase()]) || null;
}

/** A country's regions by code with their names, or null where a region is free text. */
export function regionNamesOf(
  country: string | null | undefined,
): Readonly<Record<string, string>> | null {
  return (country && REGION_NAMES[country.toUpperCase()]) || null;
}

/**
 * The region code a caller meant in `country`: its code in any case (`nsw`) or its name with any
 * case, accents or punctuation (`New South Wales`, `Manawatu Whanganui`); null when the country
 * has no list, or nothing on it matches.
 */
export function regionCodeOf(country: string | null | undefined, value: string): string | null {
  const names = regionNamesOf(country);
  if (!names) return null;
  const wanted = fold(value);
  if (!wanted) return null;
  for (const [code, name] of Object.entries(names)) {
    if (fold(code) === wanted || fold(name) === wanted) return code;
  }
  return null;
}

/** A country's postcode: its pattern, how it reads in words, an example, and digits only. */
export interface PostcodeRule {
  pattern: RegExp;
  words: string;
  example: string;
  /** Only digits: a phone shows its number pad. */
  digits: boolean;
}

const digits = (n: number, example: string): PostcodeRule => ({
  pattern: new RegExp(`^\\d{${n}}$`),
  words: `${n} digits`,
  example,
  digits: true,
});

/** Postcode formats the host checks; a country not here takes any postcode of up to 20 characters. */
export const POSTCODE_RULES: Readonly<Record<string, PostcodeRule>> = {
  AT: digits(4, "1010"),
  AU: digits(4, "2000"),
  BE: digits(4, "1000"),
  BR: { pattern: /^\d{5}-?\d{3}$/, words: "8 digits", example: "01310-100", digits: false },
  CA: {
    pattern: /^[A-Z]\d[A-Z] ?\d[A-Z]\d$/i,
    words: "a letter, a digit, a letter, then a digit, a letter, a digit",
    example: "M5V 2T6",
    digits: false,
  },
  CH: digits(4, "8001"),
  DE: digits(5, "10115"),
  DK: digits(4, "1050"),
  ES: digits(5, "28001"),
  FI: digits(5, "00100"),
  FR: digits(5, "75001"),
  GB: {
    pattern: /^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/i,
    words: "an area and a unit",
    example: "SW1A 1AA",
    digits: false,
  },
  ID: digits(5, "10110"),
  IE: {
    pattern: /^[A-Z]\d[\dW] ?[A-Z\d]{4}$/i,
    words: "an Eircode",
    example: "D02 X285",
    digits: false,
  },
  IN: digits(6, "110001"),
  IT: digits(5, "00118"),
  JP: { pattern: /^\d{3}-?\d{4}$/, words: "7 digits", example: "100-0001", digits: false },
  MX: digits(5, "06000"),
  MY: digits(5, "50050"),
  NL: {
    pattern: /^\d{4} ?[A-Z]{2}$/i,
    words: "4 digits and 2 letters",
    example: "1012 AB",
    digits: false,
  },
  NO: digits(4, "0150"),
  NZ: digits(4, "6011"),
  PH: digits(4, "1000"),
  PL: { pattern: /^\d{2}-?\d{3}$/, words: "5 digits", example: "00-950", digits: false },
  PT: { pattern: /^\d{4}-?\d{3}$/, words: "7 digits", example: "1000-001", digits: false },
  SE: { pattern: /^\d{3} ?\d{2}$/, words: "5 digits", example: "114 55", digits: false },
  SG: digits(6, "018956"),
  TH: digits(5, "10110"),
  US: { pattern: /^\d{5}(-\d{4})?$/, words: "5 digits", example: "90210", digits: false },
  ZA: digits(4, "8001"),
};

/** A country's postcode rule, or null where any postcode is taken. */
export function postcodeRuleOf(country: string | null | undefined): PostcodeRule | null {
  return (country && POSTCODE_RULES[country.toUpperCase()]) || null;
}

/** The country's name in English where the runtime knows it, else its code. */
function countryName(code: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}

/**
 * What is wrong with a postcode in `country`, in words, or null when it is fine (empty, a country
 * with no known format, or one that fits). Spaces around it are not counted.
 */
export function postcodeProblem(
  country: string | null | undefined,
  postcode: string,
): string | null {
  const value = postcode.trim();
  if (!value) return null;
  if (value.length > 20) return "A postcode is at most 20 characters";
  const rule = postcodeRuleOf(country);
  if (!rule || rule.pattern.test(value)) return null;
  return `A postcode in ${countryName(String(country).toUpperCase())} is ${rule.words}, like ${rule.example}`;
}

/**
 * What is wrong with a region in `country`, in words, or null when it is fine (empty, a country
 * whose regions are free text, or one of its codes as written here, in capitals).
 */
export function regionProblem(country: string | null | undefined, region: string): string | null {
  const value = region.trim();
  if (!value) return null;
  const codes = regionCodesOf(country);
  if (!codes || codes.includes(value)) return null;
  return `"${value}" is not a state or region of ${countryName(String(country).toUpperCase())}: pick one from the list`;
}
