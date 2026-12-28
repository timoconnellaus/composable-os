/**
 * How far out the drawn body reaches, measured once from the mesh. Each part is kept two ways: as
 * points on its surface, and as a map of its radius around and along its bone.
 */

import { frames } from "./frames.js";
import { HANGERS } from "./hang.js";
import { clamp, distance, inside, place, ramp, ry } from "./math.js";
import { bend, meshOf, strongest } from "./mesh.js";
import { standing } from "./stance.js";

const AROUND = 28;
/** Not near enough to a part to matter. */
const FAR = -1;
const STEP = 0.0125;
/** The twist of a forearm is shared along it. */
const twistShare = (t, long) => clamp((t / long - 0.1) / 0.8, 0, 1);

const PART = [
  [/arm\d$/, "arm"],
  [/fore\d$/, "forearm"],
  [/(hand|f\d-\d)$/, "hand"],
  [/thigh\d$/, "thigh"],
  [/shin$/, "shin"],
  [/foot$/, "foot"],
  [/toes$/, "toes"],
  [/^(head|neck1)$/, "head"],
];
/** Which part a hanger belongs to, such as "left.arm", or "trunk". */
export function partOf(hanger) {
  const part = PART.find(([like]) => like.test(hanger))?.[1];
  if (!part) return "trunk";
  return hanger.includes(".") ? `${hanger.split(".")[0]}.${part}` : part;
}

/** How close together the points are kept, and how far down the bone they start. */
const POINTS = {
  arm: [0.026, 0.155],
  forearm: [0.018, 0.02],
  hand: [0.0125, -1],
  thigh: [0.028, 0.15],
  shin: [0.022, 0.02],
  foot: [0.015, -1],
  toes: [0.011, -1],
  head: [0.03, -1],
  trunk: [0.035, -1],
};

const SPINE = ["pelvis", "low0", "low1", "low2", "up0", "up1", "up2", "up3"];
const kept = new Map();

/** @param {import("./body.js").Body} body */
export function shapeOf(body) {
  if (!kept.has(body.id)) kept.set(body.id, measure(body));
  return kept.get(body.id);
}

function measure(body) {
  const mesh = meshOf(body);
  const { rest } = mesh;
  const hands = { grip: rest.grip, thumb: rest.thumb };
  const joints = { ...rest.joints };
  for (const side of ["left", "right"]) joints[side] = { ...joints[side], hand: hands };
  const still = posed(mesh, { f: rest.f, joints });
  /* the trunk is measured with the arms down, since the skin at its sides follows the arms, and the
     thigh both straight and bent, since its top changes shape */
  const down = posed(mesh, angled(body, {}));
  const bent = posed(mesh, angled(body, { hip: 95, knee: 90 }));
  const wide = posed(mesh, angled(body, { hip: 60, knee: 90 }, 45));
  const stances = (part) => {
    if (part === "trunk") return [down];
    return part.endsWith("thigh") ? [still, bent, wide] : [still];
  };
  const { at } = still;
  const owner = new Array(mesh.total);
  for (let i = 0; i < mesh.count; i++) owner[i] = strongest(mesh, i);
  for (const { at: first, count, ends } of mesh.shells) {
    for (let i = 0; i < count; i++) owner[first + i] = owner[ends[i * 2]];
  }
  const index = [...mesh.seen];
  for (const { index: own, at: first } of mesh.shells) for (const i of own) index.push(i + first);

  const long = { arm: body.upperArm, forearm: body.forearm, thigh: body.thigh, shin: body.shin };
  /** A point in a part's own terms: along the bone, and across it. */
  const local = (part, f, turn, p) => {
    if (part === "trunk") return [p[1], p[0], p[2]];
    const [x, y, z] = inside(f[part], p);
    const name = part.split(".").at(-1);
    if (name === "foot" || name === "toes") return [z, x, y + (name === "foot" ? 0.045 : 0)];
    if (name === "head") return [y, x, z - 0.005];
    if (name !== "forearm") return [-y, x, z];
    const side = part.startsWith("left") ? 1 : -1;
    const [a, , b] = untwist(x, z, side * turn * twistShare(-y, body.forearm));
    return [-y, a, b];
  };

  const clouds = {};
  const seen = new Uint8Array(mesh.total);
  const sums = {};
  for (let i = 0; i < index.length; i += 3) {
    const corners = [index[i], index[i + 1], index[i + 2]];
    const names = corners.map((v) => partOf(owner[v].name));
    const part = names[1] === names[2] ? names[1] : names[0];
    if (part.startsWith("right")) continue;
    sums[part] ??= stances(part).map(() => []);
    for (const [i, stance] of stances(part).entries()) {
      spread(corners.map(stance.at), (p) => {
        sums[part][i].push(local(part, stance.f, rest.joints.left.forearm.turn, p));
      });
    }
    for (const v of corners) {
      if (seen[v]) continue;
      seen[v] = 1;
      const own = partOf(owner[v].name);
      if (own.startsWith("right") || (!own.includes(".") && at(v)[0] < 0)) continue;
      clouds[own] ??= [];
      const [gap, from] = POINTS[own.split(".").at(-1)];
      const p = at(v);
      if (long[own.split(".").at(-1)] && local(own, rest.f, 0, p)[0] < from) continue;
      if (clouds[own].some((q) => distance(q.p, p) < gap)) continue;
      const hanger = HANGERS.indexOf(owner[v].name);
      const down = /arm|thigh/.test(own) ? local(own, rest.f, 0, p)[0] : 1;
      const soft = 1 - (own.endsWith("arm") ? ramp(down, 0.16, 0.22) : ramp(down, 0.17, 0.3));
      clouds[own].push({ p, hanger, on: inside(mesh.hung[hanger], p), soft });
    }
  }
  /* the right side is the left in a mirror, so that both sides stop at the same places */
  const maps = {};
  for (const [part, list] of Object.entries(sums)) {
    maps[part] = mapOf(list);
    const other = flipMap(maps[part]);
    if (part.startsWith("left")) maps[twin(part)] = other;
    else
      maps[part].radius.forEach((r, i, all) => {
        all[i] = Math.max(r, other.radius[i]);
      });
  }
  for (const [part, cloud] of Object.entries(clouds)) {
    const other = cloud.map(({ hanger, on: [x, y, z], soft }) => ({
      hanger: HANGERS.indexOf(twin(HANGERS[hanger])),
      on: [-x, y, z],
      soft,
    }));
    if (part.startsWith("left")) clouds[twin(part)] = other;
    else cloud.push(...other);
  }
  return { body, mesh, clouds, maps, fingers: fingerRods(mesh) };
}

const twin = (name) => name.replace("left", "right");

const flipMap = (map) => ({
  ...map,
  radius: map.radius.map((_, i, all) => {
    const around = i % AROUND;
    return all[i - around + ((AROUND - around) % AROUND)];
  }),
});

/** A mesh in a pose: its frames and where each point is. */
function posed(mesh, { f, joints }) {
  const { position } = bend(mesh, f, joints);
  return { f, at: (i) => [position[i * 3], position[i * 3 + 1], position[i * 3 + 2]] };
}

function angled(body, bends, out = 0) {
  const pose = standing();
  pose.root.position = [0, 0, 0];
  for (const [joint, bend] of Object.entries(bends)) {
    for (const side of ["left", "right"]) pose.joints[side][joint].bend = bend;
  }
  for (const side of ["left", "right"]) pose.joints[side].hip.out = out;
  return { f: frames(body, pose), joints: pose.joints };
}

/** Points all over a triangle, under a centimetre apart. */
function spread([a, b, c], each) {
  const n = Math.max(1, Math.ceil(Math.max(distance(a, b), distance(b, c)) / 0.009));
  for (let u = 0; u <= n; u++) {
    for (let v = 0; v <= n - u; v++) {
      const w = n - u - v;
      each([0, 1, 2].map((k) => (a[k] * u + b[k] * v + c[k] * w) / n));
    }
  }
}

const untwist = (x, z, deg) => {
  const m = ry(-deg);
  return [m[0] * x + m[2] * z, 0, m[6] * x + m[8] * z];
};

/**
 * The radius in each cell, the larger where there are several stances; empty cells are filled
 * from their neighbours.
 */
function mapOf(stances) {
  const list = stances.flat();
  let low = Number.POSITIVE_INFINITY;
  let high = Number.NEGATIVE_INFINITY;
  for (const [t] of list) {
    low = Math.min(low, t);
    high = Math.max(high, t);
  }
  const rows = Math.max(2, Math.ceil((high - low) / STEP));
  const step = (high - low) / rows;
  /* the middle line: halfway between front and back */
  const ends = Array.from({ length: rows }, () => [9, -9]);
  for (const [t, , z] of list) {
    const row = ends[Math.min(rows - 1, Math.floor((t - low) / step))];
    row[0] = Math.min(row[0], z);
    row[1] = Math.max(row[1], z);
  }
  const middle = ends.map(([a, b], i) => (a > b ? (ends[i - 1]?.[0] ?? 0) : (a + b) / 2));
  const radius = new Float64Array(rows * AROUND);
  for (const own of stances) {
    const cells = own.map(([t, x, z]) => {
      const row = Math.min(rows - 1, Math.floor((t - low) / step));
      const dz = z - centre(middle, (t - low) / step - 0.5);
      const around = Math.round((Math.atan2(x, dz) / (2 * Math.PI)) * AROUND + AROUND) % AROUND;
      return [row * AROUND + around, Math.hypot(x, dz)];
    });
    /* cloth and the skin under its hem share cells, so count only what is further out than usual */
    const usual = means(radius.length, cells);
    const outer = means(
      radius.length,
      cells.filter(([cell, r]) => r >= usual[cell] - 1e-9),
    );
    outer.forEach((r, i) => {
      radius[i] = Math.max(radius[i], r);
    });
  }
  for (let left = AROUND * rows; left > 0 && radius.includes(0); left--) {
    const was = Float64Array.from(radius);
    for (let i = 0; i < was.length; i++) {
      if (was[i]) continue;
      const row = Math.floor(i / AROUND) * AROUND;
      const near = [
        row + ((i + 1) % AROUND),
        row + ((i + AROUND - 1) % AROUND),
        i - AROUND,
        i + AROUND,
      ];
      const full = near.map((n) => was[n]).filter(Boolean);
      if (full.length) radius[i] = full.reduce((a, b) => a + b, 0) / full.length;
    }
  }
  const most = Math.max(...radius) + 0.002;
  return { low, high, step, rows, middle: Float64Array.from(middle), radius, most };
}

function means(size, cells) {
  const total = new Float64Array(size);
  const count = new Float64Array(size);
  for (const [cell, r] of cells) {
    total[cell] += r;
    count[cell]++;
  }
  return total.map((sum, i) => (count[i] ? sum / count[i] : 0));
}

function centre(middle, row) {
  const at = clamp(row, 0, middle.length - 1);
  const i = Math.min(middle.length - 2, Math.floor(at));
  return middle[i] + (middle[i + 1] - middle[i]) * (at - i);
}

/** How deep a point given along and across a part lies under its surface; below zero is outside. */
export function depthIn({ low, high, step, rows, middle, radius, most }, t, x, z) {
  if (t < low || t > high) return FAR;
  const at = clamp((t - low) / step - 0.5, 0, rows - 1);
  const dz = z - centre(middle, at);
  if (x * x + dz * dz > most * most) return FAR;
  const row = Math.min(rows - 2, Math.floor(at));
  const share = at - row;
  const turn = (Math.atan2(x, dz) / (2 * Math.PI)) * AROUND + AROUND;
  const a = Math.floor(turn) % AROUND;
  const b = (a + 1) % AROUND;
  const by = turn - Math.floor(turn);
  const i = row * AROUND;
  const j = i + AROUND;
  const near = radius[i + a] * (1 - by) + radius[i + b] * by;
  const far = radius[j + a] * (1 - by) + radius[j + b] * by;
  const deep = near + (far - near) * share - Math.sqrt(x * x + dz * dz);
  return Math.min(deep, t - low, high - t);
}

/** A test for how deep any point is in one part of a posed body. */
export function deepIn({ body, maps, mesh }, part, f, joints) {
  const map = maps[part];
  if (part === "trunk") return inTrunk(map, mesh.rest.f, f);
  const { o, m } = f[part];
  const [side, name] = part.includes(".") ? part.split(".") : ["", part];
  const s = side === "left" ? 1 : -1;
  return (p) => {
    const dx = p[0] - o[0];
    const dy = p[1] - o[1];
    const dz = p[2] - o[2];
    const x = m[0] * dx + m[3] * dy + m[6] * dz;
    const y = m[1] * dx + m[4] * dy + m[7] * dz;
    const z = m[2] * dx + m[5] * dy + m[8] * dz;
    if (name === "foot") return depthIn(map, z, x, y + 0.045);
    if (name === "toes") return depthIn(map, z, x, y);
    if (name === "head") return depthIn(map, y, x, z - 0.005);
    if (name !== "forearm") return depthIn(map, -y, x, z);
    if (-y < map.low || -y > map.high) return FAR;
    const [a, , b] = untwist(x, z, s * joints[side].forearm.turn * twistShare(-y, body.forearm));
    return depthIn(map, -y, a, b);
  };
}

/** The trunk bends, so a point is taken back to the straight trunk by the spine bone beside it. */
function inTrunk(map, rest, f) {
  const bones = SPINE.map((name, i) => ({
    now: f[name],
    o: rest[name].o,
    from: i ? rest[name].o[1] - 0.012 : Number.NEGATIVE_INFINITY,
    to: SPINE[i + 1] ? rest[SPINE[i + 1]].o[1] + 0.012 : Number.POSITIVE_INFINITY,
  }));
  return (p) => {
    let best = FAR;
    for (const { now, o, from, to } of bones) {
      const [x, y, z] = inside(now, p);
      const high = y + o[1];
      if (high < from || high > to) continue;
      best = Math.max(best, depthIn(map, high, x + o[0], z + o[2]));
    }
    return best;
  };
}

/** Rods for the bones of each hand, for one hand against the other. */
function fingerRods({ rest }) {
  const wide = rest.f["left.hand"]
    ? Math.abs(rest.fingers.left[0][0][2] - rest.fingers.left[3][0][2])
    : 0;
  return { finger: wide * 0.165, palm: wide * 0.27, heel: wide * 0.38 };
}

/** Where a cloud's points are now. */
export const placed = (cloud, hung) => cloud.map(({ hanger, on }) => place(hung[hanger], on));
