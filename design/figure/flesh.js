/** Dresses and draws the figure: one skin for the body, and a finer one for each hand and foot. */

import { frames } from "./frames.js";
import { distance, inside, place } from "./math.js";
import { carried, muscles } from "./muscles.js";
import { copy } from "./pose.js";
import { field, memory, partAt, skin } from "./skin.js";

/** Cell sizes in metres while something moves, and once it rests. */
export const COARSE = 0.017;
export const FINE = 0.0085;
/** Hands and feet have finer parts, so finer cells. */
const DETAIL = { [COARSE]: 0.0075, [FINE]: 0.0042 };

const BARE = -0.05;
const arms = (names) => [names.indexOf("left.arm"), names.indexOf("right.arm")];
const ENDS = [
  ["hand", "forearm", "wrist"],
  ["foot", "shin", "shin"],
];

/**
 * How far inside the clothes a point is, and how far inside the waistband, in metres. Below zero is
 * bare skin. The edges are drawn from these by the page, so they stay crisp at any size.
 */
function tailor(body, f) {
  const u = body.stature / 1.756;
  const neck = place(f.up3, [0, 0.094 * u, 0.05 * u]);
  const holes = ["left", "right"].map((side) =>
    place(f[`${side}.blade`], [(side === "left" ? 1 : -1) * 0.052 * u, -0.05 * u, 0]),
  );
  const waist = 0.132 * u;
  const hem = 0.2 * u;
  const dress = (p, own, names) => {
    let best = 0;
    for (let i = 1; i < own.length; i++) if (own[i] < own[best]) best = i;
    const [side, part] = names[best].split(".");
    if (!part || part === "arm") {
      const holed = Math.min(...holes.map((h) => distance(p, h))) - 0.098 * u;
      const below = 0.1 * u - inside(f.up3, p)[1];
      const top = Math.min(holed, distance(p, neck) - 0.098 * u, below);
      if (names[best] === "head") return [Math.min(top, own[best] - own[0]), BARE];
      let clear = 1;
      for (const i of arms(names)) clear = Math.min(clear, own[i] - own[0]);
      if (part) return [Math.min(top, clear), BARE];
      const band = 0.011 - Math.abs(inside(f.pelvis, p)[1] - waist);
      const thighs = ["left.thigh", "right.thigh"].map((name) => own[names.indexOf(name)] - own[0]);
      return [Math.min(top, clear), Math.min(band, ...thighs)];
    }
    if (part === "thigh") {
      const down = -inside(f[`${side}.thigh`], p)[1];
      return [hem - down, BARE];
    }
    return [BARE, BARE];
  };
  return { dress, marks: [neck, ...holes].map((at) => ({ at, r: 0.16 })) };
}

const jointsOf = (f) => {
  const at = { head: f.neck0.o };
  for (const side of ["left", "right"]) {
    for (const part of ["arm", "forearm", "hand", "thigh", "shin", "foot"]) {
      at[`${side}.${part}`] = f[`${side}.${part}`].o;
    }
  }
  return at;
};

/** Everything needed to draw a body in a pose. The skin is in the pelvis' own axes. */
export function sculptor(body) {
  const kept = new Map();
  const drawn = { [COARSE]: memory(), [FINE]: memory() };
  const local = (pose) => {
    const still = copy(pose);
    still.root = { lean: 0, side: 0, turn: 0, position: [0, 0, 0] };
    return frames(body, still);
  };

  /** One hand or foot, drawn in the axes of the bone above and reused while it keeps its shape. */
  const end = (rods, f, side, [part, above, base], shape, cell) => {
    const key = shape + cell;
    const name = `${side}.${part}`;
    const old = kept.get(name);
    if (old?.key === key) return old.skin;
    const frame = f[`${side}.${base}`];
    const group = [`${side}.${part}`, `${side}.${above}`];
    const some = carried(
      rods.filter((r) => group.includes(r.group)),
      frame,
    );
    const joint = inside(frame, f[name].o);
    const made = skin(field(some, { [name]: joint }), cell, () => [BARE, BARE], {
      within: (p, slack) => p[1] - joint[1] < (part === "hand" ? 0.05 : 0.075) + slack,
    });
    kept.set(name, { key, skin: made });
    return made;
  };

  /** @param {number} size COARSE or FINE */
  const draw = (pose, size) => {
    const f = local(pose);
    const rods = muscles(body, f, pose.joints);
    const main = field(
      rods.filter((r) => !/hand|foot/.test(r.group)),
      jointsOf(f),
    );
    const ends = [];
    for (const side of ["left", "right"]) {
      const j = pose.joints[side];
      const keys = [
        JSON.stringify([j.forearm, j.wrist, j.hand]),
        JSON.stringify([j.ankle, j.toes]),
      ];
      ENDS.forEach((kind, i) => {
        const base = f[`${side}.${kind[2]}`];
        ends.push({
          name: `${side}.${kind[0]}`,
          base,
          skin: end(rods, f, side, kind, keys[i], DETAIL[size]),
        });
      });
    }
    const { dress, marks } = tailor(body, f);
    return { body: skin(main, size, dress, { kept: drawn[size], marks }), ends };
  };

  /** The part of the body nearest a point given in the pelvis' axes. */
  const partNear = (pose, p) => {
    const f = local(pose);
    return partAt(field(muscles(body, f, pose.joints), jointsOf(f)), p);
  };

  return { draw, partNear };
}
