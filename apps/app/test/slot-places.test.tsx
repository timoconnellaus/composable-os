// The places packages/ui gives a library slot that shadcn's part has none for (stage 95): an
// alert's action under its words, and a sheet's content between its header and its footer.
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@composable-os/ui/components/alert";
import { SheetBody } from "@composable-os/ui/components/sheet";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

describe("AlertAction", () => {
  it("sits under the alert's words, in their column", () => {
    const html = renderToStaticMarkup(
      <Alert>
        <AlertTitle>Not taken</AlertTitle>
        <AlertDescription>Someone else took this shift first.</AlertDescription>
        <AlertAction>
          <a href="/shifts">See open shifts</a>
        </AlertAction>
      </Alert>,
    );
    const action = /<div data-slot="alert-action" class="([^"]*)">/.exec(html)?.[1] ?? "";
    expect(action).toContain("col-start-2");
    expect(html.indexOf("alert-action")).toBeGreaterThan(html.indexOf("alert-description"));
  });
});

describe("SheetBody", () => {
  it("fills the sheet between header and footer, and scrolls", () => {
    const html = renderToStaticMarkup(<SheetBody className="gap-2">Rows</SheetBody>);
    expect(html).toContain('data-slot="sheet-body"');
    expect(html).toContain("flex-1");
    expect(html).toContain("overflow-y-auto");
    expect(html).toContain("gap-2");
  });
});
