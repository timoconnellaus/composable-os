/** Swaps the mesh's own head for a plain one: no face, just the shape of a head. */

import { add, clamp, mix, ramp, scale, sub } from "../math.js";
import { cut, largest, loops } from "./cut.mjs";

const RINGS = 18;
const BACK = -0.012;

/** The outline from neck to crown, for the man's head: height below the crown and depth. */
const FRONT = [
  ...[
    [-0.232, 0.05],
    [-0.228, 0.083],
    [-0.205, 0.101],
    [-0.165, 0.108],
    [-0.12, 0.109],
  ],
  ...[
    [-0.075, 0.103],
    [-0.035, 0.081],
    [-0.008, 0.04],
    [0, 0],
  ],
];
const REAR = [
  ...[
    [-0.2, -0.066],
    [-0.175, -0.072],
    [-0.15, -0.083],
    [-0.12, -0.093],
    [-0.085, -0.096],
  ],
  ...[
    [-0.05, -0.088],
    [-0.022, -0.066],
    [-0.005, -0.033],
    [0, 0],
  ],
];
/** The widest line down each side: height, depth and half width. */
const SIDE = [
  ...[
    [-0.215, -0.008, 0.054],
    [-0.2, 0.012, 0.057],
    [-0.175, 0.02, 0.063],
  ],
  ...[
    [-0.145, 0.016, 0.069],
    [-0.11, 0.01, 0.0735],
    [-0.07, 0.004, 0.0725],
  ],
  ...[
    [-0.034, 0.001, 0.058],
    [-0.008, 0, 0.03],
    [0, 0, 0],
  ],
];
/** Where the neck is cut: height plus a share of depth. */
const NECK = { man: [0.41, 0.611], woman: [0.44, 0.556] };

/** A smooth line through points, at a share of the way along. */
function curve(points, share) {
  const x = clamp(share, 0, 1) * (points.length - 1);
  const i = Math.min(points.length - 2, Math.floor(x));
  const t = x - i;
  const at = (k) => points[clamp(k, 0, points.length - 1)];
  return at(i).map((b, n) => {
    const [a, c, d] = [at(i - 1)[n], at(i + 1)[n], at(i + 2)[n]];
    return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
  });
}

export const blend = (a, b, t) => {
  const out = {};
  for (const name in a) out[name] = a[name] * (1 - t);
  for (const name in b) out[name] = (out[name] ?? 0) + b[name] * t;
  return out;
};

export function plainHead(made) {
  const { body } = made;
  const crown = body.stature - body.ankleHeight - body.shin - body.thigh;
  const tall = body.head.height / 0.232;
  const wide = body.head.breadth / 0.154;
  const deep = body.head.length / 0.2;
  const [tip, level] = NECK[body.id];
  const above = (p) => p[1] + tip * p[2] - level;

  const kept = cut(
    made.faces,
    made.places.map((p) => -above(p)),
  );
  const places = kept.points.map(([a, b, t]) => mix(made.places[a], made.places[b], t));
  const weights = kept.points.map(([a, b, t]) => blend(made.weights[a], made.weights[b], t));
  const faces = largest(kept.faces);

  const ring = loops(faces).sort((a, b) => b.length - a.length)[0];
  const middle = ring.reduce((sum, i) => sum + places[i][2], 0) / ring.length;
  const angles = ring.map((i) => Math.atan2(places[i][0], places[i][2] - middle));
  const surface = (share, angle) => {
    const [y, z, x] = curve(SIDE, share);
    const centre = [0, crown + y * tall, z * deep + BACK];
    const [farY, farZ] = curve(Math.cos(angle) >= 0 ? FRONT : REAR, share);
    const far = [0, crown + farY * tall, farZ * deep + BACK];
    const side = [x * wide * Math.sin(angle), 0, 0];
    return add(add(centre, side), scale(sub(far, centre), Math.abs(Math.cos(angle))));
  };
  const withHead = (own, share) => blend(own, { head: 1 }, share);
  let last = ring;
  for (let r = 1; r < RINGS; r++) {
    const share = r / RINGS;
    const hold = (1 - clamp(share / 0.35, 0, 1)) ** 2;
    const row = ring.map((v, i) => {
      const off = scale(sub(places[v], surface(0, angles[i])), hold);
      const p = add(surface(share, angles[i]), off);
      weights.push(withHead(weights[v], ramp(above(p), 0, 0.045)));
      return places.push(p) - 1;
    });
    row.forEach((v, i) => {
      const j = (i + 1) % row.length;
      faces.push([last[j], last[i], v, row[j]]);
    });
    last = row;
  }
  weights.push({ head: 1 });
  const top = places.push([0, crown, BACK]) - 1;
  last.forEach((v, i) => {
    faces.push([last[(i + 1) % last.length], v, top]);
  });
  return onlyUsed({ ...made, places, weights, faces });
}

/** Leaves out points no face uses. */
function onlyUsed(made) {
  const number = new Map();
  const faces = made.faces.map((face) =>
    face.map((v) => {
      if (!number.has(v)) number.set(v, number.size);
      return number.get(v);
    }),
  );
  const old = [...number.keys()];
  return {
    ...made,
    faces,
    places: old.map((v) => made.places[v]),
    weights: old.map((v) => made.weights[v]),
  };
}
