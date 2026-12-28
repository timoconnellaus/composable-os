/** What a coach can move: each body part, its movements in plain words, and what each one changes. */

import { read } from "./pose.js";

/**
 * @typedef {object} Movement
 * @property {string} axis
 * @property {string} name
 * @property {string} low what the left end of the slider means
 * @property {string} high what the right end means
 * @property {string} [unit]
 */

const spine = (bend, arch) => [
  { axis: "bend", name: "Bend", low: arch, high: bend },
  { axis: "side", name: "Lean to the side", low: "Right", high: "Left" },
  { axis: "turn", name: "Turn", low: "Right", high: "Left" },
];

/** @type {Record<string, { name: string, group: string, moves: Movement[] }>} */
const PARTS = {
  pelvis: {
    name: "Pelvis",
    group: "Trunk",
    moves: [
      { axis: "tilt", name: "Tilt", low: "Tuck under", high: "Tip forward" },
      { axis: "side", name: "Tip to the side", low: "Right", high: "Left" },
      { axis: "turn", name: "Turn", low: "Right", high: "Left" },
    ],
  },
  lowBack: { name: "Lower back", group: "Trunk", moves: spine("Round", "Arch") },
  upperBack: { name: "Upper back", group: "Trunk", moves: spine("Round", "Arch") },
  neck: { name: "Neck and head", group: "Trunk", moves: spine("Chin down", "Look up") },
  blade: {
    name: "shoulder blade",
    group: "arm",
    moves: [
      { axis: "lift", name: "Shrug", low: "Press down", high: "Shrug up" },
      { axis: "forward", name: "Slide", low: "Squeeze back", high: "Reach forward" },
    ],
  },
  shoulder: {
    name: "shoulder",
    group: "arm",
    moves: [
      { axis: "raise", name: "Raise the arm", low: "At the side", high: "Overhead" },
      {
        axis: "plane",
        name: "Which way (0 is side, 90 is front)",
        low: "Behind",
        high: "In front and across",
      },
      { axis: "turn", name: "Turn in / out", low: "In", high: "Out" },
    ],
  },
  elbow: {
    name: "elbow",
    group: "arm",
    moves: [{ axis: "bend", name: "Bend", low: "Straight", high: "Bent" }],
  },
  forearm: {
    name: "forearm",
    group: "arm",
    moves: [{ axis: "turn", name: "Turn the palm", low: "Down", high: "Up" }],
  },
  wrist: {
    name: "wrist",
    group: "arm",
    moves: [
      { axis: "bend", name: "Bend", low: "Back", high: "Toward the palm" },
      { axis: "tilt", name: "Tilt", low: "Thumb side", high: "Little finger side" },
    ],
  },
  hand: {
    name: "hand",
    group: "arm",
    moves: [
      { axis: "grip", name: "Fingers", low: "Open", high: "Closed", unit: "%" },
      { axis: "thumb", name: "Thumb", low: "Open", high: "Closed", unit: "%" },
    ],
  },
  hip: {
    name: "hip",
    group: "leg",
    moves: [
      { axis: "bend", name: "Bend", low: "Leg back", high: "Knee up" },
      { axis: "out", name: "Out to the side", low: "Across", high: "Out" },
      { axis: "turn", name: "Turn in / out", low: "In", high: "Out" },
    ],
  },
  knee: {
    name: "knee",
    group: "leg",
    moves: [{ axis: "bend", name: "Bend", low: "Straight", high: "Bent" }],
  },
  ankle: {
    name: "ankle",
    group: "leg",
    moves: [
      { axis: "bend", name: "Bend", low: "Point the foot", high: "Toes to the shin" },
      { axis: "tilt", name: "Tilt the sole", low: "Out", high: "In" },
    ],
  },
  toes: {
    name: "toes",
    group: "leg",
    moves: [{ axis: "bend", name: "Bend", low: "Curl", high: "Lift" }],
  },
};

const capital = (s) => s[0].toUpperCase() + s.slice(1);

/** Every part by its id ("pelvis", "left.knee"), with the name a person reads. */
export const parts = [
  ...Object.entries(PARTS)
    .filter(([, p]) => p.group === "Trunk")
    .map(([id, p]) => ({ id, name: p.name, group: "Trunk", moves: p.moves })),
  ...["arm", "leg"].flatMap((group) =>
    ["left", "right"].flatMap((side) =>
      Object.entries(PARTS)
        .filter(([, p]) => p.group === group)
        .map(([id, p]) => ({
          id: `${side}.${id}`,
          name: capital(`${side} ${p.name}`),
          group: capital(`${side} ${group}`),
          moves: p.moves,
        })),
    ),
  ),
];

/** The part to open for a place on the skin. */
const TOUCHED = {
  trunk: "upperBack",
  head: "neck",
  arm: "shoulder",
  forearm: "elbow",
  hand: "hand",
  thigh: "hip",
  shin: "knee",
  foot: "ankle",
};

/** @param {string} skin the skin part that was clicked, such as "left.thigh" */
export function partFor(skin, height) {
  const [a, b] = skin.split(".");
  if (b) return `${a}.${TOUCHED[b]}`;
  if (a === "head") return "neck";
  if (height < 0.12) return "pelvis";
  return height < 0.27 ? "lowBack" : "upperBack";
}

const otherSide = (joint) =>
  joint.replace(/^(left|right)/, (s) => (s === "left" ? "right" : "left"));

/** The pelvis moves between the legs and the ribs, which both stay where they are. */
const PELVIS = {
  tilt: {
    value: (pose) => -pose.joints.lowBack.bend,
    changes: (d) => [
      ["lowBack", "bend", -d],
      ["root", "lean", d],
      ["left.hip", "bend", d],
      ["right.hip", "bend", d],
    ],
    ends: [-52, 32],
  },
  side: {
    value: (pose) => -pose.joints.lowBack.side,
    changes: (d) => [
      ["lowBack", "side", -d],
      ["root", "side", d],
      ["left.hip", "out", d],
      ["right.hip", "out", -d],
    ],
    ends: [-25, 25],
  },
  turn: {
    value: (pose) => -pose.joints.lowBack.turn * 5,
    changes: (d) => [
      ["lowBack", "turn", -d * 0.2],
      ["upperBack", "turn", -d * 0.8],
      ["root", "turn", d],
      ["left.hip", "turn", -d],
      ["right.hip", "turn", d],
    ],
    ends: [-47, 47],
  },
};

/** One movement ready to use on a rig: its value, its ends, and going to a target. */
export function movement(rig, part, axis, both) {
  if (part === "pelvis") {
    const p = PELVIS[axis];
    const go = (pose, target) => {
      const by = target - p.value(pose);
      return rig.glide(
        pose,
        p.changes(by).map(([joint, name, d]) => [joint, name, read(pose, joint, name) + d]),
      );
    };
    return { value: p.value, ends: p.ends, go };
  }
  const pair = both && part.includes(".") ? [part, otherSide(part)] : [part];
  return {
    value: (pose) => read(pose, part, axis),
    ends: rig.bounds(part, axis),
    go: (pose, target) =>
      rig.glide(
        pose,
        pair.map((joint) => [joint, axis, target]),
      ),
  };
}
