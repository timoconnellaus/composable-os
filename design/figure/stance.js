/** The names of the joints, and the pose everything starts from. */

import { RANGES } from "./limits.js";

export const MIDDLE_JOINTS = ["lowBack", "upperBack", "neck"];
export const SIDE_JOINTS = [
  "blade",
  "shoulder",
  "elbow",
  "forearm",
  "wrist",
  "hand",
  "hip",
  "knee",
  "ankle",
  "toes",
];

const axesAtRest = (name) => Object.fromEntries(Object.keys(RANGES[name]).map((a) => [a, 0]));
const pick = (names) => Object.fromEntries(names.map((n) => [n, axesAtRest(n)]));

/** Standing, arms a little away from the sides, palms in. @returns {Pose} */
export function standing() {
  const side = () => {
    const j = pick(SIDE_JOINTS);
    Object.assign(j.shoulder, { plane: 10, raise: 12 });
    j.elbow.bend = 10;
    j.hand = { grip: 18, thumb: 10 };
    j.hip.turn = 6;
    return j;
  };
  return {
    root: { lean: 0, side: 0, turn: 0, position: [0, 1, 0] },
    joints: { ...pick(MIDDLE_JOINTS), left: side(), right: side() },
  };
}
