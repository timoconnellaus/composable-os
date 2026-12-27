// Every page of the staff app opens finished or as a skeleton of itself (docs/ui-rules.md U54,
// ADR 2900). So each route under apps/app/src/routes/_app that draws a page says its shape
// (`staticData.skeleton`) and what it reads (`opensWith` in its loader): the hover fetches that, and
// the frame draws the shape until it is here. A pack's screen is one route: its shape is its
// manifest's `skeleton`, which the build requires, and what it reads is found by drawing it.
import ts from "typescript";

export const why =
  'On the route, say the page\'s shape (staticData: { skeleton: "table" }) and what it reads as it opens: loader: (page) => opensWith(page, [read("person.get", { id })]), with the same input the page gives useOp, and only what the person may read (apps/app/src/lib/page-reads.ts). A page that reads nothing: loader: readsNothing("why").';

const PAGES = /^apps\/app\/src\/routes\/_app\/.+\.tsx$/;

/** The routes that draw a pack's screen: what it reads is found by drawing it. */
const SCREENS = [
  "apps/app/src/routes/_app/s.$pack.$screen.tsx",
  "apps/app/src/routes/_app/settings/business.$place.tsx",
];

/** What a page reads with: an operation, a query of its own, or a list's count and people. */
const READS = [
  "useOp",
  "useInfiniteOp",
  "useSuspenseOp",
  "useQuery",
  "useQueries",
  "useInfiniteQuery",
  "useSuspenseQuery",
  "useRecordCount",
  "useUsers",
];

const nameOf = (property) => property.name?.getText().replace(/^["']|["']$/g, "");

/** The property `name` of an object literal, if it has one. */
const property = (object, name) =>
  object && ts.isObjectLiteralExpression(object)
    ? object.properties.find((one) => nameOf(one) === name)
    : undefined;

/** Every call of a plain function by one of these names, inside a node. */
function calls(node, names) {
  const found = [];
  const visit = (at) => {
    if (ts.isCallExpression(at) && names.includes(at.expression.getText())) found.push(at);
    ts.forEachChild(at, visit);
  };
  visit(node);
  return found;
}

const text = (node) => (node && ts.isStringLiteralLike(node) ? node.text.trim() : "");

/** What a page's file leaves unsaid: `{ line, say }`. */
export function pageFaults(source, file = "page.tsx") {
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const route = calls(tree, ["createFileRoute"])
    .map((call) => call.parent)
    .find((call) => ts.isCallExpression(call));
  const options = route?.arguments[0];
  // A redirect draws no page.
  if (!property(options, "component")) return [];
  const at = (node) => tree.getLineAndCharacterOfPosition(node.getStart()).line + 1;
  const found = [];
  const loader = property(options, "loader");
  const screens = SCREENS.includes(file) && loader && calls(loader, ["prepareScreen"]).length > 0;
  if (!screens && !property(property(options, "staticData")?.initializer, "skeleton"))
    found.push({ line: at(route), say: "this page says no skeleton: the shape it waits in" });
  if (!loader) {
    found.push({
      line: at(route),
      say: "this page has no loader: nothing it reads is fetched ahead",
    });
    return found;
  }
  const opens = calls(loader, ["opensWith"]);
  for (const { arguments: given } of opens)
    if (given[1] && ts.isArrayLiteralExpression(given[1]) && !given[1].elements.length)
      found.push({
        line: at(given[1]),
        say: 'opensWith(page, []) names nothing it reads: name it, or say readsNothing("why")',
      });
  const [nothing] = calls(loader, ["readsNothing"]);
  if (nothing) {
    if (!text(nothing.arguments[0]))
      found.push({ line: at(nothing), say: "readsNothing(…) says why this page reads nothing" });
    // One that opens with something for other people reads that.
    const [read] = opens.length ? [] : calls(tree, READS);
    if (read)
      found.push({
        line: at(read),
        say: `this page says it reads nothing, and reads ${text(read.arguments[0]) || "an operation"}`,
      });
  } else if (!screens && !opens.length) {
    found.push({
      line: at(loader),
      say: "this loader fetches past opensWith: the page is not drawn as its skeleton while it waits",
    });
  }
  return found;
}

export function find({ files, read }) {
  return files
    .filter((file) => PAGES.test(file) && !/\.test\.tsx$/.test(file))
    .flatMap((file) => pageFaults(read(file), file).map((one) => ({ file, ...one })));
}
