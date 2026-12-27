// Who to ring now when somebody is not OK (ADR 2362): one line for each country, shown under a
// question a coach asks a client. Words and numbers of the services themselves, checked against
// their own pages; a country not here is answered with the directory that lists every country's.
// Nothing about the person who reads it is looked at or kept.
//
// Checked 2026-12-26: lifeline.org.au, 1737.org.nz (by mentalhealth.org.nz), samaritans.org,
// 988lifeline.org, 988.ca. Check them again before adding one.

export interface HelpLine {
  /** The country the line is for (ISO 3166-1 alpha-2), or null for the directory of them all. */
  country: string | null;
  name: string;
  /** As it is written for people to read, or null where there is no one number. */
  phone: string | null;
  /** The digits to dial, or null. */
  dial: string | null;
  /** The number for an ambulance or the police, or null where it differs or is not known. */
  emergency: string | null;
  url: string;
}

const SAMARITANS = { name: "Samaritans", phone: "116 123", dial: "116123" } as const;

const LINES: Readonly<Record<string, Omit<HelpLine, "country">>> = {
  AU: {
    name: "Lifeline",
    phone: "13 11 14",
    dial: "131114",
    emergency: "000",
    url: "https://www.lifeline.org.au",
  },
  NZ: {
    name: "Need to talk?",
    phone: "1737",
    dial: "1737",
    emergency: "111",
    url: "https://1737.org.nz",
  },
  GB: { ...SAMARITANS, emergency: "999", url: "https://www.samaritans.org" },
  IE: { ...SAMARITANS, emergency: "112", url: "https://www.samaritans.org/ireland" },
  US: {
    name: "988 Lifeline",
    phone: "988",
    dial: "988",
    emergency: "911",
    url: "https://988lifeline.org",
  },
  CA: {
    name: "9-8-8 Helpline",
    phone: "988",
    dial: "988",
    emergency: "911",
    url: "https://988.ca",
  },
};

const DIRECTORY: HelpLine = {
  country: null,
  name: "Find a Helpline",
  phone: null,
  dial: null,
  emergency: null,
  url: "https://findahelpline.com",
};

/** The line for a business in `country`; the directory when there is none, or no country is set. */
export function helpLineOf(country: string | null): HelpLine {
  const line = country === null ? undefined : LINES[country];
  return line ? { country, ...line } : DIRECTORY;
}
