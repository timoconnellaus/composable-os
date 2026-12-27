// A side menu's shape (`SideMenu`, ADR 2700): what arranging it needs to be there. One rule, asked
// by the product check a deploy runs and by the host that reads a client's own product, so a menu
// the deploy lets through is one the host takes.
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown): value is string => typeof value === "string";
const texts = (value: unknown): boolean => Array.isArray(value) && value.every(text);
const optional = (value: unknown, is: (value: unknown) => boolean): boolean =>
  value === undefined || is(value);
const flag = (value: unknown): boolean => typeof value === "boolean";
const list = (value: unknown, each: (entry: Record<string, unknown>) => boolean): boolean =>
  Array.isArray(value) && value.every((entry) => isRecord(entry) && each(entry));
/** Exactly one of `keys` is there, and says something. */
const oneOf = (value: Record<string, unknown>, keys: readonly string[]): boolean =>
  keys.filter((key) => value[key] !== undefined).length === 1 &&
  keys.some((key) => text(value[key]) && value[key] !== "");

const isItem = (value: unknown): boolean =>
  isRecord(value) && oneOf(value, ["screen", "list", "core"]) && optional(value.view, text);

const isTab = (tab: Record<string, unknown>): boolean =>
  optional(tab.label, text) &&
  ("parts" in tab
    ? Array.isArray(tab.parts) && tab.parts.length > 0 && tab.parts.every(isItem)
    : isItem(tab));

const isRow = (row: unknown): boolean =>
  isRecord(row) &&
  text(row.kind) &&
  optional(row.name, text) &&
  optional(row.at, text) &&
  optional(row.cells, (cells) => isRecord(cells) && Object.values(cells).every(text));

const isReads = (reads: unknown): boolean =>
  isRecord(reads) &&
  text(reads.list) &&
  isRecord(reads.where) &&
  text(reads.where.field) &&
  text(reads.where.is);

const isView = (tab: Record<string, unknown>): boolean =>
  optional(tab.shown, (shown) => shown === "any" || shown === "search") &&
  optional(tab.count, flag) &&
  optional(tab.row, isRow) &&
  optional(tab.reads, isReads);

const isPage = (page: Record<string, unknown>): boolean =>
  text(page.key) &&
  text(page.label) &&
  optional(page.words, texts) &&
  optional(page.views, flag) &&
  optional(
    page.all,
    (all) =>
      isRecord(all) &&
      text(all.label) &&
      optional(all.add, text) &&
      optional(all.oldest, flag) &&
      Array.isArray(all.columns) &&
      all.columns.length > 0 &&
      list(all.columns, (column) => text(column.key) && text(column.label)),
  ) &&
  list(page.holds, (tab) => isTab(tab) && isView(tab));

const isArea = (area: Record<string, unknown>): boolean =>
  text(area.key) &&
  text(area.label) &&
  text(area.icon) &&
  optional(area.line, flag) &&
  optional(area.settings, (s) => isRecord(s) && text(s.group) && text(s.label)) &&
  list(area.pages, isPage);

const isAdd = (add: Record<string, unknown>): boolean =>
  text(add.key) &&
  text(add.label) &&
  text(add.icon) &&
  (add.opens === undefined
    ? oneOf(add, ["create"])
    : isItem(add.opens) && add.create === undefined);

const isRole = (role: unknown): boolean =>
  isRecord(role) &&
  texts(role.bar) &&
  texts(role.add) &&
  Array.isArray(role.areas) &&
  role.areas.every((a) => text(a) || (isRecord(a) && text(a.key) && texts(a.pages)));

const isLine = (line: Record<string, unknown>): boolean =>
  text(line.label) &&
  optional(line.words, texts) &&
  (line.page === undefined
    ? oneOf(line, ["setting", "group", "platform", "access"])
    : isItem(line.page));

/** Whether `value` has a side menu's shape; what it names is the check's to say. */
export function isSideMenu(value: unknown): boolean {
  if (!isRecord(value) || !isRecord(value.roles) || !isRecord(value.settings)) return false;
  return (
    list(value.areas, isArea) &&
    list(value.add, isAdd) &&
    isRole(value.roles.admin) &&
    Object.values(value.roles).every(isRole) &&
    text(value.settings.back) &&
    list(
      value.settings.groups,
      (group) => text(group.label) && optional(group.rest, flag) && list(group.items, isLine),
    )
  );
}
