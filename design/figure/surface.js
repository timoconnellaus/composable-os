/** Sums over a mesh of points and faces: neighbours, smoothing and which way the surface faces. */

/** Rounds of smoothing after bending, which open out folds; the shape's detail is put back after. */
const ROUNDS = 12;
const SHARE = 0.6;

/** Faces of four corners as triangles; a triangle is stored with its last corner twice. */
export function triangles(faces) {
  const out = [];
  for (let i = 0; i < faces.length; i += 4) {
    const [a, b, c, d] = faces.subarray(i, i + 4);
    out.push(a, b, c);
    if (c !== d) out.push(a, c, d);
  }
  return Uint32Array.from(out);
}

/** Which points are joined to which, side by side in one list. */
export function links(faces, count) {
  const near = Array.from({ length: count }, () => new Set());
  for (let i = 0; i < faces.length; i += 4) {
    for (let k = 0; k < 4; k++) {
      const a = faces[i + k];
      const b = faces[i + ((k + 1) % 4)];
      if (a === b) continue;
      near[a].add(b);
      near[b].add(a);
    }
  }
  const start = new Uint32Array(count + 1);
  near.forEach((set, i) => {
    start[i + 1] = start[i] + set.size;
  });
  return { start, link: Uint32Array.from(near.flatMap((set) => [...set])) };
}

/** Each point moves toward the middle of its neighbours, a few times over. */
export function smoothed({ start, link, count, scratch }, from) {
  let a = scratch[0];
  let b = scratch[1];
  a.set(from);
  for (let round = 0; round < ROUNDS; round++) {
    for (let i = 0; i < count; i++) {
      const first = start[i];
      const end = start[i + 1];
      let x = 0;
      let y = 0;
      let z = 0;
      for (let k = first; k < end; k++) {
        const j = link[k] * 3;
        x += a[j];
        y += a[j + 1];
        z += a[j + 2];
      }
      const n = SHARE / (end - first);
      const at = i * 3;
      b[at] = a[at] * (1 - SHARE) + x * n;
      b[at + 1] = a[at + 1] * (1 - SHARE) + y * n;
      b[at + 2] = a[at + 2] * (1 - SHARE) + z * n;
    }
    [a, b] = [b, a];
  }
  return a;
}

/** The way the surface faces at each point. */
export function facing(index, place, out) {
  out.fill(0);
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i] * 3;
    const b = index[i + 1] * 3;
    const c = index[i + 2] * 3;
    const ux = place[b] - place[a];
    const uy = place[b + 1] - place[a + 1];
    const uz = place[b + 2] - place[a + 2];
    const vx = place[c] - place[a];
    const vy = place[c + 1] - place[a + 1];
    const vz = place[c + 2] - place[a + 2];
    const x = uy * vz - uz * vy;
    const y = uz * vx - ux * vz;
    const z = ux * vy - uy * vx;
    for (let k = 0; k < 3; k++) {
      const at = index[i + k] * 3;
      out[at] += x;
      out[at + 1] += y;
      out[at + 2] += z;
    }
  }
  for (let i = 0; i < out.length; i += 3) {
    const l = Math.sqrt(out[i] ** 2 + out[i + 1] ** 2 + out[i + 2] ** 2) || 1;
    out[i] /= l;
    out[i + 1] /= l;
    out[i + 2] /= l;
  }
  return out;
}

/** Two directions at every point, out from the surface and along it. */
export function bearings({ index, start, link, count, scratch }, place) {
  const out = facing(index, place, scratch[2]);
  const along = scratch[3];
  for (let i = 0; i < count; i++) {
    const a = i * 3;
    const b = link[start[i]] * 3;
    let x = place[b] - place[a];
    let y = place[b + 1] - place[a + 1];
    let z = place[b + 2] - place[a + 2];
    const d = x * out[a] + y * out[a + 1] + z * out[a + 2];
    x -= d * out[a];
    y -= d * out[a + 1];
    z -= d * out[a + 2];
    const l = Math.sqrt(x * x + y * y + z * z) || 1;
    along[a] = x / l;
    along[a + 1] = y / l;
    along[a + 2] = z / l;
  }
  return [out, along];
}

/** What smoothing took away at rest, in each point's own directions. */
export function details({ count }, place, smooth, [n, t]) {
  const out = new Float32Array(count * 3);
  for (let a = 0; a < count * 3; a += 3) {
    const x = place[a] - smooth[a];
    const y = place[a + 1] - smooth[a + 1];
    const z = place[a + 2] - smooth[a + 2];
    const ux = n[a + 1] * t[a + 2] - n[a + 2] * t[a + 1];
    const uy = n[a + 2] * t[a] - n[a] * t[a + 2];
    const uz = n[a] * t[a + 1] - n[a + 1] * t[a];
    out[a] = x * n[a] + y * n[a + 1] + z * n[a + 2];
    out[a + 1] = x * t[a] + y * t[a + 1] + z * t[a + 2];
    out[a + 2] = x * ux + y * uy + z * uz;
  }
  return out;
}
