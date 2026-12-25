// Dummy data of the certificates preview: one coach whose first aid ran out, one whose check runs
// out soon, one waiting to be checked, and a children's class to find a stand-in for.
import {
  createRosteringHooks,
  ROSTERING_HOOKS_CALL,
  type RosteringOperations,
} from "@composable-os/pack-rostering/client";
import { type Answers, at, dayAfter, fakeClient, react } from "../../src/fake.ts";
import { answers } from "./rostering.ts";

const AID = "crt_aid";
const WWC = "crt_wwc";
const CHECK = "Working with children check";

export const certificateAnswers: Answers<RosteringOperations> = {
  ...answers,
  "x.rostering.certificatesTeam": {
    people: [
      {
        account: "usr_kai",
        name: "Kai Mercer",
        certificates: [
          {
            certificate: AID,
            name: "First aid",
            needed: true,
            state: "ran_out",
            until: dayAfter(-6),
          },
          { certificate: WWC, name: CHECK, needed: true, state: "fine", until: dayAfter(400) },
        ],
      },
      {
        account: "usr_rosa",
        name: "Rosa Delgado",
        certificates: [
          { certificate: AID, name: "First aid", needed: true, state: "unchecked", until: null },
        ],
      },
      {
        account: "usr_tess",
        name: "Tess Walker",
        certificates: [
          {
            certificate: AID,
            name: "First aid",
            needed: true,
            state: "fine",
            until: dayAfter(700),
          },
          { certificate: WWC, name: CHECK, needed: true, state: "soon", until: dayAfter(19) },
        ],
      },
    ],
    standIns: [
      {
        object: "bookings.class",
        id: "cls_juniors",
        title: "Junior Movers",
        startsAt: at("09:00", dayAfter(5)),
        endsAt: at("09:45", dayAfter(5)),
        account: "usr_kai",
        name: "Kai Mercer",
        why: ["Kai Mercer's First aid ran out on 24 Feb 2026."],
      },
    ],
    truncated: false,
  },
  "x.rostering.certificatesAsked": {
    certificates: [
      {
        id: AID,
        name: "First aid",
        needed: true,
        lastsMonths: 36,
        needs: [{ object: "role", id: "pack:staffmember" }],
      },
      {
        id: WWC,
        name: CHECK,
        needed: true,
        lastsMonths: 60,
        needs: [{ object: "bookings.classtype", id: "ct_juniors" }],
      },
    ],
    rosters: true,
    maySet: true,
    rule: "warn",
    remindDays: [60, 14],
    kinds: [
      {
        object: "bookings.classtype",
        objectLabel: "Class type",
        id: "ct_juniors",
        name: "Junior Movers",
        children: true,
      },
    ],
    roles: [{ id: "pack:staffmember", label: "Coach" }],
  },
};

export const certificateHooks = () =>
  createRosteringHooks(
    react,
    fakeClient<RosteringOperations>(ROSTERING_HOOKS_CALL, certificateAnswers),
  );
