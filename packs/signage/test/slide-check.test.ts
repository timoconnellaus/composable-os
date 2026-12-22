// What a slide may hold, case by case (stage 83 step 5): the ways script hides in a link, the
// places a picture or a style is named, and what a slide is allowed. Pure: no host, no DOM.
import { describe, expect, it } from "vitest";
import {
  allowedPicture,
  checkSlideHtml,
  MAX_SLIDE_HTML,
  pictureAddress,
  pictureIds,
  slideDocument,
  slidePolicy,
  slideProblemsOf,
  withScreenPictures,
} from "../client/index.ts";

const rules = (html: string) => checkSlideHtml(html).map((p) => p.rule);
const PNG = "data:image/png;base64,iVBORw0KGgo=";

describe("what a slide may hold", () => {
  it("passes a poster with pictures from the library in every place one is named", () => {
    const html = `
      <link rel="preconnect" href="https://fonts.googleapis.com/css2?family=Inter">
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@700">
      <style>
        @import url("https://fonts.googleapis.com/css2?family=Lora");
        @font-face { font-family: X; src: url(https://fonts.gstatic.com/s/x/v1/x.woff2); }
        .hero { background: url('/api/media/med_hero?w=1920') center / cover; }
      </style>
      <div class="hero" style="background-image:url(/api/v1/media/med_two)">
        <img src="/api/media/med_logo" srcset="/api/media/med_logo 1x, /api/media/med_logo2 2x">
        <img src="${PNG}" alt="">
        <video src="/api/media/med_clip" poster="/api/media/med_still" muted loop></video>
        <h1>Open day <a href="https://example.com/open">Saturday</a></h1>
      </div>`;
    expect(checkSlideHtml(html)).toEqual([]);
  });

  it("names each problem once, in the order found, with what to change", () => {
    const problems = checkSlideHtml(
      '<script>a</script><p onclick="x">one</p><script>b</script><p onclick="y">two</p>',
    );
    expect(problems).toEqual([
      { rule: "element", message: "A slide runs no script: take out the <script>." },
      {
        rule: "event_attribute",
        message: "A slide runs no script: take out the onclick attribute.",
      },
    ]);
  });

  it("reads a tag whatever its case or the space inside it", () => {
    expect(rules("<SCRIPT>x</SCRIPT>")).toEqual(["element"]);
    expect(rules("<script\n>x</script>")).toEqual(["element"]);
    expect(rules("<iframe\tsrc=x></iframe>")).toEqual(["element"]);
    expect(rules('<IMG SRC="https://elsewhere.example/a.png">')).toEqual(["outside_picture"]);
    expect(rules('<p ONCLICK="x">a</p>')).toEqual(["event_attribute"]);
    expect(rules("<p onmouseover=x>a</p>")).toEqual(["event_attribute"]);
  });

  it("leaves what is commented out alone: a browser never draws it", () => {
    expect(checkSlideHtml("<!-- <script>x</script> --><h1>Open</h1>")).toEqual([]);
    expect(checkSlideHtml("<h1>Open</h1><!-- <iframe src=x>")).toEqual([]);
  });
});

describe("script in a link", () => {
  it("is found however the word is hidden", () => {
    for (const href of [
      "javascript:alert(1)",
      "JaVaScRiPt:alert(1)",
      "  javascript:alert(1)",
      "java\tscript:alert(1)",
      "jav&#x61;script:alert(1)",
      "jav&#97;script:alert(1)",
      "java&Tab;script:alert(1)",
      "java&NewLine;script:alert(1)",
      "javascript&colon;alert(1)",
    ]) {
      expect(rules(`<a href="${href}">go</a>`), href).toEqual(["script_link"]);
    }
    expect(checkSlideHtml('<a href="vbscript:x">go</a>')[0]?.message).toBe(
      "A slide runs no script: take out the vbscript: link.",
    );
  });

  it("is found in any attribute, and in CSS", () => {
    expect(rules('<img src="javascript:alert(1)">')).toEqual(["script_link"]);
    expect(rules('<p style="width:expression(alert(1))">a</p>')).toEqual(["script_link"]);
    expect(rules("<style>p{behavior:url(/api/media/med_1)}</style>")).toEqual(["script_link"]);
    expect(rules("<style>p{-moz-binding:none}</style>")).toEqual(["script_link"]);
  });

  it("leaves an ordinary link and words that only mention script alone", () => {
    expect(checkSlideHtml('<a href="https://example.com/javascript:">go</a>')).toEqual([]);
    expect(checkSlideHtml("<p>We teach JavaScript: Tuesdays at 6.</p>")).toEqual([]);
  });
});

describe("where a slide's pictures come from", () => {
  it("allows the media library by its path, and a small picture written into the slide", () => {
    for (const src of [
      "/api/media/med_abc123",
      "/api/v1/media/med_abc123",
      "/api/media/med_abc123?w=800&fit=cover",
      " /api/media/med_abc123 ",
      PNG,
      "data:image/jpeg;base64,/9j/4AAQ",
      "data:image/webp;base64,UklGRg==",
    ]) {
      expect(allowedPicture(src), src).toBe(true);
    }
  });

  it("refuses anywhere else, another host with the library's path, and a drawing that can carry script", () => {
    for (const src of [
      "https://elsewhere.example/a.png",
      "//elsewhere.example/api/media/med_abc123",
      "https://elsewhere.example/api/media/med_abc123",
      "/api/media/../people",
      "/api/media/med_abc123/../../people",
      "/api/people",
      "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",
      "data:text/html;base64,PGI+",
      "data:image/png,notbase64<",
      "",
    ]) {
      expect(allowedPicture(src), src).toBe(false);
    }
    // A picture written into the slide stays small.
    expect(allowedPicture(`data:image/png;base64,${"A".repeat(200_000)}`)).toBe(false);
  });

  it("checks every place a picture is named", () => {
    const out = "https://elsewhere.example/a.png";
    for (const html of [
      `<img src="${out}">`,
      `<img src=${out}>`,
      `<img src='${out}'>`,
      `<img src="/api/media/med_1" srcset="/api/media/med_1 1x, ${out} 2x">`,
      `<picture><source src="${out}"></picture>`,
      `<video src="${out}"></video>`,
      `<video src="/api/media/med_1" poster="${out}"></video>`,
      `<table background="${out}"></table>`,
      `<div style="background:url(${out})">a</div>`,
      `<div style="background:url('${out}')">a</div>`,
      `<div style=background:url(${out})>a</div>`,
      `<style>.a{background:url("${out}")}</style>`,
      `<style>.a{background:url(${out})`,
    ]) {
      expect(rules(html), html).toEqual(["outside_picture"]);
    }
    expect(checkSlideHtml(`<img src="${out}">`)[0]?.message).toBe(
      `A slide shows pictures only from the media library, not ${out}.`,
    );
  });

  it("quotes a long address short, and says when there is none", () => {
    const long = `https://elsewhere.example/${"a".repeat(100)}.png`;
    const message = checkSlideHtml(`<img src="${long}">`)[0]?.message ?? "";
    expect(message).toContain(`${long.slice(0, 57)}...`);
    expect(message).not.toContain(long);
    expect(checkSlideHtml('<img src="">')[0]?.message).toBe(
      "A slide shows pictures only from the media library, not nowhere.",
    );
  });
});

describe("where a slide's styles and fonts come from", () => {
  it("loads a stylesheet from Google Fonts only", () => {
    expect(rules('<link rel="stylesheet" href="https://elsewhere.example/a.css">')).toEqual([
      "outside_font",
    ]);
    expect(
      rules('<link rel="stylesheet" href="http://fonts.googleapis.com/css2?family=A">'),
    ).toEqual(["outside_font"]);
    expect(
      rules('<link rel="stylesheet" href="https://fonts.googleapis.com.elsewhere.example/css2?a">'),
    ).toEqual(["outside_font"]);
    // A <link> is for a stylesheet: not an icon, a preload, or nothing said.
    const font = "https://fonts.googleapis.com/css2?family=Inter";
    expect(rules(`<link rel="icon" href="${font}">`)).toEqual(["outside_font"]);
    expect(rules(`<link rel="stylesheet preload" href="${font}">`)).toEqual(["outside_font"]);
    expect(rules(`<link href="${font}">`)).toEqual(["outside_font"]);
    expect(rules(`<link REL="STYLESHEET" href="${font}">`)).toEqual([]);
  });

  it("imports styles from Google Fonts only, and takes no escapes", () => {
    expect(rules('<style>@import "https://elsewhere.example/a.css";</style>')).toEqual([
      "outside_style",
    ]);
    expect(
      rules('<style>@import "https://fonts.googleapis.com/css2?family=Inter";</style>'),
    ).toEqual([]);
    expect(rules('<p style="color:\\72 ed">a</p>')).toEqual(["outside_style"]);
    expect(rules("<style>.a{background:\\75rl(x)}</style>")).toEqual(["outside_style"]);
  });
});

describe("a slide's length", () => {
  it("is at most the limit, and says how long this one is", () => {
    expect(checkSlideHtml("a".repeat(MAX_SLIDE_HTML))).toEqual([]);
    expect(checkSlideHtml("a".repeat(MAX_SLIDE_HTML + 1))).toEqual([
      { rule: "too_long", message: "A slide is at most 40000 characters; this one is 40001." },
    ]);
  });
});

describe("a slide as a screen draws it", () => {
  const origin = "https://desk.example";

  it("is drawn under a policy that names the screen's own host for pictures and nothing for script", () => {
    const policy = slidePolicy(origin).split("; ");
    expect(policy).toContain("default-src 'none'");
    expect(policy).toContain("script-src 'none'");
    expect(policy).toContain(`img-src ${origin} data:`);
    expect(policy).toContain("frame-src 'none'");
    expect(policy).toContain("form-action 'none'");
    expect(policy).toContain("base-uri 'none'");
    expect(policy.join(" ")).not.toContain("*");
  });

  it("draws a refused slide as its title alone, the title as words and never as markup", () => {
    const doc = slideDocument(
      { title: 'Sale <b>now</b> & "more"', html: "<script>steal()</script><h1>Sale</h1>" },
      origin,
    );
    expect(doc).not.toContain("steal()");
    expect(doc).not.toContain("<h1>Sale</h1>");
    expect(doc).toContain('Sale &lt;b&gt;now&lt;/b&gt; &amp; "more"');
    expect(doc).not.toContain("<b>now</b>");
  });

  it("draws a slide that passes whole, on a 1920 by 1080 canvas", () => {
    const html = '<h1 style="font-size:200px">Open day</h1>';
    const doc = slideDocument({ title: "Open", html }, origin);
    expect(doc).toContain(html);
    expect(doc).toContain("width:1920px;height:1080px");
    expect(doc).toContain(`content="${slidePolicy(origin)}"`);
  });

  it("puts the screen's copy in for each library picture it has, and keeps the address of one it has not", () => {
    const copies = new Map([["med_a", PNG]]);
    const html =
      '<img src="/api/media/med_a"><img src="/api/v1/media/med_a?w=800"><img src="/api/media/med_b">';
    expect(withScreenPictures(html, copies)).toBe(
      `<img src="${PNG}"><img src="${PNG}"><img src="/api/media/med_b">`,
    );
    expect(withScreenPictures(html, new Map())).toBe(html);
    expect(withScreenPictures(html, undefined)).toBe(html);
  });

  it("finds every library picture a view names, once each, however deep", () => {
    const data = {
      slides: [
        { html: '<img src="/api/media/med_a"><div style="background:url(/api/media/med_b?w=9)">' },
        {
          html: '<img src="/api/v1/media/med_a">',
          seconds: 8,
          more: [{ note: "/api/media/med_c" }],
        },
        { html: "<p>none</p>", count: 3, off: null },
      ],
    };
    expect(pictureIds(data)).toEqual(["med_a", "med_b", "med_c"]);
    expect(pictureIds("no pictures")).toEqual([]);
    expect(pictureIds(null)).toEqual([]);
    expect(pictureAddress({ type: "image/png", data: "iVBORw0KGgo=" })).toBe(PNG);
  });
});

describe("why a slide did not save, for the person who wrote it", () => {
  it("gives each reason as its own line", () => {
    const problems = checkSlideHtml(
      '<script>x</script><img src="https://elsewhere.example/a.png">',
    );
    const lines = problems.map((p) => p.message);
    expect(slideProblemsOf({ details: { rule: "slide_html", problems } })).toEqual(lines);
    // As the typed client wraps the host's error.
    expect(slideProblemsOf({ details: { details: { problems } } })).toEqual(lines);
  });

  it("falls back to what the host said, then to plain words", () => {
    expect(slideProblemsOf(new Error("You can't change slides."))).toEqual([
      "You can't change slides.",
    ]);
    expect(slideProblemsOf({})).toEqual(["That did not save. Try again."]);
    expect(slideProblemsOf(null)).toEqual(["That did not save. Try again."]);
  });
});
