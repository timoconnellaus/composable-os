/**
 * The body's skin: a mesh made from MakeHuman's CC0 body (see LICENSE.makehuman.txt), unpacked and
 * bent with the rig. The clothes are thin shells that ride on the skin.
 */

import { frames } from "./frames.js";
import { HANGERS, hangers, motions } from "./hang.js";
import { man } from "./mesh-man.js";
import { woman } from "./mesh-woman.js";
import { bearings, details, facing, links, smoothed, triangles } from "./surface.js";

const PACKED = { man, woman };
const kept = new Map();
const SLIM = 0.6;

function unpack(text, Kind) {
  const bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  return new Kind(bytes.buffer);
}

/** Everything that stays the same about a body's skin. @param {import("./body.js").Body} body */
export function meshOf(body) {
  if (kept.has(body.id)) return kept.get(body.id);
  const data = PACKED[body.id];
  const pose = data.rest;
  const rest = {
    f: frames(body, pose),
    joints: pose.joints,
    fingers: data.fingers,
    grip: data.grip,
    thumb: data.thumb,
  };
  const hung = hangers(rest, rest.f, withHands(pose.joints, data));
  const place = Float32Array.from(unpack(data.place, Int16Array), (v) => v / data.fine);
  const weight = Float32Array.from(unpack(data.weight, Uint8Array), (v) => v / 255);
  const count = place.length / 3;
  const faces = unpack(data.faces, Uint16Array);
  const mesh = {
    body,
    rest,
    hung,
    place,
    weight,
    bone: unpack(data.bone, Uint8Array),
    count,
    index: triangles(faces),
    seen: triangles(unpack(data.seen, Uint16Array)),
    ...links(faces, count),
    colours: data.colours,
  };
  mesh.shoulders = shoulderPoints(mesh.bone, weight, count);
  mesh.fine = fingerPoints(mesh.bone, weight, count);
  mesh.scratch = [0, 1, 2, 3, 4].map(() => new Float32Array(place.length));
  const smooth = smoothed(mesh, place);
  mesh.detail = details(mesh, place, smooth, bearings(mesh, smooth));
  let at = count;
  mesh.shells = data.shells.map((shell) => {
    const ends = unpack(shell.ends, Uint16Array);
    const shellFaces = unpack(shell.faces, Uint16Array);
    const made = {
      name: shell.name,
      at,
      count: ends.length / 2,
      ends,
      share: Float32Array.from(unpack(shell.share, Uint8Array), (v) => v / 255),
      off: Float32Array.from(unpack(shell.off, Int16Array), (v) => v / data.fine),
      index: triangles(shellFaces),
    };
    at += made.count;
    return made;
  });
  mesh.total = at;
  kept.set(body.id, mesh);
  return mesh;
}

const withHands = (joints, { grip, thumb }) => ({
  ...joints,
  left: { ...joints.left, hand: { grip, thumb } },
  right: { ...joints.right, hand: { grip, thumb } },
});

/** The skin carried along by the bones, before it is smoothed. */
function carried({ place, bone, weight, count }, moves, out) {
  for (let i = 0; i < count; i++) {
    let [w, x, y, z, dw, dx, dy, dz] = [0, 0, 0, 0, 0, 0, 0, 0];
    for (let k = i * 4; k < i * 4 + 4; k++) {
      const share = weight[k];
      if (share === 0) continue;
      const b = bone[k] * 8;
      w += moves[b] * share;
      x += moves[b + 1] * share;
      y += moves[b + 2] * share;
      z += moves[b + 3] * share;
      dw += moves[b + 4] * share;
      dx += moves[b + 5] * share;
      dy += moves[b + 6] * share;
      dz += moves[b + 7] * share;
    }
    const two = 2 / (w * w + x * x + y * y + z * z);
    const a = i * 3;
    const px = place[a];
    const py = place[a + 1];
    const pz = place[a + 2];
    const tx = y * pz - z * py + w * px;
    const ty = z * px - x * pz + w * py;
    const tz = x * py - y * px + w * pz;
    out[a] = px + two * (y * tz - z * ty + w * dx - x * dw + y * dz - z * dy);
    out[a + 1] = py + two * (z * tx - x * tz + w * dy - y * dw + z * dx - x * dz);
    out[a + 2] = pz + two * (x * ty - y * tx + w * dz - z * dw + x * dy - y * dx);
  }
  return out;
}

/** Points shared between an upper arm and the trunk, which bulge if only dual quaternions blend them. */
function shoulderPoints(bone, weight, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    let arm = 0;
    for (let k = i * 4; k < i * 4 + 4; k++) if (/arm\d/.test(HANGERS[bone[k]])) arm += weight[k];
    if (arm > 0.02 && arm < 0.98) out.push(i);
  }
  return out;
}

/** Points on the fingers, with how much the fingers' own bones carry them. */
function fingerPoints(bone, weight, count) {
  const out = [];
  for (let i = 0; i < count; i++) {
    let share = 0;
    for (let k = i * 4; k < i * 4 + 4; k++) if (/f\d-/.test(HANGERS[bone[k]])) share += weight[k];
    if (share > 0) out.push([i, share]);
  }
  return out;
}

/** Goes part of the way to where each bone alone would take a point, averaged. */
function slimmed({ place, bone, weight, shoulders }, moves, out) {
  for (const i of shoulders) {
    const a = i * 3;
    const [px, py, pz] = [place[a], place[a + 1], place[a + 2]];
    let [sx, sy, sz] = [0, 0, 0];
    for (let k = i * 4; k < i * 4 + 4; k++) {
      const share = weight[k];
      if (share === 0) continue;
      const b = bone[k] * 8;
      const [w, x, y, z] = [moves[b], moves[b + 1], moves[b + 2], moves[b + 3]];
      const [dw, dx, dy, dz] = [moves[b + 4], moves[b + 5], moves[b + 6], moves[b + 7]];
      const tx = y * pz - z * py + w * px;
      const ty = z * px - x * pz + w * py;
      const tz = x * py - y * px + w * pz;
      sx += share * (px + 2 * (y * tz - z * ty + w * dx - x * dw + y * dz - z * dy));
      sy += share * (py + 2 * (z * tx - x * tz + w * dy - y * dw + z * dx - x * dz));
      sz += share * (pz + 2 * (x * ty - y * tx + w * dz - z * dw + x * dy - y * dx));
    }
    out[a] += (sx - out[a]) * SLIM;
    out[a + 1] += (sy - out[a + 1]) * SLIM;
    out[a + 2] += (sz - out[a + 2]) * SLIM;
  }
  return out;
}

/**
 * The skin and clothes for a pose, in the pelvis' own axes.
 * @returns {{ position: Float32Array, normal: Float32Array }}
 */
export function bend(mesh, f, joints) {
  const { count, detail, total, scratch } = mesh;
  const position = new Float32Array(total * 3);
  const normal = new Float32Array(total * 3);
  const moves = motions(mesh.hung, hangers(mesh.rest, f, joints));
  const smooth = smoothed(mesh, slimmed(mesh, moves, carried(mesh, moves, scratch[4])));
  const [n, t] = bearings(mesh, smooth);
  for (let a = 0; a < count * 3; a += 3) {
    const d = detail[a];
    const e = detail[a + 1];
    const g = detail[a + 2];
    position[a] = smooth[a] + d * n[a] + e * t[a] + g * (n[a + 1] * t[a + 2] - n[a + 2] * t[a + 1]);
    position[a + 1] =
      smooth[a + 1] + d * n[a + 1] + e * t[a + 1] + g * (n[a + 2] * t[a] - n[a] * t[a + 2]);
    position[a + 2] =
      smooth[a + 2] + d * n[a + 2] + e * t[a + 2] + g * (n[a] * t[a + 1] - n[a + 1] * t[a]);
  }
  /* fingers are thinner than the smoothing reaches, so they stay as the bones carry them */
  for (const [i, share] of mesh.fine) {
    for (let a = i * 3; a < i * 3 + 3; a++) position[a] += (scratch[4][a] - position[a]) * share;
  }
  for (const shell of mesh.shells) wear(shell, position, n, t);
  facing(mesh.index, position.subarray(0, count * 3), normal.subarray(0, count * 3));
  for (const { index, at, count: many } of mesh.shells) {
    const own = (list) => list.subarray(at * 3, (at + many) * 3);
    facing(index, own(position), own(normal));
  }
  return { position, normal };
}

/** Puts a garment on: each of its points sits off a spot on an edge of the skin. */
function wear({ at, count, ends, share, off }, place, n, t) {
  for (let i = 0; i < count; i++) {
    const a = ends[i * 2] * 3;
    const b = ends[i * 2 + 1] * 3;
    const s = share[i];
    let nx = n[a] * (1 - s) + n[b] * s;
    let ny = n[a + 1] * (1 - s) + n[b + 1] * s;
    let nz = n[a + 2] * (1 - s) + n[b + 2] * s;
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
    nx /= l;
    ny /= l;
    nz /= l;
    let x = t[a];
    let y = t[a + 1];
    let z = t[a + 2];
    const d = x * nx + y * ny + z * nz;
    x -= d * nx;
    y -= d * ny;
    z -= d * nz;
    const m = Math.sqrt(x * x + y * y + z * z) || 1;
    x /= m;
    y /= m;
    z /= m;
    const [u, v, w] = [off[i * 3], off[i * 3 + 1], off[i * 3 + 2]];
    const to = (at + i) * 3;
    place[to] = place[a] * (1 - s) + place[b] * s + nx * u + x * v + (ny * z - nz * y) * w;
    place[to + 1] =
      place[a + 1] * (1 - s) + place[b + 1] * s + ny * u + y * v + (nz * x - nx * z) * w;
    place[to + 2] =
      place[a + 2] * (1 - s) + place[b + 2] * s + nz * u + z * v + (nx * y - ny * x) * w;
  }
}

/** The hanger that carries a skin point most, by name. */
export function strongest({ bone, weight }, i) {
  let best = i * 4;
  for (let k = best + 1; k < i * 4 + 4; k++) if (weight[k] > weight[best]) best = k;
  return { name: HANGERS[bone[best]], share: weight[best] };
}
