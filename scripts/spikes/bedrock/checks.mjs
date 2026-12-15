// Stage 71 step 1 (COS-120): small scored checks for the roles the repo has no eval for
// (classify, extract, dictation.cleanup, embed). Pure: the probe feeds them the model's replies.

const norm = (s) =>
  String(s)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();

const score = (results) => ({
  passed: results.filter((r) => r === true).length,
  total: results.length,
  failures: results.filter((r) => r !== true),
});

/** One label per text; a reply passes when it is the expected label (case and spaces ignored). */
export const checkClassify = (got, expected) =>
  score(
    expected.map((want, i) =>
      norm(got[i]) === norm(want) ? true : `case ${i + 1}: expected ${want}, got ${norm(got[i])}`,
    ),
  );

/** The first JSON object in a reply. */
export function firstJsonObject(text) {
  const start = String(text).indexOf("{");
  if (start < 0) return null;
  for (let end = text.lastIndexOf("}"); end > start; end = text.lastIndexOf("}", end - 1)) {
    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch {}
  }
  return null;
}

/** Each expected field must be in the reply's JSON with the same value (case and spaces ignored). */
export const checkExtract = (got, expected) =>
  score(
    expected.map((want, i) => {
      const obj = firstJsonObject(got[i] ?? "");
      if (!obj) return `case ${i + 1}: no JSON object`;
      const wrong = Object.entries(want).filter(([k, v]) => norm(obj[k] ?? "") !== norm(v));
      return wrong.length ? `case ${i + 1}: wrong ${wrong.map(([k]) => k).join(", ")}` : true;
    }),
  );

/** The cleaned text must equal the expected one, punctuation and case ignored. */
export const checkDictation = (got, expected) =>
  score(
    expected.map((want, i) =>
      norm(got[i]) === norm(want) ? true : `case ${i + 1}: got "${got[i]}"`,
    ),
  );

export function cosine(a, b) {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

/** Recall@1: query i's nearest document must be document i. */
export const checkRetrieval = (queries, docs) =>
  score(
    queries.map((q, i) => {
      const sims = docs.map((d) => cosine(q, d));
      const best = sims.indexOf(Math.max(...sims));
      return best === i ? true : `query ${i + 1}: nearest was document ${best + 1}`;
    }),
  );
