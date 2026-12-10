// The option pickers (UI rules U4, U5): up to seven options are all shown, more are a search box
// with the chosen ones as chips, and an admin's typing offers to add what the list lacks.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  MultiOptionPicker,
  OptionSearch,
  SingleOptionPicker,
} from "../src/components/fields/option-picker.tsx";
import {
  addState,
  legacyValues,
  matchOptions,
  optionToAdd,
  optionValue,
  pickerLayout,
  toggled,
  withAddedChoice,
} from "../src/components/fields/option-picker-model.ts";

const opts = (labels: string[]) => labels.map((label) => ({ value: optionValue(label), label }));
const seven = opts(["Rings", "Bar", "Box", "Band", "Kettlebell", "Dumbbell", "Barbell"]);
const nine = opts([...seven.map((o) => o.label), "Parallettes", "Mat"]);
const noAdd = async () => undefined;

describe("the picker's layout", () => {
  it("shows up to seven options and searches more", () => {
    expect(pickerLayout(0)).toBe("all");
    expect(pickerLayout(7)).toBe("all");
    expect(pickerLayout(8)).toBe("search");
  });

  it("matches a search on the label, ignoring case", () => {
    expect(matchOptions(nine, "BAR").map((o) => o.label)).toEqual(["Bar", "Barbell"]);
    expect(matchOptions(nine, "  ")).toHaveLength(nine.length);
  });

  it("toggles a multi-select's value, empty as null", () => {
    expect(toggled(["rings"], "bar")).toEqual(["rings", "bar"]);
    expect(toggled(["rings"], "rings")).toBeNull();
  });
});

describe("adding an option from the picker", () => {
  it("offers a new label, with its value made as Settings makes it", () => {
    expect(optionToAdd(nine, "  Sand   bag ")).toEqual({ value: "sand_bag", label: "Sand bag" });
  });

  it("offers nothing for an empty search or an option that is there", () => {
    expect(optionToAdd(nine, " ")).toBeNull();
    expect(optionToAdd(nine, "rings")).toBeNull();
    expect(optionToAdd(nine, "Parallettes")).toBeNull();
  });

  it("gives a label with no latin letters a value of its own", () => {
    expect(optionToAdd([], "鉄棒")?.value).toMatch(/^option_\d+_\d+$/);
  });
});

describe("the multi-select picker", () => {
  it("shows a short list as checkboxes", () => {
    const html = renderToStaticMarkup(
      <MultiOptionPicker label="Equipment" options={seven} value={["bar"]} onChange={() => {}} />,
    );
    expect(html.match(/role="checkbox"/g)).toHaveLength(7);
    expect(html).not.toContain("Add to Equipment");
  });

  it("shows a long list as a search box with the chosen ones as chips", () => {
    const html = renderToStaticMarkup(
      <MultiOptionPicker
        label="Equipment"
        options={nine}
        value={["bar", "mat"]}
        onChange={() => {}}
      />,
    );
    expect(html).not.toContain('role="checkbox"');
    expect(html).toContain('role="combobox"');
    expect(html).toContain('aria-label="Remove Bar"');
    expect(html).toContain('aria-label="Remove Mat"');
    expect(html).toContain("Search equipment…");
  });

  it("gives a short list an Add button and a long one a search that adds, for those who may", () => {
    const short = renderToStaticMarkup(
      <MultiOptionPicker
        label="Equipment"
        options={seven}
        value={[]}
        onChange={() => {}}
        onAdd={noAdd}
      />,
    );
    expect(short).toContain('aria-label="Add to Equipment"');
    const long = renderToStaticMarkup(
      <MultiOptionPicker
        label="Equipment"
        options={nine}
        value={[]}
        onChange={() => {}}
        onAdd={noAdd}
      />,
    );
    expect(long).toContain("Search or add equipment…");
  });
});

describe("the single-select picker", () => {
  it("keeps a short list's dropdown and searches a long one", () => {
    const short = renderToStaticMarkup(
      <SingleOptionPicker label="Source" options={seven} value="bar" onChange={() => {}} />,
    );
    expect(short).toContain('data-slot="select-trigger"');
    const long = renderToStaticMarkup(
      <SingleOptionPicker label="Source" options={nine} value="mat" onChange={() => {}} />,
    );
    expect(long).not.toContain('data-slot="select-trigger"');
    expect(long).toContain('aria-label="Source: Mat"');
  });
});

describe("what typing does when the option is not offered", () => {
  it("names the option another spelling already is, and refuses a name that is too long", () => {
    const list = opts(["Sand bag", "Caf"]);
    expect(addState(list, "Sand-bag")).toMatchObject({
      kind: "taken",
      option: { label: "Sand bag" },
    });
    expect(addState(list, "Café")).toMatchObject({ kind: "taken", option: { value: "caf" } });
    expect(addState(list, "x".repeat(101))).toEqual({ kind: "tooLong" });
    expect(addState(list, "Foam roller")).toMatchObject({ kind: "add" });
  });

  it("tells someone who cannot add who can (U17)", () => {
    const html = renderToStaticMarkup(
      <OptionSearch
        label="Equipment"
        options={[]}
        chosen={[]}
        onPick={() => {}}
        addHint="An admin can add it to Equipment."
      />,
    );
    expect(html).toContain("No matches. An admin can add it to Equipment.");
    expect(html).not.toContain("Add “");
  });
});

describe("a value the options no longer list", () => {
  it("stays on a short list, checked, so it can be removed", () => {
    expect(legacyValues(seven, ["bar", "mat"])).toEqual(["mat"]);
    const html = renderToStaticMarkup(
      <MultiOptionPicker
        label="Equipment"
        options={seven}
        value={["bar", "mat"]}
        onChange={() => {}}
      />,
    );
    expect(html).toContain('aria-label="mat (no longer an option)"');
    expect(html.match(/role="checkbox"/g)).toHaveLength(8);
  });
});

describe("an option an admin adds", () => {
  const schema = {
    objects: [
      {
        name: "programs.exercise",
        fields: [
          {
            name: "equipment",
            options: { editableOptions: true, choices: [{ value: "rings", label: "Rings" }] },
          },
          { name: "name", options: null },
        ],
      },
      { name: "person", fields: [{ name: "equipment", options: { choices: [] } }] },
    ],
  };

  it("is among its field's choices at once, so a record shows it by its label", () => {
    const sandbag = { value: "sandbag_x1", label: "Sandbag x1" };
    const next = withAddedChoice(schema, "programs.exercise", "equipment", sandbag);
    expect(next.objects[0]?.fields[0]?.options?.choices).toEqual([
      { value: "rings", label: "Rings" },
      sandbag,
    ]);
    // Only that object's field: another object's field of the same name is left as it was.
    expect(next.objects[1]).toBe(schema.objects[1]);
    expect(next.objects[0]?.fields[1]).toBe(schema.objects[0]?.fields[1]);
    // One already there is not added twice.
    expect(withAddedChoice(next, "programs.exercise", "equipment", sandbag)).toEqual(next);
  });
});
