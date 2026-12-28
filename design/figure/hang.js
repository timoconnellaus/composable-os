/**
 * The frames the skin hangs on: the rig's own bones, plus some between them so that a twist spreads
 * along a limb, and the fingers.
 */

import { fingerBend } from "./frames.js";
import {
  about,
  cross,
  degrees,
  dot,
  inside,
  length,
  mix,
  mul,
  place,
  ry,
  rz,
  scale,
  step,
  sub,
  swing,
  transpose,
  turnVec,
} from "./math.js";

const DOWN = [0, -1, 0];
const unit = (v) => scale(v, 1 / length(v));
const MIDDLE = [
  ...["pelvis", "low0", "low1", "low2"],
  ...["up0", "up1", "up2", "up3", "neck0", "neck1", "head"],
];
/** Each limb frame and the one it follows. */
const LIMB = {
  collar: "up2",
  blade: "collar",
  arm0: "blade",
  arm1: "arm0",
  arm2: "arm1",
  fore0: "arm2",
  fore1: "fore0",
  fore2: "fore1",
  hand: "fore2",
  "f2-1": "hand",
  "f2-2": "f2-1",
  "f2-3": "f2-2",
  "f3-1": "hand",
  "f3-2": "f3-1",
  "f3-3": "f3-2",
  "f4-1": "hand",
  "f4-2": "f4-1",
  "f4-3": "f4-2",
  "f5-1": "hand",
  "f5-2": "f5-1",
  "f5-3": "f5-2",
  "f1-1": "hand",
  "f1-2": "f1-1",
  "f1-3": "f1-2",
  thigh0: "pelvis",
  thigh1: "thigh0",
  thigh2: "thigh1",
  shin: "thigh2",
  foot: "shin",
  toes: "foot",
};

/** Every frame's name, in the order the skin counts them. */
export const HANGERS = [
  ...MIDDLE,
  ...["left", "right"].flatMap((s) => Object.keys(LIMB).map((n) => `${s}.${n}`)),
];
export const hangerAt = Object.fromEntries(HANGERS.map((name, i) => [name, i]));

const FOLLOWS = HANGERS.map((name, i) => {
  if (!name.includes(".")) return i - 1;
  const [side, part] = name.split(".");
  return hangerAt[LIMB[part]] ?? hangerAt[`${side}.${LIMB[part]}`];
});

/** How a limb has swung and twisted since rest, able to give back only a share of the twist. */
function untwisted(parent0, child0, parent, child) {
  const before = mul(transpose(parent0.m), child0.m);
  const after = mul(transpose(parent.m), child.m);
  const way = turnVec(after, DOWN);
  const swung = swing(turnVec(before, DOWN), way);
  const twist = mul(mul(after, transpose(before)), transpose(swung));
  const across = Math.abs(way[0]) < 0.8 ? [1, 0, 0] : [0, 0, 1];
  const k = dot(across, way);
  const u = across.map((v, i) => v - k * way[i]);
  const v = turnVec(twist, u);
  const angle = degrees(Math.atan2(dot(cross(u, v), way), dot(u, v)));
  const base = mul(swung, before);
  return (share) => ({ o: child.o, m: mul(parent.m, mul(about(way, angle * share), base)) });
}

const halfway = (m) => {
  const q = quaternion(m);
  q[0] += 1;
  const [w, x, y, z] = q.map((v) => v / Math.hypot(...q));
  return [
    ...[1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
    ...[2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
    ...[2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
  ];
};

/** Skin slides over the shoulder blade: it turns half as far, and stays with the shoulder joint. */
function overBlade(ribs, blade, socket) {
  const m = mul(ribs.m, halfway(mul(transpose(ribs.m), blade.m)));
  return { o: sub(socket, turnVec(m, inside(blade, socket))), m };
}

/**
 * Where every hanger is.
 * @param {object} rest frames, joints and finger places of the pose the skin was made in
 * @param {Record<string, import("./math.js").Frame>} f the rig's frames now
 * @param {Record<string, any>} joints the pose's joints now
 * @returns {import("./math.js").Frame[]}
 */
export function hangers(rest, f, joints) {
  const out = MIDDLE.map((name) => f[name]);
  for (const side of ["left", "right"]) {
    const s = side === "left" ? 1 : -1;
    const now = (name) => f[`${side}.${name}`];
    const old = (name) => rest.f[`${side}.${name}`];
    const j = joints[side];
    const arm = untwisted(old("blade"), old("arm"), now("blade"), now("arm"));
    out.push(now("collar"), overBlade(f.up2, now("blade"), now("arm").o));
    out.push(arm(0.25), arm(0.6), now("arm"));
    const [turn0, turn] = [rest.joints[side].forearm.turn, j.forearm.turn];
    for (const share of [0, 0.5, 1]) {
      out.push(step(now("forearm"), [0, 0, 0], ry(s * (turn0 + (turn - turn0) * share))));
    }
    out.push(now("hand"), ...fingers(rest, now("hand"), side, j.hand));
    const thigh = untwisted(rest.f.pelvis, old("thigh"), f.pelvis, now("thigh"));
    out.push(thigh(0.3), thigh(0.7), now("thigh"), now("shin"), now("foot"), now("toes"));
  }
  return out;
}

/** Which way each of the left thumb's bones points when it is shut round a bar or a fist. */
const THUMB_SHUT = [
  [-0.92, -0.35, 0.18],
  [-0.5, -0.81, -0.3],
  [-0.05, -0.76, -0.65],
];

/** Four fingers and the thumb: 15 frames, from how curled the hand is. */
export function fingers(rest, hand, side, { grip, thumb }) {
  const s = side === "left" ? 1 : -1;
  const at = rest.fingers[side];
  const bends = fingerBend(grip - rest.grip);
  const out = [];
  for (const finger of at.slice(0, 4)) {
    let here = hand;
    finger.forEach((from, i) => {
      here = step(here, from, rz(-s * bends[i]));
      out.push(here);
    });
  }
  const closed = (thumb - rest.thumb) / (100 - rest.thumb);
  let o = place(hand, at[4][0]);
  for (let i = 0; i < 3; i++) {
    const open = unit(at[4][Math.min(i + 1, 2)]);
    const [x, y, z] = THUMB_SHUT[i];
    const m = mul(hand.m, swing(open, unit(mix(open, [s * x, y, z], closed))));
    out.push({ o, m });
    if (i < 2) o = place({ o, m }, at[4][i + 1]);
  }
  return out;
}

/**
 * The motion of every hanger from rest to now, as dual quaternions: 8 numbers each. They blend
 * without the pinching that blended matrices give where a joint bends or twists far.
 */
export function motions(rest, now) {
  const out = new Float64Array(rest.length * 8);
  for (let b = 0; b < rest.length; b++) {
    const m = mul(now[b].m, transpose(rest[b].m));
    const t = sub(now[b].o, turnVec(m, rest[b].o));
    let q = quaternion(m);
    const parent = FOLLOWS[b] * 8;
    if (parent >= 0) {
      const same = q.reduce((sum, v, i) => sum + v * out[parent + i], 0);
      if (same < 0) q = q.map((v) => -v);
    }
    const [w, x, y, z] = q;
    out.set(q, b * 8);
    out[b * 8 + 4] = -0.5 * (t[0] * x + t[1] * y + t[2] * z);
    out[b * 8 + 5] = 0.5 * (t[0] * w + t[1] * z - t[2] * y);
    out[b * 8 + 6] = 0.5 * (-t[0] * z + t[1] * w + t[2] * x);
    out[b * 8 + 7] = 0.5 * (t[0] * y - t[1] * x + t[2] * w);
  }
  return out;
}

function quaternion(m) {
  const trace = m[0] + m[4] + m[8];
  if (trace > 0) {
    const s = 0.5 / Math.sqrt(trace + 1);
    return [0.25 / s, (m[7] - m[5]) * s, (m[2] - m[6]) * s, (m[3] - m[1]) * s];
  }
  if (m[0] > m[4] && m[0] > m[8]) {
    const s = 2 * Math.sqrt(1 + m[0] - m[4] - m[8]);
    return [(m[7] - m[5]) / s, 0.25 * s, (m[1] + m[3]) / s, (m[2] + m[6]) / s];
  }
  if (m[4] > m[8]) {
    const s = 2 * Math.sqrt(1 + m[4] - m[0] - m[8]);
    return [(m[2] - m[6]) / s, (m[1] + m[3]) / s, 0.25 * s, (m[5] + m[7]) / s];
  }
  const s = 2 * Math.sqrt(1 + m[8] - m[0] - m[4]);
  return [(m[3] - m[1]) / s, (m[2] + m[6]) / s, (m[5] + m[7]) / s, 0.25 * s];
}
