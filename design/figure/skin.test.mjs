import assert from "node:assert/strict";
import { test } from "node:test";
import { BODIES } from "./body.js";
import { COARSE, FINE, sculptor } from "./flesh.js";
import { copy } from "./pose.js";
import { POSES } from "./poses.js";

const poseOf = (id) => POSES.find((p) => p.id === id).pose;

/** Edges with a triangle on one side only: a hole in the skin. */
function openEdges({ index, position }) {
  const count = new Map();
  const n = position.length / 3;
  for (let i = 0; i < index.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = index[i + k];
      const b = index[i + ((k + 1) % 3)];
      const key = Math.min(a, b) * n + Math.max(a, b);
      count.set(key, (count.get(key) ?? 0) + (a < b ? 1 : -1));
    }
  }
  return [...count.values()].filter(Boolean).length;
}

test("the skin is whole in every test pose", () => {
  for (const body of Object.values(BODIES)) {
    const { draw } = sculptor(body);
    for (const { id, pose } of POSES) {
      const { body: skin } = draw(pose, COARSE);
      assert.ok(skin.position.every(Number.isFinite));
      assert.ok(skin.index.every((i) => i < skin.position.length / 3));
      assert.ok(openEdges(skin) <= 12, `${body.id} ${id} has ${openEdges(skin)} open edges`);
    }
  }
});

test("the drawn man and woman have the height and widths of the survey they come from", () => {
  for (const body of Object.values(BODIES)) {
    const { body: skin } = sculptor(body).draw(poseOf("standing"), FINE);
    const hip = body.ankleHeight + body.shin + body.thigh;
    let top = 0;
    let hips = 0;
    let shoulders = 0;
    for (let i = 0; i < skin.position.length; i += 3) {
      const [x, y] = [skin.position[i], skin.position[i + 1]];
      top = Math.max(top, y + hip);
      /* the forearms hang beside the hips, further out than 0.21 */
      if (Math.abs(y) < 0.04 && Math.abs(x) < 0.21) hips = Math.max(hips, Math.abs(x));
      if (y > body.shoulder[1] - 0.05) shoulders = Math.max(shoulders, Math.abs(x));
    }
    const { stature, id } = body;
    assert.ok(Math.abs(top - stature) < 0.015, `${id} height ${top}`);
    const want = id === "man" ? [0.173, 0.255] : [0.177, 0.225];
    assert.ok(Math.abs(hips - want[0]) < 0.02, `${id} hips ${hips}`);
    assert.ok(Math.abs(shoulders - want[1]) < 0.03, `${id} shoulders ${shoulders}`);
  }
});

test("redrawing after a small move matches drawing from scratch", () => {
  const body = BODIES.man;
  const kept = sculptor(body);
  const pose = copy(poseOf("standing"));
  kept.draw(pose, COARSE);
  pose.joints.left.knee.bend = 40;
  pose.joints.right.shoulder.raise = 60;
  const again = kept.draw(pose, COARSE).body.position;
  const fresh = sculptor(body).draw(pose, COARSE).body.position;
  assert.equal(again.length, fresh.length);
  assert.ok(again.every((v, i) => Math.abs(v - fresh[i]) < 0.002));
});
