import {
  createHealthHooks,
  createPhotoUpload,
  HEALTH_HOOKS_CALL,
  type HealthCheck,
  type HealthOperations,
  type MyHealth,
  type PhotosOperations,
} from "@composable-os/client";
import type { HealthParts } from "../../../../blocks/native-health/health-screen.tsx";
import { at, fakeClient, react } from "../../src/fake.ts";

// Your health at the made-up gym: people, letters and words that belong to nobody.
const check: HealthCheck = {
  id: "hck_sam",
  source: "form",
  wants: "letter",
  held: true,
  things: [],
  asked: null,
  sentAt: null,
  until: null,
  goodUntil: null,
  coachLine: null,
  canSend: true,
  sent: [],
};

const health = (checks: HealthCheck[], paymentWaits = false): MyHealth => ({
  on: true,
  readers: ["Jo", "Rosa"],
  letterWords: "It should say you're OK to train, and anything to avoid.",
  people: [{ personId: "per_sam", firstName: null, parentAnswers: false, paymentWaits, checks }],
});

/** A yes at joining: a letter first. */
export const needsLetter = health([check], true);
/** The letter is on its way to the two staff who read them. */
export const letterSent = health(
  [
    {
      ...check,
      sentAt: at("09:21"),
      sent: [
        { id: "hst_1", fileId: "mfl_1", type: "image/jpeg", words: null, sentAt: at("09:21") },
      ],
    },
  ],
  true,
);
/** Read: OK until August, with a line for the coaches. */
export const cleared = health([
  {
    ...check,
    wants: null,
    held: false,
    goodUntil: at("00:00", "2026-08-02"),
    coachLine: "Start light. Talk to Sam before heavy lifts.",
  },
]);
/** A head knock at the gym: a parent sees their child's days off. */
export const childDaysOff: MyHealth = {
  ...health([]),
  people: [
    {
      personId: "per_leo",
      firstName: "Leo",
      parentAnswers: false,
      paymentWaits: false,
      checks: [
        {
          ...check,
          id: "hck_leo",
          source: "hurt",
          wants: "days",
          until: at("09:00", "2026-03-16"),
          canSend: false,
        },
      ],
    },
  ],
};

const nothing = async () => null;

/** What the app hands the screen, answering `now`. */
export function healthParts(now: MyHealth): HealthParts {
  const client = fakeClient<HealthOperations & Pick<PhotosOperations, "photo.checkUpload">>(
    { ...HEALTH_HOOKS_CALL, send: ["photo.checkUpload"] },
    {
      "me.health": now,
      "me.health.send": { id: "hst_1", sentAt: at("09:30") },
      "photo.checkUpload": { ok: true },
    },
  );
  return {
    health: createHealthHooks(react, client),
    device: { take: nothing, chooseFile: nothing },
    upload: createPhotoUpload(client, { baseUrl: "" }),
    onLetterForm: async () => {},
  };
}
