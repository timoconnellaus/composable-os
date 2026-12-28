/** A few poses that show the rig reaching real positions. Each is a plain pose, not a special case. */

import { standing } from "./pose.js";

/** Both sides alike, from `joint.axis` names. */
export function both(lean, angles) {
  const pose = standing();
  pose.root.lean = lean;
  for (const [name, value] of Object.entries(angles)) {
    const [joint, axis] = name.split(".");
    if (joint in pose.joints) pose.joints[joint][axis] = value;
    else for (const side of ["left", "right"]) pose.joints[side][joint][axis] = value;
  }
  return pose;
}

const HANG = {
  "hand.grip": 70,
  "hand.thumb": 90,
  "elbow.bend": 0,
  "blade.lift": -8,
  "neck.bend": 15,
  "toes.bend": -20,
};

/** @type {{ id: string, name: string, support: "floor" | "bar", pose: import("./pose.js").Pose }[]} */
export const POSES = [
  { id: "standing", name: "Standing", support: "floor", pose: both(0, {}) },
  {
    id: "squat",
    name: "Deep squat",
    support: "floor",
    pose: both(14.5, {
      "hip.bend": 130,
      "hip.out": 13.5,
      "hip.turn": 8.5,
      "knee.bend": 150,
      "ankle.bend": 35,
      "ankle.tilt": 12,
      "lowBack.bend": 12,
      "neck.bend": -22,
      "shoulder.plane": 85,
      "shoulder.raise": 82,
      "shoulder.turn": 10,
      "elbow.bend": 6,
      "hand.grip": 12,
    }),
  },
  {
    id: "tuck",
    name: "Front lever tuck",
    support: "bar",
    pose: both(-112, {
      ...HANG,
      "ankle.bend": -25,
      "hip.bend": 118,
      "hip.out": 0,
      "hip.turn": 0,
      "knee.bend": 131,
      "lowBack.bend": 25,
      "upperBack.bend": 14,
      "shoulder.plane": 89,
      "shoulder.raise": 83.5,
      "shoulder.turn": 2,
      "forearm.turn": -66.5,
      "wrist.bend": -6.5,
      "wrist.tilt": -10,
    }),
  },
  {
    id: "straddle",
    name: "Straddle front lever",
    support: "bar",
    pose: both(-93.5, {
      ...HANG,
      "ankle.bend": -45,
      "hip.bend": -3.5,
      "hip.out": 55,
      "hip.turn": 25,
      "lowBack.bend": 6,
      "upperBack.bend": 6,
      "shoulder.plane": 89,
      "shoulder.raise": 62.5,
      "shoulder.turn": 4,
      "forearm.turn": -72.5,
      "wrist.bend": -18,
      "wrist.tilt": -11.5,
    }),
  },
  {
    id: "lever",
    name: "Full front lever",
    support: "bar",
    pose: both(-93, {
      ...HANG,
      "ankle.bend": -45,
      "hip.bend": -3,
      "hip.out": 1,
      "hip.turn": 0,
      "lowBack.bend": 6,
      "upperBack.bend": 6,
      "shoulder.plane": 88.5,
      "shoulder.raise": 56.5,
      "shoulder.turn": 5,
      "forearm.turn": -74.5,
      "wrist.bend": -24,
      "wrist.tilt": -12,
    }),
  },
  {
    id: "handstand",
    name: "Handstand",
    support: "floor",
    pose: both(183.5, {
      "hip.bend": 3,
      "hip.out": 1,
      "hip.turn": 0,
      "ankle.bend": -50,
      "toes.bend": -20,
      "lowBack.bend": 4,
      "neck.bend": -22,
      "shoulder.plane": 95,
      "shoulder.raise": 177,
      "shoulder.turn": -3.5,
      "blade.lift": 20,
      "elbow.bend": 0,
      "forearm.turn": -18,
      "wrist.bend": -90,
      "wrist.tilt": 16,
      "hand.grip": 2,
      "hand.thumb": 0,
    }),
  },
  {
    id: "splits",
    name: "Side splits",
    support: "floor",
    pose: both(8, {
      "hip.bend": 8,
      "hip.out": 85,
      "hip.turn": 62,
      "ankle.bend": -30,
      "lowBack.bend": -6,
      "shoulder.plane": 0,
      "shoulder.raise": 80,
      "shoulder.turn": 0,
      "forearm.turn": -50,
      "hand.grip": 8,
    }),
  },
  {
    id: "bridge",
    name: "Bridge",
    support: "floor",
    pose: both(-85, {
      "hip.bend": -24.5,
      "hip.out": 8,
      "knee.bend": 45.5,
      "ankle.bend": -15,
      "ankle.tilt": -3,
      "lowBack.bend": -22,
      "upperBack.bend": -22.5,
      "neck.bend": -45,
      "blade.lift": 15,
      "shoulder.plane": 95,
      "shoulder.raise": 175,
      "shoulder.turn": 74,
      "elbow.bend": 62,
      "forearm.turn": -72,
      "wrist.bend": -87.5,
      "wrist.tilt": -5.5,
      "hand.grip": 2,
      "hand.thumb": 0,
    }),
  },
];
