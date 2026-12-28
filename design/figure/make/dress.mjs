/** Smooths the trunk and puts plain clothes on it: thin shells cut clean at their hems. */

import { add, distance, dot, inside, length, mix, ramp, scale, sub } from "../math.js";
import { bearings, facing, links, smoothed, triangles } from "../surface.js";
import { cut, loops, openEdges } from "./cut.mjs";

/**
 * What each body wears. A hem is a number that falls to zero where the cloth ends; `off` is how far
 * the cloth stands from the skin, `flare` how much further at a hem, and `rounds` how smooth it is.
 */
const WEAR = {
  man: [
    {
      name: "top",
      hems: { floor: 0.018, neck: [[0, 0.603, -0.012], 0.083], sleeve: 0.165 },
      off: 0.008,
      flare: { floor: 0.006, sleeve: 0.008 },
      rounds: 60,
    },
    {
      name: "bottom",
      hems: { waist: 0.05, thigh: 0.215 },
      off: 0.004,
      flare: { thigh: 0.011 },
      rounds: 25,
    },
  ],
  woman: [
    {
      name: "top",
      hems: {
        floor: 0.085,
        neck: [[0, 0.523, 0.022], 0.098],
        armhole: [[0.035, -0.012, 0], 0.092],
      },
      off: 0.004,
      flare: { floor: 0.003 },
      rounds: 45,
    },
    { name: "bottom", hems: { waist: 0.115, ankle: 0.055 }, off: 0.002, flare: {}, rounds: 6 },
  ],
};
const CALM = { man: 25, woman: 70 };

const share = (own, like) =>
  Object.entries(own).reduce((sum, [name, w]) => sum + (like.test(name) ? w : 0), 0);
const FOREARM = /fore|hand|\.f\d/;
const ARM = /arm[12]|fore|hand|\.f\d/;

/** How far inside each hem a point is. */
const HEMS = {
  floor: (at, p, own) => (share(own, FOREARM) > 0.3 ? -1 : p[1] - at),
  waist: (at, p, own) =>
    share(own, FOREARM) > 0.3 || share(own, /arm|blade/) > 0.5 ? -1 : at - p[1],
  neck: ([at, r], p) =>
    Math.min(distance(p, at) - r, at[1] - 0.012 - p[1] + 0.5 * Math.max(0, Math.abs(p[0]) - 0.05)),
  sleeve: (at, p, own, { side, f }) => {
    if (share(own, FOREARM) > 0.3) return -1;
    const [x, y, z] = inside(f[`${side}.arm`], p);
    return at + y + 12 * Math.max(0, Math.hypot(x, z) - 0.1);
  },
  armhole: ([off, r], p, own, { side, f }) => {
    if (share(own, ARM) > 0.45) return -1;
    const s = side === "left" ? 1 : -1;
    return distance(p, add(f[`${side}.arm`].o, [off[0] * s, off[1], off[2]])) - r;
  },
  thigh: (at, p, own, { side, f }) =>
    share(own, FOREARM) > 0.3 ? 1 : at + inside(f[`${side}.thigh`], p)[1],
  ankle: (at, p, own, { side, f, body }) => {
    if (share(own, FOREARM) > 0.3 || share(own, /thigh|pelvis|low/) > 0.5) return 1;
    return body.shin - at + inside(f[`${side}.shin`], p)[1];
  },
};

const hem = ({ places, weights, f, body }, kind, at) =>
  places.map((p, i) =>
    HEMS[kind](at, p, weights[i], { side: p[0] < 0 ? "right" : "left", f, body }),
  );

const flat = (faces) => Uint16Array.from(faces.flatMap((q) => (q.length === 4 ? q : [...q, q[2]])));

/** The parts of a mesh that the sums in surface.js need. */
function sums({ places, faces }) {
  const quads = flat(faces);
  const scratch = [0, 1, 2, 3].map(() => new Float32Array(places.length * 3));
  return {
    count: places.length,
    index: triangles(quads),
    scratch,
    ...links(quads, places.length),
  };
}
const points = (list) => {
  const out = [];
  for (let i = 0; i < list.length; i += 3) out.push([...list.slice(i, i + 3)]);
  return out;
};

/** Smooths what lies well under the cloth, without shrinking it. */
function calm(made, cover, rounds) {
  const { start, link } = sums(made);
  let places = made.places;
  for (let round = 0; round < rounds; round++) {
    for (const by of [0.55, -0.57]) {
      places = places.map((p, i) => {
        const near = [...link.slice(start[i], start[i + 1])].map((n) => places[n]);
        return mix(p, scale(near.reduce(add), 1 / near.length), by * ramp(cover[i], 0, 0.05));
      });
    }
  }
  return { ...made, places };
}

/** A plain rounded bust, as under a sports top. */
function bust(p) {
  const side = p[0] < 0 ? -1 : 1;
  const high = p[1] - 0.324;
  const r = ((Math.abs(p[0]) - 0.06) / 0.08) ** 2 + (high / (high > 0 ? 0.125 : 0.072)) ** 2;
  if (p[2] < 0 || r >= 1) return p;
  const out = 0.031 * (1 - r) ** 1.5 * (1 + 0.9 * r) * ramp(p[2], 0, 0.05);
  return add(p, [side * out * 0.18, 0, out]);
}

/** Dresses a body. Shell points are stored as a spot on an edge of the skin and a step off it. */
export function dress(bare) {
  const { body } = bare;
  const covers = WEAR[body.id].map(({ hems }) => {
    const each = Object.entries(hems).map(([kind, at]) => hem(bare, kind, at));
    return bare.places.map((_, i) => Math.min(...each.map((h) => h[i])));
  });
  const deepest = bare.places.map((_, i) => Math.max(...covers.map((c) => c[i])));
  const made = calm(bare, deepest, CALM[body.id]);
  if (body.id === "woman") {
    made.places = made.places.map((p, i) => (share(made.weights[i], ARM) > 0.2 ? p : bust(p)));
  }
  const mesh = sums(made);
  const place = Float32Array.from(made.places.flat());
  const normals = points(facing(mesh.index, place, new Float32Array(place.length)));
  const [n, t] = bearings(mesh, smoothed(mesh, place)).map(points);

  const shells = WEAR[body.id].map((garment, g) => {
    const shell = shellOf(made, garment, covers[g], normals);
    return {
      name: garment.name,
      ends: shell.points.flatMap(({ edge: [a, b] }) => [a, b]),
      share: shell.points.map(({ edge }) => edge[2]),
      off: shell.points.flatMap(({ edge, p }) => stepOff(made.places, n, t, edge, p)),
      faces: flat(shell.faces),
    };
  });
  /* skin that lies wholly under cloth is never seen, so it is not drawn */
  const seen = made.faces.filter((q) => !covers.some((cover) => q.every((v) => cover[v] > 0.012)));
  return { ...made, faces: flat(made.faces), seen: flat(seen), shells };
}

function stepOff(places, n, t, [a, b, s], p) {
  const d = sub(p, mix(places[a], places[b], s));
  const straight = mix(n[a], n[b], s);
  const out = scale(straight, 1 / length(straight));
  const along0 = sub(t[a], scale(out, dot(t[a], out)));
  const along = scale(along0, 1 / length(along0));
  const third = [
    out[1] * along[2] - out[2] * along[1],
    out[2] * along[0] - out[0] * along[2],
    out[0] * along[1] - out[1] * along[0],
  ];
  return [dot(d, out), dot(d, along), dot(d, third)];
}

function shellOf(made, { hems, off, flare, rounds }, cover, normals) {
  const kept = cut(made.faces, cover);
  const base = kept.points.map(([a, b, s]) => mix(made.places[a], made.places[b], s));
  const out = kept.points.map(([a, b, s]) => {
    const v = mix(normals[a], normals[b], s);
    return scale(v, 1 / length(v));
  });
  const gap = kept.points.map(() => off);
  for (const [kind, more] of Object.entries(flare)) {
    const inner = hem(made, kind, hems[kind]);
    kept.points.forEach(([a, b, s], i) => {
      /* shorts stand off the outside of the leg, not between the legs */
      const [x] = out[i];
      const inside = kind === "thigh" ? ramp(-x * Math.sign(base[i][0]), -0.3, 0.6) : 0;
      gap[i] += more * (1 - inside) * (1 - ramp(inner[a] * (1 - s) + inner[b] * s, 0, 0.1));
    });
  }
  let places = base.map((p, i) => add(p, scale(out[i], gap[i])));
  const near = places.map(() => new Set());
  for (const face of kept.faces) {
    face.forEach((a, i) => {
      const b = face[(i + 1) % face.length];
      near[a].add(b);
      near[b].add(a);
    });
  }
  const rim = new Map();
  for (const [a, b] of openEdges(kept.faces)) {
    rim.set(a, [...(rim.get(a) ?? []), b]);
    rim.set(b, [...(rim.get(b) ?? []), a]);
  }
  /* cloth spans hollows, but never comes nearer the skin than its gap; hems smooth along themselves */
  for (let round = 0; round < rounds; round++) {
    places = places.map((p, i) => {
      const by = rim.get(i) ?? [...near[i]];
      const middle = scale(by.map((n) => places[n]).reduce(add), 1 / by.length);
      const moved = mix(p, middle, rim.has(i) ? 0.3 : 0.5);
      const height = dot(sub(moved, base[i]), out[i]);
      return height < gap[i] ? add(moved, scale(out[i], gap[i] - height)) : moved;
    });
  }
  const all = kept.points.map((edge, i) => ({ edge, p: places[i] }));
  const faces = [...kept.faces];
  /* a hem has thickness: a strip back to the skin, with its own points so that its edge is sharp */
  for (const loop of loops(kept.faces)) {
    const strip = (at) => loop.map((i) => all.push({ edge: kept.points[i], p: at(i) }) - 1);
    const outer = strip((i) => places[i]);
    const inner = strip((i) => add(base[i], scale(out[i], 0.0005)));
    loop.forEach((_, i) => {
      const j = (i + 1) % loop.length;
      faces.push([outer[j], outer[i], inner[i], inner[j]]);
    });
  }
  return { points: all, faces };
}
