import assert from "node:assert/strict";
import { test } from "node:test";
import { BODIES } from "./body.js";
import { gap } from "./contact.js";
import { movement, parts } from "./controls.js";
import { gripPoint } from "./frames.js";
import { RANGES } from "./limits.js";
import { distance, turnVec } from "./math.js";
import { copy, jointNames, read, solver, standing, write } from "./pose.js";
import { POSES } from "./poses.js";
import { endPoint, reach } from "./reach.js";
import { BAR_HEIGHT, balance, settle } from "./stand.js";

const rigs = Object.values(BODIES).map(solver);
const near = (a, b, by, what) =>
  assert.ok(Math.abs(a - b) <= by, `${what}: ${a} should be within ${by} of ${b}`);
const fine = (rig, pose, what) => {
  const found = rig.check(pose);
  assert.equal(found.length, 0, `${what}: ${found[0]?.joint} ${found[0]?.why}`);
};

/** The same numbers every run. */
function dice(seed) {
  let s = seed;
  return () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };
}

function swapSides(pose) {
  const out = copy(pose);
  [out.joints.left, out.joints.right] = [out.joints.right, out.joints.left];
  for (const name of ["lowBack", "upperBack", "neck"]) {
    out.joints[name].side *= -1;
    out.joints[name].turn *= -1;
  }
  return out;
}

/** A pose reached by many random moves, checking nothing on the way. */
function wander(rig, rnd, moves) {
  let pose = standing();
  for (let i = 0; i < moves; i++) {
    const joint = jointNames[Math.floor(rnd() * jointNames.length)];
    const axes = Object.keys(RANGES[joint.split(".").at(-1)]);
    const axis = axes[Math.floor(rnd() * axes.length)];
    const [low, high] = rig.bounds(joint, axis);
    pose = rig.move(pose, joint, axis, low - 20 + rnd() * (high - low + 40)).pose;
  }
  return pose;
}

test("standing and every test pose can be held by both bodies", () => {
  for (const rig of rigs) {
    fine(rig, standing(), "standing");
    for (const { name, pose } of POSES) {
      fine(rig, pose, `${rig.body.id} ${name}`);
      assert.equal(rig.load(pose).changed, false);
    }
  }
});

test("each joint alone stops at its own limit, both ways, however far it is asked to go", () => {
  for (const rig of rigs) {
    for (const joint of jointNames) {
      for (const axis in RANGES[joint.split(".").at(-1)]) {
        const [low, high] = rig.bounds(joint, axis);
        for (const target of [-9999, 9999]) {
          const { pose, value, reached, stoppedBy } = rig.move(standing(), joint, axis, target);
          assert.ok(value >= low - 1e-6 && value <= high + 1e-6, `${joint} ${axis} ${value}`);
          assert.equal(reached, false);
          assert.ok(stoppedBy.why.length > 10, `${joint} ${axis} says why`);
          fine(rig, pose, `${joint} ${axis}`);
        }
      }
    }
  }
});

test("check() names what is wrong with a pose set by hand", () => {
  for (const rig of rigs) {
    for (const [joint, axis, value] of [
      ["left.knee", "bend", -15],
      ["right.knee", "bend", 170],
      ["left.elbow", "bend", -20],
      ["left.hip", "bend", 150],
      ["right.shoulder", "turn", 150],
      ["lowBack", "turn", 30],
      ["neck", "turn", 120],
      ["left.ankle", "bend", 60],
    ]) {
      const pose = standing();
      write(pose, joint, axis, value);
      assert.ok(
        rig.check(pose).some((b) => b.joint === joint),
        `${joint} ${axis} ${value}`,
      );
    }
  }
});

test("hands can rest on hips and thighs, and legs can cross", () => {
  for (const rig of rigs) {
    const { body } = rig;
    /* how near the palm comes to a place beside the body, through poses the body can hold */
    const palm = (start, target) => {
      let pose = start;
      for (let i = 0; i < 25; i++) pose = reach(rig, pose, "left", "hand", target).pose;
      fine(rig, pose, "hand at rest on the body");
      return distance(endPoint(body, rig.frames(pose), "left", "hand"), target);
    };
    const hip = [0.205, 1 + body.lowBack[0][0] * 0.5, 0.03];
    assert.ok(palm(standing(), hip) < 0.03, `${body.id} hand on hip ${palm(standing(), hip)}`);
    let seat = standing();
    for (const side of ["left", "right"]) {
      seat = rig.move(seat, `${side}.hip`, "turn", 0).pose;
      seat = rig.move(seat, `${side}.shoulder`, "raise", 35).pose;
      seat = rig.move(seat, `${side}.hip`, "bend", 80).pose;
      seat = rig.move(seat, `${side}.knee`, "bend", 80).pose;
    }
    const lap = [body.hipHalf + 0.01, 1.12, 0.27];
    assert.ok(palm(seat, lap) < 0.03, `${body.id} hand on thigh ${palm(seat, lap)}`);

    let crossed = seat;
    for (const [joint, axis, to] of [
      ["hip", "bend", 116],
      ["knee", "bend", 45],
      ["hip", "out", -30],
      ["knee", "bend", 95],
    ]) {
      crossed = rig.move(crossed, `left.${joint}`, axis, to).pose;
    }
    const f = rig.frames(crossed);
    const ahead = (part) => f[`left.${part}`].o[0] - f[`right.${part}`].o[0];
    assert.ok(ahead("shin") < 0.06, `${body.id} knee over knee ${ahead("shin")}`);
    assert.ok(ahead("foot") < -0.1, `${body.id} foot across ${ahead("foot")}`);
  }
});

test("left and right mirror each other", () => {
  const rnd = dice(11);
  for (const rig of rigs) {
    for (let n = 0; n < 40; n++) {
      const pose = wander(rig, rnd, 12);
      const a = rig.frames(pose);
      const other = swapSides(pose);
      fine(rig, other, "mirrored pose");
      const b = rig.frames(other);
      for (const name in a) {
        const twin = name.replace(/^(left|right)/, (s) => (s === "left" ? "right" : "left"));
        near(a[name].o[0], -b[twin].o[0], 1e-9, name);
        near(a[name].o[1], b[twin].o[1], 1e-9, name);
        near(a[name].o[2], b[twin].o[2], 1e-9, name);
      }
    }
  }
});

test("hamstrings: a straight knee bends less at the hip, and a flexed hip stops the knee", () => {
  for (const rig of rigs) {
    const straight = rig.move(standing(), "left.hip", "bend", 180);
    assert.match(straight.stoppedBy.why, /Hamstrings.*bend the knee/);
    const bent = rig.move(standing(), "left.knee", "bend", 100).pose;
    const tucked = rig.move(bent, "left.hip", "bend", 180);
    assert.ok(tucked.value > straight.value + 20);
    const kick = rig.move(tucked.pose, "left.knee", "bend", 0);
    assert.ok(kick.value > 30);
    assert.match(kick.stoppedBy.why, /Hamstrings.*lower the thigh/);
  }
});

test("front of the thigh: the leg goes back less with the knee folded", () => {
  for (const rig of rigs) {
    const straight = rig.move(standing(), "left.hip", "bend", -90).value;
    const folded = rig.move(standing(), "left.knee", "bend", 140).pose;
    const back = rig.move(folded, "left.hip", "bend", -90);
    assert.ok(back.value > straight + 12);
    assert.match(back.stoppedBy.why, /front of the thigh/);
  }
});

test("calf: the ankle bends further with the knee bent", () => {
  for (const rig of rigs) {
    const straight = rig.move(standing(), "left.ankle", "bend", 90);
    assert.match(straight.stoppedBy.why, /calf/);
    const bent = rig.move(standing(), "left.knee", "bend", 70).pose;
    assert.ok(rig.move(bent, "left.ankle", "bend", 90).value > straight.value + 12);
  }
});

test("hip: a wide straddle needs the leg turned out", () => {
  for (const rig of rigs) {
    /* the arm goes up first, or the leg would lift into the hand */
    const free = rig.move(standing(), "left.shoulder", "raise", 90).pose;
    const turned = (deg) => rig.move(free, "left.hip", "turn", deg).pose;
    const forward = rig.move(turned(-10), "left.hip", "out", 90);
    const out = rig.move(turned(50), "left.hip", "out", 90);
    assert.ok(forward.value < 52 && out.value > 80, `${forward.value} ${out.value}`);
    assert.match(forward.stoppedBy.why, /turn the leg out/);
  }
});

test("shoulder blade: raising the arm lifts and turns the blade with it", () => {
  for (const rig of rigs) {
    const up = rig.move(standing(), "left.shoulder", "raise", 175).pose;
    const before = rig.frames(standing());
    const after = rig.frames(up);
    assert.ok(after["left.arm"].o[1] > before["left.arm"].o[1] + 0.05);
    assert.ok(after["left.blade"].o[1] > before["left.blade"].o[1] + 0.02);
    near(after["right.arm"].o[1], before["right.arm"].o[1], 1e-9, "the other shoulder");
  }
});

test("shoulder: turning range changes with where the arm is, and stays small behind", () => {
  for (const rig of rigs) {
    const at = (plane, raise) => {
      const turned = rig.move(standing(), "left.shoulder", "plane", plane).pose;
      return rig.move(turned, "left.shoulder", "raise", raise).pose;
    };
    const side = rig.range(at(0, 90), "left.shoulder", "turn");
    const front = rig.range(at(90, 90), "left.shoulder", "turn");
    assert.ok(side[1] - side[0] > 120 && Math.abs(side[0] - front[0]) > 10);
    const back = rig.move(at(-90, 10), "left.shoulder", "raise", 180);
    assert.ok(back.value > 45 && back.value < 80, `arm back ${back.value}`);
  }
});

test("the lower back hardly turns and the upper back does", () => {
  for (const rig of rigs) {
    const [, low] = rig.range(standing(), "lowBack", "turn");
    const [, up] = rig.range(standing(), "upperBack", "turn");
    assert.ok(low <= 10 && up >= 30);
  }
});

test("a tight fist bends less at the wrist", () => {
  for (const rig of rigs) {
    const open = rig.move(standing(), "left.wrist", "bend", 90).value;
    const fist = rig.move(standing(), "left.hand", "grip", 100).pose;
    assert.ok(rig.move(fist, "left.wrist", "bend", 90).value < open - 15);
  }
});

test("tilting the pelvis leaves the legs and ribs facing where they were", () => {
  for (const rig of rigs) {
    const go = movement(rig, "pelvis", "tilt", false).go(standing(), 15);
    fine(rig, go.pose, "tilted");
    const before = rig.frames(standing());
    const after = rig.frames(go.pose);
    for (const name of ["left.thigh", "up0"]) {
      for (let i = 0; i < 9; i++) near(after[name].m[i], before[name].m[i], 0.02, name);
    }
  }
});

test("bones never change length", () => {
  const rnd = dice(5);
  for (const rig of rigs) {
    const { body } = rig;
    for (let n = 0; n < 60; n++) {
      const f = rig.frames(wander(rig, rnd, 10));
      for (const s of ["left", "right"]) {
        const between = (a, b) => distance(f[`${s}.${a}`].o, f[`${s}.${b}`].o);
        near(between("arm", "forearm"), body.upperArm, 1e-9, "upper arm");
        near(between("forearm", "hand"), body.forearm, 1e-9, "forearm");
        near(between("thigh", "shin"), body.thigh, 1e-9, "thigh");
        near(between("shin", "foot"), body.shin, 1e-9, "shin");
        near(distance(f.pelvis.o, f[`${s}.thigh`].o), body.hipHalf, 1e-9, "pelvis");
      }
    }
  }
});

test("thousands of random moves never leave a pose that breaks a rule", () => {
  const rnd = dice(2027);
  for (const rig of rigs) {
    let pose = standing();
    for (let i = 0; i < 2500; i++) {
      if (i % 125 === 0) pose = standing();
      const { id, moves } = parts[Math.floor(rnd() * parts.length)];
      const { axis } = moves[Math.floor(rnd() * moves.length)];
      const m = movement(rig, id, axis, rnd() < 0.4);
      const [low, high] = m.ends;
      pose = m.go(pose, low - 15 + rnd() * (high - low + 30)).pose;
      fine(rig, pose, `move ${i} ${id} ${axis}`);
    }
  }
});

test("dragging a hand or foot anywhere keeps to the rules, and reaches easy places", () => {
  const rnd = dice(99);
  for (const rig of rigs) {
    let pose = standing();
    for (let i = 0; i < 700; i++) {
      if (i % 35 === 0) pose = standing();
      const side = rnd() < 0.5 ? "left" : "right";
      const limb = rnd() < 0.5 ? "hand" : "foot";
      const target = [rnd() * 1.6 - 0.8, rnd() * 2.2, rnd() * 1.6 - 0.8];
      pose = reach(rig, pose, side, limb, target).pose;
      fine(rig, pose, `drag ${i} ${side} ${limb}`);
    }
    let easy = standing();
    const goal = [0.35, 1.35, 0.35];
    for (let i = 0; i < 8; i++) easy = reach(rig, easy, "left", "hand", goal).pose;
    near(distance(endPoint(rig.body, rig.frames(easy), "left", "hand"), goal), 0, 0.005, "hand");
  }
});

test("a broken or careless pose is brought back to one a body can hold", () => {
  const rnd = dice(41);
  for (const rig of rigs) {
    for (const data of [null, {}, { joints: { left: { knee: { bend: "x" } } } }, { root: [] }]) {
      fine(rig, rig.load(data).pose, "careless data");
    }
    for (let n = 0; n < 25; n++) {
      const wild = standing();
      for (const joint of jointNames) {
        for (const axis in RANGES[joint.split(".").at(-1)]) {
          write(wild, joint, axis, rnd() * 400 - 200);
        }
      }
      const { pose, changed } = rig.load(wild);
      assert.equal(changed, true);
      fine(rig, pose, "wild data");
    }
  }
});

test("poses are plain data", () => {
  for (const { pose } of POSES) assert.deepEqual(JSON.parse(JSON.stringify(pose)), pose);
});

test("the body is where it should be in poses we know", () => {
  for (const rig of rigs) {
    const { body } = rig;
    const at = (id) => {
      const { pose, support } = POSES.find((p) => p.id === id);
      return rig.frames(settle(rig, pose, support));
    };
    const stand = at("standing");
    near(stand.pelvis.o[1], body.ankleHeight + body.shin + body.thigh, 0.012, "hip height");
    near(stand.pelvis.o[1] + body.skull[0], body.stature * 0.93, 0.03, "base of the skull");

    const up = rig.frames(rig.move(standing(), "left.shoulder", "raise", 175).pose);
    assert.ok(up["left.hand"].o[1] > up.head.o[1] + 0.25, "hand above the head");

    const lever = at("lever");
    near(lever["left.arm"].o[1], lever["left.foot"].o[1], 0.08, "front lever is level");
    near(gripPoint(body, lever, "left")[1], BAR_HEIGHT, 0.001, "hand at the bar");
    for (const id of ["lever", "straddle", "tuck"]) {
      const f = at(id);
      near(balance(body, f)[2], gripPoint(body, f, "left")[2], 0.03, `${id} hangs under the bar`);
      const knuckles = turnVec(f["left.hand"].m, [0, 0, 1]);
      assert.ok(Math.abs(knuckles[0]) > 0.97, `${id} hand lies along the bar`);
    }

    const squat = at("squat");
    assert.ok(squat.pelvis.o[1] < squat["left.shin"].o[1], "hips below knees");
    assert.ok(turnVec(squat["left.foot"].m, [0, 1, 0])[1] > 0.98, "feet flat");

    const hand = at("handstand");
    assert.ok(hand["left.foot"].o[1] > hand.head.o[1] + 1);
    near(balance(body, hand)[2], hand["left.hand"].o[2], 0.12, "handstand is over the hands");

    const splits = at("splits");
    assert.ok(distance(splits["left.foot"].o, splits["right.foot"].o) > 0.95 * body.stature);
  }
});

test("moves say what stopped them, and an angle asked for is an angle given", () => {
  for (const rig of rigs) {
    const { pose, value, reached } = rig.move(standing(), "left.elbow", "bend", 75);
    assert.equal(value, 75);
    assert.equal(reached, true);
    assert.equal(read(pose, "left.elbow", "bend"), 75);
    assert.throws(() => rig.move(standing(), "left.elbow", "twist", 5));
    assert.throws(() => rig.move(standing(), "left.elbow", "bend", Number.NaN));
  }
});

test("distance between two rods", () => {
  near(gap([0, 0, 0], [1, 0, 0], [0.5, 1, -1], [0.5, 1, 1]), 1, 1e-12, "crossing");
  near(gap([0, 0, 0], [1, 0, 0], [3, 0, 0], [4, 0, 0]), 2, 1e-12, "in line");
});
