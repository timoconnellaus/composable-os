// Where something is, as the host checks it (ADR 0023, amended 2026-12-01): a country by its ISO
// 3166-1 alpha-2 code, a state or region by its ISO 3166-2 code where the country's list is
// known, and a postcode by its country's format where that is known. Only codes and patterns
// live here, kept small because the host and the runner carry them; the names a person reads are
// the browser's (`Intl.DisplayNames`) or the shared parts' (`@composable-os/ui/lib/places`).
// Browser-safe: the staff app's inputs mirror these rules before a save.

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

/**
 * The states, territories, provinces or regions a country's addresses are picked from, by their
 * ISO 3166-2 code without the country (`NSW`, `CA`, `ON`, `AUK`). Elsewhere (the United Kingdom
 * among them: a UK address names no region, and tax does not ask for one) a region is free text.
 */
export const REGION_CODES: Readonly<Record<string, readonly string[]>> = {
  AU: ["ACT", "NSW", "NT", "QLD", "SA", "TAS", "VIC", "WA"],
  CA: ["AB", "BC", "MB", "NB", "NL", "NS", "NT", "NU", "ON", "PE", "QC", "SK", "YT"],
  NZ: [
    "AUK",
    "BOP",
    "CAN",
    "CIT",
    "GIS",
    "HKB",
    "MBH",
    "MWT",
    "NSN",
    "NTL",
    "OTA",
    "STL",
    "TAS",
    "TKI",
    "WGN",
    "WKO",
    "WTC",
  ],
  US: (
    "AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ " +
    "NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY AS GU MP PR VI"
  ).split(" "),
};

/** A country's region codes, or null where a region is free text. */
export function regionCodesOf(country: string | null | undefined): readonly string[] | null {
  return (country && REGION_CODES[country.toUpperCase()]) || null;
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
