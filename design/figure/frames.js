/** Where every bone is for a pose (forward kinematics). Plain numbers only. */

import {
  add,
  chain,
  clamp,
  degrees,
  length,
  mirrorRot,
  mix,
  mul,
  place,
  radians,
  ramp,
  rx,
  ry,
  rz,
  scale,
  step,
  sub,
  swing,
  transpose,
  turnVec,
} from "./math.js";

const DOWN = [0, -1, 0];

/** Halfway up, halfway between forward and sideways. The arm's turning is measured along the way
 * through here, so the only direction where the measure breaks down is up, back and across, behind
 * the head, where no arm can go. */
const ARM_MIDDLE = armDirection(45, 45);
const TO_MIDDLE = swing(DOWN, ARM_MIDDLE);

/** ISB plane of elevation (0 out to the side, 90 forward, -90 behind) and elevation, left arm. */
export function armDirection(plane, raise) {
  const p = radians(plane);
  const e = radians(raise);
  return [Math.sin(e) * Math.cos(p), -Math.cos(e), Math.sin(e) * Math.sin(p)];
}

/** Direction of the left thigh for a bend and a move out to the side. */
export function thighDirection(bend, out) {
  return turnVec(rx(-bend), turnVec(rz(out), DOWN));
}

const armReference = (d) => mul(swing(ARM_MIDDLE, d), TO_MIDDLE);

/** How much of the turn is already in the way there, against a plain swing up from hanging. */
export function armTurnOffset(d) {
  const between = mul(transpose(swing(DOWN, d)), armReference(d));
  return degrees(Math.atan2(between[2], between[0]));
}

/** Rotation of the left upper arm on the ribcage. */
export function armRotation({ plane, raise, turn }) {
  return mul(armReference(armDirection(plane, raise)), ry(turn));
}

/** Rotation of the left thigh on the pelvis. */
export function thighRotation({ bend, out, turn }) {
  return mul(swing(DOWN, thighDirection(bend, out)), ry(turn));
}

/** The arm angles that give a rotation (left arm). */
export function armAngles(m, before) {
  const d = turnVec(m, DOWN);
  const raise = degrees(Math.acos(clamp(-d[1], -1, 1)));
  const flat = Math.hypot(d[0], d[2]);
  const plane = flat > 0.01 ? degrees(Math.atan2(d[2], d[0])) : before.plane;
  const rest = mul(transpose(armReference(d)), m);
  return { plane, raise, turn: degrees(Math.atan2(rest[2], rest[0])) };
}

/** The hip angles that give a rotation (left leg). */
export function thighAngles(m, before) {
  const d = turnVec(m, DOWN);
  const out = degrees(Math.asin(clamp(d[0], -1, 1)));
  const flat = Math.hypot(d[1], d[2]);
  const bend = flat > 0.03 ? degrees(Math.atan2(d[2], -d[1])) : before.bend;
  const rest = mul(transpose(swing(DOWN, d)), m);
  return { bend, out, turn: degrees(Math.atan2(rest[2], rest[0])) };
}

/**
 * Scapulohumeral rhythm. Past the first 30 degrees the shoulder blade gives about one degree for
 * every two at the ball joint (Inman 1944), the collarbone rises, and the blade slides forward or
 * back with the arm.
 */
export function bladeRhythm(shoulder, blade) {
  const d = armDirection(shoulder.plane, shoulder.raise);
  const lift = ramp(shoulder.raise, 15, 180);
  return {
    up: clamp((shoulder.raise - 30) * 0.38, 0, 57),
    collarUp: 20 * lift + blade.lift,
    collarForward: 13 * d[2] - 12 * lift * Math.max(0, d[1]) + blade.forward,
    tip: 12 * lift - 14 * Math.max(0, -d[2]),
  };
}

const spineStep = (angles, share) =>
  chain(rx(angles.bend * share), rz(-angles.side * share), ry(angles.turn * share));

/** Root angles use the same words as the spine: lean forward, side to the left, turn to the left. */
export const rootRotation = (root) => chain(ry(root.turn), rx(root.lean), rz(-root.side));

/**
 * Every bone's frame. Each frame sits at the joint nearer the body and its -y runs along the bone
 * for limbs; the spine's +y runs up.
 * @param {import("./body.js").Body} body
 * @param {import("./pose.js").Pose} pose
 */
export function frames(body, pose) {
  const out = {};
  out.pelvis = { o: pose.root.position, m: rootRotation(pose.root) };
  let at = [0, 0, 0];
  let frame = out.pelvis;
  const climb = (names, spots, angles, shares) => {
    names.forEach((name, i) => {
      const to = [0, spots[i][0], spots[i][1]];
      frame = step(frame, sub(to, at), spineStep(angles, shares[i]));
      out[name] = frame;
      at = to;
    });
  };
  climb(["low0", "low1", "low2"], body.lowBack, pose.joints.lowBack, [0.4, 0.33, 0.27]);
  climb(
    ["up0", "up1", "up2", "up3"],
    body.upperBack,
    pose.joints.upperBack,
    [0.3, 0.27, 0.23, 0.2],
  );
  climb(["neck0", "neck1"], body.neck, pose.joints.neck, [0.35, 0.3]);
  climb(["head"], [body.skull], pose.joints.neck, [0.35]);
  limb(out, body, pose.joints.left, 1, "left");
  limb(out, body, pose.joints.right, -1, "right");
  return out;
}

function limb(out, body, j, s, side) {
  const flip = (m) => (s > 0 ? m : mirrorRot(m));
  const v = (x, y, z) => [s * x, y, z];
  const set = (name, frame) => {
    out[`${side}.${name}`] = frame;
    return frame;
  };
  const ribs = out.up2;
  const [, ribsY, ribsZ] = [0, ...body.upperBack[2]];
  const onRibs = (p) => [p[0], p[1] - ribsY, p[2] - ribsZ];
  const { up, collarUp, collarForward, tip } = bladeRhythm(j.shoulder, j.blade);
  const inner = onRibs(body.collarIn);
  const collar = set(
    "collar",
    step(ribs, v(...inner), flip(mul(ry(-collarForward), rz(collarUp)))),
  );
  const outer = sub(body.collarOut, body.collarIn);
  const bladeTurn = chain(ry(-collarForward), rz(up), rx(-tip));
  const blade = set("blade", { o: place(collar, v(...outer)), m: mul(ribs.m, flip(bladeTurn)) });
  const socket = place(blade, v(...sub(body.shoulder, body.collarOut)));
  const arm = set("arm", { o: socket, m: mul(ribs.m, flip(armRotation(j.shoulder))) });
  const half = rz(body.carry / 2);
  const fore = set(
    "forearm",
    step(arm, [0, -body.upperArm, 0], flip(chain(half, rx(-j.elbow.bend), half))),
  );
  const wrist = set("wrist", step(fore, [0, -body.forearm, 0], flip(ry(j.forearm.turn))));
  set("hand", { o: wrist.o, m: mul(wrist.m, flip(mul(rz(-j.wrist.bend), rx(j.wrist.tilt)))) });

  const thigh = set("thigh", step(out.pelvis, v(body.hipHalf, 0, 0), flip(thighRotation(j.hip))));
  const shin = set("shin", step(thigh, [0, -body.thigh, 0], rx(j.knee.bend)));
  const foot = set(
    "foot",
    step(shin, [0, -body.shin, 0], flip(mul(rx(-j.ankle.bend), rz(-j.ankle.tilt)))),
  );
  const f = footPoints(body);
  set("toes", step(foot, [0, f.ballY, f.ball], rx(-j.toes.bend)));
}

/** Where the heel, ball and toe tips are from the ankle joint. */
export function footPoints(body) {
  const l = body.foot.length;
  return {
    heel: -0.205 * l,
    ball: 0.5 * l,
    toe: 0.795 * l,
    sole: -body.ankleHeight,
    ballY: -body.ankleHeight + 0.016,
  };
}

/** Finger joints for a grip from 0 (open) to 100 (closed). */
export const fingerBend = (grip) => [grip * 0.82, grip * 1.1, grip * 0.65];

/** The thumb's three bones: length, and the way each points when open and when gripping. */
const THUMB = [
  { long: 0.043, open: [-0.008, 0.032, 0.027], shut: [-0.024, 0.03, 0.02] },
  { long: 0.031, open: [-0.003, 0.028, 0.013], shut: [-0.023, 0.018, -0.01] },
  { long: 0.023, open: [-0.001, 0.022, 0.008], shut: [-0.009, 0.011, -0.018] },
];

/** The thumb's joints and tip in the hand: outward, down toward the fingers, and forward. */
export function thumbPoints(body, curl) {
  const w = body.hand.breadth / 0.088;
  const points = [[-0.01, 0.026, 0.02]];
  for (const { long, open, shut } of THUMB) {
    const way = mix(open, shut, curl / 100);
    points.push(add(points.at(-1), scale(way, long / length(way))));
  }
  return points.map(([x, y, z]) => [x, y * w, z * w]);
}

/** Middle of the closed hand, where a bar sits. */
export function gripPoint(body, f, side) {
  const s = side === "left" ? 1 : -1;
  const l = body.hand.length;
  return place(f[`${side}.hand`], [-s * 0.028, -0.49 * l + 0.006, 0]);
}
