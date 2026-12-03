// The native brand, light or dark as the frame's URL asks (`?look=dark`): the workbench draws every
// native part on both, in place of blocks/brand.ts (vite.config.ts swaps it).
const dark =
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("look") === "dark";

export const brand = dark
  ? { primary: "#fafafa", onPrimary: "#18181b", background: "#09090b", text: "#fafafa" }
  : { primary: "#18181b", onPrimary: "#fafafa", background: "#ffffff", text: "#18181b" };
