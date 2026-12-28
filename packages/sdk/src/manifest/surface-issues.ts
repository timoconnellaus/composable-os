// Checks of a manifest's screens, device roles, screen views, Today items and portal sections. Part of the extension manifest (`../manifest.ts`).
import { PAGE_WIDTHS, SKELETON_SHAPES, TODAY_ITEM_FORMATS } from "../contract.ts";
import { EXTENSION_ID_RE, FIELD_NAME_RE } from "./names.ts";
import { missingTabMessage } from "./objects.ts";
import type { ExtensionManifest } from "./schema.ts";
import {
  BLOCK_NAME_RE,
  COLUMN_NAME_RE,
  COMPONENT_NAME_RE,
  EXTENSION_PERMISSION_RE,
  MAX_TODAY_ITEMS,
  PORTAL_ORDER,
  SCREEN_NAME_RE,
  toolPermissions,
} from "./surfaces.ts";

/**
 * A shipped pack's screens (stage 47, ADR 0660), against its own manifest: each names a web block
 * of this pack and a component it exports (that both exist is the admin's build's check, which
 * fails on a missing one), and is gated by this pack's own tools, at least one of them for staff
 * only. A record screen is on one of this pack's objects, one of a pack it
 * `uses` (ADR 2071) or a base one. That only a shipped pack
 * declares screens is the host's check (`cos ext check` and install refuse a runtime one).
 */
export function screenIssues(m: ExtensionManifest): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });
  // The screen that is the pack's settings page (ADR 2132): a pack has one at most.
  let settingsPage: string | null = null;
  // The screen that is each object's page: an object has one.
  const pages = new Map<string, string>();
  for (const [name, screen] of Object.entries(m.screens ?? {})) {
    const path = `screens.${name}`;
    if (!SCREEN_NAME_RE.test(name)) add(path, `Screen name "${name}" must be camelCase`);
    if (
      !BLOCK_NAME_RE.test(screen.block) ||
      !screen.block.startsWith(`${m.id}-`) ||
      screen.block.includes("-native-")
    ) {
      add(
        `${path}.block`,
        `"${screen.block}" must be a web block of this pack (${m.id}-<name>, never a native one or another pack's)`,
      );
    }
    if (!COMPONENT_NAME_RE.test(screen.export)) {
      add(`${path}.export`, `"${screen.export}" must be the name of a component (PascalCase)`);
    }
    const seen = new Set<string>();
    let staffOnly = false;
    screen.opens.forEach((tool, i) => {
      const at = `${path}.opens.${i}`;
      if (seen.has(tool)) add(at, `"${tool}" is named twice`);
      seen.add(tool);
      const spec = Object.hasOwn(m.tools, tool) ? m.tools[tool] : undefined;
      if (!spec) {
        add(at, `"${tool}" is not a tool of this pack: a screen is gated by its own pack's tools`);
        return;
      }
      const audiences = spec.audiences ?? ["staff"];
      if (!audiences.includes("staff")) {
        add(at, `"${tool}" is not for staff, so no member of staff could open this screen`);
      }
      if (audiences.every((a) => a === "staff")) staffOnly = true;
    });
    const writes = screen.writes ?? [];
    writes.forEach((object, i) => {
      const local = object.startsWith(`${m.id}.`) ? object.slice(m.id.length + 1) : null;
      if (local === null || !Object.hasOwn(m.objects, local)) {
        add(`${path}.writes.${i}`, `"${object}" must be an object of this pack (${m.id}.<object>)`);
      }
    });
    const used = new Set<string>();
    for (const key of ["uses", "usesIfInstalled"] as const) {
      (screen[key] ?? []).forEach((pack, i) => {
        const at = `${path}.${key}.${i}`;
        if (!EXTENSION_ID_RE.test(pack)) add(at, `"${pack}" is not a pack's id`);
        else if (pack === m.id) add(at, "A screen is always given its own pack's hooks");
        else if (used.has(pack)) add(at, `"${pack}" is named twice`);
        used.add(pack);
      });
    }
    if (screen.width === undefined) {
      add(
        `${path}.width`,
        `A screen names its page width: ${PAGE_WIDTHS.map((w) => `"${w}"`).join(", ")} (wide for a table, a list, a board, a timetable, a roster or a builder; standard for a record's or a detail page and a dashboard; narrow for settings, a form or a feed)`,
      );
    }
    if (screen.skeleton === undefined) {
      add(
        `${path}.skeleton`,
        `A screen names the shape it loads as: ${SKELETON_SHAPES.map((s) => `"${s}"`).join(", ")} (the nearest to what it draws: board for columns of cards, table for rows under a head, calendar for a timetable or a roster, form for fields or settings, record for one record's summary and sections, cards for a dashboard, list for lines or a feed)`,
      );
    }
    if (!screen.opens.length && !writes.length) {
      add(
        `${path}.opens`,
        "A screen names at least one tool (opens) or object (writes) that gates it",
      );
    }
    // A record screen is a tab on a staff record page, about that one record: a gate of tools staff
    // share with customers (a coach logging a client's sets) is staff's there. Any other screen
    // names a tool for staff only, or writes an object, so no customer's screen becomes a staff one.
    if (screen.opens.length && !staffOnly && !writes.length && !screen.record) {
      add(
        `${path}.opens`,
        "A screen's gate names at least one tool for staff only: a tool open to customers or the public is never the only gate",
      );
    }
    if (screen.record) {
      const { object, as } = screen.record;
      const local = object.startsWith(`${m.id}.`) ? object.slice(m.id.length + 1) : null;
      const own = local !== null && Object.hasOwn(m.objects, local);
      // Or of a pack it reads (`uses`): it is listed only where that one is installed (ADR 2071).
      const used = screen.uses?.includes(object.slice(0, object.indexOf(".")));
      if (!own && !used && object !== "person" && object !== "organisation") {
        add(
          `${path}.record.object`,
          `"${object}" must be an object of this pack (${m.id}.<object>) or of one it names in uses, person or organisation`,
        );
      }
      (screen.record.covers ?? []).forEach((field, i) => {
        const fields = own ? m.objects[local as string]?.fields : undefined;
        if (!fields || !Object.hasOwn(fields, field)) {
          add(`${path}.record.covers.${i}`, `"${field}" must be a field of an object of this pack`);
        }
      });
      if (!FIELD_NAME_RE.test(as)) add(`${path}.record.as`, `"${as}" must be a camelCase prop`);
      if (screen.record.at === "header") {
        if (screen.record.tab !== undefined) {
          add(
            `${path}.record.tab`,
            "A screen in the page's header is in no tab: name one or the other",
          );
        }
        if (!object.includes(".")) {
          add(
            `${path}.record.at`,
            "Only the page of an object of this pack takes a screen in its header",
          );
        }
      } else if (screen.record.tab === undefined) {
        add(`${path}.record.tab`, missingTabMessage(object));
      }
    }
    // A part of Today is about the day, never one record: it is given no record to show.
    if (screen.onToday && (screen.record || screen.page)) {
      add(
        `${path}.onToday`,
        "A screen on Today is about the day: a record screen or a record's page is never a part of it",
      );
    }
    if (screen.onSettings) {
      if (screen.record || screen.page || screen.onToday || screen.place) {
        add(
          `${path}.onSettings`,
          "The pack's settings page is in Settings: it is no place in the menu, no part of Today and no record's page",
        );
      }
      if (!Object.keys(m.settings ?? {}).length) {
        add(`${path}.onSettings`, "The pack has no settings for this page to change");
      }
      if (settingsPage) {
        add(
          `${path}.onSettings`,
          `The pack already has its settings page: screens.${settingsPage}`,
        );
      }
      settingsPage = name;
    }
    if (screen.page) {
      const { object } = screen.page;
      if (!writes.includes(object)) {
        add(
          `${path}.page.object`,
          `"${object}" must be one of the objects this screen writes: a record's page is where it is changed`,
        );
      }
      if (screen.record) {
        add(`${path}.page`, "A record screen is a tab on a record's page, never the page itself");
      }
      const other = pages.get(object);
      if (other) add(`${path}.page.object`, `"${object}" already has its page: screens.${other}`);
      pages.set(object, name);
    }
  }
  return issues;
}

/**
 * Device roles and the tools open to a device (ADR 0781), against the manifest itself:
 *   - a tool open to `device` is open to nobody else, is a read or a write, and names a
 *     permission of this pack that a device role holds; it is no record action, waits for no
 *     person and is no staff tool's;
 *   - a device role holds at least one permission, each a permission of this pack's device tools
 *     only (never a staff tool's, a staff role's, a grantable or a restricted one), and names its
 *     screen: a web block of this pack and the component it exports.
 * That only a shipped pack declares device roles is the host's check (`cos ext check` and
 * install refuse a runtime one).
 */
export function deviceRoleIssues(m: ExtensionManifest): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });
  const roles = m.deviceRoles ?? {};
  // A screen view's read (ADR 1032) is a device tool too: its permission is held by the screens
  // showing it, as a device role's is by the devices holding the role.
  const viewReads = new Set(Object.values(m.screenViews ?? {}).map((view) => view.read));
  const held = new Set([
    ...Object.values(roles).flatMap((role) => role.permissions),
    ...Object.entries(m.tools)
      .filter(([name]) => viewReads.has(name))
      .flatMap(([, tool]) => toolPermissions(tool)),
  ]);
  const staffHeld = new Set([
    ...Object.values(m.roles).flatMap((role) => role.permissions),
    ...(m.grantable ?? []),
    ...(m.restricted ?? []),
  ]);
  for (const [name, tool] of Object.entries(m.tools)) {
    const audiences = tool.audiences ?? [];
    if (!audiences.includes("device")) continue;
    const path = `tools.${name}`;
    if (audiences.length !== 1) {
      add(
        `${path}.audiences`,
        'A tool open to device is open to nobody else: audiences ["device"]',
      );
    }
    const permissions = toolPermissions(tool);
    if (!permissions.length) {
      add(`${path}.permission`, "A tool open to device names the permission a device role holds");
    }
    for (const permission of permissions) {
      if (!held.has(permission)) {
        add(`${path}.permission`, `No device role of this pack holds "${permission}"`);
      }
    }
    if (tool.recordAction || tool.grantLiftsRoleLimits) {
      add(path, "A tool open to device is no record action and lifts no staff role's limits");
    }
  }
  for (const [name, role] of Object.entries(roles)) {
    const path = `deviceRoles.${name}`;
    if (!FIELD_NAME_RE.test(name)) add(path, `Device role name "${name}" must be camelCase`);
    if (!role.permissions.length)
      add(`${path}.permissions`, "A device role holds at least one permission");
    for (const permission of role.permissions) {
      const tools = Object.values(m.tools).filter((t) => toolPermissions(t).includes(permission));
      const ok =
        EXTENSION_PERMISSION_RE.exec(permission)?.[1] === m.id &&
        tools.length > 0 &&
        tools.every((t) => t.audiences?.length === 1 && t.audiences[0] === "device");
      if (!ok) {
        add(
          `${path}.permissions`,
          `"${permission}" must be the permission of this pack's tools open to device only (audiences ["device"])`,
        );
      }
      if (staffHeld.has(permission)) {
        add(
          `${path}.permissions`,
          `"${permission}" is a staff role's, grantable or restricted: a device role's permission is held by devices only`,
        );
      }
    }
    if (
      !BLOCK_NAME_RE.test(role.screen.block) ||
      !role.screen.block.startsWith(`${m.id}-`) ||
      role.screen.block.includes("-native-")
    ) {
      add(
        `${path}.screen.block`,
        `"${role.screen.block}" must be a web block of this pack (${m.id}-<name>, never a native one or another pack's)`,
      );
    }
    if (!COMPONENT_NAME_RE.test(role.screen.export)) {
      add(
        `${path}.screen.export`,
        `"${role.screen.export}" must be the name of a component (PascalCase)`,
      );
    }
  }
  return issues;
}

/** At most this many views a pack declares for screens. */
export const MAX_SCREEN_VIEWS = 30;

/**
 * Keys that name a person in a view's read (its input or output): a view about one person is
 * never one a screen may choose for itself (ADR 0781's note of 2026-12-09, ADR 1032).
 */
export const PERSON_KEY_RE = /person|people|client|member|customer|contact|patient|user/i;

/** The property names of a JSON Schema, at any depth, that name a person (`PERSON_KEY_RE`). */
export function personKeysOf(schema: unknown, at = ""): string[] {
  if (!schema || typeof schema !== "object") return [];
  const out: string[] = [];
  const node = schema as Record<string, unknown>;
  const properties = node.properties;
  if (properties && typeof properties === "object") {
    for (const [key, value] of Object.entries(properties as Record<string, unknown>)) {
      const path = at ? `${at}.${key}` : key;
      if (PERSON_KEY_RE.test(key)) out.push(path);
      out.push(...personKeysOf(value, path));
    }
  }
  for (const key of ["items", "additionalProperties", "anyOf", "oneOf", "allOf"]) {
    const child = node[key];
    if (Array.isArray(child)) for (const c of child) out.push(...personKeysOf(c, at));
    else out.push(...personKeysOf(child, at));
  }
  return [...new Set(out)];
}

/**
 * A shipped pack's screen views (stage 83 step 4, ADRs 1030 and 1032), against its own manifest:
 *   - a view's block is a web block of this pack, and its read a tool of this pack open to
 *     `device` only, a read, naming a permission of this pack no staff role, grant or restriction
 *     holds, waiting for no person, no record action, lifting no role's limits;
 *   - `selfSelect` only on a view about no one person: its read's input and output name no
 *     person (`PERSON_KEY_RE`).
 * That only a shipped pack declares views is the host's check (`cos ext check` and install refuse
 * a runtime one).
 */
export function screenViewIssues(m: ExtensionManifest): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });
  const views = Object.entries(m.screenViews ?? {});
  if (m.screenPage) {
    const { block, export: name } = m.screenPage;
    if (!BLOCK_NAME_RE.test(block) || !block.startsWith(`${m.id}-`) || block.includes("-native-")) {
      add(
        "screenPage.block",
        `"${block}" must be a web block of this pack (${m.id}-<name>, never a native one or another pack's)`,
      );
    }
    if (!COMPONENT_NAME_RE.test(name)) {
      add("screenPage.export", `"${name}" must be the name of a component (PascalCase)`);
    }
  }
  if (views.length > MAX_SCREEN_VIEWS) {
    add("screenViews", `A pack declares at most ${MAX_SCREEN_VIEWS} screen views`);
  }
  const staffHeld = new Set([
    ...Object.values(m.roles).flatMap((role) => role.permissions),
    ...(m.grantable ?? []),
    ...(m.restricted ?? []),
  ]);
  for (const [name, view] of views) {
    const path = `screenViews.${name}`;
    if (!FIELD_NAME_RE.test(name)) add(path, `Screen view name "${name}" must be camelCase`);
    if (
      !BLOCK_NAME_RE.test(view.block) ||
      !view.block.startsWith(`${m.id}-`) ||
      view.block.includes("-native-")
    ) {
      add(
        `${path}.block`,
        `"${view.block}" must be a web block of this pack (${m.id}-<name>, never a native one or another pack's)`,
      );
    }
    if (!COMPONENT_NAME_RE.test(view.export)) {
      add(`${path}.export`, `"${view.export}" must be the name of a component (PascalCase)`);
    }
    const tool = Object.hasOwn(m.tools, view.read) ? m.tools[view.read] : undefined;
    if (!tool) {
      add(`${path}.read`, `"${view.read}" must be a tool of this pack`);
      continue;
    }
    const audiences = tool.audiences ?? [];
    if (audiences.length !== 1 || audiences[0] !== "device") {
      add(`${path}.read`, `A screen view's read is open to device only: tools.${view.read}`);
    }
    if (tool.risk !== "read") add(`${path}.read`, "A screen view's read is a read (risk read)");
    if (
      tool.personApproves ||
      tool.humanOnly ||
      tool.recordAction ||
      tool.grantLiftsRoleLimits ||
      tool.anyStaff ||
      tool.corePermission !== undefined
    ) {
      add(
        `${path}.read`,
        "A screen view's read waits for no person, is no record action, names no core permission and lifts no role's limits",
      );
    }
    const permissions = toolPermissions(tool);
    if (!permissions.length) {
      add(`${path}.read`, "A screen view's read names a permission of this pack");
    }
    for (const permission of permissions) {
      if (EXTENSION_PERMISSION_RE.exec(permission)?.[1] !== m.id) {
        add(`${path}.read`, `"${permission}" must be a permission of this pack`);
      }
      if (staffHeld.has(permission)) {
        add(
          `${path}.read`,
          `"${permission}" is a staff role's, grantable or restricted: a screen view's read is held by screens only`,
        );
      }
    }
    if (view.over && !view.selfSelect) {
      add(
        `${path}.over`,
        "A view runs over another only when the screen may choose it itself: add selfSelect",
      );
    }
    if (view.selfSelect) {
      const named = [
        ...personKeysOf(tool.inputSchema).map((k) => `input ${k}`),
        ...personKeysOf(tool.outputSchema).map((k) => `output ${k}`),
      ];
      if (named.length) {
        add(
          `${path}.selfSelect`,
          `A screen chooses for itself only a view about no one person; tools.${view.read} names a person (${named.join(", ")}): leave selfSelect out, so staff put it on a screen`,
        );
      }
    }
  }
  return issues;
}

/**
 * A shipped pack's Today items (stage 60, ADR 0870), against its own manifest: at most 8, keys
 * camelCase, a count or a percent (never money: that is the host's, through Finance reports), gated
 * by this pack's own tools as a screen is (at least one for staff only), rows that open one of
 * this pack's objects or a base one, and a web screen this pack declares. What the SQL reads,
 * that it writes nothing and that it returns `value` is the host's check (it has the SQL guards);
 * so is that only a shipped pack declares items (`cos ext check` and install refuse a runtime one).
 */
export function todayItemIssues(m: ExtensionManifest): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });
  const items = Object.entries(m.todayItems ?? {});
  if (items.length > MAX_TODAY_ITEMS) {
    add("todayItems", `A pack declares at most ${MAX_TODAY_ITEMS} Today items`);
  }
  for (const [name, item] of items) {
    const path = `todayItems.${name}`;
    if (!SCREEN_NAME_RE.test(name)) add(path, `Today item name "${name}" must be camelCase`);
    if (!(TODAY_ITEM_FORMATS as readonly string[]).includes(item.format)) {
      add(
        `${path}.format`,
        /money|currency|amount/i.test(item.format)
          ? "A pack declares no money item: money on Today is the host's, from Finance reports (stage 52)"
          : `"${item.format}" must be one of ${TODAY_ITEM_FORMATS.join(", ")}`,
      );
    }
    const seen = new Set<string>();
    let staffOnly = false;
    item.opens.forEach((tool, i) => {
      const at = `${path}.opens.${i}`;
      if (seen.has(tool)) add(at, `"${tool}" is named twice`);
      seen.add(tool);
      const spec = Object.hasOwn(m.tools, tool) ? m.tools[tool] : undefined;
      if (!spec) {
        add(
          at,
          `"${tool}" is not a tool of this pack: a Today item is gated by its own pack's tools`,
        );
        return;
      }
      const audiences = spec.audiences ?? ["staff"];
      if (!audiences.includes("staff")) {
        add(at, `"${tool}" is not for staff, so no member of staff could see this item`);
      }
      if (audiences.every((a) => a === "staff")) staffOnly = true;
    });
    if (!item.opens.length) {
      add(`${path}.opens`, "A Today item names at least one of this pack's tools that gates it");
    } else if (!staffOnly) {
      add(
        `${path}.opens`,
        "A Today item's gate names at least one tool for staff only: a tool open to customers or the public is never the only gate",
      );
    }
    if (item.rows) {
      const { label, detail, record } = item.rows;
      for (const [key, column] of [
        ["label", label],
        ["detail", detail],
        ["record.id", record.id],
      ] as const) {
        if (column !== undefined && !COLUMN_NAME_RE.test(column)) {
          add(`${path}.rows.${key}`, `"${column}" must be the name of a column the rows return`);
        }
      }
      const local = record.object.startsWith(`${m.id}.`)
        ? record.object.slice(m.id.length + 1)
        : null;
      const own = local !== null && Object.hasOwn(m.objects, local);
      if (!own && record.object !== "person" && record.object !== "organisation") {
        add(
          `${path}.rows.record.object`,
          `"${record.object}" must be an object of this pack (${m.id}.<object>), person or organisation`,
        );
      }
    }
    if (item.web && !Object.hasOwn(m.screens ?? {}, item.web.screen)) {
      add(`${path}.web.screen`, `"${item.web.screen}" is not a screen this pack declares`);
    }
  }
  return issues;
}

/**
 * A shipped pack's sections of My account (stage 48, ADR 0710), against its own manifest: each
 * names a web block of this pack (never a native one) and a native block of this pack, at least
 * one of the two, each with a component it exports; sits before the base sections; and shows on
 * records of this pack's own objects that declare a customer (`has`, never empty). What the
 * blocks are (their skin, their pack, that they call only what a customer or the public may) is
 * read from their block.json by `cos ext check`; that only a shipped pack declares sections is the
 * host's check (`cos ext check` and install refuse a runtime one).
 */
export function portalIssues(m: ExtensionManifest): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });
  for (const [key, section] of Object.entries(m.portal ?? {})) {
    const path = `portal.${key}`;
    if (!SCREEN_NAME_RE.test(key)) add(path, `Section key "${key}" must be camelCase`);
    if (!section.web && !section.native) {
      add(path, "A section names its web block, its native block, or both");
    }
    if (section.web) {
      const { block } = section.web;
      if (
        !BLOCK_NAME_RE.test(block) ||
        !block.startsWith(`${m.id}-`) ||
        block.includes("-native-")
      ) {
        add(
          `${path}.web.block`,
          `"${block}" must be a web block of this pack (${m.id}-<name>, never a native one or another pack's)`,
        );
      }
    }
    if (section.native) {
      const { block } = section.native;
      if (!BLOCK_NAME_RE.test(block) || !block.startsWith(`${m.id}-native-`)) {
        add(
          `${path}.native.block`,
          `"${block}" must be a native block of this pack (${m.id}-native-<name>, never a web one or another pack's)`,
        );
      }
    }
    for (const skin of ["web", "native"] as const) {
      const named = section[skin]?.export;
      if (named !== undefined && !COMPONENT_NAME_RE.test(named)) {
        add(`${path}.${skin}.export`, `"${named}" must be the name of a component (PascalCase)`);
      }
    }
    if (section.order < PORTAL_ORDER.min || section.order > PORTAL_ORDER.max) {
      add(
        `${path}.order`,
        `A section's order is ${PORTAL_ORDER.min} to ${PORTAL_ORDER.max}: the base sections come after`,
      );
    }
    if (!section.has.length) {
      add(
        `${path}.has`,
        "A section names at least one object whose records are the customer's: a page anyone may open is a page the client links to, not a section",
      );
    }
    const seen = new Set<string>();
    section.has.forEach((object, i) => {
      const at = `${path}.has.${i}`;
      if (seen.has(object)) add(at, `"${object}" is named twice`);
      seen.add(object);
      const local = object.startsWith(`${m.id}.`) ? object.slice(m.id.length + 1) : null;
      const own = local !== null && Object.hasOwn(m.objects, local) ? m.objects[local] : undefined;
      if (!own) {
        add(at, `"${object}" must be an object of this pack (${m.id}.<object>)`);
      } else if (!own.customer && !(own.intake?.role === "form" && own.intake.account)) {
        add(
          at,
          `"${object}" declares no customer: a section shows on records that are the customer's own, or while a form is in Account`,
        );
      }
    });
  }
  return issues;
}
