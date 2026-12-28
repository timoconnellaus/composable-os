/**
 * Fits a MakeHuman body to our skeleton. The rig's joints and bone lengths stay as they are; the
 * mesh is moved and stretched to them, and its weights are gathered onto our bones.
 */

import { armAngles, frames, thighAngles } from "../frames.js";
import {
  add,
  clamp,
  cross,
  degrees,
  distance,
  dot,
  inside,
  length,
  lerp,
  mirrorRot,
  mul,
  place,
  ramp,
  scale,
  sub,
  transpose,
  turnVec,
} from "../math.js";
import { standing } from "../stance.js";

const unit = (v) => scale(v, 1 / length(v));
const columns = (x, y) => {
  const z = cross(x, y);
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
};
const SIDES = [
  ["left", 1, "L"],
  ["right", -1, "R"],
];

/** Which of our parts each MakeHuman bone moves. */
const GATHER = [
  [/^clavicle/, "collar"],
  [/^shoulder/, "blade"],
  [/^upperarm/, "ARM"],
  [/^lowerarm/, "FORE"],
  [/^(wrist|metacarpal)/, "hand"],
  [/^upperleg/, "THIGH"],
  [/^lowerleg/, "shin"],
  [/^foot/, "foot"],
  [/^toe/, "toes"],
];

function ourPart(bone) {
  const name = bone.replace(/\.[LR]$/, "");
  const side = bone.endsWith(".R") ? "right" : "left";
  if (name.startsWith("finger")) return `${side}.f${name.slice(6)}`;
  const part = GATHER.find(([like]) => like.test(name))?.[1];
  if (part) return `${side}.${part}`;
  return /^(spine|pelvis|root|breast)/.test(name) ? "TRUNK" : "NECK";
}

/** Shares a weight along a limb between frames that each take more of its twist. */
const along = (names, t) => {
  const x = clamp(t, 0, 1) * (names.length - 1);
  const i = Math.min(names.length - 2, Math.floor(x));
  return [
    [names[i], 1 - (x - i)],
    [names[i + 1], x - i],
  ];
};

/** Shares a weight between the bones of the spine, eased across each joint. */
const up = (list, y, soft) => {
  const above = list.map(([, at], i) => (i === 0 ? 1 : ramp(y, at - soft, at + soft)));
  return list.map(([name], i) => [name, Math.max(0, above[i] - (above[i + 1] ?? 0))]);
};

const numbered = (name, spots) => spots.map(([y], i) => [`${name}${i}`, y]);

/** @param {ReturnType<import("./makehuman.mjs").makeHuman>} source */
export function fit(source, body, look) {
  const { points, faces } = source.mixed(look);
  const start = (bone) => source.boneStart(points, bone);
  const used = [...new Set(faces.flat())].sort((a, b) => a - b);
  const number = new Map(used.map((v, i) => [v, i]));
  const heights = used.map((v) => points[v][1]);
  const [low, high] = [Math.min(...heights), Math.max(...heights)];
  const size = body.stature / (high - low);

  const hip = start("upperleg01.L");
  const at = {
    /* MakeHuman's hip marker is wide of the real joint */
    hip: [body.hipHalf / size, hip[1], hip[2] + look.back / size],
    knee: start("lowerleg01.L"),
    ankle: start("foot.L"),
    shoulder: start("upperarm01.L"),
    elbow: start("lowerarm01.L"),
    wrist: start("wrist.L"),
  };

  /* the way each limb bone faces in the mesh, in our terms (left side) */
  const upper = unit(sub(at.elbow, at.shoulder));
  const lower = unit(sub(at.wrist, at.elbow));
  const hinge = unit(cross(lower, upper));
  const faceArm = columns(hinge, scale(upper, -1));
  const faceFore = columns(hinge, scale(lower, -1));
  const knuckles = [2, 3, 4, 5].map((n) => start(`finger${n}-1.L`));
  const reach = unit(sub(scale(add(knuckles[1], knuckles[2]), 0.5), at.wrist));
  const row = sub(knuckles[0], knuckles[3]);
  const thumbward = unit(sub(row, scale(reach, dot(row, reach))));
  const faceHand = columns(cross(scale(reach, -1), thumbward), scale(reach, -1));
  const faceLeg = (a, b) => {
    const y = unit(sub(a, b));
    return columns(cross(y, unit(cross([1, 0, 0], y))), y);
  };
  const faceThigh = faceLeg(at.hip, at.knee);
  const faceShin = faceLeg(at.knee, at.ankle);

  /* the same pose on our rig, which is the pose the skin is stored in */
  const rest = standing();
  rest.root.position = [0, 0, 0];
  const wrist = mul(transpose(faceFore), faceHand);
  const turn = degrees(Math.atan2(wrist[2], wrist[0]));
  for (const [side] of SIDES) {
    Object.assign(rest.joints[side], {
      shoulder: armAngles(faceArm, {}),
      elbow: { bend: degrees(Math.acos(clamp(dot(upper, lower), -1, 1))) },
      forearm: { turn },
      hip: thighAngles(faceThigh, {}),
      hand: { grip: 0, thumb: 0 },
    });
  }
  const f = frames(body, rest);

  /* the trunk: heights and depths slide to meet the rig's hip, shoulder and crown */
  const crown = body.stature - body.ankleHeight - body.shin - body.thigh;
  const marks = [
    [at.hip[1], 0],
    [at.shoulder[1], body.shoulder[1]],
    [high, crown],
  ];
  const trunk = ([x, y, z]) => {
    const [a, b] = y < marks[1][0] ? marks : marks.slice(1);
    const back = lerp(
      -at.hip[2] * size,
      body.shoulder[2] - at.shoulder[2] * size,
      ramp(y, at.hip[1] + 1, at.shoulder[1] - 0.5),
    );
    const height = a[1] + ((y - a[0]) * (b[1] - a[1])) / (b[0] - a[0]);
    return [x * size, height, z * size + back];
  };

  const moves = {};
  const fingers = {};
  for (const [side, s, letter] of SIDES) {
    const mirrored = (name) => [at[name][0] * s, at[name][1], at[name][2]];
    const face = (m) => (s > 0 ? m : mirrorRot(m));
    const limb = (from, m, to, long, want) => {
      const m0 = transpose(face(m));
      const stretch = want ? want / (long * size) : 1;
      return (v) => {
        const [x, y, z] = turnVec(m0, sub(v, mirrored(from)));
        return place(f[`${side}.${to}`], [x * size, y * size * stretch, z * size]);
      };
    };
    const socket = sub(f[`${side}.arm`].o, trunk(mirrored("shoulder")));
    const girdle = (v) => add(trunk(v), socket);
    const foot = (v) => add(f[`${side}.foot`].o, scale(sub(v, mirrored("ankle")), size));
    moves[side] = {
      ARM: limb("shoulder", faceArm, "arm", distance(at.shoulder, at.elbow), body.upperArm),
      FORE: limb("elbow", faceFore, "forearm", distance(at.elbow, at.wrist), body.forearm),
      hand: limb("wrist", faceHand, "hand"),
      THIGH: limb("hip", faceThigh, "thigh", distance(at.hip, at.knee), body.thigh),
      shin: limb("knee", faceShin, "shin", distance(at.knee, at.ankle), body.shin),
      collar: girdle,
      blade: girdle,
      foot,
      toes: foot,
    };
    fingers[side] = [2, 3, 4, 5, 1].map((n) => {
      const spots = [1, 2, 3].map((i) => start(`finger${n}-${i}.${letter}`));
      const inHand = spots.map((v) => inside(f[`${side}.hand`], moves[side].hand(v)));
      return inHand.map((v, i) => (i ? sub(v, inHand[i - 1]) : v));
    });
  }

  const spine = [
    ["pelvis", 0],
    ...numbered("low", body.lowBack),
    ...numbered("up", body.upperBack),
  ];
  const neck = [...numbered("neck", body.neck), ["head", body.skull[0]]];
  const twists = {
    ARM: ["arm", "arm", body.upperArm, 0.05, 0.75],
    FORE: ["forearm", "fore", body.forearm, 0.1, 0.8],
    THIGH: ["thigh", "thigh", body.thigh, 0.05, 0.75],
  };
  /** Where one of our parts would put a point, and the frames that share it. */
  const carry = (part, v) => {
    if (part === "TRUNK" || part === "NECK") {
      const to = trunk(v);
      return [to, part === "TRUNK" ? up(spine, to[1], 0.035) : up(neck, to[1], 0.03)];
    }
    const [side, name] = part.split(".");
    const to = (moves[side][name] ?? moves[side].hand)(v);
    if (!twists[name]) return [to, [[part, 1]]];
    const [bone, frame, long, from, over] = twists[name];
    const t = -inside(f[`${side}.${bone}`], to)[1] / long;
    return [
      to,
      along(
        [0, 1, 2].map((i) => `${side}.${frame}${i}`),
        (t - from) / over,
      ),
    ];
  };

  /** The sides of the chest under the arm stay with the ribs when the arm goes up. */
  const offTheArm = (own, p) => {
    const side = p[0] < 0 ? "right" : "left";
    const socket = f[`${side}.arm`];
    const [x, y, z] = inside(socket, p);
    const under = ramp(Math.hypot(x, z), 0.05, 0.1) * (1 - ramp(-y, 0.12, 0.2));
    const low = 0.85 * ramp(socket.o[1] - p[1], 0.05, 0.17);
    const out = {};
    let left = 0;
    for (const [name, w] of Object.entries(own)) {
      let share = 1;
      if (/arm\d/.test(name)) share = 1 - under;
      else if (/blade|collar/.test(name)) share = 1 - low;
      out[name] = w * share;
      left += w * (1 - share);
    }
    for (const [name, w] of up(spine, p[1], 0.035)) out[name] = (out[name] ?? 0) + w * left;
    return out;
  };

  const gathered = used.map(() => ({}));
  for (const [bone, list] of Object.entries(source.weights)) {
    const part = ourPart(bone);
    for (const [v, w] of list) {
      const own = gathered[number.get(v)];
      if (own) own[part] = (own[part] ?? 0) + w;
    }
  }
  const places = [];
  const weights = gathered.map((own, i) => {
    const total = Object.values(own).reduce((a, b) => a + b, 0);
    const ours = {};
    let to = [0, 0, 0];
    for (const [part, w] of Object.entries(own)) {
      const [spot, shares] = carry(part, points[used[i]]);
      to = add(to, scale(spot, w / total));
      for (const [name, share] of shares) ours[name] = (ours[name] ?? 0) + (share * w) / total;
    }
    places.push(to);
    return offTheArm(ours, to);
  });
  return {
    body,
    rest,
    f,
    fingers,
    places,
    weights,
    faces: faces.map((q) => q.map((v) => number.get(v))),
  };
}
