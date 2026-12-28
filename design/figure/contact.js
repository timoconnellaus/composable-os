/** Parts of the body that would pass through each other. Each part is a round-ended rod. */

import { BODIES } from "./body.js";
import { fingerBend, footPoints, thumbPoints } from "./frames.js";
import { add, distance, mix, place, rz, scale, sub, turnVec } from "./math.js";
import { headShape, onSpine, slices } from "./trunk.js";

const OFTEN = 0.011;

/** The rods for a pose. Radii are a little under the skin, since flesh gives. */
export function rods(body, f) {
  const k = body.flesh;
  const out = {};
  const rod = (name, a, b, r) => {
    out[name] = { a, b, r, middle: mix(a, b, 0.5), half: distance(a, b) / 2 };
  };
  const at = onSpine(body, f);
  slices(body).forEach(({ name, bone, x, y, z, r }, i) => {
    rod(`${name}#${i}`, at(bone, -x, y, z), at(bone, x, y, z), r * 0.96);
  });
  const { skull, face } = headShape(body);
  const middle = ([y, z]) => at("head", 0, y, z);
  rod("head#skull", middle(skull.a), middle(skull.b), skull.r * 0.96);
  rod("head#face", middle(face.a), middle(face.b), (face.ra + face.rb) / 2);
  rod("neck", place(f.neck0, [0, 0.02, 0]), place(f.head, [0, 0, 0]), k.neck * 0.9);
  for (const side of ["left", "right"]) limbRods(body, f, side, rod);
  return out;
}

function limbRods(body, f, side, rod) {
  const s = side === "left" ? 1 : -1;
  const k = body.flesh;
  const at = (name) => f[`${side}.${name}`];
  const down = (frame, y, x = 0, z = 0) => place(frame, [s * x, -y, z]);
  const arm = at("arm");
  rod(`${side}.arm`, down(arm, body.upperArm * 0.42), down(arm, body.upperArm), 0.04 * k.arm);
  const fore = at("forearm");
  rod(`${side}.forearm`, down(fore, 0.03), down(fore, body.forearm), 0.031 * k.forearm);
  const hand = at("hand");
  const l = body.hand.length;
  const w = body.hand.breadth / 0.088;
  const { grip, thumb } = hands.get(f)?.[side] ?? { grip: 0, thumb: 0 };
  const [first, second, third] = fingerBend(grip);
  const bent = (deg) => turnVec(rz(-s * deg), [0, -1, 0]);
  [0.022, -0.02].forEach((across, i) => {
    const z = across * w;
    rod(`${side}.palm#${i}`, down(hand, 0.02, 0, z * 0.7), down(hand, 0.47 * l, 0, z), 0.018 * w);
    const knuckle = [0, -0.49 * l, z];
    const middle = add(knuckle, scale(bent(first), 0.2 * l));
    const end = add(middle, scale(bent(first + second), 0.13 * l));
    const tip = add(end, scale(bent(first + second + third), 0.08 * l));
    rod(`${side}.fingers#${i}`, place(hand, knuckle), place(hand, middle), 0.014 * w);
    rod(`${side}.fingers#${i}end`, place(hand, middle), place(hand, tip), 0.013 * w);
  });
  const points = thumbPoints(body, thumb).map(([x, y, z]) => down(hand, y, x, z));
  rod(`${side}.thumb`, points[1], points[3], 0.0105 * w);
  const thigh = at("thigh");
  rod(
    `${side}.thigh`,
    down(thigh, body.thigh * 0.4),
    down(thigh, body.thigh * 0.96),
    0.067 * k.thigh,
  );
  /* the seat and hip, for hands and heels */
  rod(
    `${side}.hip`,
    place(f.pelvis, [s * 0.055, 0.05, -0.055]),
    down(thigh, 0.09, 0.012, -0.036),
    0.066 * k.glute,
  );
  rod(
    `${side}.groin`,
    down(thigh, 0, 0.012),
    down(thigh, body.thigh * 0.45, 0.006),
    0.078 * k.thigh,
  );
  const shin = at("shin");
  rod(`${side}.shin`, down(shin, 0.04, 0, -0.01), down(shin, body.shin * 0.55, 0, -0.01), 0.048);
  rod(`${side}.ankle`, down(shin, body.shin * 0.55), down(shin, body.shin), 0.033);
  const foot = at("foot");
  const p = footPoints(body);
  [-0.02, 0.022].forEach((x, i) => {
    rod(
      `${side}.foot#${i}`,
      place(foot, [s * x * 0.3, p.sole + 0.03, p.heel + 0.03]),
      place(foot, [s * x, p.ballY + 0.006, p.ball - 0.01]),
      0.026,
    );
    rod(
      `${side}.toes#${i}`,
      place(at("toes"), [s * x, 0.002, 0]),
      place(at("toes"), [s * x, -0.002, p.toe - p.ball - 0.012 - 0.018 * i]),
      0.014,
    );
  });
}

const hands = new WeakMap();
/** Frames don't say how closed the hands are, so that is noted here for the finger rods. */
export function noteHands(f, joints) {
  hands.set(f, { left: joints.left.hand, right: joints.right.hand });
}

const twice = (...names) => names.flatMap((n) => [`${n}#0`, `${n}#1`]);
const ARM = [
  "arm",
  "forearm",
  ...twice("palm", "fingers"),
  "fingers#0end",
  "fingers#1end",
  "thumb",
];
const LEG = ["thigh", "shin", "ankle", ...twice("foot", "toes")];
const HIP = ["hip", "groin"];
const TRUNK = [
  ...slices(BODIES.man).map(({ name }, i) => `${name}#${i}`),
  "head#skull",
  "head#face",
  "neck",
];

/** The plain name of a rod: no side, no number. */
const plain = (name) => name.split(".").at(-1).split("#")[0];

/** How far two parts may press into each other before it counts (metres). */
const GIVE = {
  "arm shoulders": 0.045,
  "arm chest": 0.04,
  "arm ribs": 0.03,
  "arm neck": 0.03,
  "arm head": 0.03,
  "forearm chest": 0.02,
  "thigh belly": 0.05,
  "thigh ribs": 0.04,
  "thigh chest": 0.03,
  "thigh thigh": 0.03,
  "foot hip": 0.03,
  "foot groin": 0.03,
  "ankle hip": 0.03,
  "arm thigh": 0.03,
  "arm shin": 0.022,
};

/** Every pair worth checking, with how much it may give. */
export const PAIRS = (() => {
  const list = [];
  const pair = (a, b) => {
    const [x, y] = [plain(a), plain(b)];
    list.push([a, b, GIVE[`${x} ${y}`] ?? GIVE[`${y} ${x}`] ?? OFTEN]);
  };
  for (const s of ["left", "right"]) {
    const other = s === "left" ? "right" : "left";
    for (const a of ARM) {
      for (const t of TRUNK) pair(`${s}.${a}`, t);
      for (const o of [s, other]) for (const l of [...HIP, ...LEG]) pair(`${s}.${a}`, `${o}.${l}`);
    }
    for (const l of LEG) {
      for (const t of TRUNK) if (!(l === "thigh" && plain(t) === "pelvis")) pair(`${s}.${l}`, t);
    }
    for (const l of LEG.slice(2)) for (const h of HIP) pair(`${s}.${l}`, `${s}.${h}`);
    for (const l of LEG.slice(1)) for (const h of HIP) pair(`${s}.${l}`, `${other}.${h}`);
    for (const a of ARM.slice(2)) pair(`${s}.${a}`, `${s}.arm`);
  }
  for (const a of ARM) for (const b of ARM) pair(`left.${a}`, `right.${b}`);
  for (const a of LEG) for (const b of LEG) pair(`left.${a}`, `right.${b}`);
  return list;
})();

/** Shortest distance between two line pieces. */
export function gap(p1, q1, p2, q2) {
  const d1 = sub(q1, p1);
  const d2 = sub(q2, p2);
  const r = sub(p1, p2);
  const a = d1[0] * d1[0] + d1[1] * d1[1] + d1[2] * d1[2] || 1e-12;
  const e = d2[0] * d2[0] + d2[1] * d2[1] + d2[2] * d2[2] || 1e-12;
  const f = d2[0] * r[0] + d2[1] * r[1] + d2[2] * r[2];
  const c = d1[0] * r[0] + d1[1] * r[1] + d1[2] * r[2];
  const b = d1[0] * d2[0] + d1[1] * d2[1] + d1[2] * d2[2];
  const det = a * e - b * b;
  let s = det > 1e-12 ? Math.min(1, Math.max(0, (b * f - c * e) / det)) : 0;
  let t = (b * s + f) / e;
  if (t < 0) {
    t = 0;
    s = Math.min(1, Math.max(0, -c / a));
  } else if (t > 1) {
    t = 1;
    s = Math.min(1, Math.max(0, (b - c) / a));
  }
  return Math.hypot(
    r[0] + d1[0] * s - d2[0] * t,
    r[1] + d1[1] * s - d2[1] * t,
    r[2] + d1[2] * s - d2[2] * t,
  );
}

const PART_WORDS = {
  shoulders: "chest",
  ribs: "ribs",
  palm: "hand",
  arm: "upper arm",
  shin: "calf",
  groin: "thigh",
  pelvis: "hips",
};

function words(a, b) {
  const [sa, na] = a.includes(".") ? a.split(".") : ["", a];
  const [sb, nb] = b.includes(".") ? b.split(".") : ["", b];
  const name = (n) => PART_WORDS[plain(n)] ?? plain(n);
  const meet = ["fingers", "toes"].includes(plain(na)) ? "meet" : "meets";
  if (sb === "") return `The ${name(na)} ${meet} the ${name(nb)}`;
  if (sa === sb) return `The ${name(na)} ${meet} the ${name(nb)} on the same side`;
  return `The ${sa} ${name(na)} ${meet} the ${sb} ${name(nb)}`;
}

/** True when two rods are too far apart to touch, by the balls that hold them. */
const apart = (x, y, room) => {
  const far = room + x.half + y.half;
  const dx = x.middle[0] - y.middle[0];
  const dy = x.middle[1] - y.middle[1];
  const dz = x.middle[2] - y.middle[2];
  return dx * dx + dy * dy + dz * dz > far * far;
};

/** Every pair of parts that press further into each other than flesh allows. */
export function overlaps(body, f) {
  const parts = rods(body, f);
  const found = [];
  for (const [a, b, give] of PAIRS) {
    const x = parts[a];
    const y = parts[b];
    const room = x.r + y.r - give;
    if (apart(x, y, room)) continue;
    const over = room - gap(x.a, x.b, y.a, y.b);
    if (over > 1e-7) found.push({ joint: a, axis: "contact", with: b, over, why: words(a, b) });
  }
  return found;
}
