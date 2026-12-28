/**
 * The skin over the muscles. Every rod gives a distance; rods of one part melt together, a limb
 * melts into the body only near its joint, and everywhere else parts just touch. The surface is
 * drawn where the distance is zero, block by block, only where there is skin.
 */

import { clamp } from "./math.js";

const CELLS = 8;
const FAR = 9;

/** Which part each part hangs on, how softly it joins, and how far from the joint it may melt. */
const JOINS = {
  hand: ["forearm", 0.022, 0.05],
  forearm: ["arm", 0.03, 0.115],
  head: ["trunk", 0.05, 0.13],
  arm: ["trunk", 0.05, 0.15],
  foot: ["shin", 0.02, 0.075],
  shin: ["thigh", 0.035, 0.13],
  thigh: ["trunk", 0.05, 0.2],
};
const FOLD = ["head", "hand", "forearm", "arm", "foot", "shin", "thigh"];

const melt = (a, b, k) => {
  const h = k - Math.abs(a - b);
  const low = Math.min(a, b);
  return h > 0 ? low - (h * h) / (4 * k) : low;
};

/* A rod's numbers lie side by side in one array, since they are read millions of times. */
const WIDTH = 17;

/**
 * A field to draw: the rods, sorted by part, with the joints they meet at.
 * @param {import("./muscles.js").Rod[]} rods
 * @param {Record<string, number[]>} joints joint centre by part name, such as "left.arm"
 */
export function field(rods, joints) {
  const names = [...new Set(rods.map((r) => r.group))];
  const sorted = rods.map((r) => ({ ...r, part: names.indexOf(r.group) }));
  sorted.sort((a, b) => a.part - b.part);
  const softest = names.map((name) =>
    Math.max(0.05, ...rods.filter((r) => r.group === name).map((r) => r.k)),
  );
  const data = new Float64Array(sorted.length * WIDTH);
  sorted.forEach((r, i) => {
    const [dx, dy, dz] = [r.b[0] - r.a[0], r.b[1] - r.a[1], r.b[2] - r.a[2]];
    data.set(r.a, i * WIDTH);
    data.set(
      [dx, dy, dz, 1 / (dx * dx + dy * dy + dz * dz || 1e-12), r.ra, r.rb - r.ra, r.belly * 4],
      i * WIDTH + 3,
    );
    data.set([r.k, r.part, ...(r.flat ?? [0, 0, 0])], i * WIDTH + 10);
    data[i * WIDTH + 15] = r.flat ? 1 / (r.thin * r.thin) - 1 : 0;
  });
  const folds = [];
  for (const kind of FOLD) {
    const [onto, k, size] = JOINS[kind];
    names.forEach((name, i) => {
      if (name.split(".").at(-1) !== kind) return;
      const side = name.split(".")[0];
      const parent = names.indexOf(onto === "trunk" ? "trunk" : `${side}.${onto}`);
      if (parent >= 0) folds.push({ i, parent, k, size, o: joints[name] });
    });
  }
  return {
    rods: sorted,
    all: sorted.map((_, i) => i),
    reach: sorted.map((r) => softest[r.part] * 2),
    data,
    names,
    folds,
    near: new Float64Array(names.length),
    own: new Float64Array(names.length),
  };
}

/** Distance from a point to one rod's skin. */
function toRod(data, at, x, y, z) {
  const px = x - data[at];
  const py = y - data[at + 1];
  const pz = z - data[at + 2];
  const dx = data[at + 3];
  const dy = data[at + 4];
  const dz = data[at + 5];
  let t = (px * dx + py * dy + pz * dz) * data[at + 6];
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const vx = px - dx * t;
  const vy = py - dy * t;
  const vz = pz - dz * t;
  const radius = data[at + 7] + data[at + 8] * t + data[at + 9] * t * (1 - t);
  const square = vx * vx + vy * vy + vz * vz;
  const squash = data[at + 15];
  if (squash === 0) return Math.sqrt(square) - radius;
  const n = vx * data[at + 12] + vy * data[at + 13] + vz * data[at + 14];
  const wide = Math.sqrt(square + squash * n * n) + 1e-9;
  return ((wide - radius) * Math.sqrt(square)) / wide;
}

/** Distance to the skin, using only the rods given. Leaves each part's own distance in `own`. */
function sample(f, rods, x, y, z) {
  const { near, own, folds, data } = f;
  const parts = near.length;
  for (let i = 0; i < parts; i++) near[i] = FAR;
  for (let i = 0; i < rods.length; i++) {
    const at = rods[i] * WIDTH;
    const d = toRod(data, at, x, y, z);
    const part = data[at + 11];
    const now = near[part];
    const k = data[at + 10];
    const h = k - Math.abs(now - d);
    const low = Math.min(now, d);
    near[part] = h > 0 ? low - (h * h) / (4 * k) : low;
  }
  for (let i = 0; i < parts; i++) own[i] = near[i];
  for (let i = 0; i < folds.length; i++) {
    const { i: from, parent, k, size, o } = folds[i];
    const a = near[from];
    if (a >= FAR) continue;
    const ox = x - o[0];
    const oy = y - o[1];
    const oz = z - o[2];
    const w = 1 - Math.sqrt(ox * ox + oy * oy + oz * oz) / size;
    const b = near[parent];
    near[parent] = w > 0 ? melt(b, a, 0.0005 + k * w * w * (3 - 2 * w)) : Math.min(a, b);
  }
  let d = FAR;
  for (let i = 0; i < parts; i++) if (near[i] < d) d = near[i];
  return d;
}

/** The part whose own rods are nearest a point. */
export function partAt(f, p) {
  let best = FAR;
  let name = "trunk";
  f.rods.forEach((r, i) => {
    const d = toRod(f.data, i * WIDTH, p[0], p[1], p[2]);
    if (d < best) {
      best = d;
      name = r.group;
    }
  });
  return name;
}

function blocks(f, size) {
  const found = new Map();
  const wide = size * CELLS;
  f.rods.forEach((r, i) => {
    const reach = f.reach[i];
    const most = Math.max(r.ra, r.rb) + r.belly + reach;
    const round = wide * 1.02 + reach;
    const lo = [0, 1, 2].map((n) => Math.floor((Math.min(r.a[n], r.b[n]) - most) / wide));
    const hi = [0, 1, 2].map((n) => Math.floor((Math.max(r.a[n], r.b[n]) + most) / wide));
    for (let x = lo[0]; x <= hi[0]; x++)
      for (let y = lo[1]; y <= hi[1]; y++)
        for (let z = lo[2]; z <= hi[2]; z++) {
          const [cx, cy, cz] = [(x + 0.5) * wide, (y + 0.5) * wide, (z + 0.5) * wide];
          if (toRod(f.data, i * WIDTH, cx, cy, cz) > round) continue;
          const key = (x + 512) * 1048576 + (y + 512) * 1024 + z + 512;
          const block = found.get(key);
          if (block) block.rods.push(i);
          else found.set(key, { x, y, z, rods: [i] });
        }
  });
  return found;
}

const N = CELLS + 2;
const CORNERS = [0, 1, N, N + 1, N * N, N * N + 1, N * N + N, N * N + N + 1];
const EDGES = [
  [0, 1],
  [2, 3],
  [4, 5],
  [6, 7],
  [0, 2],
  [1, 3],
  [4, 6],
  [5, 7],
  [0, 4],
  [1, 5],
  [2, 6],
  [3, 7],
];

/** For each axis: the step along it, and the two across it. */
const WAYS = [
  [1, N, N * N],
  [N, N * N, 1],
  [N * N, 1, N],
];

/**
 * What was drawn last time. A block whose rods and marks have not moved is used again, so moving a
 * knee redraws a leg and not the whole body.
 */
export const memory = () => ({ rods: new Map(), marks: [], blocks: new Map() });

/** Which rods and marks have moved since the last drawing. */
function changes(f, marks, kept) {
  const rods = f.all.map((i) => {
    const id = `${f.rods[i].group} ${f.rods.slice(0, i).filter((r) => r.group === f.rods[i].group).length}`;
    const now = f.data.slice(i * WIDTH, i * WIDTH + WIDTH);
    const old = kept.rods.get(id);
    kept.rods.set(id, now);
    return !old?.every((v, n) => Math.abs(v - now[n]) < 1e-9);
  });
  const moved = marks.filter((mark, i) => {
    const old = kept.marks[i];
    return !old?.at.every((v, n) => Math.abs(v - mark.at[n]) < 1e-9);
  });
  const all = [...moved, ...moved.map((mark) => kept.marks[marks.indexOf(mark)])].filter(Boolean);
  kept.marks = marks;
  return { rods, marks: all };
}

const touches = (marks, p, slack) =>
  marks.some(({ at, r }) => Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2]) < r + slack);

/**
 * Draws the skin as triangles: one point in each cell the surface crosses, pulled onto the surface,
 * with the direction it faces taken from the field itself.
 * @param {number} size cell size in metres
 * @param {(p: number[], own: Float64Array, names: string[]) => number[]} dress two numbers a point
 * @param {object} [more]
 * @param {(p: number[], slack: number) => boolean} [more.within] leaves out whatever is outside
 * @param {ReturnType<typeof memory>} [more.kept]
 * @param {{ at: number[], r: number }[]} [more.marks] points the clothes are cut around
 */
export function skin(f, size, dress, { within, kept = memory(), marks = [] } = {}) {
  const out = { position: [], normal: [], cloth: [], index: [] };
  /* cells on a block's rim are shared, so neighbouring blocks meet at the very same points */
  const rim = new Map();
  const wide = size * CELLS;
  const joints = f.folds.map(({ o, size: r }) => ({ at: o, r }));
  const moved = changes(f, [...joints, ...marks], kept);
  const drawn = new Map();
  for (const [key, block] of blocks(f, size)) {
    const centre = [block.x, block.y, block.z].map((v) => (v + 0.5) * wide);
    if (within && !within(centre, wide * 0.87)) continue;
    const old = kept.blocks.get(key);
    const same =
      old?.rods.length === block.rods.length &&
      !block.rods.some((r) => moved.rods[r]) &&
      !touches(moved.marks, centre, wide);
    const piece = same ? old.piece : drawBlock(f, block, centre, size, dress, within);
    drawn.set(key, { rods: block.rods, piece });
    if (piece) join(out, piece, rim);
  }
  kept.blocks = drawn;
  return out;
}

/** Adds a block's piece to the whole, sharing points on the rim. */
function join(out, { points, cells, index }, rim) {
  const names = new Int32Array(cells.length);
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i];
    const seen = cell < 0 ? undefined : rim.get(cell);
    if (seen !== undefined) {
      names[i] = seen;
      continue;
    }
    names[i] = out.position.length / 3;
    if (cell >= 0) rim.set(cell, names[i]);
    const at = i * 8;
    out.position.push(points[at], points[at + 1], points[at + 2]);
    out.normal.push(points[at + 3], points[at + 4], points[at + 5]);
    out.cloth.push(points[at + 6], points[at + 7]);
  }
  for (const i of index) out.index.push(names[i]);
}

const cellName = (x, y, z) => (x + 4096) * 67108864 + (y + 4096) * 8192 + z + 4096;
const values = new Float64Array(N * N * N);
const numbers = new Int32Array(N * N * N);

/** One block's points (place, facing, cloth) and triangles, or null if there is no skin in it. */
function drawBlock(f, block, centre, size, dress, within) {
  const wide = size * CELLS;
  const middle = sample(f, block.rods, centre[0], centre[1], centre[2]);
  if (Math.abs(middle) > wide * 0.87 * 1.35 + size * 2) return null;
  const [x0, y0, z0] = [block.x, block.y, block.z].map((v) => (v * CELLS - 1) * size);
  const near = fill(f, block.rods, x0, y0, z0, size);
  if (!near) return null;
  const points = [];
  const cells = [];
  const index = [];
  const e = size * 0.35;
  numbers.fill(-1);
  for (let z = 0; z < N - 1; z++)
    for (let y = 0; y < N - 1; y++)
      for (let x = 0; x < N - 1; x++) {
        const i = x + N * (y + N * z);
        let mask = 0;
        for (let c = 0; c < 8; c++) if (values[i + CORNERS[c]] < 0) mask |= 1 << c;
        if (mask === 0 || mask === 255) continue;
        let [sx, sy, sz, n] = [0, 0, 0, 0];
        for (const [a, b] of EDGES) {
          if (((mask >> a) & 1) === ((mask >> b) & 1)) continue;
          const va = values[i + CORNERS[a]];
          const t = va / (va - values[i + CORNERS[b]]);
          sx += (a & 1) + ((b & 1) - (a & 1)) * t;
          sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
          sz += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t;
          n++;
        }
        const p = [x0 + (x + sx / n) * size, y0 + (y + sy / n) * size, z0 + (z + sz / n) * size];
        const some = near[(x >= N / 2 ? 1 : 0) + (y >= N / 2 ? 2 : 0) + (z >= N / 2 ? 4 : 0)];
        const first = across(i);
        const off = clamp(sample(f, some, p[0], p[1], p[2]), -size, size);
        for (let a = 0; a < 3; a++) p[a] -= first[a] * off;
        const g = slope(f, some, p[0], p[1], p[2], e);
        const rest = clamp(g[3], -size, size) * 0.9;
        for (let a = 0; a < 3; a++) p[a] -= g[a] * rest;
        const [on, band] = dress(p, f.own, f.names);
        numbers[i] = cells.length;
        const inner = x > 0 && y > 0 && z > 0 && x < CELLS && y < CELLS && z < CELLS;
        cells.push(
          inner ? -1 : cellName(block.x * CELLS + x, block.y * CELLS + y, block.z * CELLS + z),
        );
        points.push(p[0], p[1], p[2], g[0], g[1], g[2]);
        points.push(clamp(on, -0.05, 0.05), clamp(band, -0.05, 0.05));
      }
  for (let z = 1; z < N - 1; z++)
    for (let y = 1; y < N - 1; y++)
      for (let x = 1; x < N - 1; x++) {
        const i = x + N * (y + N * z);
        const solid = values[i] < 0;
        for (const [along, u, v] of WAYS) {
          if (solid === values[i + along] < 0) continue;
          if (within && !within([x0 + x * size, y0 + y * size, z0 + z * size], 0)) continue;
          const [a, b, c, d] = [numbers[i], numbers[i - u], numbers[i - u - v], numbers[i - v]];
          if (solid) index.push(a, b, c, a, c, d);
          else index.push(a, c, b, a, d, c);
        }
      }
  return { points, cells, index };
}

/**
 * Distances at a block's grid points, skipping corners with no skin.
 * @returns the rods that matter in each eighth of the block, or null if there is no skin
 */
function fill(f, rods, x0, y0, z0, size) {
  const half = N / 2;
  const round = size * half * 0.87;
  const lists = [];
  let inner = false;
  let outer = false;
  for (let c = 0; c < 8; c++) {
    const x1 = c & 1 ? half : 0;
    const y1 = c & 2 ? half : 0;
    const z1 = c & 4 ? half : 0;
    const cx = x0 + (x1 + half / 2) * size;
    const cy = y0 + (y1 + half / 2) * size;
    const cz = z0 + (z1 + half / 2) * size;
    const some = rods.filter(
      (r) => toRod(f.data, r * WIDTH, cx, cy, cz) < round * 1.2 + f.reach[r],
    );
    lists.push(some);
    const centre = sample(f, some, cx, cy, cz);
    const skip = Math.abs(centre) > round * 1.35 + size;
    for (let z = z1; z < z1 + half; z++)
      for (let y = y1; y < y1 + half; y++)
        for (let x = x1; x < x1 + half; x++) {
          const v = skip ? centre : sample(f, some, x0 + x * size, y0 + y * size, z0 + z * size);
          values[x + N * (y + N * z)] = v;
          if (v < 0) inner = true;
          else outer = true;
        }
  }
  return inner && outer ? lists : null;
}

/** Which way the surface faces in a cell, from its corners. */
function across(i) {
  let [gx, gy, gz] = [0, 0, 0];
  for (let c = 0; c < 8; c++) {
    const v = values[i + CORNERS[c]];
    gx += c & 1 ? v : -v;
    gy += c & 2 ? v : -v;
    gz += c & 4 ? v : -v;
  }
  const l = Math.hypot(gx, gy, gz) || 1;
  return [gx / l, gy / l, gz / l];
}

function slope(f, rods, x, y, z, e) {
  const a = sample(f, rods, x + e, y - e, z - e);
  const b = sample(f, rods, x - e, y - e, z + e);
  const c = sample(f, rods, x - e, y + e, z - e);
  const d = sample(f, rods, x + e, y + e, z + e);
  const gx = a - b - c + d;
  const gy = -a - b + c + d;
  const gz = -a + b - c + d;
  const l = Math.hypot(gx, gy, gz) || 1;
  return [gx / l, gy / l, gz / l, (a + b + c + d) / 4];
}
