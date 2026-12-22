// @vitest-environment happy-dom
// The one rule for a form's fields (screen standard E2, ADR 1317), drawn and pressed as a person
// does it (happy-dom under Node), from the base layer a client app copies (blocks/ui-field, which
// is packages/ui's field word for word):
//   1. the mark: only an optional field's label is marked, "(optional)"; a required field has no
//      mark and its control says aria-required;
//   2. an extra: an optional field behind "+ Add …" until it is opened or holds a value;
//   3. a missed field: the submit is never held back; pressing it with a required field empty
//      goes to the first one and says under each what it needs, tied to its control.
import { act, type ReactNode, useState } from "react";
import { flushSync } from "react-dom";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import { Field, FieldLabel, FieldTitle, Form } from "../ui-field/field.tsx";
import { Input } from "../ui-input/input.tsx";
import { RadioGroup, RadioGroupItem } from "../ui-radio-group/radio-group.tsx";
import { SearchSelect } from "../ui-search-select/search-select.tsx";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui-select/select.tsx";
import { Textarea } from "../ui-textarea/textarea.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Each time a form of these tests was sent. */
const sent: string[] = [];
let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  sent.length = 0;
});

function draw(node: ReactNode): HTMLElement {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root?.render(node));
  return host;
}

const one = <T extends Element = HTMLElement>(selector: string): T => {
  const found = host?.querySelector<T>(selector);
  if (!found) throw new Error(`nothing matches ${selector}`);
  return found;
};
const all = (selector: string) => [...(host?.querySelectorAll<HTMLElement>(selector) ?? [])];
const labelOf = (control: Element) =>
  one(`label[for="${control.id}"]`).textContent?.replace(/\s+/g, " ").trim();
/** Type into a field the way a person does: the value, then the event React listens to. */
function type(input: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
  act(() => {
    Object.getOwnPropertyDescriptor(proto.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const press = (element: HTMLElement) => act(() => element.click());
const submit = () => press(one("button[type=submit]"));
/** The words a control is described by (aria-describedby), as a screen reader says them. */
const describedBy = (control: Element) =>
  (control.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .filter(Boolean)
    .map((id) => document.getElementById(id)?.textContent)
    .join(" ");

function Extras() {
  const [phone, setPhone] = useState("");
  return (
    <Form>
      <Field need="optional" extra="Add email">
        <FieldLabel>Email</FieldLabel>
        <Input name="email" defaultValue="sam@example.com" />
      </Field>
      <Field need="optional" extra="Add a phone number">
        <FieldLabel>Phone</FieldLabel>
        <Input name="phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
      </Field>
      <Field need="optional" extra="Add a suburb" empty={phone === ""}>
        <FieldLabel>Suburb</FieldLabel>
        <div>a picker of the screen's own</div>
      </Field>
      <Button type="button" onClick={() => setPhone("0400 000 000")}>
        Load
      </Button>
    </Form>
  );
}

/** A field whose value the screen holds, as most of the app's are. */
function Held() {
  const [goals, setGoals] = useState("");
  return (
    <Form onSubmit={(event) => event.preventDefault()}>
      <Field need="required" missing="Add goals">
        <FieldLabel>Goals</FieldLabel>
        <Textarea name="goals" value={goals} onChange={(e) => setGoals(e.target.value)} />
      </Field>
      <Button type="submit">Add</Button>
    </Form>
  );
}

function AddPerson({ onAdd }: { onAdd: (values: Record<string, unknown>) => void }) {
  return (
    <Form
      onSubmit={(event) => {
        event.preventDefault();
        onAdd(Object.fromEntries(new FormData(event.currentTarget)));
      }}
    >
      <Field need="optional">
        <FieldLabel>Last name</FieldLabel>
        <Input name="family" />
      </Field>
      <Field need="required" missing="Add a first name">
        <FieldLabel>First name</FieldLabel>
        <Input name="given" />
      </Field>
      <Field need="required" missing="Add a mobile number">
        <FieldLabel>Mobile</FieldLabel>
        <Input name="mobile" aria-describedby="mobile-help" />
        <p id="mobile-help">Used for reminders.</p>
      </Field>
      <Button type="submit">Add</Button>
    </Form>
  );
}

function Controls() {
  const [kind, setKind] = useState("");
  const [size, setSize] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [person, setPerson] = useState<string | null>(null);
  const [country, setCountry] = useState<string | null>(null);
  return (
    <Form
      onSubmit={(event) => {
        event.preventDefault();
        sent.push("sent");
      }}
    >
      <Field need="required" missing="Choose a kind">
        <FieldLabel>Kind</FieldLabel>
        <Select value={kind} onValueChange={setKind} none="Choose a kind">
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="class">Class</SelectItem>
          </SelectContent>
        </Select>
      </Field>
      <Field need="required" missing="Choose a size">
        <FieldTitle>Size</FieldTitle>
        <RadioGroup value={size} onValueChange={setSize}>
          <RadioGroupItem value="s" aria-label="Small" />
        </RadioGroup>
      </Field>
      <Field need="required" missing="Choose a country">
        <FieldLabel>Country</FieldLabel>
        <SearchSelect
          label="Country"
          options={[{ value: "AU", label: "Australia" }]}
          value={country}
          onValueChange={setCountry}
        />
      </Field>
      <Field need="required" missing="Choose who it is for" empty={person === null}>
        <FieldTitle>Who it is for</FieldTitle>
        <Button type="button" data-cos="action:pick" onClick={() => setPerson("per_1")}>
          Pick
        </Button>
      </Field>
      <Field need="required" missing="Tick the box to agree" orientation="horizontal">
        <Checkbox id="agree" checked={agreed} onCheckedChange={(on) => setAgreed(on === true)} />
        <FieldLabel htmlFor="agree">I agree</FieldLabel>
      </Field>
      <Button type="button" data-cos="action:fill">
        Fill
      </Button>
      <Button type="submit">Send</Button>
      <Button
        type="button"
        data-cos="action:rest"
        onClick={() => {
          setKind("class");
          setSize("s");
          setCountry("AU");
        }}
      >
        Rest
      </Button>
    </Form>
  );
}

function Later() {
  const [late, setLate] = useState(false);
  return (
    <Form
      id="job"
      onSubmit={(event) => {
        event.preventDefault();
        sent.push("sent");
      }}
    >
      {late ? (
        <Field need="required" missing="Add a title">
          <FieldLabel>Title</FieldLabel>
          <Input name="title" />
        </Field>
      ) : null}
      <Field need="required" missing="Add an address">
        <FieldLabel>Address</FieldLabel>
        <Input name="address" />
      </Field>
      <Field need="optional" extra="Add a note">
        <FieldLabel>Note</FieldLabel>
        <Input name="note" />
      </Field>
      <Button type="button" data-cos="action:late" onClick={() => setLate(true)}>
        More
      </Button>
      <Button type="submit">Save</Button>
    </Form>
  );
}

describe("1. the mark", () => {
  it("marks only an optional field, after its label's words", () => {
    draw(
      <Form>
        <Field need="required" missing="Add a first name">
          <FieldLabel>First name</FieldLabel>
          <Input name="given" />
        </Field>
        <Field need="optional">
          <FieldLabel>Last name</FieldLabel>
          <Input name="family" />
        </Field>
        <Field>
          <FieldLabel>Search</FieldLabel>
          <Input name="q" />
        </Field>
      </Form>,
    );
    const [given, family, q] = all("input");
    if (!given || !family || !q) throw new Error("three fields");
    // A required field: no mark, no asterisk, and a screen reader hears "required".
    expect(labelOf(given)).toBe("First name");
    expect(given.getAttribute("aria-required")).toBe("true");
    // An optional one: the words are in its label, so they are heard with its name.
    expect(labelOf(family)).toBe("Last name (optional)");
    expect(family.hasAttribute("aria-required")).toBe(false);
    expect(one("[data-slot=field-optional]").className).toContain("text-muted-foreground");
    // A field that says neither is not a question: no mark, nothing said.
    expect(labelOf(q)).toBe("Search");
    expect(q.hasAttribute("aria-required")).toBe(false);
    expect(host?.textContent).not.toContain("*");
    expect(host?.textContent?.toLowerCase()).not.toContain("required");
  });

  it("marks a group's title, and tells every kind of control it is required", () => {
    draw(
      <Form>
        <Field need="optional">
          <FieldTitle>How they heard of us</FieldTitle>
          <RadioGroup>
            <RadioGroupItem value="friend" aria-label="A friend" />
          </RadioGroup>
        </Field>
        <Field need="required" missing="Choose a size">
          <FieldTitle>Size</FieldTitle>
          <RadioGroup>
            <RadioGroupItem value="s" aria-label="Small" />
          </RadioGroup>
        </Field>
        <Field need="required" missing="Add a note">
          <FieldLabel>Note</FieldLabel>
          <Textarea />
        </Field>
        <Field need="required" missing="Choose a class">
          <FieldLabel>Class</FieldLabel>
          <Select>
            <SelectTrigger>
              <SelectValue placeholder="Choose" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="hiit">HIIT</SelectItem>
            </SelectContent>
          </Select>
        </Field>
        <Field need="required" missing="Choose a country">
          <FieldLabel>Country</FieldLabel>
          <SearchSelect label="Country" options={[]} value={null} onValueChange={() => {}} />
        </Field>
        <Field need="required" missing="Tick the box to agree" orientation="horizontal">
          <Checkbox id="agree" />
          <FieldLabel htmlFor="agree">I agree</FieldLabel>
        </Field>
      </Form>,
    );
    expect(all("[data-slot=field-label]").map((l) => l.textContent?.trim())).toEqual([
      "How they heard of us (optional)",
      "Size",
      "Note",
      "Class",
      "Country",
      "I agree",
    ]);
    const groups = all("[role=radiogroup]");
    expect(groups[0]?.getAttribute("aria-required")).not.toBe("true");
    expect(groups[1]?.getAttribute("aria-required")).toBe("true");
    expect(one("textarea").getAttribute("aria-required")).toBe("true");
    for (const combo of all("[role=combobox]"))
      expect(combo.getAttribute("aria-required")).toBe("true");
    expect(one("[role=checkbox]").getAttribute("aria-required")).toBe("true");
    // The tick box keeps the id its screen gave it.
    expect(one("[role=checkbox]").id).toBe("agree");
  });
});

describe("2. an extra", () => {
  it("sits behind its link until it is opened, and the caret goes to it", () => {
    draw(
      <Form>
        <Field need="required" missing="Add a first name">
          <FieldLabel>First name</FieldLabel>
          <Input name="given" />
        </Field>
        <Field need="optional" extra="Add email">
          <FieldLabel>Email</FieldLabel>
          <Input name="email" type="email" />
        </Field>
      </Form>,
    );
    const email = one<HTMLInputElement>("input[name=email]");
    const field = email.closest<HTMLElement>("[data-slot=field]");
    expect(field?.hidden).toBe(true);
    const link = one("[data-slot=field-extra]");
    expect(link.textContent).toBe("Add email");
    expect(link.getAttribute("type")).toBe("button");
    press(link);
    expect(field?.hidden).toBe(false);
    expect(host?.querySelector("[data-slot=field-extra]")).toBeNull();
    expect(document.activeElement).toBe(email);
    expect(labelOf(email)).toBe("Email (optional)");
    // Emptied again, it stays: a field never goes from under the caret.
    type(email, "");
    expect(field?.hidden).toBe(false);
  });

  it("is shown when it already holds a value, and when one arrives", () => {
    draw(<Extras />);
    const shown = () => all("[data-slot=field]").map((f) => !f.hidden);
    expect(shown()).toEqual([true, false, false]);
    expect(all("[data-slot=field-extra]").map((l) => l.textContent)).toEqual([
      "Add a phone number",
      "Add a suburb",
    ]);
    press(one("form > button:last-of-type"));
    expect(shown()).toEqual([true, true, true]);
    // Shown for its value, not pressed: the caret stays where it was.
    expect(document.activeElement).not.toBe(one("input[name=phone]"));
  });
});

describe("3. a missed field", () => {
  it("goes to the first one and says there what it needs", () => {
    const added: unknown[] = [];
    draw(<AddPerson onAdd={(values) => added.push(values)} />);
    const given = one<HTMLInputElement>("input[name=given]");
    const mobile = one<HTMLInputElement>("input[name=mobile]");
    const family = one<HTMLInputElement>("input[name=family]");
    // The button is never held back for a missing field.
    expect(one<HTMLButtonElement>("button[type=submit]").disabled).toBe(false);
    expect(all("[data-slot=field-error]")).toEqual([]);

    submit();
    expect(added).toEqual([]);
    expect(document.activeElement).toBe(given);
    expect(all("[data-slot=field-error]").map((m) => m.textContent)).toEqual([
      "Add a first name",
      "Add a mobile number",
    ]);
    // Each message is its own field's: said with the control, which is marked invalid.
    expect(describedBy(given)).toBe("Add a first name");
    expect(given.getAttribute("aria-invalid")).toBe("true");
    // A description the screen gave is kept beside it.
    expect(describedBy(mobile)).toBe("Used for reminders. Add a mobile number");
    // The optional field is left alone.
    expect(family.hasAttribute("aria-invalid")).toBe(false);
    expect(family.hasAttribute("aria-describedby")).toBe(false);
    // Focus carries the words; nothing shouts over it.
    expect(all("[role=alert]")).toEqual([]);

    // Its words go as it is filled; the other's stay.
    type(given, "Sam");
    expect(all("[data-slot=field-error]").map((m) => m.textContent)).toEqual([
      "Add a mobile number",
    ]);
    expect(given.hasAttribute("aria-invalid")).toBe(false);
    submit();
    expect(added).toEqual([]);
    expect(document.activeElement).toBe(mobile);

    // Spaces are not a value.
    type(mobile, "   ");
    submit();
    expect(added).toEqual([]);
    type(mobile, "0400 000 000");
    submit();
    expect(added).toEqual([{ family: "", given: "Sam", mobile: "0400 000 000" }]);
    expect(all("[data-slot=field-error]")).toEqual([]);
  });

  it("keeps what is typed into a missed field the screen holds the value of", async () => {
    draw(<Held />);
    const goals = one<HTMLTextAreaElement>("textarea[name=goals]");
    submit();
    expect(describedBy(goals)).toBe("Add goals");
    // A browser lets React draw between an event's listeners; happy-dom does not, so a listener
    // here draws for it, outside `act`, which would hold the draw back. If the field dropped its
    // words before the screen had the new value, that draw wiped what was typed.
    const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    const drawNow = () => flushSync(() => {});
    // On the form: after the field's own element hears the event, before React does.
    const form = one("form");
    form.addEventListener("input", drawNow);
    env.IS_REACT_ACT_ENVIRONMENT = false;
    try {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(
        goals,
        "Run 5k",
      );
      // React draws at once for an update made during a keystroke, which it knows by the
      // window's current event: a browser sets that, happy-dom does not.
      const typed = new Event("input", { bubbles: true });
      Object.defineProperty(window, "event", { value: typed, configurable: true });
      goals.dispatchEvent(typed);
      Reflect.deleteProperty(window, "event");
      await new Promise((done) => setTimeout(done, 0));
    } finally {
      env.IS_REACT_ACT_ENVIRONMENT = true;
      form.removeEventListener("input", drawNow);
    }
    expect(goals.value).toBe("Run 5k");
    expect(all("[data-slot=field-error]")).toEqual([]);
  });

  it("reads a select, a group of choices, a tick box and a screen's own control", () => {
    draw(<Controls />);
    const messages = () => all("[data-slot=field-error]").map((m) => m.textContent);
    submit();
    expect(sent).toEqual([]);
    expect(messages()).toEqual([
      "Choose a kind",
      "Choose a size",
      "Choose a country",
      "Choose who it is for",
      "Tick the box to agree",
    ]);
    // The caret is on the first one's control, which reads its words.
    const kind = all("[role=combobox]")[0];
    expect(document.activeElement).toBe(kind);
    expect(kind && describedBy(kind)).toBe("Choose a kind");
    expect(describedBy(one("[role=radiogroup]"))).toBe("Choose a size");
    expect(describedBy(one("[role=checkbox]"))).toBe("Tick the box to agree");

    press(one("[data-cos='action:pick']"));
    expect(messages()).not.toContain("Choose who it is for");
    press(one("[role=checkbox]"));
    expect(messages()).toEqual(["Choose a kind", "Choose a size", "Choose a country"]);
    press(one("[data-cos='action:rest']"));
    expect(messages()).toEqual([]);
    submit();
    expect(sent).toEqual(["sent"]);
  });

  it("checks a field behind its link never, and a form's fields in the page's order", () => {
    draw(<Later />);
    // A field drawn later, above the rest, is still the first one gone to.
    press(one("[data-cos='action:late']"));
    submit();
    expect(document.activeElement).toBe(one("input[name=title]"));
    expect(all("[data-slot=field-error]").map((m) => m.textContent)).toEqual([
      "Add a title",
      "Add an address",
    ]);
    type(one<HTMLInputElement>("input[name=title]"), "Leaking tap");
    type(one<HTMLInputElement>("input[name=address]"), "4 Hill St");
    submit();
    // The note, still behind its link, held nothing back.
    expect(sent).toEqual(["sent"]);
    expect(one("[data-slot=field-extra]").textContent).toBe("Add a note");
  });
});
