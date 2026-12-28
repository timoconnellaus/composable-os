/** The shape of the trunk and head, used both for the skin and for what may not pass through it. */

import { place } from "./math.js";

const PARTS = { lowBack: "low", upperBack: "up", neck: "neck" };

/** Maps a point given on the standing body to where that spine bone has taken it. */
export function onSpine(body, f) {
  const spots = { pelvis: [0, 0], head: body.skull };
  for (const part in PARTS) {
    for (const [i, spot] of body[part].entries()) spots[`${PARTS[part]}${i}`] = spot;
  }
  return (bone, x, y, z) => place(f[bone], [x, y - spots[bone][0], z - spots[bone][1]]);
}

/** Heights are written for the man's trunk; this fits them to the body. */
export function trunkHeight(body) {
  const low = body.lowBack[0][0];
  const share = (body.neck[0][0] - low) / 0.503;
  return (y) => (y <= 0.1 ? y * (low / 0.1) : low + (y - 0.1) * share);
}

/** Slices of the trunk from the hips to the collarbones: name, bone, height, depth, half width, radius. */
export function slices(body) {
  const k = body.flesh;
  const hips = body.id === "woman" ? 0.148 : 0.143;
  const y = trunkHeight(body);
  return [
    ["pelvis", "pelvis", 0.015, -0.012, k.hipHalfWidth * 0.86, k.pelvisDepth * 0.86],
    ["pelvis", "pelvis", 0.075, -0.008, hips, k.pelvisDepth * 0.88],
    ["belly", "low0", 0.135, 0.004, (k.waistHalfWidth + 0.143) / 2, k.waistDepth * 0.94],
    ["belly", "low1", 0.19, 0.008, k.waistHalfWidth, k.waistDepth * 0.93],
    ["belly", "low2", 0.245, 0.006, k.waistHalfWidth * 1.01, k.waistDepth * 0.97],
    ["ribs", "up0", 0.31, 0, k.chestHalfWidth * 0.95, k.chestDepth * 0.93],
    ["chest", "up1", 0.38, -0.004, k.chestHalfWidth, k.chestDepth * 0.95],
    ["chest", "up2", 0.445, -0.014, k.chestHalfWidth * 0.94, k.chestDepth * 0.86],
    ["shoulders", "up2", 0.5, -0.03, k.chestHalfWidth * 0.8, k.chestDepth * 0.6],
  ].map(([name, bone, height, z, half, r]) => ({ name, bone, y: y(height), z, x: half - r, r }));
}

/** Skull and face on the head's midline: ends as [height, depth], and radii. */
export function headShape(body) {
  const { height, breadth, length } = body.head;
  const top = body.stature - (body.ankleHeight + body.shin + body.thigh);
  const r = breadth / 2 + 0.002;
  const eye = top - r;
  return {
    r,
    eye,
    chin: top - height,
    skull: { a: [eye, 0.018], b: [eye - 0.006, 0.018 - (length - 2 * r)], r },
    face: { a: [eye - 0.022, 0.024], b: [top - height + 0.042, 0.046], ra: r * 0.94, rb: 0.04 },
  };
}
