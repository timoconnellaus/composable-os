/** Everything needed to draw a body in a pose: its skin and its clothes. */

import { frames } from "./frames.js";
import { bend, meshOf, strongest } from "./mesh.js";
import { partOf } from "./shape.js";

const SKIN = "#c6c9d1";
const NAVY = "#35469f";
const LIME = "#c5f135";
/** Trunk and legs are always in different colours, so a small picture still reads. */
const COLOURS = {
  man: { skin: SKIN, top: NAVY, bottom: LIME },
  woman: { skin: SKIN, top: LIME, bottom: NAVY },
};

/** The skin is in the pelvis' own axes. @param {import("./body.js").Body} body */
export function sculptor(body) {
  const mesh = meshOf(body);
  const colours = COLOURS[body.id];
  const pieces = [
    { colour: colours.skin, index: mesh.seen },
    ...mesh.shells.map(({ name, index, at }) => ({
      colour: colours[name],
      index: index.map((i) => i + at),
    })),
  ];

  const draw = (pose) => {
    const root = { lean: 0, side: 0, turn: 0, position: [0, 0, 0] };
    return { ...bend(mesh, frames(body, { ...pose, root }), pose.joints), pieces };
  };

  /** The part of the body nearest a point given in the pelvis' axes. */
  const partNear = (pose, p) => {
    const { position } = draw(pose);
    let best = 0;
    let least = Number.POSITIVE_INFINITY;
    for (let i = 0; i < mesh.count; i++) {
      const d =
        (position[i * 3] - p[0]) ** 2 +
        (position[i * 3 + 1] - p[1]) ** 2 +
        (position[i * 3 + 2] - p[2]) ** 2;
      if (d < least) [least, best] = [d, i];
    }
    return partOf(strongest(mesh, best).name);
  };

  return { draw, partNear };
}
