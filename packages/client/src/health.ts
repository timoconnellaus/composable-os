// Your health (stage 177, ADR 2372): what a member, or a parent for their child, sends before they
// can train, and what came of it. The host decides what is held and who reads it; nothing here
// names an answer, and nothing here is kept on the phone.
import { formatDay, formatDayTime } from "@composable-os/sdk/display";
import { namesInWords } from "./agreements.ts";
import {
  type ClientHolding,
  type PackClient,
  packHooks,
  type UseMutation,
  type UseQuery,
} from "./hooks.ts";

/** Something sent for a check: a letter (a private file) or their own words. */
export interface HealthSent {
  id: string;
  fileId: string | null;
  type: "image/jpeg" | "application/pdf" | null;
  words: string | null;
  sentAt: string;
}

/** One thing staff asked about, and where it is up to. */
export interface HealthCheck {
  id: string;
  /** `form`: a yes on a health form. `hurt`: something that happened here. */
  source: "form" | "hurt";
  /** What it waits for: a doctor's letter, their own words, staff to read it, or only time. */
  wants: "letter" | "words" | "staff" | "days" | null;
  held: boolean;
  /** What it holds, by name; none: everything. */
  things: string[];
  asked: string | null;
  sentAt: string | null;
  until: string | null;
  goodUntil: string | null;
  coachLine: string | null;
  canSend: boolean;
  sent: HealthSent[];
}

export interface HealthPerson {
  personId: string;
  /** A child's; null for the member themselves. */
  firstName: string | null;
  parentAnswers: boolean;
  /** Their first payment starts when they can train. */
  paymentWaits: boolean;
  checks: HealthCheck[];
}

/** What `me.health` answers. */
export interface MyHealth {
  on: boolean;
  readers: string[];
  letterWords: string;
  people: HealthPerson[];
}

/** The operations this entry calls, as the generated client types them. */
export type HealthOperations = {
  "me.health": { kind: "query"; input: Record<string, never>; output: MyHealth };
  "me.health.send": {
    kind: "mutation";
    input: { checkId: string; file?: string; words?: string };
    output: { id: string; sentAt: string };
  };
};

export const HEALTH_HOOKS_CALL = {
  useHealth: ["me.health"],
  useSendHealth: ["me.health.send"],
} as const;

/** Hooks for a React or React Native app: `const health = createHealthHooks(react, api)`. */
export function createHealthHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  client: C,
) {
  return packHooks(client, HEALTH_HOOKS_CALL, (api: PackClient<HealthOperations>) => ({
    /** What each of your people is asked for, and until when they are OK to train. */
    useHealth: () => react.useQuery(api.query("me.health", {})),
    /** Send a letter just added as a private file, or how you are in your own words. */
    useSendHealth: () => react.useMutation(api.mutation("me.health.send")),
  }));
}

export type HealthHooks = ReturnType<typeof createHealthHooks<{ operations: HealthOperations }>>;

/** Where the page to take to the doctor downloads from, on the host (a PDF). */
export function letterFormPath(checkId: string): string {
  return `/api/v1/health/letter-form/${encodeURIComponent(checkId)}.pdf`;
}

/** The people there is something to show for: the app hides the whole section with none. */
export function healthPeople(health: MyHealth | undefined): HealthPerson[] {
  return health?.on ? health.people.filter((p) => p.checks.length || p.parentAnswers) : [];
}

/** "Only you, Jo and Rosa can read your answers." */
export function readersLine(readers: readonly string[], child?: string | null): string {
  const whose = child ? `${child}'s` : "your";
  return `Only ${namesInWords(["you", ...readers])} can read ${whose} answers.`;
}

/** What one check asks for or says, in a title and a line. `child` is a child's first name. */
export function healthWords(
  check: HealthCheck,
  about: { child?: string | null; letterWords: string; joining?: boolean },
): { title: string; line: string } {
  const child = about.child || null;
  const opens = check.things.length
    ? `${namesInWords(check.things)} ${check.things.length > 1 ? "open" : "opens"} when we've read it.`
    : "Booking opens when we've read it.";
  const finish = about.joining ? "You can finish joining now. " : "";
  switch (check.wants) {
    case "letter":
      if (check.sentAt) return sent(check.sentAt);
      return {
        title: `We need a letter from ${child ? `${child}'s` : "your"} doctor`,
        line: `${about.letterWords} ${finish}${opens}`,
      };
    case "words":
      if (check.sentAt) return sent(check.sentAt);
      return { title: child ? `Tell us how ${child} is` : "Tell us how you are", line: opens };
    case "staff":
      return {
        title: `We're reading ${child ? `${child}'s` : "your"} form`,
        line: `${finish}${opens}`,
      };
    case "days":
      return {
        title: check.until ? `Time off until ${formatDay(check.until)}` : "Time off",
        line: check.things.length
          ? `${child ?? "You"} can't book ${namesInWords(check.things, "or")} before then.`
          : `${child ?? "You"} can't book before then.`,
      };
    default:
      return {
        title: child ? `${child} is OK to train` : "You're OK to train",
        line: check.goodUntil
          ? `Until ${formatDay(check.goodUntil)}. We'll remind you two weeks before.`
          : "",
      };
  }
}

const sent = (at: string) => ({
  title: "Sent. We'll read it by tomorrow.",
  line: `Sent ${formatDayTime(at)}. We'll tell you when we've read it.`,
});

/** The row that opens it, in a few words: what is needed first, else until when they can train. */
export function healthStatus(people: readonly HealthPerson[]): string {
  const checks = people.flatMap((p) => p.checks);
  if (checks.some((c) => (c.wants === "letter" || c.wants === "words") && !c.sentAt)) {
    return "We need something from you";
  }
  if (checks.some((c) => c.wants === "staff" || c.sentAt)) return "Sent. We're reading it";
  if (checks.some((c) => c.held)) return "Time off for now";
  return people.some((p) => p.parentAnswers) ? "Your parent or guardian answers" : "OK to train";
}

/** What to tell someone whose letter or words did not go. */
export function healthErrorWords(error: unknown): string {
  const e = error as { name?: string; code?: string; message?: string } | null;
  if (e?.name === "NetworkError") {
    return "It hasn't been sent. Check your signal and try again.";
  }
  if ((e?.code === "invalid_input" || e?.code === "conflict") && e.message) return e.message;
  return "It wasn't sent. Try again in a moment.";
}
