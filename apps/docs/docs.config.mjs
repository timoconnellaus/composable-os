// The docs site's settings, read by scripts/generate.mjs. Everything else comes from the code and
// the Markdown beside it.
export default {
  /** Where the site is served (the owner's decision of 2026-11-24, ADR 0930). */
  site: "https://docs.composableos.dev",
  /** Links to files that are not pages go to the repository, on main. */
  repository: "https://github.com/timoconnellaus/composable-os",
  /**
   * Packs whose docs/overview.md is not written yet, with their stage. The check fails when a pack
   * has no overview and is not listed here, and when a listed pack has one (take it off the list).
   */
  overviewsPending: {
    content: { stage: 28 },
    courses: { stage: 42 },
    dailychecks: { stage: 45 },
    deals: { stage: 4 },
    leads: { stage: 15 },
    lifecycle: { stage: 15 },
    programs: { stage: 41 },
    ticketing: { stage: 27 },
  },
  /**
   * Names that never appear on the site: a client's. Matched in any case, inside identifiers too
   * (`name-app`). On the glossary and Planned, whose sources name a client by the repository's own
   * choice, the page says "the first client" (or "client" in an identifier); anywhere else a name
   * fails the run, and its source is reworded.
   */
  privateNames: ["Ghetto Movement", "Ghetto"],
  /**
   * Products of the repository that are no solution, by id, with why: they get no page under
   * Solutions. A product not listed here gets one.
   */
  notSolutions: {
    // The neutral product a host of many clients is installed as (stage 66, ADR 0618): the
    // platform's own name over every pack, not a composition offered to a business (review of #553).
    composable: "the hosted product a host of many clients is installed as",
    // The platform's own test host (stage 92 Part D): never sold or deployed.
    fixture: "the platform's test host, which local development and the tests run",
  },
};
