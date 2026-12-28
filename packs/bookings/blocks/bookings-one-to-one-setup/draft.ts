// What the One to ones set-up screen holds while it is being changed: every number as typed, so a
// half-written one is never lost, and turned into what the host saves when it is.
import type {
  Needs,
  OneToOneSave,
  OneToOneSetupService,
} from "@composable-os/pack-bookings/client";
import { needsIn } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import {
  blankCancel,
  type CancelDraft,
  cancelDraftOf,
  cancelProblem,
  cancelSaveOf,
} from "./cancel-draft.ts";

export interface DraftLength {
  key: string;
  /** One of its other lengths, once saved; null for the first or a new one. */
  id: string | null;
  minutes: string;
  price: string;
  /** What someone on a plan pays. Empty: the same price. */
  memberPrice: string;
  uses: string;
  /** What each of two pays; empty: the same as for one. */
  each: string;
}

export interface Draft {
  serviceId: string | null;
  title: string;
  description: string;
  lengths: DraftLength[];
  /** Who gives it, and what each costs on top. */
  staff: { id: string; extra: string }[];
  roomIds: string[];
  gapAfter: number;
  /** Null: the business's own setting. */
  opensDays: number | null;
  closesMinutes: number | null;
  lateMinutes: number | null;
  membersOnly: boolean;
  payThere: boolean;
  video: boolean;
  videoLink: string;
  online: boolean;
  needs: Needs | null;
  cancel: CancelDraft;
  /** Add a free one when the business cancels late. */
  freeOnUs: boolean;
  forTwo: OneToOneSetupService["forTwo"];
  pairSplit: boolean;
  coachWeekly: boolean;
  /** A review every so many weeks, for people on these plans; null: none. */
  reviewWeeks: number | null;
  reviewPlans: string[];
}

const typed = (value: number | null) => (value === null ? "" : String(value));

export const blankLength = (): DraftLength => ({
  key: crypto.randomUUID(),
  id: null,
  minutes: "",
  price: "",
  memberPrice: "",
  uses: "1",
  each: "",
});

/** A new one: nobody gives it and nothing is paid at the business until someone says so. */
export const blankDraft = (): Draft => ({
  serviceId: null,
  title: "",
  description: "",
  lengths: [blankLength()],
  staff: [],
  roomIds: [],
  gapAfter: 0,
  opensDays: null,
  closesMinutes: null,
  lateMinutes: null,
  membersOnly: false,
  payThere: false,
  video: false,
  videoLink: "",
  online: true,
  needs: null,
  cancel: blankCancel(),
  freeOnUs: false,
  forTwo: "no",
  pairSplit: false,
  coachWeekly: true,
  reviewWeeks: null,
  reviewPlans: [],
});

export const draftOf = (service: OneToOneSetupService): Draft => ({
  serviceId: service.id,
  title: service.title,
  description: service.description ?? "",
  lengths: service.lengths.map((l) => ({
    key: l.id ?? "first",
    id: l.id,
    minutes: String(l.minutes),
    price: typed(l.price),
    memberPrice: typed(l.memberPrice ?? null),
    uses: String(l.uses),
    each: typed(l.each),
  })),
  staff: service.staff.map((s) => ({ id: s.staffMemberId, extra: typed(s.extra || null) })),
  roomIds: service.roomIds,
  gapAfter: service.gapAfter,
  opensDays: service.opensDays,
  closesMinutes: service.closesMinutes,
  lateMinutes: service.lateMinutes,
  membersOnly: service.whoBooks === "members",
  payThere: service.payThere,
  video: service.video,
  videoLink: service.videoLink ?? "",
  online: service.online,
  needs: needsIn(service.needs),
  cancel: cancelDraftOf(service.cancel),
  freeOnUs: service.freeOnUs,
  forTwo: service.forTwo,
  pairSplit: service.pairSplit,
  coachWeekly: service.coachWeekly,
  reviewWeeks: service.reviewWeeks,
  reviewPlans: service.reviewPlans,
});

/** A typed amount: null when empty, undefined when it is not one. */
export function amountOf(value: string): number | null | undefined {
  const text = value.trim().replace(/^\$/, "").replaceAll(",", "");
  if (!text) return null;
  const amount = Number(text);
  return Number.isFinite(amount) && amount >= 0 ? amount : undefined;
}

/** A typed length in minutes the host takes, or null. */
export function minutesOf(value: string): number | null {
  const minutes = Number(value.trim());
  return value.trim() &&
    Number.isInteger(minutes) &&
    minutes >= 5 &&
    minutes <= 480 &&
    minutes % 5 === 0
    ? minutes
    : null;
}

export interface Problems {
  lengths?: string;
  staff?: string;
  video?: string;
  cancel?: string;
  review?: string;
}

/** What has to be put right before it is saved, each beside what it is about. */
export function problemsOf(draft: Draft, usualLate: number): Problems {
  const minutes = draft.lengths.map((l) => minutesOf(l.minutes));
  const prices = draft.lengths.map((l) => amountOf(l.price));
  const pairs = draft.forTwo === "no" ? [] : draft.lengths.map((l) => amountOf(l.each));
  const lengths = minutes.includes(null)
    ? t("gym.setUp.badLength")
    : new Set(minutes).size < minutes.length
      ? t("gym.setUp.sameLength")
      : prices.includes(undefined) || pairs.includes(undefined)
        ? t("gym.setUp.badPrice")
        : draft.lengths.some(
              (l) => amountOf(l.memberPrice) === undefined || amountOf(l.memberPrice) === 0,
            )
          ? t("gym.setUp.badMemberPrice")
          : draft.payThere && prices.includes(null)
            ? t("gym.setUp.noPrice")
            : null;
  const staff = draft.staff.some((s) => amountOf(s.extra) === undefined)
    ? t("gym.setUp.badPrice")
    : null;
  const link = draft.videoLink.trim();
  const video =
    draft.video && link && !/^https:\/\/\S+\.\S+$/.test(link) ? t("gym.setUp.badLink") : null;
  const cancel = cancelProblem(draft.cancel, draft.lateMinutes ?? usualLate, amountOf);
  const review =
    draft.reviewWeeks !== null && !draft.reviewPlans.length ? t("gym.setUp.reviewNoPlan") : null;
  return {
    ...(cancel ? { cancel } : {}),
    ...(review ? { review } : {}),
    ...(lengths ? { lengths } : {}),
    ...(staff ? { staff } : {}),
    ...(video ? { video } : {}),
  };
}

/** What the host is asked to save. Only for a draft `problemsOf` finds nothing in. */
export const saveOf = (draft: Draft): OneToOneSave => ({
  ...(draft.serviceId ? { serviceId: draft.serviceId } : {}),
  title: draft.title.trim(),
  description: draft.description.trim() || null,
  lengths: draft.lengths.map((l) => ({
    id: l.id,
    minutes: minutesOf(l.minutes) ?? 0,
    price: amountOf(l.price) ?? null,
    memberPrice: amountOf(l.memberPrice) ?? null,
    uses: Number(l.uses) || 1,
    each: draft.forTwo === "no" ? null : (amountOf(l.each) ?? null),
  })),
  staff: draft.staff.map((s) => ({ staffMemberId: s.id, extra: amountOf(s.extra) ?? 0 })),
  roomIds: draft.roomIds,
  gapAfter: draft.gapAfter,
  opensDays: draft.opensDays,
  closesMinutes: draft.closesMinutes,
  lateMinutes: draft.lateMinutes,
  whoBooks: draft.membersOnly ? "members" : "members_visitors",
  payThere: draft.payThere,
  video: draft.video,
  videoLink: draft.video ? draft.videoLink.trim() || null : null,
  online: draft.online,
  needs: draft.needs,
  cancel: cancelSaveOf(draft.cancel, amountOf),
  freeOnUs: draft.freeOnUs,
  forTwo: draft.forTwo,
  pairSplit: draft.forTwo !== "no" && draft.pairSplit,
  coachWeekly: draft.coachWeekly,
  reviewWeeks: draft.reviewWeeks,
  reviewPlans: draft.reviewWeeks === null ? [] : draft.reviewPlans,
});

/** "12 hours", "2 days", "45 minutes": how long before, in the largest whole unit. */
export function howLong(minutes: number): string {
  if (minutes >= 2880 && minutes % 1440 === 0) {
    return t("gym.setUp.days", { count: minutes / 1440 });
  }
  if (minutes >= 60 && minutes % 60 === 0) return t("gym.setUp.hours", { count: minutes / 60 });
  return t("gym.setUp.minutes", { count: minutes });
}
