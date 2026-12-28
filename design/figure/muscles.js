/**
 * The muscles and soft parts, as tapered rods hung on the bones. A rod can start on one bone and
 * end on another, so it stretches and swings as the joint moves, the way the real muscle does.
 */

import { fingerBend, footPoints, thumbPoints } from "./frames.js";
import {
  add,
  clamp,
  distance,
  inside,
  mix,
  place,
  ramp,
  rx,
  ry,
  rz,
  step,
  turnVec,
} from "./math.js";
import { headShape, onSpine, slices, trunkHeight } from "./trunk.js";

/**
 * @typedef {object} Rod
 * @property {string} group which part it belongs to
 * @property {number[]} a one end
 * @property {number[]} b the other end
 * @property {number} ra radius at a
 * @property {number} rb radius at b
 * @property {number} belly extra radius in the middle
 * @property {number[]} [flat] direction it is flattened along
 * @property {number} thin thickness along `flat`, 1 being round
 * @property {number} k how softly it joins the rest of its part
 */

/** All the rods for a pose, by zone: the body, each hand and each foot. */
export function muscles(body, f, joints) {
  const rods = [];
  const make =
    (group) =>
    (a, b, ra, rb, more = {}) =>
      rods.push({ group, a, b, ra, rb, belly: 0, thin: 1, k: 0.03, ...more });
  trunk(body, f, joints, make("trunk"));
  head(body, f, make("head"));
  for (const side of ["left", "right"]) {
    arm(body, f, side, joints[side], make);
    leg(body, f, side, joints[side], make);
  }
  return rods;
}

function trunk(body, f, joints, rod) {
  const k = body.flesh;
  const at = onSpine(body, f);
  const y = trunkHeight(body);
  const w = body.id === "woman";
  for (const { bone, x, y: height, z, r } of slices(body)) {
    rod(at(bone, -x, height, z), at(bone, x, height, z), r, r, { k: 0.06 });
  }
  rod(at("up3", 0, y(0.54), -0.045), at("neck0", 0, y(0.6), -0.038), 0.06 * k.neck * 17, k.neck);
  for (const [side, s] of [
    ["left", 1],
    ["right", -1],
  ]) {
    const upper = f[`${side}.arm`];
    const blade = f[`${side}.blade`];
    const collar = f[`${side}.collar`];
    const onArm = (x, d, z) => place(upper, [s * x, -d, z]);
    const tip = place(blade, [s * 0.004, -0.004, -0.002]);
    const c = k.chest;
    /* chest: fans from the breastbone and collarbone to the upper arm */
    rod(
      at("up1", s * 0.04, y(0.395), 0.07 * (w ? 0.9 : 1)),
      onArm(-0.01, 0.05, 0.012),
      0.04 * c,
      0.02 * c,
      {
        belly: 0.008 * c,
        k: 0.045,
      },
    );
    rod(at("up2", s * 0.04, y(0.45), 0.052), onArm(0, 0.055, 0.014), 0.036 * c, 0.02 * c, {
      belly: 0.006 * c,
      k: 0.045,
    });
    if (k.bust) {
      rod(
        at("up1", s * 0.058, y(0.385), 0.052),
        at("up1", s * 0.062, y(0.372), 0.07),
        0.05,
        0.046,
        { k: 0.06 },
      );
    }
    /* broad back muscle: waist to under the arm */
    const b = k.back;
    const waist = at("low2", s * 0.06, y(0.235), -0.05);
    const held = onArm(-0.006, 0.05, -0.01);
    const up = ramp(joints[side].shoulder.raise, 50, 170);
    const flank = mix(
      at("up1", s * k.chestHalfWidth * 0.8, y(0.385), -0.05),
      mix(waist, held, 0.62),
      up * 0.8,
    );
    const wide = (0.05 - 0.012 * up) * b;
    rod(waist, flank, 0.045 * b, wide, { belly: 0.006, k: 0.05 });
    rod(flank, held, wide, (0.024 + 0.01 * up) * b, { k: 0.05 });
    /* shoulder blade, its lower corner sliding round the ribs as the arm goes up */
    const corner = mix(
      place(blade, [-s * 0.07, -0.118, -0.03]),
      at("up1", s * k.chestHalfWidth * 0.72, y(0.375), -0.055),
      up,
    );
    rod(place(blade, [-s * 0.035, -0.03, -0.025]), corner, 0.036 * b, 0.03 * b, { k: 0.05 });
    /* neck to shoulder, and shoulder to spine */
    rod(at("neck0", s * 0.022, y(0.63), -0.046), tip, 0.03 * b, 0.026 * b, { k: 0.05 });
    rod(
      at("up2", s * 0.02, y(0.46), -0.098),
      place(blade, [-s * 0.03, -0.012, -0.012]),
      0.032 * b,
      0.026 * b,
      {
        k: 0.05,
      },
    );
    /* collarbone */
    rod(place(collar, [0, -0.002, -0.004]), tip, 0.013, 0.013, { k: 0.03 });
    /* long back muscles */
    rod(
      at("pelvis", s * 0.034, y(0.09), -0.068),
      at("low2", s * 0.034, y(0.23), -0.066),
      0.03 * b,
      0.03 * b,
    );
    rod(
      at("low2", s * 0.034, y(0.23), -0.066),
      at("up1", s * 0.036, y(0.38), -0.092),
      0.03 * b,
      0.026 * b,
    );
  }
  rod(at("pelvis", 0, y(0.07), 0.055), at("low1", 0, y(0.19), 0.07), 0.034, 0.032, { k: 0.05 });
  rod(at("low1", 0, y(0.19), 0.07), at("up0", 0, y(0.31), 0.082), 0.032, 0.03, { k: 0.05 });
}

/** Neck and a plain, faceless head. */
function head(body, f, rod) {
  const at = onSpine(body, f);
  const thick = body.flesh.neck;
  rod(
    at("neck0", 0, body.neck[0][0], -0.036),
    at("head", 0, body.skull[0] + 0.012, -0.006),
    thick,
    thick * 0.93,
  );
  const { r, eye, chin, skull, face } = headShape(body);
  const on = ([y, z]) => at("head", 0, y, z);
  rod(on(skull.a), on(skull.b), r, r * 0.97, { k: 0.04 });
  rod(on(face.a), on(face.b), face.ra, face.rb, { k: 0.09 });
  for (const s of [1, -1]) {
    rod(
      at("head", s * 0.03, eye - 0.045, -0.01),
      at("head", s * 0.026, chin + 0.062, 0.022),
      r * 0.72,
      0.03,
      { k: 0.04 },
    );
  }
}

function arm(body, f, side, j, make) {
  const s = side === "left" ? 1 : -1;
  const g = body.flesh;
  const a = g.arm;
  const upper = f[`${side}.arm`];
  const blade = f[`${side}.blade`];
  const fore = f[`${side}.forearm`];
  const l = body.upperArm;
  const on = (x, d, z) => place(upper, [s * x, -d, z]);
  const onBlade = (x, y, z) => place(blade, [s * x, y, z]);
  const rod = make(`${side}.arm`);
  const d = g.shoulder;
  /* shoulder cap: from the blade's rim to the outside of the arm */
  rod(onBlade(0.012, -0.022, 0.004), on(0.016, 0.12, 0.002), 0.03 * d, 0.024 * d, {
    belly: 0.014 * d,
  });
  rod(onBlade(-0.012, -0.022, 0.026), on(0.01, 0.12, 0.01), 0.028 * d, 0.022 * d, {
    belly: 0.013 * d,
  });
  rod(onBlade(-0.014, -0.024, -0.02), on(0.01, 0.12, -0.008), 0.028 * d, 0.022 * d, {
    belly: 0.013 * d,
  });
  rod(on(0, 0, 0), on(0, 0.09, 0), 0.04 * d, 0.036 * a);
  /* arm bone and its muscles */
  const bent = clamp(j.elbow.bend / 140, 0, 1);
  rod(on(0, 0.06, 0), on(0, l, 0), 0.033 * a, 0.03 * a);
  rod(on(-0.004, 0.08, 0.014), on(-0.002, l * 0.86, 0.014), 0.024 * a, 0.02 * a, {
    belly: (0.011 + 0.007 * bent) * a,
  });
  rod(on(0.003, 0.07, -0.014), on(0.001, l * 0.85, -0.012), 0.026 * a, 0.019 * a, {
    belly: 0.012 * a,
  });
  /* elbow: the point sits halfway through the bend */
  const half = step(upper, [0, -l, 0], rx(-j.elbow.bend / 2));
  rod(
    place(half, [-0.01 * a, 0, -0.003]),
    place(half, [0.01 * a, 0, -0.003]),
    0.026 * a,
    0.026 * a,
  );
  rod(place(half, [0, 0.006, -0.01]), place(half, [0, -0.006, -0.012]), 0.0165 * a, 0.0155 * a);

  /* forearm: each length of it has turned further than the one above */
  const e = g.forearm;
  const low = make(`${side}.forearm`);
  const n = body.forearm;
  const twisted = (share) => step(fore, [0, 0, 0], ry(s * j.forearm.turn * share));
  const t1 = twisted(0.35);
  const t2 = twisted(0.75);
  const t3 = twisted(1);
  const p = (frame, x, y, z) => place(frame, [s * x, -y, z]);
  low(p(fore, 0, 0.012, 0), p(t1, 0, n * 0.42, 0), 0.023 * e, 0.031 * e, { belly: 0.005 * e });
  low(on(0.014, l - 0.05, 0.004), p(t1, 0.004, n * 0.58, 0.008), 0.018 * a, 0.018 * e, {
    belly: 0.013 * e,
  });
  low(on(-0.015, l - 0.012, 0), p(t1, -0.004, n * 0.58, -0.004), 0.019 * a, 0.018 * e, {
    belly: 0.013 * e,
  });
  const flat = (frame) => turnVec(frame.m, [1, 0, 0]);
  low(p(t1, 0, n * 0.42, 0), p(t2, 0, n * 0.76, 0), 0.031 * e, g.wrist * 1.02, {
    flat: flat(t2),
    thin: 0.86,
  });
  low(p(t2, 0, n * 0.76, 0), p(t3, 0, n * 1.0, 0), g.wrist * 1.02, g.wrist, {
    flat: flat(t3),
    thin: 0.74,
  });
  hand(body, f, side, j, make(`${side}.hand`));
}

/** Palm, four fingers and a thumb. Palm faces the body, thumb forward, when the arm hangs. */
function hand(body, f, side, j, rod) {
  const s = side === "left" ? 1 : -1;
  const l = body.hand.length;
  const w = body.hand.breadth / 0.088;
  const frame = f[`${side}.hand`];
  const at = (x, y, z) => place(frame, [s * x, -y, z]);
  const bends = fingerBend(j.hand.grip);
  const thin = { flat: turnVec(frame.m, [1, 0, 0]), thin: 0.82, k: 0.014 };
  const knuckles = [
    [0.49, 0.029, 0.44, 0.0094],
    [0.5, 0.0095, 0.485, 0.0098],
    [0.48, -0.01, 0.455, 0.0094],
    [0.44, -0.0275, 0.365, 0.0084],
  ];
  rod(at(0, -0.006, 0.0), at(0, 0.02, 0), body.flesh.wrist * 0.98, 0.024 * w, {
    ...thin,
    thin: 0.72,
  });
  knuckles.forEach(([y, z, reach, r], i) => {
    rod(at(0, 0.014, z * 0.55 * w), at(0, y * l, z * w), 0.0145 * w, 0.0118 * w, thin);
    let here = step(frame, [0, -y * l, z * w], rx((1.5 - i) * 2.2 * (1 - j.hand.grip / 100)));
    const parts = [0.45, 0.3, 0.25];
    parts.forEach((part, n) => {
      here = step(here, [0, 0, 0], rz(-s * bends[n]));
      const end = [0, -part * (reach * l - r), 0];
      const from = r * w * (1.04 - n * 0.07);
      rod(place(here, [0, 0, 0]), place(here, end), from, from * 0.93, { k: 0.006 });
      here = step(here, end);
    });
  });
  /* the pads of the palm */
  rod(at(-0.008, 0.022, 0.017 * w), at(-0.011, 0.062 * w, 0.027 * w), 0.014 * w, 0.0125 * w, {
    k: 0.014,
  });
  rod(at(-0.008, 0.024, -0.018 * w), at(-0.007, 0.07 * w, -0.024 * w), 0.0125 * w, 0.0105 * w, {
    k: 0.014,
  });
  /* thumb: spread when open, across the fingers when closed */
  const points = thumbPoints(body, j.hand.thumb);
  [0.0125, 0.0104, 0.0094].forEach((r, i) => {
    rod(at(...points[i]), at(...points[i + 1]), r * w, r * w * 0.92, { k: 0.01 });
  });
}

function leg(body, f, side, j, make) {
  const s = side === "left" ? 1 : -1;
  const g = body.flesh;
  const m = g.thigh;
  const pelvis = f.pelvis;
  const thigh = f[`${side}.thigh`];
  const shin = f[`${side}.shin`];
  const l = body.thigh / 0.416;
  const on = (x, d, z) => place(thigh, [s * x, -d * l, z]);
  const onHip = (x, y, z) => place(pelvis, [s * x, y, z]);
  const rod = make(`${side}.thigh`);
  const bent = clamp(j.knee.bend / 150, 0, 1);
  rod(on(0, 0.0, 0), on(0, 0.4, 0), 0.066 * m, 0.045 * m);
  rod(on(0.012, 0.02, 0.0), on(0.01, 0.2, 0.004), 0.07 * m, 0.062 * m, { k: 0.04 });
  /* front of the thigh: hip bone to kneecap */
  rod(onHip(0.088, 0.03, 0.036), on(0.004, 0.16, 0.03), 0.034 * m, 0.046 * m, { k: 0.05 });
  rod(on(0.004, 0.1, 0.026), on(0.002, 0.375, 0.022), 0.044 * m, 0.03 * m, { belly: 0.01 * m });
  rod(on(0.028, 0.09, 0.004), on(0.022, 0.36, 0.012), 0.044 * m, 0.028 * m, { belly: 0.014 * m });
  rod(on(-0.022, 0.2, 0.012), on(-0.02, 0.375, 0.016), 0.03 * m, 0.03 * m, { belly: 0.007 * m });
  /* inside of the thigh */
  rod(onHip(0.034, -0.03, 0.0), on(-0.024, 0.2, -0.004), 0.04 * m, 0.042 * m, { k: 0.05 });
  rod(on(-0.02, 0.14, -0.004), on(-0.018, 0.38, -0.008), 0.045 * m, 0.028 * m);
  /* back of the thigh */
  rod(onHip(0.062, -0.045, -0.04), on(0.0, 0.16, -0.03), 0.04 * m, 0.046 * m, { k: 0.05 });
  rod(on(0.012, 0.1, -0.028), on(0.02, 0.38, -0.02), 0.042 * m, 0.02 * m, { belly: 0.01 * m });
  rod(on(-0.01, 0.1, -0.028), on(-0.018, 0.38, -0.02), 0.042 * m, 0.02 * m, { belly: 0.009 * m });
  /* buttock: back of the pelvis to the outside of the thigh bone, stretching as the hip bends */
  const q = g.glute;
  const seat = onHip(0.05, 0.065, -0.058);
  const under = on(0.012, 0.09, -0.04);
  const stretch = clamp(distance(seat, under) / 0.16, 0.8, 1.5);
  rod(seat, under, 0.058 * q, 0.052 * q, { belly: (0.026 * q) / stretch, k: 0.05 });
  rod(onHip(0.1, 0.075, -0.016), on(0.03, 0.02, -0.006), 0.05 * q, 0.052 * q, { k: 0.05 });

  /* knee: the kneecap sits halfway through the bend */
  const half = step(thigh, [0, -body.thigh, 0], rx(j.knee.bend / 2));
  const c = g.calf;
  const front = 0.026 + 0.012 * bent;
  rod(
    place(half, [-s * 0.017 * c, 0, 0]),
    place(half, [s * 0.017 * c, 0, 0]),
    0.0405 * c,
    0.0405 * c,
  );
  rod(place(half, [0, 0.016, front]), place(half, [0, -0.016, front]), 0.024 * c, 0.022 * c, {
    k: 0.02,
  });

  const low = make(`${side}.shin`);
  const n = body.shin;
  const p = (x, y, z) => place(shin, [s * x, -y * n, z]);
  low(p(0, 0.02, 0), p(0, 0.3, 0.002), 0.033 * c, 0.036 * c);
  low(p(0, 0.3, 0.002), p(0, 0.97, -0.004), 0.034 * c, 0.024 * c);
  low(p(0.0, 0.1, 0.026), p(0.0, 0.16, 0.022), 0.02 * c, 0.02 * c, { k: 0.03 });
  low(p(0.012, 0.13, 0.012), p(0.004, 0.72, 0.006), 0.028 * c, 0.019 * c, { belly: 0.006 * c });
  low(on(-0.017, 0.395, -0.02), p(-0.008, 0.54, -0.019), 0.021 * c, 0.02 * c, {
    belly: 0.0185 * c,
  });
  low(on(0.017, 0.395, -0.02), p(0.01, 0.48, -0.018), 0.021 * c, 0.02 * c, { belly: 0.021 * c });
  low(place(half, [0, -0.012, front]), p(0, 0.15, 0.024), 0.02 * c, 0.02 * c);
  rod(on(-0.02, 0.28, -0.024), p(-0.018, 0.07, -0.012), 0.022 * c, 0.016 * c);
  rod(on(0.022, 0.28, -0.022), p(0.022, 0.045, -0.01), 0.022 * c, 0.016 * c);
  low(p(0, 0.35, -0.018), p(0, 0.78, -0.02), 0.032 * c, 0.016 * c);
  foot(body, f, side, make(`${side}.foot`), p);
}

function foot(body, f, side, rod, onShin) {
  const s = side === "left" ? 1 : -1;
  const frame = f[`${side}.foot`];
  const toes = f[`${side}.toes`];
  const p = footPoints(body);
  const l = body.foot.length / 0.271;
  const w = body.foot.breadth / 0.102;
  const h = body.ankleHeight / 0.075;
  const at = (x, y, z) => place(frame, [s * x * w, y, z]);
  const floor = p.sole;
  const c = body.flesh.calf;
  /* heel cord, ankle bones, heel */
  rod(onShin(0, 0.76, -0.02), at(0, floor + 0.034, p.heel + 0.022), 0.016 * c, 0.014 * c, {
    k: 0.02,
  });
  rod(at(-0.022, 0.004, 0.003), at(0.022, -0.008, -0.004), 0.0165 * c, 0.0165 * c, { k: 0.02 });
  rod(
    at(0, floor + 0.03, p.heel + 0.03),
    at(0.004, floor + 0.026, p.heel + 0.07),
    0.0295 * l,
    0.025 * l,
  );
  rod(at(0, -0.006, 0), at(-0.004, -0.036 * h, 0.05 * l), 0.031 * c, 0.024 * l);
  /* the arch: high inside, flat outside */
  rod(
    at(-0.004, -0.032 * h, 0.04 * l),
    at(-0.014, floor + 0.024, p.ball - 0.012),
    0.025 * l,
    0.0175 * l,
  );
  rod(
    at(0.012, floor + 0.024, 0.01),
    at(0.028, floor + 0.0165, p.ball - 0.02),
    0.0235 * l,
    0.0165 * l,
  );
  const spread = [-0.03, -0.013, 0.003, 0.018, 0.032];
  const reach = [0, 0.004, -0.003, -0.012, -0.024];
  const size = [0.0165, 0.013, 0.0125, 0.012, 0.012];
  spread.forEach((x, i) => {
    const z = p.ball + reach[i] * l;
    rod(
      at(x * 0.45, floor + 0.034, 0.055 * l),
      at(x, floor + size[i] + 0.001, z),
      0.018 * l,
      size[i] * w,
      { k: 0.018 },
    );
    const base = [s * x * w, floor + size[i] - p.ballY, reach[i] * l];
    const long = [0.05, 0.044, 0.04, 0.035, 0.029][i] * l;
    const r = [0.0135, 0.0098, 0.0094, 0.009, 0.009][i] * w;
    const tip = [
      s * (x * 1.02 + (i === 0 ? 0.004 : 0)) * w,
      floor + r + 0.0005 - p.ballY,
      reach[i] * l + long,
    ];
    const joint = add(mix(base, tip, 0.5), [0, i ? 0.0035 : 0.001, 0]);
    rod(place(toes, base), place(toes, joint), size[i] * 0.92 * w, r, { k: 0.008 });
    rod(place(toes, joint), place(toes, tip), r, r * 0.95, { k: 0.006 });
  });
}

/** Rods in a frame's own axes, for parts drawn once and then carried along. */
export const carried = (rods, frame) =>
  rods.map((r) => ({
    ...r,
    a: inside(frame, r.a),
    b: inside(frame, r.b),
    flat: r.flat && inside({ o: [0, 0, 0], m: frame.m }, r.flat),
  }));
