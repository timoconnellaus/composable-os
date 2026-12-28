/**
 * Parts of the body that would pass through each other. It works from the drawn body, clothes and
 * all: points on one part's surface may not go under another part's surface.
 */

import { HANGERS, hangerAt, hangers } from "./hang.js";
import { distance, mix, place, sub } from "./math.js";
import { deepIn, placed, shapeOf } from "./shape.js";

/** Parts stop this far short of each other (metres), which covers what the measuring leaves out. */
const SHORT = 0.005;
/** Soft parts may press this far in near the shoulder or hip, where flesh gives way, and all along. */
const GIVE = {
  "arm trunk": [0.045, 0.004],
  "thigh trunk": [0.05, 0],
  "forearm trunk": [0, -0.0025],
  "thigh thigh": [0.034, 0.012],
};

const HARD = [0, 0];

/** Every pair worth checking: the part whose points are tried, the part they may not enter. */
export const PAIRS = (() => {
  const list = [];
  const pair = (a, b) => {
    const kind = [a, b].map((name) => name.split(".").at(-1)).join(" ");
    list.push([a, b, GIVE[kind] ?? HARD]);
  };
  for (const s of ["left", "right"]) {
    const o = s === "left" ? "right" : "left";
    const both = (...names) => names.flatMap((name) => [`${s}.${name}`, `${o}.${name}`]);
    const legs = both("thigh", "shin", "foot", "toes");
    for (const to of ["trunk", "head", ...legs, `${o}.forearm`, ...both("arm")]) {
      pair(`${s}.hand`, to);
    }
    for (const to of ["trunk", "head", ...legs, `${o}.arm`]) pair(`${s}.forearm`, to);
    for (const to of ["trunk", "head", ...legs]) pair(`${s}.arm`, to);
    for (const part of ["foot", "toes"]) {
      for (const to of ["trunk", "head", ...both("thigh"), `${o}.shin`]) pair(`${s}.${part}`, to);
    }
    for (const to of ["trunk", "head", `${o}.thigh`]) pair(`${s}.shin`, to);
    for (const to of ["trunk", "head"]) pair(`${s}.thigh`, to);
  }
  for (const part of ["hand", "forearm", "arm", "thigh", "shin", "foot", "toes"]) {
    pair(`left.${part}`, `right.${part}`);
    pair(`right.${part}`, `left.${part}`);
  }
  pair("left.toes", "right.foot");
  pair("right.toes", "left.foot");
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

/** Lines down the middle of each part, and how far from them its surface can be. */
function cores(body, f) {
  const out = {
    trunk: [
      [f.pelvis.o, f.low2.o, 0.21],
      [f.low2.o, f.up3.o, 0.24],
    ],
    head: [[f.neck1.o, place(f.head, [0, body.head.height * 0.4, 0]), 0.13]],
  };
  const { ankleHeight, foot } = body;
  for (const s of ["left", "right"]) {
    const at = (name) => f[`${s}.${name}`];
    const down = (name, y) => place(at(name), [0, -y, 0]);
    out[`${s}.arm`] = [[at("arm").o, at("forearm").o, 0.085]];
    out[`${s}.forearm`] = [[at("forearm").o, at("hand").o, 0.065]];
    out[`${s}.hand`] = [[at("hand").o, down("hand", body.hand.length * 0.6), 0.1]];
    out[`${s}.thigh`] = [[at("thigh").o, at("shin").o, 0.13]];
    out[`${s}.shin`] = [[at("shin").o, at("foot").o, 0.085]];
    const sole = [0, -ankleHeight * 0.6, foot.length * 0.45];
    out[`${s}.foot`] = [[at("foot").o, place(at("foot"), sole), 0.085]];
    out[`${s}.toes`] = [[at("toes").o, place(at("toes"), [0, 0, foot.length * 0.2]), 0.065]];
  }
  return out;
}

const close = (a, b) => a.some(([p, q, r]) => b.some(([s, t, u]) => gap(p, q, s, t) < r + u));

const joints = new WeakMap();
/** Frames don't hold the pose's own angles, which the hands and forearms need. */
export const noteJoints = (f, of) => joints.set(f, of);

const WORDS = { arm: "upper arm", shin: "calf" };
/** The trunk's parts by how high up the spine they are. */
const HEIGHTS = [
  ["hips", "pelvis"],
  ["belly", "low1"],
  ["ribs", "up0"],
  ["chest", "up2"],
];

function words(f, a, b, cloudPoint, p) {
  const [sa, pa] = a.split(".");
  const [sb, pb] = b.includes(".") ? b.split(".") : ["", b];
  let first = WORDS[pa] ?? pa;
  if (/f1-/.test(cloudPoint)) first = "thumb";
  else if (/f\d-/.test(cloudPoint)) first = "fingers";
  const meets = first === "fingers" || first === "toes" ? "meet" : "meets";
  if (pb === "trunk") {
    const far = HEIGHTS.map(([name, bone]) => [name, distance(f[bone].o, p)]);
    const [[name]] = far.sort((x, y) => x[1] - y[1]);
    return `The ${first} ${meets} the ${name}`;
  }
  const second = WORDS[pb] ?? pb;
  if (!sb) return `The ${first} ${meets} the ${second}`;
  if (sa === sb) return `The ${first} ${meets} the ${second} on the same side`;
  return `The ${sa} ${first} ${meets} the ${sb} ${second}`;
}

/** Every pair of parts that press further into each other than flesh allows. */
export function overlaps(body, f) {
  const shape = shapeOf(body);
  const core = cores(body, f);
  const of = joints.get(f);
  const points = {};
  const tests = {};
  let hung = null;
  const found = [];
  for (const [a, b, [near, all]] of PAIRS) {
    if (!close(core[a], core[b])) continue;
    hung ??= hangers(shape.mesh.rest, f, of);
    points[a] ??= placed(shape.clouds[a], hung);
    tests[b] ??= b.endsWith("hand") ? inHand(shape, hung, b) : deepIn(shape, b, f, of);
    let worst = 0;
    let at = -1;
    points[a].forEach((p, i) => {
      const deep = tests[b](p) + SHORT - all - (near - all) * shape.clouds[a][i].soft;
      if (deep > worst) {
        worst = deep;
        at = i;
      }
    });
    if (at < 0) continue;
    const { hanger } = shape.clouds[a][at];
    const why = words(f, a, b, HANGERS[hanger], points[a][at]);
    found.push({ joint: a, axis: "contact", with: b, over: worst, why });
  }
  return found;
}

/** How deep a point is in a hand: its palm and fingers as rods, since the fingers curl. */
function inHand({ fingers: { finger, palm, heel } }, hung, part) {
  const [side] = part.split(".");
  const at = (name) => hung[hangerAt[`${side}.${name}`]];
  const rods = [];
  for (const n of [1, 2, 3, 4, 5]) {
    const [a, b, c] = [1, 2, 3].map((i) => at(`f${n}-${i}`));
    const tip = place(c, [0, -finger * 2.2, 0]);
    const wrist = at("hand").o;
    if (n > 1) rods.push([wrist, a.o, palm], [wrist, mix(wrist, a.o, 0.35), heel]);
    rods.push([a.o, b.o, n > 1 ? finger : palm], [b.o, c.o, finger], [c.o, tip, finger * 0.9]);
  }
  return (p) => Math.max(...rods.map(([a, b, r]) => r - gap(p, p, a, b)));
}

/** Lowest point of the drawn body. */
export function lowest(body, f) {
  const shape = shapeOf(body);
  const hung = hangers(shape.mesh.rest, f, joints.get(f));
  let low = Number.POSITIVE_INFINITY;
  for (const cloud of Object.values(shape.clouds)) {
    for (const [, y] of placed(cloud, hung)) low = Math.min(low, y);
  }
  return low;
}
