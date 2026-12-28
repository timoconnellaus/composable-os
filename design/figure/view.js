/** Draws the figure, the floor and the bar with three.js. Knows nothing of joints or limits. */

import * as THREE from "three";
import { OrbitControls } from "three/orbit";
import { skeleton } from "./skeleton.js";
import { BAR_HEIGHT, BAR_RADIUS } from "./stand.js";

const matrix = ({ o, m }) =>
  new THREE.Matrix4().set(
    m[0],
    m[1],
    m[2],
    o[0],
    m[3],
    m[4],
    m[5],
    o[1],
    m[6],
    m[7],
    m[8],
    o[2],
    0,
    0,
    0,
    1,
  );

/** One mesh for each colour, all sharing the same points. */
function dressed({ position, normal, pieces }) {
  const shared = new THREE.BufferGeometry();
  shared.setAttribute("position", new THREE.BufferAttribute(position, 3));
  shared.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  return pieces.map(({ colour, index }) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", shared.getAttribute("position"));
    geometry.setAttribute("normal", shared.getAttribute("normal"));
    geometry.setIndex(new THREE.BufferAttribute(Uint32Array.from(index), 1));
    const material = new THREE.MeshStandardMaterial({
      color: colour,
      roughness: 0.62,
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  });
}

export function stage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 40);

  scene.add(new THREE.HemisphereLight(0xffffff, 0x747b98, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 2.1);
  sun.position.set(1.8, 4.6, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -1.8, right: 1.8, top: 2, bottom: -2, near: 1, far: 9 });
  sun.shadow.normalBias = 0.025;
  sun.shadow.radius = 6;
  sun.shadow.intensity = 0.7;
  scene.add(sun, sun.target);
  const back = new THREE.DirectionalLight(0xdfe6ff, 0.55);
  back.position.set(-2.5, 2.5, -3);
  scene.add(back);

  const figure = new THREE.Group();
  figure.matrixAutoUpdate = false;
  let worn = null;
  scene.add(figure);

  const floor = new THREE.Group();
  const shade = new THREE.Mesh(
    new THREE.CircleGeometry(1.7, 72),
    new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 }),
  );
  shade.rotation.x = -Math.PI / 2;
  shade.receiveShadow = true;
  floor.add(shade);
  scene.add(floor);

  const bar = new THREE.Mesh(
    new THREE.CylinderGeometry(BAR_RADIUS, BAR_RADIUS, 1.5, 24),
    new THREE.MeshStandardMaterial({ color: 0x7d859c, roughness: 0.35, metalness: 0.4 }),
  );
  bar.rotation.z = Math.PI / 2;
  bar.position.y = BAR_HEIGHT;
  bar.castShadow = true;
  scene.add(bar);

  return {
    camera,
    renderer,
    scene,
    figure,
    floor,
    /** Puts a drawn figure on the stage. */
    show(drawn) {
      if (worn !== drawn.pieces) {
        for (const mesh of [...figure.children]) {
          mesh.geometry.dispose();
          mesh.material.dispose();
          figure.remove(mesh);
        }
        figure.add(...dressed(drawn));
        worn = drawn.pieces;
      }
      const { position, normal } = figure.children[0].geometry.attributes;
      position.array.set(drawn.position);
      normal.array.set(drawn.normal);
      position.needsUpdate = true;
      normal.needsUpdate = true;
      for (const { geometry } of figure.children) {
        geometry.boundingSphere = null;
        geometry.boundingBox = null;
      }
    },
    /** Moves the whole figure. */
    stand(root, hanging) {
      figure.matrix.copy(matrix(root));
      figure.updateMatrixWorld(true);
      bar.visible = hanging;
    },
    aim(x, y, z) {
      sun.target.position.set(x, y, z);
      sun.position.set(x + 1.8, y + 3.6, z + 3);
    },
    colours(ground) {
      shade.material.color.set(ground);
    },
    hit(ray) {
      return ray.intersectObject(figure, true)[0]?.point;
    },
    render: () => renderer.render(scene, camera),
    size(w, h, ratio) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    },
  };
}

/** The stage with a camera to move around it, clicking and dragging. */
export function explorer(canvas, touch) {
  const s = stage(canvas);
  const { camera } = s;
  const bones = skeleton(s.scene);
  bones.show(false);
  const orbit = new OrbitControls(camera, canvas);
  Object.assign(orbit, { enablePan: false, minDistance: 0.7, maxDistance: 9 });
  orbit.rotateSpeed = 0.8;

  const paint = () => {
    camera.updateMatrixWorld();
    s.render();
  };
  orbit.addEventListener("change", paint);

  const ray = new THREE.Raycaster();
  const spot = new THREE.Vector2();
  const aim = (event) => {
    const box = canvas.getBoundingClientRect();
    spot.set(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      1 - ((event.clientY - box.top) / box.height) * 2,
    );
    ray.setFromCamera(spot, camera);
    return ray;
  };

  let held = null;
  const plane = new THREE.Plane();
  const point = new THREE.Vector3();
  const away = new THREE.Vector3();
  canvas.addEventListener(
    "pointerdown",
    (event) => {
      if (event.button !== 0 || !event.isPrimary) return;
      const hit = s.hit(aim(event));
      if (!hit) return;
      const limb = touch.start(hit.toArray());
      if (!limb) return;
      plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(point), hit);
      held = { limb, from: new THREE.Vector3(...limb.from), hit: hit.clone() };
      canvas.setPointerCapture(event.pointerId);
      event.stopImmediatePropagation();
      canvas.focus({ preventScroll: true });
    },
    { capture: true },
  );
  canvas.addEventListener("pointermove", (event) => {
    if (!held || !aim(event).ray.intersectPlane(plane, point)) return;
    const target = point.sub(held.hit).add(held.from).toArray();
    touch.move(held.limb, target, camera.getWorldDirection(away).toArray());
  });
  const drop = () => {
    if (held) touch.end();
    held = null;
  };
  canvas.addEventListener("pointerup", drop);
  canvas.addEventListener("pointercancel", drop);

  const around = new THREE.Spherical();
  canvas.addEventListener("keydown", (event) => {
    const [turn, tip, zoom] = KEYS[event.key] ?? [0, 0, 1];
    if (!KEYS[event.key]) return;
    event.preventDefault();
    around.setFromVector3(camera.position.clone().sub(orbit.target));
    around.theta += turn;
    around.phi = Math.min(3, Math.max(0.1, around.phi + tip));
    around.radius = Math.min(9, Math.max(0.7, around.radius * zoom));
    camera.position.setFromSpherical(around).add(orbit.target);
    orbit.update();
    paint();
  });

  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  const colours = () => {
    s.colours(getComputedStyle(document.documentElement).getPropertyValue("--floor").trim());
    paint();
  };
  new MutationObserver(colours).observe(document.documentElement, {
    attributeFilter: ["data-theme"],
  });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", colours);

  const fit = () => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (w && h) s.size(w, h, Math.min(2, devicePixelRatio));
  };
  new ResizeObserver(() => {
    fit();
    paint();
  }).observe(canvas);
  fit();
  colours();
  camera.position.set(1.6, 1.3, 4.2);

  return {
    show: s.show,
    render: paint,
    bones: bones.update,
    showBones(on) {
      bones.show(on);
      paint();
    },
    stand(root, support) {
      s.stand(root, support === "bar");
      s.floor.visible = support === "floor";
    },
    /** Looks at the whole figure from where the camera already is. */
    frame() {
      requestAnimationFrame(() => {
        box.setFromObject(s.figure);
        box.getCenter(orbit.target);
        box.getSize(size);
        const across = Math.hypot(size.x, size.z) / Math.min(1, camera.aspect);
        const tall = size.y / Math.min(1, camera.aspect * 1.2);
        const far = Math.max(across, tall) / 2 / Math.tan((camera.fov * Math.PI) / 360);
        const way = camera.position.clone().sub(orbit.target).normalize();
        camera.position.copy(orbit.target).addScaledVector(way, far * 1.12 + 0.35);
        s.aim(...orbit.target.toArray());
        orbit.update();
        paint();
      });
    },
  };
}

const KEYS = {
  ArrowLeft: [-0.12, 0, 1],
  ArrowRight: [0.12, 0, 1],
  ArrowUp: [0, -0.1, 1],
  ArrowDown: [0, 0.1, 1],
  "+": [0, 0, 0.9],
  "=": [0, 0, 0.9],
  "-": [0, 0, 1.11],
};
