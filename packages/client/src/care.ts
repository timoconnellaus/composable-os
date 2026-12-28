// Photos and emergencies (stage 178, ADRs 2382 and 2383), for the account's section of both skins:
// what a signed-in customer told the business about photos and whom to call, for themselves and each
// child they act for, and the words the two skins share. It holds no rule: what is asked, and who
// may answer for whom, is the host's.
import type { AccountClient, AccountHooks } from "./account.ts";
import type { UseMutation, UseQuery } from "./hooks.ts";

/** What a photo may be used for. */
export type ConsentUse = "app" | "ads";
/** Yes, no, or null: not asked yet, which is never a yes. */
export type PhotoAnswers = Record<ConsentUse, boolean | null>;
export interface EmergencyContact {
  firstName: string;
  /** Empty when they gave none. */
  lastName: string;
  relation: string;
  phone: string;
}
/** What a coach needs to know about a child, in their parent's words. */
export interface CareDetails {
  allergies: string | null;
  medicine: string | null;
  collect: string | null;
}

export interface CarePerson {
  personId: string;
  firstName: string;
  self: boolean;
  child: boolean;
  /** False for a child's own account: a parent or guardian answers. */
  mayChange: boolean;
  photos: PhotoAnswers;
  contact: EmergencyContact | null;
  details: CareDetails | null;
}

/** What `me.care.view` answers. */
export interface CareView {
  asks: { photos: boolean; emergency: "off" | "asked" | "needed" };
  people: CarePerson[];
}

/** The operations these hooks call, for typing a client that has them. */
export type CareOperations = {
  "me.care.view": { kind: "query"; input: Record<string, never>; output: CareView };
  "me.care.update": {
    kind: "mutation";
    input: {
      personId?: string;
      photos?: { app?: boolean; ads?: boolean };
      contact?: EmergencyContact | null;
      details?: { allergies?: string; medicine?: string; collect?: string };
    };
    output: CarePerson;
  };
};

/** The operations each hook calls (ADR 0453). */
export const CARE_HOOKS_CALL = {
  useCare: ["me.care.view"],
  useUpdateCare: ["me.care.update"],
} as const;

/** The section's hooks, part of the account's (`createAccountHooks`). */
export function careHooks(
  react: { useQuery: UseQuery; useMutation: UseMutation },
  api: AccountClient,
) {
  const { useQuery, useMutation } = react;
  return {
    /** What you told the business, for you and each child. Kept no longer than it is on screen. */
    useCare() {
      return useQuery({ ...api.query("me.care.view", {}), gcTime: 0 });
    },
    /** Change what is given and nothing else. What was typed is not kept after the call. */
    useUpdateCare() {
      return useMutation({ ...api.mutation("me.care.update"), gcTime: 0 });
    },
  };
}

export type CareHooks = Pick<AccountHooks, keyof typeof CARE_HOOKS_CALL>;

// --- Words ----------------------------------------------------------------------------------------

/** The two questions: never one, and never part of a waiver. */
export const PHOTO_QUESTIONS: readonly { use: ConsentUse; label: string }[] = [
  { use: "app", label: "Photos in the app" },
  { use: "ads", label: "Photos in ads and social media" },
];
export const PHOTOS_CHANGE_WORDS = "You can change this any time.";
/** What a yes or no here has no say over. */
export const PHOTOS_ELSEWHERE_WORDS =
  "If a show or event is filmed, you're asked about that separately.";
export const EMERGENCY_WORDS = "In an emergency, call";

export const CARE_DETAILS: readonly { key: keyof CareDetails; label: string }[] = [
  { key: "allergies", label: "Allergies" },
  { key: "medicine", label: "Medicine" },
  { key: "collect", label: "Who can collect them" },
];

/** Said on a child's own account, which reads and changes nothing. */
export const CARE_GUARDIAN_WORDS = "Your parent or guardian answers these for you.";

/** "Dev Nair, brother": whom to call, in one line. */
export const contactLine = (contact: EmergencyContact): string =>
  [`${contact.firstName} ${contact.lastName}`.trim(), contact.relation].filter(Boolean).join(", ");
