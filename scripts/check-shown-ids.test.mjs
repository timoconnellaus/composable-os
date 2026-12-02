// scripts/check-shown-ids.mjs: an id, slug or code shown as words is refused; one passed as
// machinery (a key, a link's address, a value) is not.
import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { check, shownIds } from "./check-shown-ids.mjs";

const lines = (source, file = "screen.tsx") => shownIds(source, file).map((f) => f.line);

test("refuses an id, slug or code as a JSX text child", () => {
  assert.deepEqual(
    lines(
      [
        "<Link>{order.id}</Link>;",
        "<span>{personId}</span>;",
        "<p>{post.slug}</p>;",
        "<p>#{id.slice(0, 8)}</p>;",
        "<p>{title ?? id}</p>;",
        "<p>{String(t.values.name ?? t.id)}</p>;",
        "<>{ticket.code}</>;",
      ].join("\n"),
    ),
    [1, 2, 3, 4, 5, 6, 7],
  );
});

test("refuses an id in the words of a prop or a toast", () => {
  assert.deepEqual(
    lines(
      [
        "<PageLayout title={`Order ${id}`} />;",
        "<Checkbox aria-label={o.title ?? o.id} />;",
        "<Item label={x.recordId} />;",
        "toast.success(`Kept the late payment on ${id}`);",
      ].join("\n"),
    ),
    [1, 2, 3, 4],
  );
});

test("refuses a name that falls back to an id", () => {
  assert.deepEqual(
    lines(
      [
        "const name = a.personName ?? a.personId;",
        "const row = { title: p.displayName ?? p.id };",
        "const label = u.name || u.email || u.id;",
      ].join("\n"),
      "adapter.ts",
    ),
    [1, 2, 3],
  );
});

test('refuses "View order" and "Open person" where the name belongs', () => {
  assert.deepEqual(
    lines(['<Link to="/x">View order</Link>;', '<a>{name ?? "Open person"}</a>;'].join("\n")),
    [1, 2],
  );
});

test("passes an id given as machinery, and names", () => {
  assert.deepEqual(
    lines(
      [
        '<Link key={o.id} to="/orders/$id" params={{ id: o.id }} data-id={o.id} id={id}>',
        "  {o.title}",
        "</Link>;",
        "<SelectItem value={p.id}>{p.title}</SelectItem>;",
        "const row = { id: p.id, title: p.displayName };",
        "onOpen(p.id);",
        'const label = "Open tasks";',
        "<p>View orders by state</p>;",
      ].join("\n"),
    ),
    [],
  );
});

test("the repository's screens show no id (or the line is in ALLOW with why)", () => {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  assert.deepEqual(check(root), []);
});
