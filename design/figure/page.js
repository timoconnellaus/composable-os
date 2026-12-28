/** The page: joins the controls, the solver and the drawing. */

import { BODIES } from "./body.js";
import { movement, partFor, parts } from "./controls.js";
import { COARSE, FINE, sculptor } from "./flesh.js";
import { rootRotation } from "./frames.js";
import { whyFor } from "./limits.js";
import { add, inside, scale } from "./math.js";
import { controlPanel } from "./panel.js";
import { copy, solver, standing } from "./pose.js";
import { POSES } from "./poses.js";
import { endPoint, reach } from "./reach.js";
import { settle } from "./stand.js";
import { explorer } from "./view.js";

const $ = (id) => document.getElementById(id);
const rigs = {};
const rigFor = (id) => {
  rigs[id] ??= { rig: solver(BODIES[id]), sculpt: sculptor(BODIES[id]) };
  return rigs[id];
};

const state = {
  body: "man",
  support: "floor",
  pose: standing(),
  part: "right.shoulder",
  both: false,
  past: [],
  why: "",
  whyAxis: "",
};
const QUIET = { why: "", whyAxis: "" };
let view;
let panel;
let rest = 0;
let measuring = 0;
let queued = false;

const settled = (pose) => settle(rigFor(state.body).rig, pose, state.support);

/** Remembers the pose before a change, so that Undo can bring it back. */
function remember() {
  const { body, support, pose } = state;
  const last = state.past.at(-1);
  if (last?.pose === pose && last.body === body) return;
  state.past.push({ body, support, pose });
  if (state.past.length > 200) state.past.shift();
}

/** Draws soon: quickly while things move, then finely once they rest. */
function draw(now = COARSE) {
  if (!queued) {
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      paint(now);
    });
  }
  clearTimeout(rest);
  rest = setTimeout(() => paint(FINE), 160);
}

function paint(size) {
  const { rig, sculpt } = rigFor(state.body);
  view.show(sculpt.draw(state.pose, size));
  view.stand({ o: state.pose.root.position, m: rootRotation(state.pose.root) }, state.support);
  view.bones(rig.frames(state.pose));
  view.render();
}

const current = (axis) => movement(rigFor(state.body).rig, state.part, axis, state.both);

/** Shows the numbers at once, and works out how far each can go once things rest. */
function refresh(resting = true) {
  clearTimeout(measuring);
  if (!resting) measuring = setTimeout(refresh, 120);
  panel.update({
    ...state,
    readings: parts
      .find((p) => p.id === state.part)
      .moves.map(({ axis }) => {
        const m = current(axis);
        const room = resting && m.ends.map((end) => m.value(m.go(state.pose, end).pose));
        return { axis, value: m.value(state.pose), ends: m.ends, room };
      }),
  });
}

/** One slider went to a target: go as far as the body goes. */
function slide(axis, target) {
  const m = current(axis);
  const { pose, stoppedBy } = m.go(state.pose, target);
  const armAlone = /shoulder|elbow|forearm|wrist|blade|hand/.test(state.part) && !state.both;
  state.pose = state.support === "bar" && armAlone ? pose : settled(pose);
  state.why = stoppedBy ? `${stoppedBy.why}.` : "";
  state.whyAxis = stoppedBy ? axis : "";
  draw();
  refresh(false);
}

function choose(part) {
  state.part = part;
  Object.assign(state, QUIET);
  refresh();
}

function take(next) {
  remember();
  Object.assign(state, next, QUIET);
  state.pose = settled(state.pose);
  draw(FINE);
  view.frame();
  refresh();
}

function undo() {
  const back = state.past.pop();
  if (!back) return;
  const moved = back.support !== state.support || back.body !== state.body;
  Object.assign(state, back, QUIET);
  draw(FINE);
  if (moved) view.frame();
  refresh();
}

/** Clicking picks a part. Dragging a hand or a foot takes the limb along. */
const touch = {
  start(point) {
    const { rig, sculpt } = rigFor(state.body);
    const root = { o: state.pose.root.position, m: rootRotation(state.pose.root) };
    const local = inside(root, point);
    const skin = sculpt.partNear(state.pose, local);
    const [side, limb] = skin.split(".");
    choose(partFor(skin, local[1]));
    if (limb !== "hand" && limb !== "foot") return null;
    remember();
    const from = endPoint(rig.body, rig.frames(state.pose), side, limb);
    return { side, limb, from, depth: 0 };
  },
  move(held, target, away) {
    const { side, limb } = held;
    const { rig } = rigFor(state.body);
    if (state.support === "floor") target[1] = Math.max(0.02, target[1]);
    const to = (by) => add(target, scale(away, by));
    let next = reach(rig, state.pose, side, limb, to(held.depth));
    if (next.left > 0.03) {
      /* the screen has no depth, so go round the body: nearer the eye first */
      for (const by of [-0.06, 0.06, -0.15, 0.15]) {
        const round = reach(rig, state.pose, side, limb, to(held.depth + by));
        if (round.left > next.left - 0.01) continue;
        held.depth += by;
        next = round;
        break;
      }
    }
    state.pose = next.pose;
    const { stoppedBy: by } = next;
    state.whyAxis = "";
    state.why = by ? `${whyFor(by, by.joint, by.axis)}.` : "";
    draw();
    refresh(false);
  },
  end() {
    if (state.support === "floor") state.pose = settled(state.pose);
    draw();
    refresh();
  },
};

function start() {
  try {
    view = explorer($("stage"), touch);
  } catch {
    $("trouble").textContent =
      "The figure can't be drawn here: this browser has 3D graphics turned off.";
    return;
  }
  panel = controlPanel({
    slide,
    hold: remember,
    choose,
    body: (body) => take({ body, pose: copy(rigFor(body).rig.load(state.pose).pose) }),
    pose: (id) => {
      const { pose, support } = POSES.find((p) => p.id === id);
      take({ support, pose: rigFor(state.body).rig.load(pose).pose });
    },
    both: (both) => {
      state.both = both;
      refresh();
    },
    bones: (on) => view.showBones(on),
    undo,
    reset: () => take({ support: "floor", pose: standing() }),
  });
  state.pose = settled(state.pose);
  paint(FINE);
  view.frame();
  refresh();
}

start();
