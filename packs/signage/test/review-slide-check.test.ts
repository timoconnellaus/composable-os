// The slide check reads a tag as a browser reads it (the December 2026 review): each of these was
// saved without a word before, because the check read only tidily written HTML.
import { describe, expect, it } from "vitest";
import { checkSlideHtml } from "../slide-html.ts";

const rules = (html: string) => checkSlideHtml(html).map((p) => p.rule);
const OUT = "https://example.test";

describe("the slide check reads tags as a browser does", () => {
  it("a slash where a space would be", () => {
    expect(rules(`<img/src="${OUT}/a.gif">`)).toContain("outside_picture");
    expect(rules('<img/onerror=x src="/api/media/med_1">')).toContain("event_attribute");
    expect(rules("<script/x>1</script>")).toContain("element");
    expect(rules(`<iframe/src=${OUT}>`)).toContain("element");
    expect(rules(`<meta/http-equiv=refresh content="0;url=${OUT}/">`)).toContain("element");
    expect(rules("<img src=/api/media/med_1 / onerror=x>")).toContain("event_attribute");
  });

  it("an unquoted value holding a quote, and a quoted one with no space after it", () => {
    expect(rules('<img src=a"b onerror=x>')).toContain("event_attribute");
    expect(rules('<img src="/api/media/med_1"onerror=x>')).toContain("event_attribute");
  });

  it("a tag the slide ends inside", () => {
    expect(rules('<img src="/api/media/med_1" onerror=x')).toContain("event_attribute");
  });

  it("what a comment only seems to hide", () => {
    expect(rules("<!--><script>1</script>-->")).toContain("element");
    expect(rules(`<!--><img src="${OUT}/a.gif">-->`)).toContain("outside_picture");
  });

  it("<image>, which a browser reads as <img>", () => {
    expect(rules(`<image src="${OUT}/a.gif">`)).toContain("outside_picture");
  });

  it("CSS that names an address without url()", () => {
    expect(rules(`<style>@import"${OUT}/a.css";</style>`)).toContain("outside_style");
    expect(rules(`<style>@import/**/"${OUT}/a.css";</style>`)).toContain("outside_style");
    expect(rules(`<div style="background:image-set('${OUT}/a.png' 1x)">`)).toContain(
      "outside_style",
    );
    expect(
      rules(`<style>a{content:"/*"}b{background:url(${OUT}/a.png)}c{content:"*/"}</style>`),
    ).toContain("outside_picture");
  });

  it("an ordinary slide is still saved", () => {
    const slide = `<link rel="preconnect" href="https://fonts.googleapis.com/css2?family=Inter">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@700&display=swap">
<style>
  /* the poster */
  @import url("https://fonts.googleapis.com/css2?family=Inter");
  .poster { font-family: "Inter", sans-serif; background: url(/api/media/med_abc123) center / cover; }
</style>
<div class="poster" style="height:100%">
  <h1>Open 6 am &amp; 5 pm <br/> all week</h1>
  <img src="/api/media/med_abc123?w=800" alt="The floor" />
  <video src="/api/media/med_vid1" autoplay muted loop></video>
  <p>2 < 3, and a > b</p>
</div>`;
    expect(checkSlideHtml(slide)).toEqual([]);
  });
});
