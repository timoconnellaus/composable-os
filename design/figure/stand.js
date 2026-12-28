/** Where the body rests: on the floor, or hanging from a bar. Also where its weight sits. */

import { rods } from "./contact.js";
import { gripPoint } from "./frames.js";
import { add, mix, place, scale } from "./math.js";
import { copy } from "./pose.js";

export const BAR_HEIGHT = 2.3;
export const BAR_RADIUS = 0.014;

/** Lowest point of the body for its frames. */
export function lowest(body, f) {
  let low = Number.POSITIVE_INFINITY;
  for (const { a, b, r } of Object.values(rods(body, f))) low = Math.min(low, a[1] - r, b[1] - r);
  return low;
}

/** Middle of the two closed hands. */
export const betweenHands = (body, f) =>
  mix(gripPoint(body, f, "left"), gripPoint(body, f, "right"), 0.5);

/** Moves the whole body, without bending it, so that it rests on the floor or hangs at the bar. */
export function settle(rig, pose, support = "floor") {
  const next = copy(pose);
  const f = rig.frames(pose);
  const at = pose.root.position;
  if (support === "bar") {
    const hands = betweenHands(rig.body, f);
    next.root.position = [at[0] - hands[0], at[1] + BAR_HEIGHT - hands[1], at[2] - hands[2]];
  } else {
    next.root.position = [at[0], at[1] - lowest(rig.body, f), at[2]];
  }
  return next;
}

/**
 * Share of body weight and where its centre is along each part, man then woman (de Leva 1996,
 * Table 4). Trunk weight is shared between its lower, middle and upper parts.
 */
const WEIGHTS = {
  man: { head: 6.94, trunk: [11.17, 16.33, 15.96], arm: 2.71, forearm: 1.62, hand: 0.61 },
  woman: { head: 6.68, trunk: [12.47, 14.65, 15.45], arm: 2.55, forearm: 1.38, hand: 0.56 },
};
const LEGS = {
  man: { thigh: [14.16, 0.41], shin: [4.33, 0.446], foot: 1.37 },
  woman: { thigh: [14.78, 0.361], shin: [4.81, 0.442], foot: 1.29 },
};

/** Centre of the body's weight. */
export function balance(body, f) {
  const w = WEIGHTS[body.id];
  const l = LEGS[body.id];
  const parts = [
    [w.head, place(f.head, [0, body.head.height * 0.35, 0.02])],
    [w.trunk[0], place(f.pelvis, [0, 0.06, 0])],
    [w.trunk[1], place(f.low2, [0, 0, 0.03])],
    [w.trunk[2], place(f.up2, [0, 0, 0.04])],
  ];
  for (const side of ["left", "right"]) {
    const down = (name, y) => place(f[`${side}.${name}`], [0, -y, 0]);
    parts.push(
      [w.arm, down("arm", body.upperArm * 0.577)],
      [w.forearm, down("forearm", body.forearm * 0.457)],
      [w.hand, down("hand", body.hand.length * 0.4)],
      [l.thigh[0], down("thigh", body.thigh * l.thigh[1])],
      [l.shin[0], down("shin", body.shin * l.shin[1])],
      [l.foot, place(f[`${side}.foot`], [0, -0.03, body.foot.length * 0.25])],
    );
  }
  const total = parts.reduce((sum, [weight]) => sum + weight, 0);
  return parts.reduce((sum, [weight, at]) => add(sum, scale(at, weight / total)), [0, 0, 0]);
}
