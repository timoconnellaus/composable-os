// A customer's warnings, suspensions and set fees for a client app (stage 180, ADR 2400): the
// headless entry of `web-account-warnings` and `native-account-warnings`. It holds no rules: what
// somebody may read, whether they may answer and what still holds are the host's answers.
import { accountErrorWords } from "./account.ts";
import { formatDay, formatMinor } from "./display.ts";
import type { ClientHolding, PackClient, UseMutation, UseQuery } from "./hooks.ts";
import { packHooks } from "./hooks.ts";

/** One warning, as the person it is about (or their parent) may read it. */
export interface MyWarning {
  id: string;
  person: { id: string; name: string; self: boolean };
  does: "warn" | "suspend" | "end" | "fee";
  /** The house rule it is about, or the fee's name. */
  about: string | null;
  told: string | null;
  at: string;
  from: string | null;
  until: string | null;
  /** It stops them booking and coming in now. */
  live: boolean;
  over: boolean;
  fee: { amount: number; currency: string } | null;
  takenBackAt: string | null;
  mayAnswer: boolean;
  /** `name`: who else on their side wrote it, a parent or the child; null: the reader, or the team. */
  messages: { mine: boolean; name: string | null; words: string; at: string }[];
}

/** The operations the warning hooks call, as the generated client types them. */
export type WarningsOperations = {
  "me.warnings": {
    kind: "query";
    input: Record<string, never>;
    output: { items: MyWarning[] };
  };
  "me.warning.answer": {
    kind: "mutation";
    input: { id: string; words: string };
    output: { id: string };
  };
};

// --- Words (display only) ------------------------------------------------------------------------

/** What it is and until when: "Suspended until 16 Feb 2027", "Leo: Warning". */
export function warningTitle(warning: MyWarning, locale?: string): string {
  const day = (iso: string) => formatDay(iso, { locale });
  const what = {
    warn: () => "Warning",
    fee: () =>
      warning.fee ? `Fee, ${formatMinor(warning.fee.amount, warning.fee.currency)}` : "Fee",
    suspend: () => {
      if (warning.over) return "Suspension, over now";
      return warning.until ? `Suspended until ${day(warning.until)}` : "Suspended";
    },
    end: () =>
      warning.live || !warning.from
        ? "Membership ended"
        : `Membership ends on ${day(warning.from)}`,
  }[warning.does]();
  return warning.person.self ? what : `${warning.person.name}: ${what}`;
}

/** Who wrote a message, as its reader sees it. */
export const warningAuthor = (message: MyWarning["messages"][number]): string =>
  message.mine ? "You" : (message.name ?? "The team");

/** What is under the title: the rule, the day it was given, and whether it was taken back. */
export function warningNotes(warning: MyWarning, locale?: string): string[] {
  const given = formatDay(warning.at, { locale });
  return [
    warning.about ? `${warning.about}, ${given}` : given,
    ...(warning.takenBackAt
      ? [`Taken back on ${formatDay(warning.takenBackAt, { locale })}. It no longer counts.`]
      : []),
  ];
}

/** Why an answer didn't go, in the host's words where it says what is wrong. */
export function warningErrorWords(error: unknown): string {
  const e = error !== null && typeof error === "object" ? (error as Record<string, unknown>) : null;
  const said = e?.code === "conflict" || e?.code === "rate_limited";
  return said && typeof e?.message === "string" && e.message ? e.message : accountErrorWords(error);
}

// --- Hooks ---------------------------------------------------------------------------------------

/** The operations each hook calls (ADR 0453). */
export const WARNINGS_HOOKS_CALL = {
  useWarnings: ["me.warnings"],
  useAnswerWarning: ["me.warning.answer"],
} as const;

/**
 * Hooks for a React or React Native app:
 * `const warnings = createWarningsHooks({ useQuery, useMutation }, api)`, with the customer's
 * generated client. The hooks it cannot back are not there.
 */
export function createWarningsHooks<C extends ClientHolding>(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  client: C,
) {
  return packHooks(client, WARNINGS_HOOKS_CALL, (api: PackClient<WarningsOperations>) =>
    allWarningsHooks(react, api),
  );
}

function allWarningsHooks(
  { useQuery, useMutation }: { useQuery: UseQuery; useMutation: UseMutation },
  api: PackClient<WarningsOperations>,
) {
  return {
    /** Their own warnings and each child's they act for, the newest first. */
    useWarnings() {
      return useQuery(api.query("me.warnings", {}));
    },
    /** Tell the business their side. What was written is not kept in the app's cache. */
    useAnswerWarning() {
      return useMutation({ ...api.mutation("me.warning.answer"), gcTime: 0 });
    },
  };
}

/** Every hook of this entry. A block takes the ones it calls. */
export type WarningsHooks = ReturnType<typeof allWarningsHooks>;
