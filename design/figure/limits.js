/**
 * How far each joint goes, in degrees, and what stops it. The figure is a fit adult who trains, so
 * some ends are past the clinic's norm; `norm` keeps the clinic's figure beside ours and `past` says
 * why we went further.
 *
 * Sources for the norms
 * - AAOS: American Academy of Orthopaedic Surgeons, Joint Motion: Method of Measuring and Recording
 *   (1965; Greene and Heckman 1994). Figures as commonly tabulated.
 * - Pearcy 1984, Spine 9(3), and Pearcy and Tibrewal 1984, Spine 9(6): lumbar movement by
 *   three-dimensional X-ray. Lumbar turning is about 2 degrees a level.
 * - White and Panjabi 1990, Clinical Biomechanics of the Spine: movement by level, thoracic.
 * - Youdas 1992, Phys Ther 72(11): neck movement in healthy adults.
 * - Inman 1944, J Bone Joint Surg 26: shoulder blade rhythm. Wu 2005, J Biomech 38(5): ISB axes.
 * - Bennell 1998, Aust J Physiother 44(3): the bent-knee ankle lunge.
 * The figures past the norm are our judgement of a well trained mover, not survey values.
 */

import { armDirection, armTurnOffset } from "./frames.js";
import { clamp, dot, lerp, ramp } from "./math.js";

/** axis: [low, high, norm low, norm high, why past the norm] */
export const RANGES = {
  lowBack: {
    bend: [-32, 52, -16, 51, "Trained back bends (bridges) reach further back"],
    side: [-25, 25, -25, 25],
    turn: [-10, 10, -10, 10],
  },
  upperBack: {
    bend: [-25, 35, -20, 35, "Trained overhead and bridge work opens the upper back"],
    side: [-25, 25, -25, 25],
    turn: [-38, 38, -35, 35, "Rounded up for a trained mover"],
  },
  neck: {
    bend: [-65, 50, -60, 50, "Within the spread for young adults"],
    side: [-45, 45, -45, 45],
    turn: [-80, 80, -80, 80],
  },
  blade: {
    lift: [-10, 25, -10, 25],
    forward: [-20, 22, -20, 22],
  },
  shoulder: {
    plane: [-180, 180, -180, 180],
    raise: [0, 180, 0, 180],
    turn: [-140, 140, -140, 140],
  },
  elbow: { bend: [0, 150, 0, 150] },
  forearm: { turn: [-80, 85, -80, 80, "Within the spread for healthy adults"] },
  wrist: {
    bend: [-90, 80, -70, 80, "Handstands and push-ups load the wrist to a right angle"],
    tilt: [-20, 32, -20, 30],
  },
  hand: { grip: [0, 100, 0, 100], thumb: [0, 100, 0, 100] },
  hip: {
    bend: [-30, 135, -30, 120, "A deep squat or tuck, with the knee bent"],
    out: [-30, 86, -30, 45, "A trained straddle, and only with the leg turned out"],
    turn: [-45, 80, -45, 45, "Trained turn-out; more again when the leg is out to the side"],
  },
  knee: { bend: [0, 152, 0, 135, "Kneeling and a full squat fold the knee past the norm"] },
  ankle: {
    bend: [-60, 38, -50, 20, "Bent-knee lunge range, and a trained pointed foot"],
    tilt: [-18, 35, -15, 35, "Rounded up"],
  },
  toes: { bend: [-35, 72, -45, 70, "Rounded up"] },
};

/**
 * Arm reach: how far the upper arm can point away from its middle position (shoulder height, halfway
 * between forward and sideways), all the way around. Bearing 0 is back, 90 up, 180 across, -90 down.
 * The shoulder's limits in the AAOS norms are flexion 180, extension 60, abduction 180, horizontal
 * abduction 45, horizontal adduction 135; we allow about 12 degrees past overhead.
 */
const REACH = [
  [-180, 93],
  [-139, 102],
  [-98, 118],
  [-62, 127],
  [-38, 128],
  [-26, 108],
  [-14, 95],
  [0, 85],
  [40, 97],
  [80, 103],
  [110, 100],
  [140, 94],
  [180, 93],
];

/**
 * Turning the arm in (minus) and out (plus) as the clinic measures it, at places around the reach:
 * [plane, raise, in, out]. AAOS: 70 in and 90 out with the arm out at shoulder height.
 */
const TURNS = [
  [0, 0, -78, 85],
  [0, 90, -72, 105],
  [45, 90, -92, 95],
  [90, 90, -98, 65],
  [135, 90, -75, 70],
  [90, 180, -122, 25],
  [0, 140, -5, 150],
  [90, 140, -108, 45],
  [-90, 60, -95, 60],
  [-150, 28, -98, 15],
  [-30, 80, -65, 85],
].map(([plane, raise, low, high]) => {
  const d = armDirection(plane, raise);
  const offset = raise === 0 ? 0 : armTurnOffset(d);
  return { d, low: low - offset, high: high - offset };
});

const UP = [0, 1, 0];
const BACKWARD = [Math.SQRT1_2, 0, -Math.SQRT1_2];
const MIDDLE = armDirection(45, 90);

function reachAt(bearing) {
  let i = 1;
  while (i < REACH.length - 1 && REACH[i][0] < bearing) i++;
  const [a, ra] = REACH[i - 1];
  const [b, rb] = REACH[i];
  return lerp(ra, rb, ramp(bearing, a, b));
}

/** How far past the arm's reach a direction is, in degrees (minus when inside). */
function armPast(d) {
  const away = (Math.acos(clamp(dot(d, MIDDLE), -1, 1)) * 180) / Math.PI;
  const bearing = (Math.atan2(dot(d, UP), dot(d, BACKWARD)) * 180) / Math.PI;
  return away - reachAt(bearing);
}

/** The turning range for where the arm points, a smooth mix of the measured places. */
export function armTurnRange(shoulder) {
  const d = armDirection(shoulder.plane, shoulder.raise);
  let sum = 0;
  let low = 0;
  let high = 0;
  for (const spot of TURNS) {
    const w = Math.exp((dot(d, spot.d) - 1) * 7);
    sum += w;
    low += w * spot.low;
    high += w * spot.high;
  }
  return [low / sum, high / sum];
}

/** How open the hip is for a straddle: from turning out, or from bending (tipping the pelvis). */
const openness = (hip) => Math.min(1, ramp(hip.turn, -10, 45) + 0.65 * ramp(hip.bend, 0, 80));

const WHY = {
  joint: "The joint is at its end",
  hamstring: {
    hip: "Hamstrings are at full stretch: bend the knee to go further",
    knee: "Hamstrings are at full stretch: lower the thigh to straighten the knee",
  },
  quad: {
    hip: "The front of the thigh is at full stretch: straighten the knee to go further",
    knee: "The front of the thigh is at full stretch: bring the thigh forward to bend the knee",
  },
  calf: {
    ankle: "The calf is at full stretch: bend the knee to go further",
    knee: "The calf is at full stretch: point the foot to straighten the knee",
  },
  socket: {
    hip: "The thigh bone meets the hip socket: turn the leg out, or bend at the hip, to go further",
  },
  grip: {
    hand: "The finger muscles run out of length: straighten the wrist to close the hand",
    wrist: "The finger muscles run out of length: open the hand to bend the wrist",
  },
  spine: "The back can't bend, lean and turn fully all at once: ease one off",
  neck: "The neck can't bend, lean and turn fully all at once: ease one off",
  reach: "The shoulder is at the end of its reach in that direction",
  turnIn: "The shoulder can't turn in further with the arm here",
  turnOut: "The shoulder can't turn out further with the arm here",
  turnInRaise: "The arm is turned in too far to go there: turn it out",
  turnOutRaise: "The arm is turned out too far to go there: turn it in",
};

export const OUTSIDE = 1e-6;

/**
 * Every joint limit a pose breaks.
 * @param {import("./body.js").Body} body
 * @returns {{ joint: string, axis: string, over: number, why: string | object }[]}
 */
export function overLimits(body, joints) {
  const found = [];
  const over = (joint, axis, value, low, high, why) => {
    const by = value < low ? low - value : value - high;
    if (by > OUTSIDE) found.push({ joint, axis, over: by, why });
  };
  const plain = (joint, name, angles) => {
    for (const axis in RANGES[name]) {
      const [low, high] = RANGES[name][axis];
      const bottom = name === "elbow" ? body.elbowStraight : low;
      over(joint, axis, angles[axis], bottom, high, WHY.joint);
    }
  };
  for (const name of ["lowBack", "upperBack", "neck"]) {
    const angles = joints[name];
    plain(name, name, angles);
    let sum = 0;
    for (const axis in angles) {
      const [low, high] = RANGES[name][axis];
      sum += (angles[axis] / (angles[axis] < 0 ? low : high)) ** 2;
    }
    const spread = Math.sqrt(sum);
    if (spread > 1.25 + OUTSIDE) {
      const why = name === "neck" ? WHY.neck : WHY.spine;
      found.push({ joint: name, axis: "bend", over: (spread - 1.25) * 20, why });
    }
  }
  for (const side of ["left", "right"]) {
    const j = joints[side];
    for (const name in j) plain(`${side}.${name}`, name, j[name]);
    arm(side, j, over, found);
    leg(side, j, over);
  }
  return found;
}

function arm(side, j, over, found) {
  const { shoulder, wrist, hand } = j;
  const past = armPast(armDirection(shoulder.plane, shoulder.raise));
  if (past > OUTSIDE) {
    found.push({ joint: `${side}.shoulder`, axis: "raise", over: past, why: WHY.reach });
  }
  const [low, high] = armTurnRange(shoulder);
  const turned = shoulder.turn < low;
  over(`${side}.shoulder`, "turn", shoulder.turn, low, high, {
    turn: turned ? WHY.turnIn : WHY.turnOut,
    other: turned ? WHY.turnInRaise : WHY.turnOutRaise,
  });
  over(`${side}.wrist`, "bend", wrist.bend, -90, 80 - 0.32 * hand.grip, WHY.grip);
  const bent = 1 - 0.5 * ramp(Math.abs(wrist.bend), 40, 85);
  over(`${side}.wrist`, "tilt", wrist.tilt, -20 * bent, 32 * bent, WHY.joint);
}

function leg(side, j, over) {
  const { hip, knee, ankle } = j;
  const reach = 100 + 35 * ramp(knee.bend, 0, 80);
  over(`${side}.hip`, "bend", hip.bend, -90, reach, WHY.hamstring);
  const back = -30 + 26 * ramp(knee.bend, 55, 150);
  over(`${side}.hip`, "bend", hip.bend, back, 180, knee.bend > 55 ? WHY.quad : WHY.joint);
  over(`${side}.hip`, "out", hip.out, -30, 48 + 38 * openness(hip), WHY.socket);
  const turnOut = 55 + 25 * ramp(hip.out, 20, 80);
  over(`${side}.hip`, "turn", hip.turn, -45, turnOut, WHY.joint);
  const flex = 20 + 18 * ramp(knee.bend, 0, 60);
  over(`${side}.ankle`, "bend", ankle.bend, -60, flex, WHY.calf);
  const free = 1 - 0.5 * ramp(ankle.bend, 10, 38);
  over(`${side}.ankle`, "tilt", ankle.tilt, -18 * free, 35 * free, WHY.joint);
}

/** The words for a broken limit, for the joint and axis the person was moving. */
export function whyFor(rule, joint, axis) {
  const { why } = rule;
  if (typeof why === "string") return why;
  if ("other" in why) return axis === "turn" ? why.turn : why.other;
  const moving = joint.split(".").at(-1);
  return why[moving] ?? Object.values(why)[0];
}
