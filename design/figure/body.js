/**
 * The two bodies: how long each bone is, where each joint sits and how thick each part is.
 * Metres. x is toward the figure's left, y up, z forward; the middle of the hip joints is zero.
 *
 * Sources
 * - ANSUR II, 2012 US Army Anthropometric Survey (Gordon et al., NATICK/TR-15/007): means computed
 *   from the public data files, 4,082 men and 1,986 women. Stature 1.756 / 1.628, cervicale height
 *   1.517 / 1.396, suprasternale 1.439 / 1.330, acromion 1.441 / 1.335, trochanterion 0.901 / 0.845,
 *   lateral femoral epicondyle 0.492 / 0.466, lateral malleolus 0.073 / 0.063, biacromial breadth
 *   0.416 / 0.365, bideltoid 0.510 / 0.450, hip breadth 0.346 / 0.354, hand 0.193 x 0.088 /
 *   0.181 x 0.078, foot 0.271 x 0.102 / 0.246 x 0.093, head 0.200 x 0.154 / 0.190 x 0.148.
 * - de Leva 1996, J Biomech 29(9):1223-1230, Table 4, joint centre to joint centre: upper arm 281.7 /
 *   275.1 mm and forearm 268.9 / 264.3 mm at statures 1.741 / 1.735 m, scaled to the statures here.
 *   The hip joint is taken just above the trochanter, as that paper does.
 * - Leg bones are the differences between ANSUR II landmark heights, which agree better with real
 *   standing people than de Leva's own very short woman's thigh.
 * - Spine joint heights share the length between the hips and the seventh neck vertebra in the usual
 *   proportions (lumbar about 38%, thoracic 62%); their depths draw a normal standing curve. Those
 *   depths, and the spacing of the hip joints, are typical values rather than survey means.
 * Girths start from the same survey and are drawn leaner at the waist, for a trained person.
 */

/** @typedef {typeof MAN} Body */

const MAN = {
  id: "man",
  name: "Man",
  stature: 1.756,
  hipHalf: 0.088,
  thigh: 0.416,
  shin: 0.417,
  ankleHeight: 0.075,
  /** Joint centres from L5/S1 up to C7/T1: height and depth. */
  lowBack: [
    [0.1, -0.03],
    [0.163, -0.018],
    [0.226, -0.028],
  ],
  upperBack: [
    [0.288, -0.05],
    [0.362, -0.07],
    [0.44, -0.075],
    [0.522, -0.064],
  ],
  neck: [
    [0.603, -0.042],
    [0.664, -0.029],
  ],
  skull: [0.722, -0.022],
  /** Inner end of the collarbone, its outer end, and the shoulder joint, all on the left. */
  collarIn: [0.022, 0.528, 0.012],
  collarOut: [0.163, 0.535, -0.036],
  shoulder: [0.188, 0.498, -0.03],
  upperArm: 0.285,
  forearm: 0.271,
  hand: { length: 0.193, breadth: 0.088 },
  foot: { length: 0.271, breadth: 0.102 },
  head: { height: 0.232, breadth: 0.154, length: 0.2 },
  elbowStraight: 0,
  carry: 8,
  /** Sizes the flesh is built from (radii and half widths). */
  flesh: {
    hipHalfWidth: 0.173,
    waistHalfWidth: 0.134,
    chestHalfWidth: 0.156,
    pelvisDepth: 0.104,
    waistDepth: 0.098,
    chestDepth: 0.117,
    neck: 0.057,
    arm: 1,
    forearm: 1,
    wrist: 0.027,
    thigh: 1,
    calf: 1,
    shoulder: 1.05,
    back: 1,
    chest: 1,
    bust: 0,
    glute: 1,
  },
};

const WOMAN = {
  id: "woman",
  name: "Woman",
  stature: 1.628,
  hipHalf: 0.086,
  thigh: 0.385,
  shin: 0.4,
  ankleHeight: 0.066,
  lowBack: [
    [0.094, -0.032],
    [0.15, -0.017],
    [0.207, -0.027],
  ],
  upperBack: [
    [0.262, -0.047],
    [0.326, -0.065],
    [0.396, -0.07],
    [0.468, -0.06],
  ],
  neck: [
    [0.541, -0.04],
    [0.6, -0.028],
  ],
  skull: [0.659, -0.021],
  collarIn: [0.02, 0.476, 0.01],
  collarOut: [0.142, 0.482, -0.034],
  shoulder: [0.163, 0.45, -0.028],
  upperArm: 0.262,
  forearm: 0.248,
  hand: { length: 0.181, breadth: 0.078 },
  foot: { length: 0.246, breadth: 0.093 },
  head: { height: 0.218, breadth: 0.148, length: 0.19 },
  elbowStraight: -5,
  carry: 12,
  flesh: {
    hipHalfWidth: 0.176,
    waistHalfWidth: 0.109,
    chestHalfWidth: 0.132,
    pelvisDepth: 0.1,
    waistDepth: 0.086,
    chestDepth: 0.102,
    neck: 0.044,
    arm: 0.74,
    forearm: 0.78,
    wrist: 0.0225,
    thigh: 0.93,
    calf: 0.86,
    shoulder: 0.74,
    back: 0.76,
    chest: 0.72,
    bust: 1,
    glute: 1,
  },
};

export const BODIES = { man: MAN, woman: WOMAN };
export const SIDES = ["left", "right"];
