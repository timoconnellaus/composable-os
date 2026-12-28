/** Cutting a mesh along a line, and finding the edges a cut leaves. */

import { clamp } from "../math.js";

/**
 * Cuts faces where a number given at each point is zero, and keeps the side above it. Every new
 * point lies on an edge: from point a to point b, a share of the way.
 * @param {number[][]} faces
 * @param {number[]} value
 * @returns {{ points: [a: number, b: number, share: number][], faces: number[][] }}
 */
export function cut(faces, value) {
  const points = [];
  const made = new Map();
  const number = (point) => {
    const key = point.join();
    if (!made.has(key)) made.set(key, points.push(point) - 1);
    return made.get(key);
  };
  const out = [];
  for (const face of faces) {
    const kept = [];
    face.forEach((a, i) => {
      const b = face[(i + 1) % face.length];
      if (value[a] > 0) kept.push(number([a, a, 0]));
      if (value[a] > 0 === value[b] > 0) return;
      const [x, y] = a < b ? [a, b] : [b, a];
      kept.push(number([x, y, clamp(value[x] / (value[x] - value[y]), 0.02, 0.98)]));
    });
    if (kept.length < 3) continue;
    if (kept.length < 5) out.push(kept);
    else for (let i = 1; i + 1 < kept.length; i += 2) out.push([kept[0], ...kept.slice(i, i + 3)]);
  }
  return { points, faces: out };
}

/** Edges with a face on one side only. */
export function openEdges(faces) {
  const seen = new Map();
  for (const face of faces) {
    face.forEach((a, i) => {
      const b = face[(i + 1) % face.length];
      const key = `${Math.min(a, b)} ${Math.max(a, b)}`;
      seen.set(key, seen.has(key) ? null : [a, b]);
    });
  }
  return [...seen.values()].filter(Boolean);
}

/** Open edges joined end to end. */
export function loops(faces) {
  const next = new Map(openEdges(faces));
  const out = [];
  while (next.size) {
    const loop = [];
    let [a] = next.keys();
    while (next.has(a)) {
      loop.push(a);
      const b = next.get(a);
      next.delete(a);
      a = b;
    }
    out.push(loop);
  }
  return out;
}

/** The faces joined to most others, leaving out loose pieces. */
export function largest(faces) {
  const home = new Map();
  const find = (i) => {
    let at = i;
    while ((home.get(at) ?? at) !== at) at = home.get(at);
    return at;
  };
  for (const face of faces) for (const v of face) home.set(find(v), find(face[0]));
  const count = new Map();
  for (const [v] of faces) count.set(find(v), (count.get(find(v)) ?? 0) + 1);
  const [best] = [...count].sort((a, b) => b[1] - a[1])[0];
  return faces.filter(([v]) => find(v) === best);
}
