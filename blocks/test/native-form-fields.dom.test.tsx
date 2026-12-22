// @vitest-environment happy-dom
// The one rule for a form's fields (screen standard E2, ADR 1317) on a phone, from native-base's
// Field, Form and Button (React Native drawn by react-native-shim.tsx): only an optional field is
// marked; an extra sits behind "+ Add …" until it is opened or holds a value; the Form's button is
// never held back, and pressing it with a required field empty puts the caret in the first one
// and says under each what it needs.
import { act, type ReactNode, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Button } from "../native-base/button.tsx";
import { Field, Form } from "../native-base/field.tsx";
import { focused, inputs, presses } from "./react-native-shim.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
beforeEach(() => {
  presses.length = 0;
  focused.length = 0;
  inputs.clear();
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

function draw(node: ReactNode) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root?.render(node));
}
const words = (selector: string) =>
  [...(host?.querySelectorAll(selector) ?? [])].map((e) => e.textContent);
const labels = () =>
  [...(host?.querySelectorAll("rn-input") ?? [])].map((e) => e.getAttribute("data-label"));
/** Press what reads `text`, as it is drawn now. */
function press(text: string) {
  const found = [...(host?.querySelectorAll<HTMLElement>("rn-pressable") ?? [])].find(
    (e) => e.textContent === text,
  );
  if (!found) throw new Error(`nothing to press reads ${text}`);
  act(() => found.click());
}
/** Type into the field a screen reader calls `label`. */
function type(label: string, text: string) {
  const typed = inputs.get(label);
  if (!typed) throw new Error(`no field is called ${label}: ${[...inputs.keys()].join(" | ")}`);
  act(() => typed(text));
}

function AddPerson({ onAdd, email = "" }: { onAdd: (v: unknown) => void; email?: string }) {
  const [form, setForm] = useState({ family: "", given: "", mobile: "", email });
  const set = (key: keyof typeof form) => (text: string) => setForm({ ...form, [key]: text });
  return (
    <Form onSubmit={() => onAdd(form)}>
      <Field label="Last name" need="optional" value={form.family} onChangeText={set("family")} />
      <Field
        label="First name"
        need="required"
        missing="Add a first name"
        value={form.given}
        onChangeText={set("given")}
      />
      <Field
        label="Mobile"
        need="required"
        missing="Add a mobile number"
        value={form.mobile}
        onChangeText={set("mobile")}
      />
      <Field
        label="Email"
        need="optional"
        extra="Add email"
        value={form.email}
        onChangeText={set("email")}
      />
      <Field label="Search" value="" onChangeText={() => {}} />
      <Button label="Add" submit />
    </Form>
  );
}

describe("a phone form's fields", () => {
  it("marks only an optional field, and says each field's need to a screen reader", () => {
    draw(<AddPerson onAdd={() => {}} />);
    // What is seen: no mark and no asterisk on a required field.
    expect(words("rn-view > rn-text")).toEqual([
      "Last name (optional)",
      "First name",
      "Mobile",
      "Search",
    ]);
    // What is heard: a phone has no "required" of its own, so the field's name carries it.
    expect(labels()).toEqual([
      "Last name (optional)",
      "First name, required",
      "Mobile, required",
      "Search",
    ]);
  });

  it("keeps an extra behind its link until it is opened or holds a value", () => {
    draw(<AddPerson onAdd={() => {}} />);
    expect(labels()).not.toContain("Email (optional)");
    press("+ Add email");
    expect(labels()).toContain("Email (optional)");
    expect(words("rn-pressable")).not.toContain("+ Add email");
    // Emptied again, it stays.
    type("Email (optional)", "s");
    type("Email (optional)", "");
    expect(labels()).toContain("Email (optional)");
    act(() => root?.unmount());
    draw(<AddPerson onAdd={() => {}} email="sam@example.com" />);
    expect(labels()).toContain("Email (optional)");
    expect(words("rn-pressable")).not.toContain("+ Add email");
  });

  it("goes to the first missed field and says there what it needs", () => {
    const added: unknown[] = [];
    draw(<AddPerson onAdd={(v) => added.push(v)} />);
    // The button is never held back for a missing field.
    expect(presses.find((p) => p.text === "Add")?.disabled).toBe(false);
    press("Add");
    expect(added).toEqual([]);
    // The caret goes to the first one (named here as it was when the caret moved).
    expect(focused).toEqual(["First name, required"]);
    // Each field's words are under it and in its name, so they are heard with the field.
    expect(labels()).toEqual([
      "Last name (optional)",
      "First name, required. Add a first name",
      "Mobile, required. Add a mobile number",
      "Search",
    ]);
    expect(words("rn-view > rn-text")).toEqual([
      "Last name (optional)",
      "First name",
      "Add a first name",
      "Mobile",
      "Add a mobile number",
      "Search",
    ]);
    // Its words go as it is filled; the other's stay, and the caret goes there next.
    type("First name, required. Add a first name", "Sam");
    expect(labels()).toContain("First name, required");
    press("Add");
    expect(added).toEqual([]);
    expect(focused.at(-1)).toBe("Mobile, required. Add a mobile number");
    type("Mobile, required. Add a mobile number", "   ");
    press("Add");
    expect(added).toEqual([]);
    type("Mobile, required. Add a mobile number", "0400 000 000");
    press("Add");
    expect(added).toEqual([{ family: "", given: "Sam", mobile: "0400 000 000", email: "" }]);
  });

  it("leaves a button outside a form, and a screen's own error, as they were", () => {
    const pressed: string[] = [];
    draw(
      <>
        <Field label="Code" error="That code has run out." value="X" onChangeText={() => {}} />
        <Button label="Go" onPress={() => pressed.push("go")} submit />
      </>,
    );
    expect(labels()).toEqual(["Code. That code has run out."]);
    press("Go");
    expect(pressed).toEqual(["go"]);
  });
});
