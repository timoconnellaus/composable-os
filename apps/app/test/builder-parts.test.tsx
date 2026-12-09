// The builder parts (stage 95 step 6): a layer is a button only when its part is given a press, the
// place a person is at and the cell they chose say so to a screen reader, and a value typed in
// place keeps what was typed unless nothing changed.
import { ContentsRow } from "@composable-os/ui/components/contents";
import { InlineEdit, InsertPoint } from "@composable-os/ui/components/inline-edit";
import { OutlineRow } from "@composable-os/ui/components/outline";
import { PlanCell } from "@composable-os/ui/components/plan-grid";
import { Pressable } from "@composable-os/ui/components/pressable";
import { SetCell } from "@composable-os/ui/components/set-line";
import { Step } from "@composable-os/ui/components/step-track";
import { ToCheckItem } from "@composable-os/ui/components/to-check";
import { editOutcome } from "@composable-os/ui/hooks/use-edit-in-place";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

const press = () => {};

/** The opening tag of the first element with that data-slot. */
function tag(html: string, slot: string): string {
  return new RegExp(`<[a-z]+ [^>]*data-slot="${slot}"[^>]*>`).exec(html)?.[0] ?? "";
}

describe("Pressable", () => {
  it("is a button with a focus ring when it has a press, and a plain layer when it has none", () => {
    const pressed = renderToStaticMarkup(<Pressable press={{ onClick: press }}>Go</Pressable>);
    expect(pressed).toMatch(/^<button type="button"/);
    expect(pressed).toContain("focus-visible:ring-[3px]");
    expect(renderToStaticMarkup(<Pressable>Go</Pressable>)).toBe("<div>Go</div>");
    expect(renderToStaticMarkup(<Pressable inline>Go</Pressable>)).toBe("<span>Go</span>");
  });

  it("keeps what describes the layer when there is no press", () => {
    const html = renderToStaticMarkup(
      <Pressable press={{ "aria-current": "step", "data-slot": "step" }}>One</Pressable>,
    );
    expect(html).toBe('<div aria-current="step" data-slot="step">One</div>');
  });
});

describe("the rows and cells a person presses", () => {
  it("ContentsRow is pressed to go to its place, and the current one says so", () => {
    const row = tag(
      renderToStaticMarkup(<ContentsRow title="Week 1" state="current" onPress={press} />),
      "contents-row",
    );
    expect(row).toMatch(/^<button /);
    expect(row).toContain('aria-current="location"');
    const read = tag(renderToStaticMarkup(<ContentsRow title="Week 1" />), "contents-row");
    expect(read).toMatch(/^<div /);
    expect(read).not.toContain("aria-current");
  });

  it("ContentsRow shows an inner row's detail and not a top row's, unless told", () => {
    const row = (props: Partial<Parameters<typeof ContentsRow>[0]>) =>
      renderToStaticMarkup(<ContentsRow title="Day 1" detail="Lower body" {...props} />);
    expect(row({ level: "inner" })).toContain("Lower body");
    expect(row({ level: "top" })).not.toContain("Lower body");
    expect(row({ level: "top", hasDetail: true })).toContain("Lower body");
  });

  it("Step says which step a person is on", () => {
    const step = (state: "current" | "done") =>
      tag(renderToStaticMarkup(<Step number="2" name="Plan" state={state} />), "step");
    expect(step("current")).toContain('aria-current="step"');
    expect(step("done")).not.toContain("aria-current");
    expect(step("done")).not.toMatch(/^<button/);
  });

  it("PlanCell says whether it is the chosen one, when it can be chosen", () => {
    const cell = (state: "selected" | "same", onPress?: () => void) =>
      tag(
        renderToStaticMarkup(<PlanCell value="5 × 5" state={state} onPress={onPress} />),
        "plan-cell",
      );
    expect(cell("selected", press)).toContain('aria-pressed="true"');
    expect(cell("same", press)).toContain('aria-pressed="false"');
    expect(cell("selected")).not.toContain("aria-pressed");
    expect(cell("selected")).toMatch(/^<div /);
  });

  it("OutlineRow's line is pressed to choose it and its more button is named", () => {
    const html = renderToStaticMarkup(
      <OutlineRow
        label="A1"
        title="Back squat"
        state="selected"
        hasMore
        onPress={press}
        onMore={press}
        moreLabel="More for Back squat"
      />,
    );
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('aria-label="More for Back squat"');
    const read = renderToStaticMarkup(<OutlineRow label="A1" title="Back squat" />);
    expect(read).not.toContain("<button");
  });

  it("ToCheckItem's action and InsertPoint are buttons only with a press", () => {
    const item = (onAction?: () => void) =>
      renderToStaticMarkup(
        <ToCheckItem
          where="Week 2"
          what="No coach"
          hasAction
          action="Choose a coach"
          onAction={onAction}
        />,
      );
    expect(item(press)).toContain("<button");
    expect(item()).not.toContain("<button");
    expect(
      tag(renderToStaticMarkup(<InsertPoint label="Add" onPress={press} />), "insert-point"),
    ).toMatch(/^<button /);
  });
});

describe("a value typed in place", () => {
  it("SetCell is pressed to type in, and opens as a field named for a screen reader", () => {
    const rest = tag(
      renderToStaticMarkup(<SetCell label="Reps" value="8" onValueChange={press} />),
      "set-cell",
    );
    expect(rest).toMatch(/^<button /);
    const open = renderToStaticMarkup(
      <SetCell label="Reps" value="8" state="editing" whole onValueChange={press} />,
    );
    expect(open).toContain("<input");
    expect(open).toContain('inputMode="numeric"');
    expect(open).toContain('aria-label="Reps"');
    expect(open).toContain('value="8"');
    expect(tag(open, "set-cell")).toMatch(/^<div /);
    const kilos = renderToStaticMarkup(
      <SetCell value="60" name="Weight, set 2" state="editing" onValueChange={press} />,
    );
    expect(kilos).toContain('inputMode="decimal"');
    expect(kilos).toContain('aria-label="Weight, set 2"');
  });

  it("SetCell with nothing to tell is only read", () => {
    const html = renderToStaticMarkup(<SetCell label="Reps" value="8" />);
    expect(html).not.toContain("<button");
    expect(html).not.toContain("<input");
  });

  it("InlineEdit is pressed to type in, named by its label", () => {
    const rest = tag(
      renderToStaticMarkup(
        <InlineEdit label="Program name" value="Strength" onValueChange={press} />,
      ),
      "inline-edit",
    );
    expect(rest).toMatch(/^<button /);
    expect(rest).toContain('title="Program name"');
    const open = renderToStaticMarkup(
      <InlineEdit label="Program name" value="Strength" state="editing" onValueChange={press} />,
    );
    expect(open).toContain('<input aria-label="Program name"');
    const read = renderToStaticMarkup(<InlineEdit label="Program name" value="Strength" />);
    expect(read).not.toContain("<button");
  });

  it("keeps what was typed, trimmed, unless nothing changed", () => {
    expect(editOutcome("8", " 10 ", true)).toBe("10");
    expect(editOutcome("8", "8 ", true)).toBeNull();
    expect(editOutcome("8", "", true)).toBe("");
    expect(editOutcome("Strength", "  ", false)).toBeNull();
  });
});
