/** Reads MakeHuman's CC0 data files: the base mesh, the shapes mixed into it, and its bone weights. */

import fs from "node:fs";
import path from "node:path";
import { add, scale } from "../math.js";

/** @param {string} folder a MakeHuman checkout's `makehuman/data` */
export function makeHuman(folder) {
  const text = (name) => fs.readFileSync(path.join(folder, name), "utf8");

  const base = () => {
    const points = [];
    const groups = {};
    let group = "";
    for (const line of text("3dobjs/base.obj").split("\n")) {
      const [kind, ...rest] = line.trim().split(/\s+/);
      if (kind === "v") points.push(rest.map(Number));
      else if (kind === "g") group = rest[0];
      else if (kind === "f") {
        groups[group] ??= [];
        groups[group].push(rest.map((corner) => Number.parseInt(corner, 10) - 1));
      }
    }
    return { points, faces: groups.body };
  };

  const shape = (points, name, amount) => {
    if (!amount) return;
    for (const line of text(`targets/${name}.target`).split("\n")) {
      if (!line || line.startsWith("#")) continue;
      const [i, ...by] = line.trim().split(/\s+/).map(Number);
      points[i] = add(points[i], scale(by, amount));
    }
  };

  /** Between average and most, or average and least, as pairs of name and share. */
  const between = (amount, name) => [
    [`average${name}`, 1 - Math.abs(amount)],
    [`${amount < 0 ? "min" : "max"}${name}`, Math.abs(amount)],
  ];

  /** A body: an even mix of MakeHuman's three origins, then build, weight and proportions. */
  const mixed = ({ sex, muscle, weight, ideal, cup = 0, more = {} }) => {
    const { points, faces } = base();
    for (const from of ["african", "asian", "caucasian"]) {
      shape(points, `macrodetails/${from}-${sex}-young`, 1 / 3);
    }
    for (const [m, a] of between(muscle, "muscle")) {
      for (const [w, b] of between(weight, "weight")) {
        const build = `${sex}-young-${m}-${w}`;
        shape(points, `macrodetails/universal-${build}`, a * b);
        shape(points, `macrodetails/proportions/${build}-idealproportions`, a * b * ideal);
        if (cup) shape(points, `breast/${build}-mincup-maxfirmness`, a * b * cup);
      }
    }
    for (const [name, amount] of Object.entries(more)) shape(points, name, amount);
    return { points, faces };
  };

  const { bones, joints } = JSON.parse(text("rigs/default.mhskel"));
  const { weights } = JSON.parse(text("rigs/default_weights.mhw"));
  /** Where a bone starts, which MakeHuman gives as the middle of a few points. */
  const boneStart = (points, bone) => {
    const spots = joints[bones[bone].head];
    return scale(spots.map((i) => points[i]).reduce(add), 1 / spots.length);
  };
  return { mixed, weights, boneStart };
}
