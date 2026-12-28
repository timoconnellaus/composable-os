/** Dragging a hand or a foot: the limb follows, using only moves the body allows. */

import {
  armAngles,
  armDirection,
  armRotation,
  gripPoint,
  thighAngles,
  thighRotation,
} from "./frames.js";
import {
  about,
  add,
  clamp,
  cross,
  degrees,
  distance,
  dot,
  length,
  mirrorRot,
  mul,
  place,
  scale,
  sub,
  transpose,
  turnVec,
} from "./math.js";
import { copy } from "./pose.js";

const MOST = 4;
const EASY_ELBOW = armDirection(50, 55);

const LIMBS = {
  hand: {
    root: "shoulder",
    bone: "arm",
    on: "up2",
    hinge: "elbow",
    rotation: armRotation,
    angles: armAngles,
  },
  foot: {
    root: "hip",
    bone: "thigh",
    on: "pelvis",
    hinge: "knee",
    rotation: thighRotation,
    angles: thighAngles,
  },
};

/** The point that is dragged: the middle of the grip, or the middle of the foot. */
export function endPoint(body, f, side, limb) {
  if (limb === "hand") return gripPoint(body, f, side);
  return place(f[`${side}.foot`], [0, -0.5 * body.ankleHeight, 0.2 * body.foot.length]);
}

/** Turning the limb about its own length is used less than swinging it, as people do. */
const TURN_SHARE = 0.35;

/** Turns the limb about its length and swings it two ways at its root, and bends its hinge. */
function nudge(pose, side, limb, amounts) {
  const { root, hinge, rotation, angles } = LIMBS[limb];
  const next = copy(pose);
  const j = next.joints[side];
  const left = side === "left";
  let m = left ? rotation(j[root]) : mirrorRot(rotation(j[root]));
  const along = [m[1], m[4], m[7]];
  const wide = [m[0], m[3], m[6]];
  const front = [m[2], m[5], m[8]];
  const spin = add(
    scale(along, amounts[0] * TURN_SHARE),
    add(scale(wide, amounts[1]), scale(front, amounts[2])),
  );
  const size = Math.hypot(...spin);
  if (size > 1e-9) m = mul(about(scale(spin, 1 / size), size), m);
  j[root] = angles(left ? m : mirrorRot(m), j[root]);
  j[hinge].bend += amounts[3];
  return next;
}

/** Solves a 3 by 3 set of equations. */
function solve([a, b, c], v) {
  const det = dot(a, cross(b, c));
  return scale(
    add(add(scale(cross(b, c), v[0]), scale(cross(c, a), v[1])), scale(cross(a, b), v[2])),
    1 / det,
  );
}

/**
 * How natural the limb's position is; lower is better. An elbow likes to hang forward and out, and a
 * knee likes to point forward.
 */
function strain(pose, side, limb) {
  const j = pose.joints[side];
  if (limb === "foot") return j.hip.turn ** 2 + 0.5 * j.hip.out ** 2;
  const d = armDirection(j.shoulder.plane, j.shoulder.raise);
  const away = degrees(Math.acos(clamp(dot(d, EASY_ELBOW), -1, 1)));
  return away ** 2 + 0.4 * j.shoulder.turn ** 2;
}

/** Swivels the elbow or knee around the line to the hand or foot, a little toward its easy place. */
function ease(rig, pose, side, limb, here) {
  const { bone, on, root, rotation, angles } = LIMBS[limb];
  const f = rig.frames(pose);
  const line = turnVec(transpose(f[on].m), sub(here, f[`${side}.${bone}`].o));
  if (pose.joints[side][LIMBS[limb].hinge].bend < 8) return null;
  const axis = scale(line, 1 / length(line));
  const flip = (m) => (side === "left" ? m : mirrorRot(m));
  const now = strain(pose, side, limb);
  for (const by of [3, -3]) {
    const next = copy(pose);
    const j = next.joints[side];
    j[root] = angles(flip(mul(about(axis, by), flip(rotation(j[root])))), j[root]);
    if (strain(next, side, limb) < now - 1 && !rig.broken(next).length) return next;
  }
  return null;
}

/** The hinge bend that puts the hand or foot as far from the shoulder or hip as the target is. */
function bendFor(pose, side, limb, at, socket, target) {
  const { hinge } = LIMBS[limb];
  const wanted = distance(socket, target);
  const trial = copy(pose);
  let straight = 0;
  let folded = 150;
  for (let i = 0; i < 9; i++) {
    const mid = (straight + folded) / 2;
    trial.joints[side][hinge].bend = mid;
    if (distance(socket, at(trial)) > wanted) straight = mid;
    else folded = mid;
  }
  return (straight + folded) / 2;
}

/**
 * Brings a hand or foot toward a point, a few small steps at a time. Every step is a pose the body
 * can hold, so the limb slides along its limits and never goes through them.
 * @returns {{ pose: import("./pose.js").Pose, left: number, stoppedBy: object | null }}
 */
export function reach(rig, start, side, limb, target, rounds = 14) {
  const { hinge, bone } = LIMBS[limb];
  const at = (p) => endPoint(rig.body, rig.frames(p), side, limb);
  let pose = start;
  let here = at(pose);
  let left = distance(here, target);
  let best = { pose, left };
  let stoppedBy = null;
  const take = (next) => {
    const [rule] = rig.broken(next);
    if (rule) {
      stoppedBy = rule;
      return false;
    }
    pose = next;
    here = at(pose);
    left = distance(here, target);
    if (left < best.left) best = { pose, left };
    return true;
  };
  for (let round = 0; round < rounds && left > 0.001; round++) {
    const socket = rig.frames(pose)[`${side}.${bone}`].o;
    const bend = bendFor(pose, side, limb, at, socket, target) - pose.joints[side][hinge].bend;
    const unfold = clamp(bend, -MOST * 2, MOST * 2);
    if (Math.abs(unfold) > 0.05) {
      take(nudge(pose, side, limb, [0, 0, 0, unfold])) ||
        take(nudge(pose, side, limb, [0, 0, 0, unfold * 0.25]));
    }
    const probe = 1.5;
    const ways = [0, 1, 2].map((n) => {
      const amounts = [0, 0, 0, 0];
      amounts[n] = probe;
      return scale(sub(at(nudge(pose, side, limb, amounts)), here), 1 / probe);
    });
    const goal = scale(sub(target, here), Math.min(1, 0.08 / (left + 1e-9)));
    const rows = [0, 1, 2].map((r) =>
      [0, 1, 2].map((c) => ways.reduce((sum, w) => sum + w[r] * w[c], 0) + (r === c ? 4e-6 : 0)),
    );
    const pull = solve(rows, goal);
    const amounts = ways.map((w) => clamp(dot(w, pull), -MOST * 1.5, MOST * 1.5));
    if (take(nudge(pose, side, limb, [...amounts, 0]))) {
      const easier = left < 0.03 ? ease(rig, pose, side, limb, here) : null;
      if (easier) take(easier);
      continue;
    }
    /* against a limit: try each movement alone, so the limb slides along it */
    let moved = false;
    for (let n = 0; n < 3; n++) {
      const alone = [0, 0, 0, 0];
      alone[n] = amounts[n];
      const next = nudge(pose, side, limb, alone);
      if (distance(at(next), target) < left - 1e-5 && take(next)) moved = true;
    }
    const easier = ease(rig, pose, side, limb, here);
    if (easier) take(easier);
    else if (!moved) break;
  }
  return { ...best, stoppedBy: best.left > 0.02 ? stoppedBy : null };
}
