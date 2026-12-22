// The generator's proof page (design/tools/gen/proof.mjs): `?part=<module>#<Export>` with its
// props as JSON in `props` and the design's width in `width`, drawn in #frame for a picture that
// FigCraft compares with the design (inspect.compare).
import { type ComponentType, createElement } from "react";
import { createRoot } from "react-dom/client";
import "./gen-proof.css";

const modules = import.meta.glob<Record<string, ComponentType<Record<string, unknown>>>>(
  "../gen-proof/*.tsx",
);

async function main() {
  const query = new URLSearchParams(location.search);
  const [module, name] = (query.get("part") ?? "").split("#");
  // A slot's placeholder comes as {$text, className}: drawn as a span.
  const props = JSON.parse(query.get("props") ?? "{}", (_key, value) =>
    value && typeof value === "object" && "$text" in value
      ? createElement("span", { className: value.className }, value.$text)
      : value,
  ) as Record<string, unknown>;
  const width = Number(query.get("width") ?? 320);
  const frame = document.getElementById("frame");
  const load = modules[`../gen-proof/${module}.tsx`];
  if (!frame || !load || !name) throw new Error(`no part ${module}#${name}`);
  const part = (await load())[name];
  if (!part) throw new Error(`${module} has no export ${name}`);
  frame.style.width = `${width}px`;
  frame.style.display = "flex";
  frame.style.flexDirection = "column";
  createRoot(frame).render(createElement(part, props));
  await document.fonts.ready;
  requestAnimationFrame(() => {
    document.body.dataset.ready = "1";
  });
}

main().catch((error: unknown) => {
  document.body.dataset.error = String(error);
});
