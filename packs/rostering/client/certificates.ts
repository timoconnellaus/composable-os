// Certificates (stage 186, ADR 2460): what the screens say of the host's answers. The host works
// out every standing (fine, runs out soon, missing), what is needed and what one that has run out
// does; these functions word it, sort it into the list's groups and fill in a likely answer.
import { addDays, formatDay } from "@composable-os/client";
import type { z } from "@composable-os/sdk";
import type {
  certificateHold,
  certificateSave,
  certificatesAsked,
  certificatesPerson,
  certificatesTeam,
} from "../certificate-tools.ts";
import { t } from "../messages/en.ts";

export type CertificatesAsked = z.output<(typeof certificatesAsked)["output"]>;
export type AskedCertificate = CertificatesAsked["certificates"][number];
export type CertificateInput = z.input<(typeof certificateSave)["input"]>;
export type CertificatesTeam = z.output<(typeof certificatesTeam)["output"]>;
export type CertificatePerson = CertificatesTeam["people"][number];
export type CertificateStanding = CertificatePerson["certificates"][number];
export type StandIn = CertificatesTeam["standIns"][number];
export type PersonCertificates = z.output<(typeof certificatesPerson)["output"]>;
export type HeldCertificate = PersonCertificates["held"][number];
export type HoldInput = z.input<(typeof certificateHold)["input"]>;

/** The need that is a staff role, beside the kinds of work. */
export const ROLE_NEED = "role";

/** What a business often asks for, offered while it doesn't yet. */
export const suggestedCertificates = (): string[] => [
  t("rostering.certificates.suggest.firstAid"),
  t("rostering.certificates.suggest.cpr"),
  t("rostering.certificates.suggest.trade"),
  t("rostering.certificates.suggest.insurance"),
  t("rostering.certificates.suggest.children"),
];

/** How one stands, in words: "Good until 3 Mar 2027", "Missing". */
export function standingWords(
  one: Pick<CertificateStanding, "state" | "until">,
  locale?: string,
): string {
  const day = one.until ? formatDay(one.until, { year: true, locale }) : null;
  switch (one.state) {
    case "missing":
      return t("rostering.certificates.missing");
    case "unchecked":
      return t("rostering.certificates.unchecked");
    case "ran_out":
      return day
        ? t("rostering.certificates.ranOut", { day })
        : t("rostering.certificates.missing");
    case "soon":
      return t("rostering.certificates.runsOut", { day: day ?? "" });
    case "not_started":
      return t("rostering.certificates.notStarted");
    default:
      return day
        ? t("rostering.certificates.goodUntil", { day })
        : t("rostering.certificates.noEnd");
  }
}

/** Whether a standing needs somebody to act: a needed one that does not count today. */
export const stops = (one: Pick<CertificateStanding, "needed" | "state">): boolean =>
  one.needed && one.state !== "fine" && one.state !== "soon";

export type CertificateGroup = "missing" | "check" | "soon" | "fine" | "none";

/** The list's groups, what needs doing first; a person is in one, by the worst of theirs. */
export function certificateGroups(
  people: readonly CertificatePerson[],
): { group: CertificateGroup; people: CertificatePerson[] }[] {
  const groupOf = (p: CertificatePerson): CertificateGroup => {
    const has = (test: (c: CertificateStanding) => boolean) => p.certificates.some(test);
    if (has((c) => c.needed && ["missing", "ran_out", "not_started"].includes(c.state))) {
      return "missing";
    }
    if (has((c) => c.state === "unchecked")) return "check";
    if (has((c) => c.state === "soon")) return "soon";
    return p.certificates.length ? "fine" : "none";
  };
  const order: CertificateGroup[] = ["missing", "check", "soon", "fine", "none"];
  return order
    .map((group) => ({ group, people: people.filter((p) => groupOf(p) === group) }))
    .filter((g) => g.people.length);
}

/**
 * What a person is told about their own: each needed one that is missing, has run out or runs out
 * soon, unless a new one is already waiting to be checked.
 */
export function toAdd(
  person: Pick<PersonCertificates, "standing" | "held">,
  locale?: string,
): { certificate: string; words: string }[] {
  return person.standing.flatMap((one) => {
    if (!one.needed || !["missing", "ran_out", "soon"].includes(one.state)) return [];
    const waiting = person.held.some(
      (h) => h.certificate === one.certificate && h.checkedAt === null,
    );
    if (waiting) return [];
    const day = one.until ? formatDay(one.until, { year: false, locale }) : "";
    const key =
      one.state === "missing" ? "addMissing" : one.state === "soon" ? "addSoon" : "addRanOut";
    return [
      {
        certificate: one.certificate,
        words: t(`rostering.certificates.${key}`, { name: one.name, day }),
      },
    ];
  });
}

/** The last day one that starts on `from` covers when it lasts `months`: the day before. */
export function lastDayOf(from: string, months: number): string {
  const [y, m, d] = from.split("-").map(Number) as [number, number, number];
  const at = y * 12 + (m - 1) + months;
  const year = Math.floor(at / 12);
  const month = (at % 12) + 1;
  const longest = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, "0");
  const same = `${year}-${pad(month)}-${pad(Math.min(d, longest))}`;
  // From 31 January for a month it ends on 28 February, not the day before.
  return d > longest ? same : addDays(same, -1);
}

/** How long one lasts, in words: "Lasts 3 years". */
export function lastsWords(months: number | null): string {
  if (months === null) return t("rostering.certificates.lastsNoEnd");
  if (months % 12 === 0) {
    const years = months / 12;
    return years === 1
      ? t("rostering.certificates.lastsYear")
      : t("rostering.certificates.lastsYears", { n: years });
  }
  return months === 1
    ? t("rostering.certificates.lastsMonth")
    : t("rostering.certificates.lastsMonths", { n: months });
}

/** Who needs one, in words: "Coaches, Kids' gymnastics and 2 more". */
export function whoNeeds(
  one: Pick<AskedCertificate, "needed" | "needs">,
  asked: Pick<CertificatesAsked, "kinds" | "roles">,
): string {
  if (!one.needs.length) return t("rostering.certificates.nobodyNeeds");
  const names = one.needs.flatMap((n) => {
    const name =
      n.object === ROLE_NEED
        ? asked.roles.find((r) => r.id === n.id)?.label
        : asked.kinds.find((k) => k.object === n.object && k.id === n.id)?.name;
    return name ? [name] : [];
  });
  const shown = names.slice(0, 3).join(", ");
  const more = names.length - 3;
  const who = more > 0 ? t("rostering.certificates.andMore", { names: shown, n: more }) : shown;
  return one.needed
    ? t("rostering.certificates.neededBy", { who })
    : t("rostering.certificates.niceFor", { who });
}
