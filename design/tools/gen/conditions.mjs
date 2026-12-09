// When a class or a layer depends on the variant: a condition on the component's props, and a
// breakpoint prefix for the width it is drawn at (breakpoint=phone is max-md:, desktop md:).
const BP = { phone: "max-md:", tablet: "md:max-lg:", desktop: "md:" };

/** H: the variants that have it; P: the variants it could be in. [{pred, prefix}] */
export function conditionsForSet(set, H, P) {
  if (H.size === P.size) return [{ pred: null, prefix: "" }];
  const bpValues = [...new Set(set.variants.map((v) => v.values.breakpoint).filter(Boolean))];
  const split = bpValues.length > 1;
  const out = [];
  const groups = split
    ? bpValues.map((b) => [b, (i) => set.variants[i].values.breakpoint === b])
    : [[null, () => true]];
  for (const [bp, inBp] of groups) {
    const p = [...P].filter(inBp);
    const h = [...H].filter(inBp);
    if (!h.length) continue;
    const prefix = bp ? (BP[bp] ?? "") : "";
    if (h.length === p.length) out.push({ pred: null, prefix });
    else out.push({ pred: predicate(set, h, p), prefix });
  }
  // Drawn at every width under the same condition: no prefix.
  if (split && out.length === bpValues.length && out.every((c) => c.pred === out[0].pred)) {
    const allBp = bpValues.every((b) =>
      [...P].some((i) => set.variants[i].values.breakpoint === b),
    );
    if (allBp) return [{ pred: out[0].pred, prefix: "" }];
  }
  // Drawn at every width, under conditions that differ only because a state was drawn at one
  // width alone (a dialog the phone was not drawn with, a desk frame with no phone frame): one
  // condition on the props that holds for exactly these variants at every width, no prefix.
  if (split && out.length === bpValues.length && out.some((c) => c.pred !== out[0].pred)) {
    const whole = acrossWidths(set, [...H], [...P]);
    if (whole) return [{ pred: whole, prefix: "" }];
  }
  return out;
}

/**
 * A condition on the props alone, not the width, that holds for the variants h and no other of p:
 * one prop's values, else any of the states h draws (a screen's states are one true at a time).
 * Null when there is none.
 */
function acrossWidths(set, h, p) {
  const vals = (i) => set.variants[i].values;
  const inH = new Set(h);
  const holds = (test) => p.every((i) => test(i) === inH.has(i));
  for (const a of set.props) {
    const S = new Set(h.map((i) => vals(i)[a.axis]));
    if (holds((i) => S.has(vals(i)[a.axis]))) return predicate(set, h, p);
  }
  const states = set.props.filter((a) => a.bool && h.some((i) => vals(i)[a.axis] === "true"));
  if (states.length && holds((i) => states.some((a) => vals(i)[a.axis] === "true")))
    return states.map((a) => a.prop).join(" || ");
  return null;
}

/** The shortest condition on the props that holds for the variants h among p. */
export function predicate(set, h, p) {
  const vals = (i) => set.variants[i].values;
  const is = (a, v) =>
    a.bool ? (v === "true" ? a.prop : `!${a.prop}`) : `${a.prop} === ${JSON.stringify(v)}`;
  for (const a of set.props) {
    const { axis, prop } = a;
    const S = new Set(h.map((i) => vals(i)[axis]));
    const covers = p.filter((i) => S.has(vals(i)[axis]));
    if (covers.length === h.length && covers.every((i) => h.includes(i))) {
      const all = new Set(p.map((i) => vals(i)[axis]));
      const not = [...all].filter((v) => !S.has(v));
      if (not.length === 1 && S.size > 1) return `${prop} !== ${JSON.stringify(not[0])}`;
      return [...S].map((v) => is(a, v)).join(" || ");
    }
  }
  return h
    .map((i) => `(${set.props.map((a) => is(a, vals(i)[a.axis])).join(" && ")})`)
    .join(" || ");
}
