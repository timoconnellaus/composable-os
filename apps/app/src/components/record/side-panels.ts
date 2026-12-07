// Which of a member's side panels show (COS-16, screen standards R1 to R5): only what the record
// has. A panel with something in it shows; an empty one with an add action folds into one "Add"
// line under Details; the Customer account panel shows only for an account, and an admin sees
// "No app account" otherwise. Until every panel has loaded none of them shows, so an empty panel
// never appears and then hides, and nothing arrives late above a form already open (#264).

/** What a panel's read says: still loading, refused, or how many it found. */
export interface PanelQuery {
  isPending: boolean;
  error: unknown;
  count: number;
}

/** A panel an empty member's page offers on its Add line, in the line's order. */
export type AddablePanel = "family" | "carers" | "organisation";

export interface PersonSidePanels {
  /** Every panel's read has come back (or been refused). */
  settled: boolean;
  show: { family: boolean; carers: boolean; organisations: boolean; account: boolean };
  /** The empty panels on the Add line; empty when there is no line. */
  add: AddablePanel[];
  /** Details ends with "No app account" (admins, a member without one). */
  noAppAccount: boolean;
}

export function personSidePanels({
  family,
  carers,
  organisations,
  account,
  readOnly,
  adding,
}: {
  family: PanelQuery;
  carers: PanelQuery;
  organisations: PanelQuery;
  /** The member's app account; null for someone who may not read accounts (not an admin). */
  account: PanelQuery | null;
  /** In Trash: nothing to add. */
  readOnly: boolean;
  /** A panel whose add form is open shows, empty or not. */
  adding: { family: boolean; carers: boolean };
}): PersonSidePanels {
  const settled = [family, carers, organisations, account].every((q) => !q?.isPending);
  if (!settled) {
    return {
      settled,
      show: { family: false, carers: false, organisations: false, account: false },
      add: [],
      noAppAccount: false,
    };
  }
  const has = (q: PanelQuery) => Boolean(q.error) || q.count > 0;
  const show = {
    family: has(family) || (adding.family && !readOnly),
    carers: has(carers) || (adding.carers && !readOnly),
    organisations: has(organisations),
    account: Boolean(account && !account.error && account.count > 0),
  };
  const add: AddablePanel[] = readOnly
    ? []
    : [
        ...(show.family ? [] : (["family"] as const)),
        ...(show.carers ? [] : (["carers"] as const)),
        ...(show.organisations ? [] : (["organisation"] as const)),
      ];
  return {
    settled,
    show,
    add,
    noAppAccount: Boolean(account && !account.error && account.count === 0),
  };
}
