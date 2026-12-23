// How an object's record page is laid out (`recordPage`, ADR 1880), checked: its tabs, where the
// host's own sections go, the field beside its name and the screen its list link opens.
import { type ExtensionManifest, type ObjectManifest, tabLabel } from "./manifest.ts";

/** Reports problems with `objects.<name>.recordPage` through `contract`. */
export function checkRecordPage(
  m: ExtensionManifest,
  name: string,
  object: ObjectManifest,
  contract: (path: string, message: string) => void,
): void {
  const page = object.recordPage;
  if (!page) return;
  const at = `objects.${name}.recordPage`;
  const keys = new Set<string>();
  const labels = new Set<string>();
  const held = new Set<string>();
  for (const [i, tab] of page.tabs.entries()) {
    if (keys.has(tab.key)) contract(`${at}.tabs.${i}.key`, `Tab "${tab.key}" is listed twice`);
    keys.add(tab.key);
    const label = tab.label ?? tabLabel(tab.key);
    if (labels.has(label)) contract(`${at}.tabs.${i}.label`, `Two tabs are "${label}" (U26)`);
    labels.add(label);
    for (const section of Object.keys(tab.holds ?? {})) {
      if (held.has(section)) {
        contract(`${at}.tabs.${i}.holds.${section}`, `"${section}" is already in another tab`);
      }
      held.add(section);
    }
  }
  if (page.badge && !Object.hasOwn(object.fields, page.badge)) {
    contract(`${at}.badge`, `"${page.badge}" is not a field of ${name}`);
  }
  if (page.list && !m.screens?.[page.list]?.place) {
    contract(`${at}.list`, `"${page.list}" is not a screen of this extension with its own place`);
  }
}
