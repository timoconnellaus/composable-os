import assert from "node:assert/strict";
import { test } from "node:test";
import { BODIES } from "./body.js";
import { sculptor } from "./figure.js";
import { frames } from "./frames.js";
import { distance } from "./math.js";
import { meshOf } from "./mesh.js";
import { copy } from "./pose.js";
import { POSES } from "./poses.js";

const poseOf = (id) => POSES.find((p) => p.id === id).pose;
const point = (list, i) => [list[i * 3], list[i * 3 + 1], list[i * 3 + 2]];

/** Each edge once, with how many triangles use it. */
function edges(index) {
  const count = new Map();
  for (let i = 0; i < index.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const [a, b] = [index[i + k], index[i + ((k + 1) % 3)]];
      const key = `${Math.min(a, b)} ${Math.max(a, b)}`;
      count.set(key, (count.get(key) ?? 0) + 1);
    }
  }
  return count;
}

test("the skin has no holes, and clothes are open only at their hems", () => {
  for (const body of Object.values(BODIES)) {
    const mesh = meshOf(body);
    assert.ok(
      [...edges(mesh.index).values()].every((n) => n === 2),
      `${body.id} skin`,
    );
    for (const { name, index, count } of mesh.shells) {
      assert.ok(index.every((i) => i < count));
      const open = [...edges(index).values()].filter((n) => n !== 2).length;
      assert.ok(open < edges(index).size * 0.2, `${body.id} ${name} has ${open} open edges`);
    }
  }
});

test("no pose tears, folds up or blows out the skin", () => {
  for (const body of Object.values(BODIES)) {
    const mesh = meshOf(body);
    const { draw } = sculptor(body);
    const pairs = [...edges(mesh.index).keys()].map((key) => key.split(" ").map(Number));
    const rest = pairs.map(([a, b]) => distance(point(mesh.place, a), point(mesh.place, b)));
    for (const { id, pose } of POSES) {
      const { position, normal } = draw(pose);
      assert.ok(position.every(Number.isFinite) && normal.every(Number.isFinite));
      const worst = Math.max(
        ...pairs.map(([a, b], i) => distance(point(position, a), point(position, b)) - rest[i]),
      );
      assert.ok(worst < 0.06, `${body.id} ${id}: an edge grew by ${worst} m`);
    }
  }
});

test("the drawn man and woman have the height and widths of the survey they come from", () => {
  for (const body of Object.values(BODIES)) {
    const { position } = sculptor(body).draw(poseOf("standing"));
    const hip = body.ankleHeight + body.shin + body.thigh;
    let [top, low, hips, shoulders] = [0, 0, 0, 0];
    for (let i = 0; i < position.length; i += 3) {
      const [x, y] = [Math.abs(position[i]), position[i + 1]];
      top = Math.max(top, y + hip);
      low = Math.min(low, y + hip);
      /* the forearms hang beside the hips, further out than 0.21 */
      if (Math.abs(y) < 0.04 && x < 0.21) hips = Math.max(hips, x);
      if (y > body.shoulder[1] - 0.05) shoulders = Math.max(shoulders, x);
    }
    const { stature, id } = body;
    assert.ok(Math.abs(top - stature) < 0.015, `${id} height ${top}`);
    assert.ok(Math.abs(low) < 0.015, `${id} soles ${low}`);
    const want = id === "man" ? [0.173, 0.255] : [0.177, 0.225];
    assert.ok(Math.abs(hips - want[0]) < 0.02, `${id} hips ${hips}`);
    assert.ok(Math.abs(shoulders - want[1]) < 0.03, `${id} shoulders ${shoulders}`);
  }
});

test("a joint's skin stays round the joint", () => {
  for (const body of Object.values(BODIES)) {
    const { draw } = sculptor(body);
    for (const { id, pose } of POSES) {
      const { position } = draw(pose);
      const root = { lean: 0, side: 0, turn: 0, position: [0, 0, 0] };
      const f = frames(body, { ...pose, root });
      for (const name of ["left.forearm", "right.hand", "left.shin", "right.foot"]) {
        let least = 1;
        for (let i = 0; i < position.length / 3; i++) {
          least = Math.min(least, distance(f[name].o, point(position, i)));
        }
        assert.ok(least > 0.008 && least < 0.06, `${body.id} ${id} ${name} ${least}`);
      }
    }
  }
});

test("drawing doesn't depend on what was drawn before", () => {
  const kept = sculptor(BODIES.man);
  const pose = copy(poseOf("standing"));
  const first = kept.draw(pose).position;
  kept.draw(poseOf("squat"));
  assert.deepEqual(kept.draw(pose).position, first);
});

test("a touched place is named after the part it is on", () => {
  for (const body of Object.values(BODIES)) {
    const { partNear } = sculptor(body);
    const pose = poseOf("standing");
    assert.equal(partNear(pose, [0, body.skull[0] + 0.1, 0.1]), "head");
    assert.equal(partNear(pose, [0, 0.2, 0.12]), "trunk");
    assert.equal(partNear(pose, [body.hipHalf, -0.25, 0.1]), "left.thigh");
    assert.equal(partNear(pose, [-body.hipHalf, -body.thigh - 0.2, 0.05]), "right.shin");
  }
});
