/** The bones as lines and joints as dots, drawn over the figure. */

import * as THREE from "three";

const LIMB = [
  ["neck0", "collar"],
  ["collar", "blade"],
  ["blade", "arm"],
  ["arm", "forearm"],
  ["forearm", "hand"],
  ["pelvis", "thigh"],
  ["thigh", "shin"],
  ["shin", "foot"],
  ["foot", "toes"],
];
const SPINE = [
  "pelvis",
  "low0",
  "low1",
  "low2",
  "up0",
  "up1",
  "up2",
  "up3",
  "neck0",
  "neck1",
  "head",
];
const MIDDLE = new Set(SPINE);

const LINES = [
  ...SPINE.slice(1).map((name, i) => [SPINE[i], name]),
  ...["left", "right"].flatMap((side) =>
    LIMB.map((ends) => ends.map((n) => (MIDDLE.has(n) ? n : `${side}.${n}`))),
  ),
];
const DOTS = [...new Set(LINES.flat())];

export function skeleton(parent) {
  const over = { depthTest: false, transparent: true };
  const lines = new THREE.LineSegments(
    new THREE.BufferGeometry().setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(LINES.length * 6), 3),
    ),
    new THREE.LineBasicMaterial({ color: 0xd4380d, ...over }),
  );
  const dots = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.0095, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xd4380d, ...over }),
    DOTS.length,
  );
  for (const mesh of [lines, dots]) {
    mesh.renderOrder = 5;
    mesh.frustumCulled = false;
    parent.add(mesh);
  }
  return {
    show(on) {
      lines.visible = on;
      dots.visible = on;
    },
    /** @param {Record<string, { o: number[] }>} f frames in the world */
    update(f) {
      const at = lines.geometry.getAttribute("position");
      LINES.forEach(([a, b], i) => {
        at.setXYZ(i * 2, ...f[a].o);
        at.setXYZ(i * 2 + 1, ...f[b].o);
      });
      at.needsUpdate = true;
      const matrix = new THREE.Matrix4();
      DOTS.forEach((name, i) => {
        dots.setMatrixAt(i, matrix.makeTranslation(...f[name].o));
      });
      dots.instanceMatrix.needsUpdate = true;
    },
  };
}
