// Tags in shapes a browser reads and the slide check once skipped: each is refused, and an
// ordinary slide with a less-than sign in its words or a value still passes.
import { describe, expect, it } from "vitest";
import { checkSlideHtml } from "../client/index.ts";

const OUT = "https://elsewhere.example/a.png";

describe("a tag the check cannot read", () => {
  it("is refused, whatever it would have held", () => {
    for (const html of [
      "<script/x>alert(1)</script>",
      `<img/src="${OUT}">`,
      '<img src="/api/media/med_1"onerror=alert(1)>',
      `<img src=\`${OUT}\`>`,
      `<img title=a"b src="${OUT}">`,
      "<h1>Open</h1><script src=x",
      "<iframe/src=x>",
    ]) {
      expect(checkSlideHtml(html).length, html).toBeGreaterThan(0);
    }
  });

  it("leaves an ordinary slide alone, a less-than sign inside a value included", () => {
    for (const html of [
      '<h1 title="a<b">Open day</h1>',
      '<img src="/api/media/med_1" alt="5 < 6">',
      "<p>3 < 4 and 5 > 2</p><br/><hr />",
      "<style>.a > .b { color: red }</style><div class=a><div class=b>x</div></div>",
    ]) {
      expect(checkSlideHtml(html), html).toEqual([]);
    }
  });
});
