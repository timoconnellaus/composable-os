// A record page's side column shows only what the record has (COS-16, screen standards R1 to R5,
// U14): an empty panel with an add action folds into one "Add" line under Details, the rest show
// only when they have something to say, and nothing empty appears while the panels load.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SimilarRecordsCard } from "../src/components/ai/similar-records.tsx";
import {
  OrganisationFamilyCard,
  OrganisationPeopleCard,
} from "../src/components/organisations/organisation-people.tsx";
import { CustomerAccountCard } from "../src/components/people/customer-account-card.tsx";
import { AddPanelsLine, NoAppAccountLine } from "../src/components/record/add-panels-line.tsx";
import { CarersCard } from "../src/components/record/carers-card.tsx";
import { FamilyCard } from "../src/components/record/family-card.tsx";
import { type PanelQuery, personSidePanels } from "../src/components/record/side-panels.ts";
import { opKey } from "../src/lib/query.ts";

const PERSON = "per_01KA8ZQ7Y2V3N4M5P6R7S8T9W0";
const loaded = (count: number): PanelQuery => ({ isPending: false, error: null, count });
const loading: PanelQuery = { isPending: true, error: null, count: 0 };
const failed: PanelQuery = { isPending: false, error: new Error("nope"), count: 0 };
const none = { family: false, carers: false };

function html(client: QueryClient, node: ReactNode) {
  return renderToStaticMarkup(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}

describe("a member's side column", () => {
  // Example 1.
  it("folds every empty panel into one Add line, and shows none of them", () => {
    const side = personSidePanels({
      family: loaded(0),
      carers: loaded(0),
      organisations: loaded(0),
      account: null,
      readOnly: false,
      adding: none,
    });
    expect(side.add).toEqual(["family", "carers", "organisation"]);
    expect(side.show).toEqual({
      family: false,
      carers: false,
      organisations: false,
      account: false,
    });
  });

  // Examples 2 to 4: a filled panel shows and leaves the Add line; all filled, no Add line.
  it("lists only the empty panels, and none once all are filled", () => {
    const some = personSidePanels({
      family: loaded(1),
      carers: loaded(0),
      organisations: loaded(2),
      account: null,
      readOnly: false,
      adding: none,
    });
    expect(some.add).toEqual(["carers"]);
    expect(some.show).toMatchObject({ family: true, carers: false, organisations: true });
    const all = personSidePanels({
      family: loaded(1),
      carers: loaded(1),
      organisations: loaded(1),
      account: null,
      readOnly: false,
      adding: none,
    });
    expect(all.add).toEqual([]);
  });

  // Examples 2 and 3: picking one from the Add line opens its panel, with its add form.
  it("shows a panel being added to, and leaves it off the Add line", () => {
    const side = personSidePanels({
      family: loaded(0),
      carers: loaded(0),
      organisations: loaded(0),
      account: null,
      readOnly: false,
      adding: { family: true, carers: false },
    });
    expect(side.show.family).toBe(true);
    expect(side.add).toEqual(["carers", "organisation"]);
  });

  // Example 5.
  it("in Trash: no Add line and no empty panels", () => {
    const side = personSidePanels({
      family: loaded(0),
      carers: loaded(1),
      organisations: loaded(0),
      account: null,
      readOnly: true,
      adding: none,
    });
    expect(side.add).toEqual([]);
    expect(side.show).toMatchObject({ family: false, carers: true, organisations: false });
  });

  // Examples 8 to 10.
  it("an admin sees the Customer account panel, or No app account; others see neither", () => {
    const base = {
      family: loaded(0),
      carers: loaded(0),
      organisations: loaded(0),
      readOnly: false,
      adding: none,
    };
    const has = personSidePanels({ ...base, account: loaded(1) });
    expect(has.show.account).toBe(true);
    expect(has.noAppAccount).toBe(false);
    const hasNot = personSidePanels({ ...base, account: loaded(0) });
    expect(hasNot.show.account).toBe(false);
    expect(hasNot.noAppAccount).toBe(true);
    const notAdmin = personSidePanels({ ...base, account: null });
    expect(notAdmin.show.account).toBe(false);
    expect(notAdmin.noAppAccount).toBe(false);
    // A refused customer.list says nothing either way.
    const refused = personSidePanels({ ...base, account: failed });
    expect(refused.show.account).toBe(false);
    expect(refused.noAppAccount).toBe(false);
  });

  // Example 12: while any of them loads, the column shows none of them, and no Add line, so
  // nothing empty appears and is then hidden, and nothing arrives late above an open form (#264).
  it("shows nothing until every panel has loaded", () => {
    for (const which of ["family", "carers", "organisations", "account"] as const) {
      const side = personSidePanels({
        family: loaded(1),
        carers: loaded(0),
        organisations: loaded(0),
        account: loaded(1),
        readOnly: false,
        adding: none,
        [which]: loading,
      });
      expect(side.settled, which).toBe(false);
      expect(side.add, which).toEqual([]);
      expect(side.noAppAccount, which).toBe(false);
      expect(Object.values(side.show).some(Boolean), which).toBe(false);
    }
  });

  it("shows a panel that could not load, with its error, not on the Add line", () => {
    const side = personSidePanels({
      family: failed,
      carers: loaded(0),
      organisations: loaded(0),
      account: null,
      readOnly: false,
      adding: none,
    });
    expect(side.show.family).toBe(true);
    expect(side.add).toEqual(["carers", "organisation"]);
  });
});

describe("the Add line and No app account line", () => {
  it("names the empty panels as buttons, after Add:", () => {
    const out = renderToStaticMarkup(
      <AddPanelsLine add={["family", "carers", "organisation"]} onAdd={() => undefined} />,
    );
    expect(out).toContain('data-testid="add-panels"');
    expect(out).toContain("Add:");
    for (const label of ["Family", "Looks after", "Organisation"]) {
      expect(out).toContain(`>${label}</button>`);
    }
  });

  it("is not there when nothing is empty", () => {
    expect(renderToStaticMarkup(<AddPanelsLine add={[]} onAdd={() => undefined} />)).toBe("");
  });

  it("says No app account", () => {
    expect(renderToStaticMarkup(<NoAppAccountLine />)).toContain("No app account");
  });
});

describe("the panels themselves", () => {
  it("Family and Looks after show nothing while loading or empty, unless adding", () => {
    const client = new QueryClient();
    const family = (adding = false) =>
      html(
        client,
        <FamilyCard
          personId={PERSON}
          personName="Mia"
          adding={adding}
          onAddingChange={() => undefined}
        />,
      );
    expect(family()).toBe("");
    client.setQueryData(opKey("person.link.list", { personId: PERSON }), { items: [] });
    expect(family()).toBe("");
    expect(family()).not.toContain("No parent or child linked");
    client.setQueryData(opKey("carer.list", { personId: PERSON }), { items: [] });
    expect(
      html(
        client,
        <CarersCard
          personId={PERSON}
          personName="Mia"
          adding={false}
          onAddingChange={() => undefined}
        />,
      ),
    ).toBe("");
  });

  it("the Customer account panel shows nothing while loading or with no account", () => {
    const client = new QueryClient();
    expect(html(client, <CustomerAccountCard personId={PERSON} />)).toBe("");
    client.setQueryData(opKey("customer.list", { personId: PERSON, limit: 1 }), { items: [] });
    expect(html(client, <CustomerAccountCard personId={PERSON} />)).toBe("");
  });

  // Examples 7 and 13: no system words, and no panel without a match.
  it("Similar records shows nothing unless it finds a match", () => {
    const input = { object: "person", id: PERSON, limit: 5 };
    const card = (client: QueryClient) =>
      html(client, <SimilarRecordsCard object="person" id={PERSON} />);
    const client = new QueryClient();
    expect(card(client)).toBe("");
    for (const data of [
      { status: "unavailable", hits: [] },
      { status: "not_indexed", hits: [] },
      { status: "ok", hits: [] },
    ]) {
      client.setQueryData(opKey("record.similar", input), data);
      const out = card(client);
      expect(out).toBe("");
      expect(out).not.toMatch(/Not indexed yet|not configured|Nothing similar yet/);
    }
  });

  // Example 11: an organisation's People and Related organisations show only with someone in them.
  it("an organisation's People and Related organisations hide while loading or empty", () => {
    const client = new QueryClient();
    const people = (isPending: boolean) =>
      html(
        client,
        <OrganisationPeopleCard
          affiliations={[]}
          isPending={isPending}
          onShowAll={() => undefined}
        />,
      );
    expect(people(true)).toBe("");
    expect(people(false)).toBe("");
    const family = (isPending: boolean) =>
      html(
        client,
        <OrganisationFamilyCard parent={null} childOrganisations={[]} isPending={isPending} />,
      );
    expect(family(true)).toBe("");
    expect(family(false)).toBe("");
  });
});
