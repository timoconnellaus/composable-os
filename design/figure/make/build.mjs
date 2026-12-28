/**
 * Makes mesh-man.js and mesh-woman.js. They are kept in the repository, so this only needs running
 * to change the bodies or their clothes:
 *
 *   git clone --depth 1 --branch v1.3.0 https://github.com/makehumancommunity/makehuman.git
 *   node design/figure/make/build.mjs path/to/makehuman/makehuman/data
 *   npx biome check --write design/figure
 */

import fs from "node:fs";
import { BODIES } from "../body.js";
import { hangerAt } from "../hang.js";
import { dress } from "./dress.mjs";
import { fit } from "./fit.mjs";
import { plainHead } from "./head.mjs";
import { makeHuman } from "./makehuman.mjs";

/** How each body is mixed. `back` slides the hips back under the trunk, in metres. */
const LOOKS = {
  man: {
    sex: "male",
    back: 0.02,
    muscle: 0.5,
    weight: -0.15,
    ideal: 0.6,
    more: { "torso/torso-vshape-incr": 0.25, "stomach/stomach-tone-incr": 0.6 },
  },
  woman: {
    sex: "female",
    back: 0.004,
    muscle: 0.35,
    weight: -0.25,
    ideal: 0.7,
    cup: 1,
    more: { "stomach/stomach-tone-incr": 0.4 },
  },
};
/** Lengths are kept as whole numbers, this many to a metre. */
const FINE = 32000;
const REST_HAND = { grip: 18, thumb: 10 };

const packed = (list) =>
  Buffer.from(list.buffer, list.byteOffset, list.byteLength).toString("base64");
const lengths = (list) => packed(Int16Array.from(list, (v) => Math.round(v * FINE)));
const shares = (list) => packed(Uint8Array.from(list, (v) => Math.round(v * 255)));
const round = (_, v) => (typeof v === "number" ? Number(v.toFixed(5)) : v);

/** The four frames that move a point most, with shares that add up to 255. */
function strongest(own) {
  const top = Object.entries(own)
    .filter(([, w]) => w > 0.004)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4);
  const total = top.reduce((sum, [, w]) => sum + w, 0);
  const weight = [0, 1, 2, 3].map((i) => Math.round(((top[i]?.[1] ?? 0) / total) * 255));
  weight[0] += 255 - weight.reduce((a, b) => a + b, 0);
  return { weight, bone: [0, 1, 2, 3].map((i) => (top[i] ? hangerAt[top[i][0]] : 0)) };
}

const source = makeHuman(process.argv[2]);
for (const [id, look] of Object.entries(LOOKS)) {
  const made = dress(plainHead(fit(source, BODIES[id], look)));
  const top = made.weights.map(strongest);
  const data = {
    fine: FINE,
    rest: made.rest,
    ...REST_HAND,
    fingers: made.fingers,
    place: lengths(made.places.flat()),
    bone: packed(Uint8Array.from(top.flatMap(({ bone }) => bone))),
    weight: packed(Uint8Array.from(top.flatMap(({ weight }) => weight))),
    faces: packed(made.faces),
    seen: packed(made.seen),
    shells: made.shells.map(({ name, ends, share, off, faces }) => ({
      name,
      ends: packed(Uint16Array.from(ends)),
      share: shares(share),
      off: lengths(off),
      faces: packed(faces),
    })),
  };
  const file = new URL(`../mesh-${id}.js`, import.meta.url);
  const note =
    "/** Made by make/build.mjs from MakeHuman's CC0 body: see LICENSE.makehuman.txt. */\n";
  fs.writeFileSync(file, `${note}export const ${id} = ${JSON.stringify(data, round)};\n`);
  console.log(id, made.places.length, "points", fs.statSync(file).size, "bytes");
}
