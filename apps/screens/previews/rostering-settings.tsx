import {
  createRosteringHooks,
  ROSTERING_HOOKS_CALL,
  type RosteringOperations,
} from "@composable-os/pack-rostering/client";
import { TeamSettings } from "../../../packs/rostering/blocks/rostering-settings/settings.tsx";
import { fakeClient, react } from "../src/fake.ts";
import { me } from "./data/rostering.ts";

type Out<K extends keyof RosteringOperations> = RosteringOperations[K]["output"];

const settings: Out<"extensionSettings.list"> = {
  items: [
    {
      extension: "rostering",
      label: "Rostering",
      settings: {
        payPeriod: {
          type: "select",
          label: "Pay period",
          description: null,
          required: false,
          byLocation: false,
          default: "fortnightly",
          min: null,
          max: null,
          options: [
            { value: "weekly", label: "Weekly" },
            { value: "fortnightly", label: "Fortnightly" },
            { value: "monthly", label: "Monthly" },
          ],
        },
      },
      values: {
        offerCutoffMinutes: 120,
        uncoveredDays: 14,
        dutyHorizonDays: 56,
        payPeriod: "fortnightly",
        payPeriodStart: "2026-02-23",
        payPeriodDay: 1,
        recordsTime: true,
        matchMinutes: 10,
        enterDays: 14,
        finishMissingHours: 4,
        recordedFrom: "2026-02-09",
      },
      updatedAt: "2026-02-20T10:00:00.000Z",
    },
  ],
};

const duties = [
  {
    id: "dt_open",
    values: { name: "Open-up", place: "Front door", lengthMinutes: 45, checklist: "cl_open" },
  },
  { id: "dt_desk", values: { name: "Front desk", place: "Reception", lengthMinutes: 240 } },
  {
    id: "dt_close",
    values: { name: "Close-down", place: "Main floor", lengthMinutes: 60, checklist: "cl_close" },
  },
];

const series = [
  {
    id: "ds_1",
    values: { duty: "dt_open", weekdays: ["mon", "tue", "wed", "thu", "fri"], time: "05:45" },
  },
  { id: "ds_2", values: { duty: "dt_close", weekdays: ["mon", "wed", "fri"], time: "20:00" } },
];

const rostering = createRosteringHooks(
  react,
  fakeClient<RosteringOperations>(ROSTERING_HOOKS_CALL, {
    "x.rostering.me": me,
    "extensionSettings.list": settings,
    "record.list": (input) => ({
      items: input.object === "rostering.duty" ? duties : series,
      nextCursor: null,
    }),
    "checklist.list": {
      items: [
        {
          id: "cl_open",
          name: "Opening up",
          purpose: null,
          active: true,
          version: 2,
          steps: 6,
          schedule: null,
          updatedAt: "2026-02-01T09:00:00.000Z",
        },
        {
          id: "cl_close",
          name: "Close-down clean",
          purpose: null,
          active: true,
          version: 3,
          steps: 9,
          schedule: null,
          updatedAt: "2026-02-01T09:00:00.000Z",
        },
      ],
    },
  }),
);

export const width = 1024;

export default function Preview() {
  return <TeamSettings rostering={rostering} />;
}
