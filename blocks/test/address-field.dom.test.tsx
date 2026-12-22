// @vitest-environment happy-dom
// The one address field (ADR 1690), drawn and used as a person does (happy-dom under Node), from
// the base layer a client app copies (blocks/ui-address-field):
//   1. typing the first line asks the host's lookup, once typing rests, and shows what it found
//      with the provider's name;
//   2. the keyboard chooses one, the parts are filled, and the session ends with the pick;
//   3. every part is typed by hand with no lookup, and when the lookup is off, down or limited
//      nothing is shown and nothing is refused;
//   4. a required address asks for a first line and a country, in the form's own way.
import { act, type ReactNode, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AddressField,
  type AddressLookup,
  type AddressValue,
  EMPTY_ADDRESS,
  openAddressRules,
} from "../ui-address-field/address-field.tsx";
import { Button } from "../ui-button/button.tsx";
import { Form } from "../ui-field/field.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  vi.useRealTimers();
});

function draw(node: ReactNode): HTMLElement {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root?.render(node));
  return host;
}
const all = (selector: string) => [...(host?.querySelectorAll<HTMLElement>(selector) ?? [])];
const one = <T extends Element = HTMLElement>(selector: string): T => {
  const found = host?.querySelector<T>(selector);
  if (!found) throw new Error(`nothing matches ${selector}`);
  return found;
};
const byLabel = (words: string) => {
  const label = all("label").find((l) => l.textContent?.replace(/\s+/g, " ").trim() === words);
  if (!label) throw new Error(`no field labelled ${words}`);
  return one<HTMLInputElement>(`#${CSS.escape(label.getAttribute("for") ?? "")}`);
};
function type(input: HTMLInputElement, value: string) {
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const key = (input: HTMLElement, name: string) =>
  act(() => {
    input.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true }));
  });
/** Lets typing rest, and the lookup answer. */
const rest = async () => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(400);
  });
};

const rules = {
  ...openAddressRules(["AU", "NZ"]),
  regionNamesOf: (country: string | null | undefined) =>
    country === "AU" ? { NSW: "New South Wales", VIC: "Victoria" } : null,
};

interface Calls {
  suggest: Parameters<AddressLookup["suggest"]>[0][];
  pick: Parameters<AddressLookup["pick"]>[0][];
}
function lookupThat(
  status = "ok",
  country = "AU",
): { lookup: AddressLookup; calls: Calls } {
  const calls: Calls = { suggest: [], pick: [] };
  return {
    calls,
    lookup: {
      async suggest(query) {
        calls.suggest.push(query);
        return status === "ok"
          ? {
              status,
              attribution: "Google Maps",
              suggestions: [
                { id: "one", main: "12 Smith Street", detail: "Richmond VIC, Australia" },
                { id: "two", main: "12 Smith Road", detail: "Parramatta NSW, Australia" },
              ],
            }
          : { status, attribution: null, suggestions: [] };
      },
      async pick(query) {
        calls.pick.push(query);
        return {
          status: "ok",
          address: {
            line1: "12 Smith Road",
            line2: "Unit 5",
            city: "Parramatta",
            region: "NSW",
            postalCode: "2150",
            country,
          },
        };
      },
    },
  };
}

let latest: AddressValue = EMPTY_ADDRESS;
function Screen({
  lookup,
  need,
  onSent,
}: {
  lookup?: AddressLookup;
  need?: "required" | "optional";
  onSent?: () => void;
}) {
  const [value, setValue] = useState<AddressValue>(EMPTY_ADDRESS);
  latest = value;
  return (
    <Form
      onSubmit={(event) => {
        event.preventDefault();
        onSent?.();
      }}
    >
      <AddressField
        legend="Where is the job?"
        need={need}
        value={value}
        onValueChange={setValue}
        rules={rules}
        lookup={lookup}
        businessCountry="AU"
      />
      <Button type="submit">Save</Button>
    </Form>
  );
}

describe("the address field", () => {
  it("asks the lookup once typing rests and shows what it found, with the provider's name", async () => {
    vi.useFakeTimers();
    const { lookup, calls } = lookupThat();
    draw(<Screen lookup={lookup} />);
    const line = byLabel("Address");
    expect(line.getAttribute("role")).toBe("combobox");
    type(line, "12");
    await rest();
    expect(calls.suggest).toHaveLength(0);
    type(line, "12 s");
    type(line, "12 sm");
    type(line, "12 smi");
    await rest();
    // Three keys, one call: for the business's country, under one session.
    expect(calls.suggest).toHaveLength(1);
    expect(calls.suggest[0]).toMatchObject({ input: "12 smi", countries: ["AU"] });
    expect(all("[role=option]").map((o) => o.textContent)).toEqual([
      "12 Smith StreetRichmond VIC, Australia",
      "12 Smith RoadParramatta NSW, Australia",
    ]);
    expect(line.getAttribute("aria-expanded")).toBe("true");
    const credit = one("[translate=no]");
    expect(credit.textContent).toBe("Google Maps");
    expect(one("[aria-live=polite]").textContent).toContain("2 addresses found");
  });

  it("chooses with the keyboard, fills every part and ends the session with the pick", async () => {
    vi.useFakeTimers();
    const { lookup, calls } = lookupThat();
    let sent = 0;
    draw(<Screen lookup={lookup} onSent={() => sent++} />);
    const line = byLabel("Address");
    type(line, "12 smith");
    await rest();
    key(line, "ArrowDown");
    key(line, "ArrowDown");
    expect(line.getAttribute("aria-activedescendant")).toBe(all("[role=option]")[1]?.id);
    await act(async () => {
      line.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
      );
      await vi.advanceTimersByTimeAsync(10);
    });
    // Enter chose the address; it did not send the form.
    expect(sent).toBe(0);
    expect(calls.pick).toEqual([{ id: "two", session: calls.suggest[0]?.session }]);
    expect(latest).toEqual({
      line1: "12 Smith Road",
      line2: "Unit 5",
      city: "Parramatta",
      region: "NSW",
      postalCode: "2150",
      country: "AU",
    });
    expect(all("[role=option]")).toHaveLength(0);
    // The line a pick wrote is not looked up again; the next address is a new session.
    await rest();
    expect(calls.suggest).toHaveLength(1);
    type(line, "40 harbour view");
    await rest();
    expect(calls.suggest).toHaveLength(2);
    expect(calls.suggest[1]?.session).not.toBe(calls.suggest[0]?.session);
    key(line, "Escape");
    expect(all("[role=option]")).toHaveLength(0);
  });

  it("fills only the first line of an address in a country the form does not take", async () => {
    vi.useFakeTimers();
    const { lookup } = lookupThat("ok", "FR");
    draw(<Screen lookup={lookup} />);
    const line = byLabel("Address");
    type(line, "12 smith");
    await rest();
    key(line, "ArrowDown");
    await act(async () => {
      line.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true }),
      );
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(latest).toEqual({ ...EMPTY_ADDRESS, line1: "12 Smith Road" });
    expect(one("[aria-live=polite]").textContent).toContain("Type the rest");
  });

  it("is typed by hand with no lookup, and when the lookup is off, limited or down", async () => {
    vi.useFakeTimers();
    draw(<Screen />);
    const plain = byLabel("Address");
    expect(plain.getAttribute("role")).toBeNull();
    expect(plain.getAttribute("autocomplete")).toBe("address-line1");
    type(plain, "Lot 4 Back Creek Road");
    type(byLabel("Suburb"), "Nowhere Creek");
    type(byLabel("Postcode"), "3999");
    expect(latest).toMatchObject({
      line1: "Lot 4 Back Creek Road",
      city: "Nowhere Creek",
      postalCode: "3999",
    });
    act(() => root?.unmount());
    host?.remove();

    for (const status of ["off", "limited", "unavailable"]) {
      const { lookup, calls } = lookupThat(status);
      draw(<Screen lookup={lookup} />);
      const line = byLabel("Address");
      type(line, "12 smith street");
      await rest();
      expect(calls.suggest).toHaveLength(1);
      expect(all("[role=option]")).toHaveLength(0);
      expect(all("[role=alert]")).toHaveLength(0);
      expect(latest.line1).toBe("12 smith street");
      // Off is not asked again, and a limit is left alone for a while.
      type(line, "12 smith street rich");
      await rest();
      expect(calls.suggest).toHaveLength(status === "unavailable" ? 2 : 1);
      act(() => root?.unmount());
      host?.remove();
    }
    const failing: AddressLookup = {
      suggest: async () => {
        throw new Error("network");
      },
      pick: async () => {
        throw new Error("network");
      },
    };
    draw(<Screen lookup={failing} />);
    type(byLabel("Address"), "12 smith street");
    await rest();
    expect(latest.line1).toBe("12 smith street");
    expect(all("[role=alert]")).toHaveLength(0);
  });

  it("asks for a first line and a country when required, and marks the rest optional", () => {
    let sent = 0;
    draw(<Screen need="required" onSent={() => sent++} />);
    expect(all("label").map((l) => l.textContent?.replace(/\s+/g, " ").trim())).toEqual([
      "Address",
      "Address line 2 (optional)",
      "Suburb (optional)",
      "State (optional)",
      "Postcode (optional)",
      "Country",
    ]);
    act(() => one("button[type=submit]").click());
    expect(sent).toBe(0);
    expect(host?.textContent).toContain("Add an address");
    expect(host?.textContent).toContain("Choose a country");
  });
});
