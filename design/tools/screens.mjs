// The screens the code draws, as design/mockups.json lists them, and what the harness is told to
// draw for each: for mockups.mjs, which saves them, and screens-check.mjs, which reads them.
import { readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { ROOT } from "./harness.mjs";

/** design/mockups.json: the staff shells by name, and every entry. */
export const readScreens = () =>
  JSON.parse(readFileSync(join(ROOT, "design/mockups.json"), "utf8"));

/** The entries drawn: all of them, or those whose name, folder or screen (its fixture's file) is asked for. */
export function wanted({ mockups }, filter) {
  const names = (m) => [
    m.name,
    m.folder,
    `${m.folder}/${m.name}`,
    basename(m.fixture.split("#")[0]).replace(/(\.fixture)?\.\w+$/, ""),
  ];
  return mockups.filter((m) => !filter.length || names(m).some((name) => filter.includes(name)));
}

/**
 * The staff shell an entry is drawn in: one written out (`chrome`), or one of the list's `shells`
 * by name, at the entry's size, with what is open in it (`at`: the slice, the menu row, the tabs
 * and the tab).
 */
function shellOf(m, shells) {
  if (m.chrome || !m.shell) return m.chrome;
  const shell = shells[m.shell];
  if (!shell)
    throw new Error(`design/mockups.json has no shell "${m.shell}" (${m.folder}/${m.name})`);
  const at = m.at ?? {};
  const mark = (rows, label) => rows.map((row) => ({ ...row, current: row.label === label }));
  return {
    ...shell,
    width: m.width,
    height: m.height,
    slices: mark(shell.slices, at.slice),
    sidebar: shell.sidebar && {
      ...shell.sidebar,
      menu: mark(shell.sidebar.menu, at.menu),
      across: mark(shell.sidebar.across, at.menu),
    },
    tabs: at.tabs?.map((label) => ({ label, current: label === at.tab })),
  };
}

/** What the frames page draws for an entry (apps/screens/frames/frames.tsx, FrameSpec). */
export function specOf(m, shells) {
  const chrome = shellOf(m, shells);
  // A staff screen is drawn in its shell, at the shell's size; any other at its page's.
  const size = chrome ?? m;
  return {
    view: m.view,
    fixture: m.fixture,
    width: size.width,
    height: size.height,
    page: m.page,
    chrome,
    pageMax: m.pageMax,
    native: Boolean(m.native),
    theme: m.theme ?? "light",
    brand: m.brand ?? "Composable OS",
    toast: m.toast,
  };
}
