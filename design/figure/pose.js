/**
 * Poses, and the solver that only lets a body go where a body can. A pose is plain JSON: degrees by
 * joint and axis, plus where the pelvis is and which way it faces.
 */

import { noteHands, overlaps } from "./contact.js";
import { frames } from "./frames.js";
import { overLimits, RANGES, whyFor } from "./limits.js";

/**
 * @typedef {{ lean: number, side: number, turn: number, position: number[] }} Root
 * @typedef {{ root: Root, joints: Record<string, any> }} Pose
 * @typedef {{ why: string, joint: string, axis: string, over: number }} Broken
 * @typedef {[joint: string, axis: string, target: number]} Change
 * @typedef {{ pose: Pose, value: number, reached: boolean, stoppedBy: Broken | null }} Moved
 */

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

export const copy = (pose) => structuredClone(pose);

const partOf = (pose, joint) => {
  if (joint === "root") return pose.root;
  const [a, b] = joint.split(".");
  return b ? pose.joints[a]?.[b] : pose.joints[a];
};

export function read(pose, joint, axis) {
  const value = partOf(pose, joint)?.[axis];
  if (value === undefined) throw new Error(`No ${axis} at ${joint}`);
  return value;
}

export function write(pose, joint, axis, value) {
  partOf(pose, joint)[axis] = value;
}

export const jointNames = [
  ...MIDDLE_JOINTS,
  ...["left", "right"].flatMap((s) => SIDE_JOINTS.map((j) => `${s}.${j}`)),
];

/** The solver for one body. @param {import("./body.js").Body} body */
export function solver(body) {
  const framesOf = (pose) => {
    const f = frames(body, pose);
    noteHands(f, pose.joints);
    return f;
  };

  /** Every rule the pose breaks, worst news first being joints and then contact. */
  const broken = (pose) => {
    const limits = overLimits(body, pose.joints);
    return limits.length ? limits : overlaps(body, framesOf(pose));
  };

  /** Everything wrong with a pose, in words. @returns {Broken[]} */
  const check = (pose) =>
    [...overLimits(body, pose.joints), ...overlaps(body, framesOf(pose))].map((rule) => ({
      ...rule,
      why: whyFor(rule, rule.joint, rule.axis),
    }));

  /**
   * Moves several angles together toward their targets, in small steps, and stops where the body
   * stops. The start must be a pose the body can hold; so is every pose it returns.
   * @param {Change[]} changes
   */
  const glide = (pose, changes) => {
    const from = changes.map(([joint, axis]) => read(pose, joint, axis));
    const far = Math.max(...changes.map(([, , to], i) => Math.abs(to - from[i])));
    if (!Number.isFinite(far)) throw new Error("A target must be a number");
    const at = (t) => {
      const next = copy(pose);
      changes.forEach(([joint, axis, to], i) => {
        write(next, joint, axis, t === 1 ? to : from[i] + (to - from[i]) * t);
      });
      return next;
    };
    if (far === 0) return { pose, share: 1, stoppedBy: null };
    const steps = Math.ceil(far / 2);
    let good = 0;
    for (let i = 1; i <= steps; i++) {
      const rules = broken(at(i / steps));
      if (!rules.length) {
        good = i / steps;
        continue;
      }
      let bad = i / steps;
      let rule = rules[0];
      for (let n = 0; n < 12; n++) {
        const mid = (good + bad) / 2;
        const found = broken(at(mid));
        if (found.length) {
          bad = mid;
          rule = found[0];
        } else good = mid;
      }
      const [joint, axis] = changes[0];
      const stoppedBy = { ...rule, why: whyFor(rule, joint, axis) };
      return { pose: good ? at(good) : pose, share: good, stoppedBy };
    }
    return { pose: at(1), share: 1, stoppedBy: null };
  };

  /** Goes toward a target as far as a body can. @returns {Moved} */
  const move = (pose, joint, axis, target) => {
    const [low, high] = bounds(joint, axis);
    const to = Math.min(high, Math.max(low, target));
    const { pose: next, share, stoppedBy } = glide(pose, [[joint, axis, to]]);
    const atEnd = to !== target;
    return {
      pose: next,
      value: read(next, joint, axis),
      reached: share === 1 && !atEnd,
      stoppedBy:
        stoppedBy ?? (atEnd ? { joint, axis, over: 0, why: "The joint is at its end" } : null),
    };
  };

  const bounds = (joint, axis) => {
    const name = joint.split(".").at(-1);
    const range = RANGES[name]?.[axis];
    if (!range) throw new Error(`No ${axis} at ${joint}`);
    return [name === "elbow" ? body.elbowStraight : range[0], range[1]];
  };

  /** How far an angle can go each way right now. */
  const range = (pose, joint, axis) =>
    bounds(joint, axis).map((to) => move(pose, joint, axis, to).value);

  /**
   * Turns any data into a pose the body can hold. Missing or bad numbers fall back to standing, and
   * a pose that breaks a rule is approached from standing until each joint stops.
   * @returns {{ pose: Pose, changed: boolean }}
   */
  const load = (data) => {
    const wanted = tidy(data);
    if (!broken(wanted).length) return { pose: wanted, changed: false };
    let pose = { ...standing(), root: wanted.root };
    if (broken(pose).length) throw new Error("The standing pose breaks a rule");
    for (let pass = 0; pass < 4; pass++) {
      for (const joint of jointNames) {
        for (const axis in RANGES[joint.split(".").at(-1)]) {
          const to = read(wanted, joint, axis);
          if (read(pose, joint, axis) !== to) pose = move(pose, joint, axis, to).pose;
        }
      }
    }
    return { pose, changed: true };
  };

  return { body, frames: framesOf, check, move, glide, range, bounds, load, broken };
}

const number = (value, fallback) =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

function tidy(data) {
  const pose = standing();
  const root = data?.root ?? {};
  for (const key of ["lean", "side", "turn"]) pose.root[key] = number(root[key], 0);
  pose.root.position = [0, 1, 0].map((at, i) => number(root.position?.[i], at));
  for (const joint of jointNames) {
    const given = data?.joints ? partOf(data, joint) : undefined;
    const kept = partOf(pose, joint);
    for (const axis in kept) kept[axis] = number(given?.[axis], kept[axis]);
  }
  return pose;
}
