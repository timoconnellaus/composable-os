#!/usr/bin/env node
// Fails when a product's staff area has no dark version of its main state, or a dark version has
// drifted from its light screen (design/README.md, How the design files are laid out: "Dark is a
// mode of the same components"; apps/<product>/README.md). Dark is checked on the screens a person
// works in all day, and a screen whose dark is never drawn ships unchecked.
//
// The convention, read from the files:
// - A staff screen is one drawn in the product's staff shell (a part named "… shell").
// - An area is a flow section (Tradies: a section holding "Options", "Flow" and "Dark"), or else a
//   page (Gym). Each area with staff screens has dark versions of them, named "<screen> · dark"
//   ("<screen> · phone · dark" or "<screen> · dark · phone" for the phone), set to Theme Dark.
// - Its main state is drawn dark at desktop and at phone width (apps/trade/README.md: "its main
//   state in dark, desktop and phone"). Neither README nor OPTIONS names which screen of a flow is
//   its main state (Plan the day's is its second, "Runs planned"), so the check asks for a dark
//   desktop screen, and a dark phone screen where the area draws phone screens.
// - A dark screen has its light screen beside it in the area, and a dark desktop screen has its
//   dark phone screen when the light one has a phone screen.
//
// It reads each file's document.json, so it needs no FigCraft and runs in `pnpm lint`:
// `node design/tools/dark.mjs [file ...]` (default: each product's file; the library's dark is
// its "Components · Dark" page, made by script).
import { filesFrom, load, PHONE, productOf, report } from "./doc.mjs";

const DARK = / · dark\b/i;
const PHONE_NAME = / · phone\b/;
/** "Work orders · dark · phone" and "At the door · phone · dark" are both "Work orders" and phone. */
const baseOf = (name) => name.replace(/ · (dark|phone)\b/gi, "").trim();

function themeDark(design, node) {
  // The Theme collection's dark mode, set on the frame (a library collection's id ends in its own).
  const theme = (design.doc.variables?.collections ?? []).find(
    (collection) => collection.name === "Theme",
  );
  const modes = Object.entries(node.var_modes ?? {});
  for (const [collection, mode] of modes) {
    if (!/VariableCollectionId:1$/.test(collection) && !(theme && collection.endsWith(theme.id)))
      continue;
    return /mode2$/.test(mode) ? "dark" : "light";
  }
  return null;
}

function lint(file) {
  const design = load(file);
  const problems = [];
  const isStaff = (screen) =>
    (screen.node.children ?? []).some((child) => / shell$/.test(design.partName(child) ?? ""));
  const screens = design
    .screens({ skipPages: ["Cover", "Components"] })
    .filter((screen) => screen.node.type === "frame");
  // An area: the flow section when the page sets its flows out with a Flow section, else the page.
  const flowPages = new Set(
    screens.filter((screen) => screen.sections[1] === "Flow").map((screen) => screen.page),
  );
  const areas = new Map();
  for (const screen of screens) {
    const area = flowPages.has(screen.page)
      ? `page "${screen.page}", "${screen.sections[0]}"`
      : `page "${screen.page}"`;
    areas.set(area, [...(areas.get(area) ?? []), screen]);
  }
  for (const [area, all] of areas) {
    const staff = all.filter(isStaff);
    const light = staff.filter((screen) => !DARK.test(screen.name));
    const dark = staff.filter((screen) => DARK.test(screen.name));
    if (light.filter((screen) => screen.node.width > PHONE).length === 0) continue;
    const say = (line) => problems.push(`${design.label}, ${area}: ${line}`);
    const lightNames = new Set(light.map((screen) => screen.name));
    const darkKey = (screen) =>
      `${baseOf(screen.name)}${PHONE_NAME.test(screen.name) ? " · phone" : ""}`;
    const darkKeys = new Set(dark.map(darkKey));
    const deskDark = dark.some((screen) => screen.node.width > PHONE);
    const phoneDark = dark.some((screen) => screen.node.width <= PHONE);
    if (!deskDark) say(`${light.length} staff screens and no desktop screen in dark`);
    else if (!phoneDark && light.some((screen) => screen.node.width <= PHONE))
      say("phone screens drawn and no phone screen in dark");
    for (const screen of dark) {
      const lightName = PHONE_NAME.test(screen.name)
        ? `${baseOf(screen.name)} · phone`
        : baseOf(screen.name);
      if (!lightNames.has(lightName)) say(`"${screen.name}" has no light screen "${lightName}"`);
      if (themeDark(design, screen.node) !== "dark")
        say(`"${screen.name}" is not set to Theme Dark`);
      if (
        !PHONE_NAME.test(screen.name) &&
        lightNames.has(`${lightName} · phone`) &&
        !darkKeys.has(`${lightName} · phone`)
      )
        say(`"${screen.name}" has no phone screen in dark, and "${lightName} · phone" is drawn`);
    }
  }
  return problems;
}

const files = filesFrom(process.argv.slice(2)).filter((file) => productOf(file));
report(files.flatMap(lint), {
  what: (n) => `place${n === 1 ? "" : "s"} where dark is missing or has drifted`,
  fix: 'duplicate the main state, desktop and phone, set the copies to Theme Dark and name them "… · dark" (design/README.md).',
  clean: `Every staff area has its dark screens in ${files.length} file${files.length === 1 ? "" : "s"}.`,
});
