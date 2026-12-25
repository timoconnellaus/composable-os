// @vitest-environment happy-dom
// "Different at a location" (stage 168, ADR 2280), pressed as a person presses it: nothing at all
// with one location, "Same at every location" until something differs, one control for each
// location that does, and putting it back to the usual value.
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DifferentAt } from "../ui-different-at/different-at.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const KESTREL = { id: "loc_main", name: "Kestrel Lane" };
const HARBOUR = { id: "loc_harbour", name: "Harbour Road" };

let host: HTMLDivElement;
let root: Root;
let kept: Record<string, number>;

beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function Setting({
  locations,
  start,
}: {
  locations: { id: string; name: string }[];
  start: Record<string, number>;
}) {
  const [value, setValue] = useState(start);
  kept = value;
  return (
    <DifferentAt
      locations={locations}
      value={value}
      onChange={setValue}
      start={2}
      label="Late cancel"
    >
      {(at) => (
        <button type="button" aria-label={at.label} onClick={() => at.set(at.value + 10)}>
          {`${at.value} hours`}
        </button>
      )}
    </DifferentAt>
  );
}

const draw = (locations: { id: string; name: string }[], start: Record<string, number> = {}) =>
  act(() => root.render(<Setting locations={locations} start={start} />));
const named = (label: string) =>
  document.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
const press = (el: Element | null | undefined) => {
  if (!el) throw new Error("nothing to press");
  act(() => (el as HTMLElement).click());
};

describe("different at a location", () => {
  it("draws nothing while there is one location", () => {
    draw([KESTREL]);
    expect(host.textContent).toBe("");
  });

  it("reads the same everywhere until a location has its own", () => {
    draw([KESTREL, HARBOUR]);
    expect(host.textContent).toContain("Same at every location");
    expect(host.textContent).toContain("Different at a location");
  });

  it("changes one location only, and puts it back", () => {
    draw([KESTREL, HARBOUR], { [HARBOUR.id]: 2 });
    expect(host.textContent).toContain("At Harbour Road");
    expect(host.textContent).not.toContain("At Kestrel Lane");
    press(named("Late cancel at Harbour Road"));
    expect(kept).toEqual({ [HARBOUR.id]: 12 });
    press(named("Late cancel: the same at Harbour Road as everywhere"));
    expect(kept).toEqual({});
    expect(host.textContent).toContain("Same at every location");
  });

  it("offers no more once every location has its own", () => {
    draw([KESTREL, HARBOUR], { [HARBOUR.id]: 2, [KESTREL.id]: 4 });
    expect(host.textContent).not.toContain("Different at a location");
  });
});
