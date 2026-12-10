// The queue, record and schedule parts (stage 95 step 5): what each draws from its props. Their
// look is checked against the design (design/tools/parts-styles.mjs, parts-pictures.mjs).
import { OptionCard } from "@composable-os/ui/components/option-card";
import { MoneyLine, Paper, PaperHead } from "@composable-os/ui/components/paper";
import { QueueGroup, RowAction, WorkRow } from "@composable-os/ui/components/queue";
import { RadioGroup } from "@composable-os/ui/components/radio-group";
import { SpendingLimit } from "@composable-os/ui/components/spending-limit";
import { StatusStep } from "@composable-os/ui/components/status-step";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

describe("the queue", () => {
  it("a group names itself, counts its rows and holds them", () => {
    const html = renderToStaticMarkup(
      <QueueGroup
        label="Waiting on the tenant"
        count={2}
        rows={
          <>
            <WorkRow title="Blocked shower drain" line="5/212 Enmore Road" divider={false} />
            <WorkRow title="Hot water system leaking" line="17 Albermarle Street" />
          </>
        }
      />,
    );
    expect(html).toContain("Waiting on the tenant");
    expect(html).toContain(">2<");
    expect(html.indexOf("Blocked shower drain")).toBeLessThan(
      html.indexOf("Hot water system leaking"),
    );
  });

  it("a row draws only the facts it is given a place for", () => {
    const html = renderToStaticMarkup(
      <WorkRow
        title="Blocked shower drain"
        line="5/212 Enmore Road"
        fact1="Sofia Rossi"
        hasFact2={false}
        fact2="Limit $400"
        hasFact3={false}
        hasAttention
        attention="Over the limit"
      />,
    );
    expect(html).toContain("Sofia Rossi");
    expect(html).toContain("Over the limit");
    expect(html).not.toContain("Limit $400");
  });

  it("a row's action is the button until it is done, then what was done and its undo", () => {
    const ready = renderToStaticMarkup(
      <RowAction label="Mark sent" result="Order marked sent" undoLabel="Undo" />,
    );
    expect(ready).toContain("Mark sent");
    expect(ready).not.toContain("Order marked sent");
    const done = renderToStaticMarkup(
      <RowAction state="done" label="Mark sent" result="Order marked sent" undoLabel="Undo" />,
    );
    expect(done).toContain("Order marked sent");
    expect(done).toContain("Undo");
    expect(done).not.toContain("Mark sent<");
  });
});

describe("the record", () => {
  it("a spending limit shows the three sums and its message, and the action it is given", () => {
    const html = renderToStaticMarkup(
      <SpendingLimit
        state="over"
        limitLabel="Spending limit"
        limit="$500"
        costLabel="Quoted to fix"
        cost="$1,840"
        diffLabel="Over by"
        diff="$1,340"
        message="Stop and ask Marcus Reid."
        action={<button type="button">Ask to go over the limit</button>}
      />,
    );
    for (const words of ["$500", "$1,840", "Over by", "$1,340", "Stop and ask Marcus Reid."])
      expect(html).toContain(words);
    expect(html).toContain("Ask to go over the limit");
  });

  it("a status step draws its label in each state", () => {
    for (const state of ["done", "now", "next", "problem"] as const)
      expect(renderToStaticMarkup(<StatusStep state={state} label="Access agreed" />)).toContain(
        "Access agreed",
      );
  });

  it("a paper holds its head, which keeps the sender's lines apart, and its money lines", () => {
    const html = renderToStaticMarkup(
      <Paper
        content={
          <>
            <PaperHead
              from="Marsh Plumbing & Gas"
              fromLines={"ABN 51 824 753 556\n02 9555 0142"}
              title="Tax invoice"
              number="INV-1042"
            />
            <MoneyLine kind="total" what="Total" amount="$214.50" />
          </>
        }
      />,
    );
    expect(html).toContain("Marsh Plumbing &amp; Gas");
    expect(html).toContain("whitespace-pre-line");
    expect(html).toContain("$214.50");
  });

  it("an option that is blocked has no control to choose it with", () => {
    const open = renderToStaticMarkup(
      <RadioGroup>
        <OptionCard
          control="radio"
          kind="open"
          title="Priya Shah, Van 3"
          line="Free then."
          value="priya"
        />
      </RadioGroup>,
    );
    expect(open).toContain('role="radio"');
    const blocked = renderToStaticMarkup(
      <RadioGroup>
        <OptionCard
          control="radio"
          kind="blocked"
          title="Priya Shah, Van 3"
          line="On leave."
          value="priya"
        />
      </RadioGroup>,
    );
    expect(blocked).not.toContain('role="radio"');
    expect(blocked).toContain("On leave.");
  });
});
