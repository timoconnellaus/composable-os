/** The panel beside the figure: body, part, sliders and poses. Knows nothing of joints or limits. */

import { parts } from "./controls.js";
import { POSES } from "./poses.js";

const $ = (id) => document.getElementById(id);

const make = (tag, props = {}, ...children) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
};

const show = (value, unit) => `${Math.round(value) || 0}${unit ?? "°"}`;

/** @param {Record<string, Function>} act what each control does */
export function controlPanel(act) {
  const groups = [...new Set(parts.map((p) => p.group))];
  $("part").append(
    ...groups.map((label) =>
      make(
        "optgroup",
        { label },
        ...parts
          .filter((p) => p.group === label)
          .map((p) => make("option", { value: p.id, textContent: p.name })),
      ),
    ),
  );
  $("part").addEventListener("change", (e) => act.choose(e.target.value));
  $("bodies").addEventListener("change", (e) => act.body(e.target.value));
  $("undo").addEventListener("click", () => act.undo());
  $("reset").addEventListener("click", () => act.reset());
  $("both").addEventListener("change", (e) => act.both(e.target.checked));
  $("bones").addEventListener("change", (e) => act.bones(e.target.checked));
  $("poses").append(
    ...POSES.map((p) =>
      make("button", { type: "button", textContent: p.name, onclick: () => act.pose(p.id) }),
    ),
  );

  let sliders = [];
  let shown = "";

  function build(part) {
    shown = part;
    const { name, moves } = parts.find((p) => p.id === part);
    sliders = moves.map((move) => {
      const id = `move-${move.axis}`;
      const input = make("input", { type: "range", id, step: 1 });
      const output = make("output", { htmlFor: id });
      const ends = make("div", { className: "ends" });
      const room = make("span", { className: "unseen", id: `${id}-room` });
      input.setAttribute("aria-describedby", `${id}-room`);
      input.addEventListener("pointerdown", () => act.hold());
      input.addEventListener("keydown", (e) => {
        if (!e.repeat && /^(Arrow|Page|Home|End)/.test(e.key)) act.hold();
      });
      input.addEventListener("input", () => act.slide(move.axis, Number(input.value)));
      const node = make(
        "div",
        { className: "move" },
        make(
          "div",
          { className: "top" },
          make("label", { htmlFor: id, textContent: move.name }),
          output,
        ),
        input,
        ends,
        room,
      );
      return { ...move, input, output, ends, room, node };
    });
    const box = $("moves");
    box.replaceChildren(...sliders.map((s) => s.node));
    box.setAttribute("role", "group");
    box.setAttribute("aria-label", name);
  }

  return {
    update({ part, body, past, why, whyAxis, readings }) {
      if (part !== shown) build(part);
      $("part").value = part;
      $("both").disabled = !part.includes(".");
      $("undo").disabled = !past.length;
      $("why").textContent = why;
      $("why").classList.toggle("unseen", Boolean(whyAxis));
      for (const radio of $("bodies").querySelectorAll("input")) {
        radio.checked = radio.value === body;
      }
      sliders.forEach((s, i) => {
        const { value, ends, room } = readings[i];
        const [min, max] = ends;
        Object.assign(s.input, { min, max, value });
        s.output.textContent = show(value, s.unit);
        s.input.setAttribute("aria-valuetext", show(value, s.unit));
        const stopped = whyAxis === s.axis;
        s.ends.classList.toggle("stopped", stopped);
        s.ends.replaceChildren(
          ...(stopped ? [why] : [s.low, s.high]).map((textContent) =>
            make("span", { textContent }),
          ),
        );
        if (!room) return;
        const [low, high] = room;
        s.room.textContent = `Can go from ${show(low, s.unit)} to ${show(high, s.unit)} now`;
        /* the thumb's middle runs from 12px to 12px short of the end */
        const at = (v) => `calc(12px + (100% - 24px) * ${(v - min) / (max - min)})`;
        const [a, b] = [at(low), at(high)];
        s.input.style.setProperty(
          "--fill",
          `linear-gradient(90deg, var(--track) ${a}, var(--room) ${a}, var(--room) ${b}, var(--track) ${b})`,
        );
      });
    },
  };
}
