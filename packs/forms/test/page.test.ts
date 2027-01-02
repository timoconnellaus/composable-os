// The form page (stage 29 step 4, ADR 0728) over a stand-in client: what it draws, what it posts,
// and a personal link's page's three rules (no referrer, no script from elsewhere, the token taken
// out of the address bar). apps/runner/test/forms-page.test.ts drives it against the real host:
// there, opening a link uses nothing and its send uses it once.
import { describe, expect, it } from "vitest";
import type { FormsOperations, OpenedForm } from "../client/index.ts";
import {
  cappedText,
  type FormPageClient,
  formPage,
  isFormPagePath,
  MAX_BODY,
  PAGE_SCRIPT,
  pageScriptSource,
  TURNSTILE_ORIGIN,
} from "../client/page.ts";

const TOKEN = "A".repeat(43);

const form = (extra: Partial<OpenedForm> = {}): OpenedForm => ({
  id: "rec_form",
  version: 2,
  title: "Ask about a trial",
  intro: null,
  picture: null,
  sendLabel: null,
  nextStep: false,
  questions: {
    items: [
      { kind: "text", key: "name", label: "Your name", required: true },
      { kind: "email", key: "email", label: "Email", required: true, help: "We reply here" },
      { kind: "choice", key: "days", label: "Days", options: ["Mon", "Fri"], multiple: true },
      { kind: "rating", key: "score", label: "Score", scale: "stars" },
      { kind: "yesNo", key: "before", label: "Trained before?" },
      { kind: "text", key: "where", label: "Where?", showIf: { question: "before", is: "yes" } },
      { kind: "consent", key: "news", words: "Keep me <updated>", purpose: "marketing" },
    ],
  },
  thanks: "Thanks, we will be in touch.",
  anonymous: false,
  turnstile: true,
  shown: "v1.shown",
  ...extra,
});

type Call = { name: string; input: unknown; key?: string | undefined };

function client(
  opened: OpenedForm | Error,
  submit: (input: unknown) => Promise<unknown> = async () => ({ received: true }),
) {
  const calls: Call[] = [];
  const api: FormPageClient = {
    async call(name, input, options) {
      calls.push({ name, input, key: options?.idempotencyKey });
      if (name === "x.forms.form") {
        if (opened instanceof Error) throw opened;
        return opened as never;
      }
      return (await submit(input)) as FormsOperations["x.forms.submit"]["output"] as never;
    },
  };
  return { api, calls };
}

const get = (path: string, api: FormPageClient, siteKey: string | null = "site-key") =>
  formPage(new Request(`https://gym.example${path}`), { client: api, turnstileSiteKey: siteKey });

const post = (path: string, fields: [string, string][], api: FormPageClient, headers = {}) =>
  formPage(
    new Request(`https://gym.example${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "sec-fetch-site": "same-origin",
        ...headers,
      },
      body: new URLSearchParams(fields).toString(),
    }),
    { client: api, turnstileSiteKey: "site-key" },
  );

/** The hidden fields a drawn page posts back. */
function hidden(html: string): [string, string][] {
  return [...html.matchAll(/<input type="hidden" name="([^"]+)" value="([^"]*)">/g)].map((m) => [
    m[1] as string,
    (m[2] as string)
      .replaceAll("&quot;", '"')
      .replaceAll("&#39;", "'")
      .replaceAll("&lt;", "<")
      .replaceAll("&gt;", ">")
      .replaceAll("&amp;", "&"),
  ]);
}

const thirdPartyScripts = (html: string) => [...html.matchAll(/<script[^>]*\ssrc=/g)].length;

describe("the paths", () => {
  it("is /form and /f/<slug>", () => {
    expect(isFormPagePath("/form")).toBe(true);
    expect(isFormPagePath("/f/ask-about-a-trial")).toBe(true);
    expect(isFormPagePath("/f/a/b")).toBe(false);
    expect(isFormPagePath("/forms")).toBe(false);
  });
});

describe("a form's own page", () => {
  it("draws every question with its label, help and hidden fields, and Turnstile's widget", async () => {
    const { api, calls } = client(form());
    const response = await get("/f/ask-about-a-trial", api);
    expect(response.status).toBe(200);
    expect(calls).toEqual([{ name: "x.forms.form", input: { slug: "ask-about-a-trial" } }]);
    const html = await response.text();
    // Only an optional question is marked (screen standard E2): a required one has no mark.
    expect(html).toContain('<label for="f-name">Your name</label>');
    expect(html).not.toContain("(required)");
    expect(html).toContain('aria-describedby="h-email"');
    expect(html).toContain('<p class="help" id="h-email">We reply here</p>');
    expect(html).toContain('type="checkbox" id="f-days-0" name="a.days" value="Mon"');
    expect(html).toContain("1 star");
    expect(html).toContain('data-show-q="before" data-show-is="yes"');
    // The business's words are text, never markup.
    expect(html).toContain("Keep me &lt;updated&gt;");
    // Marketing is asked with Yes and No, neither chosen.
    expect(html).toContain('type="radio" id="f-news-0" name="a.news" value="yes"');
    expect(html).toContain('type="radio" id="f-news-1" name="a.news" value="no"');
    expect(html).not.toMatch(/<input[^>]* checked/);
    expect(html).toContain('name="website" tabindex="-1"');
    expect(Object.fromEntries(hidden(html))).toMatchObject({
      _id: "rec_form",
      _version: "2",
      _shown: "v1.shown",
    });
    expect(html).toContain('<div class="cf-turnstile" data-sitekey="site-key">');
    expect(thirdPartyScripts(html)).toBe(1);
    expect(response.headers.get("content-security-policy")).toContain(
      `script-src ${await pageScriptSource()} ${TURNSTILE_ORIGIN}`,
    );
    expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("shows the form's own line and button words, as text, else Send", async () => {
    const own = client(form({ intro: "We reply <within> a day.", sendLabel: "Send question" }));
    const html = await (await get("/f/ask-about-a-trial", own.api)).text();
    expect(html).toContain("We reply &lt;within&gt; a day.");
    expect(html).toContain(">Send question</button>");
    const plain = await (await get("/f/ask-about-a-trial", client(form()).api)).text();
    expect(plain).toContain(">Send</button>");
    expect(plain).not.toContain('class="intro"');
  });

  it("says a form not open the same whatever the reason", async () => {
    const notFound = Object.assign(new Error("Not found"), { code: "not_found" });
    const { api } = client(notFound);
    const response = await get("/f/ask-about-a-trial", api);
    expect(response.status).toBe(404);
    expect(await response.text()).toContain("This form is not open");
    expect((await get("/f/Not%20A%20Slug", api)).status).toBe(404);
  });

  it("draws what to fix beside each question, with the answers as typed, and sends nothing", async () => {
    const { api, calls } = client(form());
    const page = await (await get("/f/ask-about-a-trial", api)).text();
    const response = await post(
      "/f/ask-about-a-trial",
      [...hidden(page), ["a.email", "not-an-address"], ["a.before", "no"]],
      api,
    );
    expect(response.status).toBe(422);
    const html = await response.text();
    expect(calls.filter((c) => c.name === "x.forms.submit")).toEqual([]);
    expect(html).toContain('role="alert"');
    expect(html).toContain('<a href="#f-name">Your name: Answer this question</a>');
    expect(html).toMatch(
      /id="f-email" name="a.email" required aria-invalid="true" aria-describedby="h-email e-email"/,
    );
    expect(html).toContain('<p class="error" id="e-email">Enter an email address');
    expect(html).toContain('value="not-an-address"');
    expect(html).toContain('value="no" checked');
  });

  it("sends the answers with the page's key, the shown token, Turnstile's token and the honeypot", async () => {
    const { api, calls } = client(form());
    const page = await (await get("/f/ask-about-a-trial", api)).text();
    const fields = hidden(page);
    const key = Object.fromEntries(fields)._key;
    const response = await post(
      "/f/ask-about-a-trial",
      [
        ...fields,
        ["a.name", " Ada "],
        ["a.email", "ada@example.com"],
        ["a.before", "no"],
        ["a.where", "ignored while hidden"],
        ["cf-turnstile-response", "tt"],
        ["website", ""],
      ],
      api,
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toContain("Thanks, we will be in touch.");
    expect(calls.at(-1)).toEqual({
      name: "x.forms.submit",
      key,
      input: {
        id: "rec_form",
        version: 2,
        answers: { name: "Ada", email: "ada@example.com", before: false },
        via: "page",
        shown: "v1.shown",
        turnstileToken: "tt",
      },
    });
  });

  it("asks for a name in two boxes and sends it as one name", async () => {
    const named = form({
      questions: {
        items: [
          {
            kind: "text",
            key: "name",
            label: "Your name",
            required: true,
            map: { to: "person", field: "name" },
          },
          { kind: "email", key: "email", label: "Email", required: true },
        ],
      },
    });
    const { api, calls } = client(named);
    const page = await (await get("/f/ask-about-a-trial", api)).text();
    expect(page).toContain("<legend>Your name</legend>");
    expect(page).toContain('<label for="f-name-0">First name</label>');
    expect(page).toContain('<label for="f-name-1">Last name <span class="req">');
    expect(page).toMatch(/id="f-name-0" name="a.name" required [^>]*autocomplete="given-name"/);
    expect(page).toMatch(/id="f-name-1" name="a.name" autocomplete="family-name"/);
    // Only a last name: the first is asked for, and what was typed is kept in its own box.
    const refused = await post(
      "/f/ask-about-a-trial",
      [...hidden(page), ["a.name", ""], ["a.name", "Lovelace"], ["a.email", "ada@example.com"]],
      api,
    );
    expect(refused.status).toBe(422);
    const again = await refused.text();
    expect(again).toContain('<a href="#f-name-0">Your name: Add a first name</a>');
    expect(again).toMatch(/id="f-name-0"[^>]* aria-invalid="true"[^>]* value=""/);
    expect(again).toMatch(/id="f-name-1"[^>]* value="Lovelace"/);
    await post(
      "/f/ask-about-a-trial",
      [...hidden(page), ["a.name", "Ada "], ["a.name", "Lovelace"], ["a.email", "ada@example.com"]],
      api,
    );
    expect(calls.at(-1)?.input).toMatchObject({
      answers: { name: "Ada Lovelace", email: "ada@example.com" },
    });
  });

  it("shows the host's refusal, with the answers kept, rather than thanks", async () => {
    const { api } = client(form(), async () => {
      throw Object.assign(new Error("The spam check did not pass: try again"), {
        code: "tool_failed",
        details: { code: "invalid_input", details: { rule: "turnstile" } },
      });
    });
    const page = await (await get("/f/ask-about-a-trial", api)).text();
    const response = await post(
      "/f/ask-about-a-trial",
      [...hidden(page), ["a.name", "Ada"], ["a.email", "ada@example.com"]],
      api,
    );
    expect(response.status).toBe(400);
    const html = await response.text();
    expect(html).not.toContain("Thanks, we will be in touch.");
    expect(html).toContain("The spam check did not pass: try again");
    expect(html).toContain('value="Ada"');
  });

  it("refuses a send from another site", async () => {
    const { api, calls } = client(form());
    const response = await post("/f/ask-about-a-trial", [], api, {
      "sec-fetch-site": "cross-site",
      origin: "https://elsewhere.example",
    });
    expect(response.status).toBe(403);
    expect(calls).toEqual([]);
    expect(
      (await post("/f/ask-about-a-trial", [], api, { "sec-fetch-site": "cross-site" })).status,
    ).toBe(403);
  });
});

describe("a personal link's page (the security review of PR #458)", () => {
  const linked = () => form({ turnstile: false, shown: null });

  it("sends no referrer, loads no script from anywhere else and takes the token out of the address", async () => {
    // Even if the host asked for Turnstile, a link's page never loads it.
    const { api, calls } = client(form({ turnstile: true, shown: null }));
    const response = await get(`/form?t=${TOKEN}`, api);
    expect(response.status).toBe(200);
    expect(calls).toEqual([{ name: "x.forms.form", input: { link: TOKEN } }]);
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    const policy = response.headers.get("content-security-policy") ?? "";
    expect(policy).not.toMatch(/https?:/);
    expect(policy).toContain(`script-src ${await pageScriptSource()};`);
    const html = await response.text();
    expect(thirdPartyScripts(html)).toBe(0);
    expect(html).not.toContain("cf-turnstile");
    expect(html).not.toContain(TURNSTILE_ORIGIN);
    // The script that takes the token out of the address bar, and the form posts to /form alone.
    expect(html).toContain(`<script>${PAGE_SCRIPT}</script>`);
    expect(PAGE_SCRIPT).toContain('url.searchParams.delete("t")');
    expect(PAGE_SCRIPT).toContain("history.replaceState");
    expect(html).toContain('<form method="post" action="/form" data-form>');
    expect(Object.fromEntries(hidden(html))._link).toBe(TOKEN);
    expect(Object.fromEntries(hidden(html))._shown).toBeUndefined();
  });

  it("says a link that cannot be used, or is not complete, plainly", async () => {
    const refused = Object.assign(new Error("This link cannot be used"), {
      code: "tool_failed",
      details: { code: "not_found", details: { rule: "personal_link" } },
    });
    const response = await get(`/form?t=${TOKEN}`, client(refused).api);
    expect(response.status).toBe(404);
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(await response.text()).toContain("This link cannot be used");
    const { api, calls } = client(linked());
    expect((await get("/form?t=short", api)).status).toBe(404);
    expect((await get("/form", api)).status).toBe(404);
    expect(calls).toEqual([]);
  });

  it("sends the answers by the token from the page's hidden field, with no spam check", async () => {
    const { api, calls } = client(linked());
    const page = await (await get(`/form?t=${TOKEN}`, api)).text();
    const response = await post(
      "/form",
      [...hidden(page), ["a.name", "Ada"], ["a.email", "ada@example.com"]],
      api,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("referrer-policy")).toBe("no-referrer");
    expect(calls.at(-1)?.input).toEqual({
      id: "rec_form",
      version: 2,
      answers: { name: "Ada", email: "ada@example.com" },
      link: TOKEN,
    });
  });
});

describe("the review of PR #461", () => {
  /** A page drawn, then posted back with `fields` added (or changed). */
  async function drawnThenPosted(
    api: FormPageClient,
    path: string,
    fields: [string, string][],
    headers: Record<string, string> = {},
  ) {
    const page = await (await get(path, api)).text();
    const keep = hidden(page).filter(([name]) => !fields.some(([n]) => n === name));
    return post(path, [...keep, ...fields], api, headers);
  }

  it("a redraw carries the time the form was first shown, so a quick correction is not dropped", async () => {
    // Every open signs a new time: the page must not take the reopened one for its redraw.
    let opens = 0;
    const api: FormPageClient = {
      async call(name) {
        if (name === "x.forms.form") {
          opens += 1;
          return form({ shown: `v1.shown-${opens}` }) as never;
        }
        return { received: true } as never;
      },
    };
    const redrawn = await drawnThenPosted(api, "/f/ask-about-a-trial", [["a.email", "x"]]);
    expect(redrawn.status).toBe(422);
    expect(Object.fromEntries(hidden(await redrawn.text()))._shown).toBe("v1.shown-1");
    expect(opens).toBe(2);
  });

  it("after the host says the form changed, the redraw is shown afresh", async () => {
    let opens = 0;
    const api: FormPageClient = {
      async call(name) {
        if (name === "x.forms.form") {
          opens += 1;
          return form({ shown: `v1.shown-${opens}` }) as never;
        }
        throw Object.assign(new Error("This form has changed: load it again and send"), {
          code: "tool_failed",
          details: { code: "invalid_input", details: { rule: "intake_reload" } },
        });
      },
    };
    const redrawn = await drawnThenPosted(api, "/f/ask-about-a-trial", [
      ["a.name", "Ada"],
      ["a.email", "ada@example.com"],
    ]);
    expect(redrawn.status).toBe(409);
    expect(Object.fromEntries(hidden(await redrawn.text()))._shown).toBe("v1.shown-2");
  });

  it("takes a send only from the page's own origin (an allow-list)", async () => {
    const cases: [Record<string, string>, number][] = [
      [{ "sec-fetch-site": "same-origin" }, 422],
      [{ "sec-fetch-site": "none" }, 422],
      // A sibling subdomain, which a customer's cookie still goes with, and another site.
      [{ "sec-fetch-site": "same-site", origin: "null" }, 403],
      [{ "sec-fetch-site": "cross-site" }, 403],
      // An older browser with no Sec-Fetch-Site: its Origin, this page's or "null".
      [{ "sec-fetch-site": "", origin: "https://gym.example" }, 422],
      [{ "sec-fetch-site": "", origin: "null" }, 422],
      [{ "sec-fetch-site": "", origin: "https://news.gym.example" }, 403],
      [{ "sec-fetch-site": "" }, 403],
    ];
    for (const [headers, status] of cases) {
      const { api, calls } = client(form());
      const sent = await formPage(
        new Request("https://gym.example/f/ask-about-a-trial", {
          method: "POST",
          headers: Object.fromEntries(
            Object.entries({
              "content-type": "application/x-www-form-urlencoded",
              ...headers,
            }).filter(([, v]) => v !== ""),
          ),
          body: "a.email=x",
        }),
        { client: api },
      );
      expect(sent.status, JSON.stringify(headers)).toBe(status);
      if (status === 403) expect(calls).toEqual([]);
    }
    // Over the binding, the Worker checked its browser's request and forwards neither header.
    const { api } = client(form());
    const forwarded = await formPage(
      new Request("https://host/f/ask-about-a-trial", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: "a.email=x",
      }),
      { client: api, sameOrigin: "forwarded" },
    );
    expect(forwarded.status).toBe(422);
  });

  it("refuses a body over the limit before reading it, by its length or as it streams", async () => {
    const { api, calls } = client(form());
    const declared = await formPage(
      new Request("https://gym.example/f/ask-about-a-trial", {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          "sec-fetch-site": "same-origin",
          "content-length": String(MAX_BODY + 1),
        },
        body: "a.email=x",
      }),
      { client: api },
    );
    expect(declared.status).toBe(413);
    const streamed = await post(
      "/f/ask-about-a-trial",
      [["a.name", "x".repeat(MAX_BODY + 10)]],
      api,
    );
    expect(streamed.status).toBe(413);
    expect(calls).toEqual([]);
    expect(await cappedText(new Request("https://x", { method: "POST", body: "abc" }), 3)).toBe(
      "abc",
    );
  });

  it("answers another method with 405 and Allow, and HEAD with the page's headers and no body", async () => {
    const { api } = client(form());
    const put = await formPage(
      new Request("https://gym.example/f/ask-about-a-trial", { method: "PUT" }),
      { client: api },
    );
    expect(put.status).toBe(405);
    expect(put.headers.get("allow")).toBe("GET, HEAD, POST");
    expect(put.headers.get("referrer-policy")).toBe("no-referrer");
    const head = await formPage(
      new Request(`https://gym.example/form?t=${TOKEN}`, { method: "HEAD" }),
      { client: client(form({ turnstile: false, shown: null })).api },
    );
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
    expect(head.headers.get("referrer-policy")).toBe("no-referrer");
    expect(head.headers.get("x-content-type-options")).toBe("nosniff");
    expect(head.headers.get("permissions-policy")).toContain("camera=()");
  });

  it("escapes what a visitor typed when the page is drawn again", async () => {
    const { api } = client(
      form({
        questions: {
          items: [
            { kind: "text", key: "why", label: "Why?", long: true },
            { kind: "text", key: "name", label: "Name", required: true },
          ],
        },
      }),
    );
    const redrawn = await drawnThenPosted(api, "/f/ask-about-a-trial", [
      ["a.why", "</textarea><script>alert(1)</script>"],
    ]);
    expect(redrawn.status).toBe(422);
    const html = await redrawn.text();
    expect(html).toContain("&lt;/textarea&gt;&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>alert(1)");
  });

  it("draws a paragraph's links of http, https and mailto only", async () => {
    const { api } = client(
      form({
        questions: {
          items: [
            {
              kind: "paragraph",
              key: "intro",
              content: [
                { type: "text", text: "bad", href: "javascript:alert(1)" },
                { type: "text", text: "good", href: "https://gym.example/terms" },
              ],
            },
          ],
        },
      }),
    );
    const html = await (await get("/f/ask-about-a-trial", api)).text();
    expect(html).not.toContain("javascript:");
    expect(html).toContain(
      '<a href="https://gym.example/terms" rel="noopener noreferrer nofollow">good</a>',
    );
  });

  it("a reload after a link's send shows the thanks: the host's stored reply answers", async () => {
    // With a name in two boxes, which the replay must join as the first send did.
    const items = form().questions.items.map((item) =>
      item.key === "name" ? { ...item, map: { to: "person", field: "name" } } : item,
    );
    const linked = form({
      turnstile: false,
      shown: null,
      questions: { items } as unknown as OpenedForm["questions"],
    });
    const sent: { input: unknown; key: string | undefined }[] = [];
    let used = false;
    const api: FormPageClient = {
      async call(name, input, options) {
        if (name === "x.forms.form") {
          if (used) {
            throw Object.assign(new Error("This link cannot be used"), {
              code: "tool_failed",
              details: { code: "not_found", details: { rule: "personal_link" } },
            });
          }
          return linked as never;
        }
        sent.push({ input, key: options?.idempotencyKey });
        used = true;
        return { received: true } as never;
      },
    };
    const page = await (await get(`/form?t=${TOKEN}`, api)).text();
    const fields: [string, string][] = [
      ...hidden(page),
      ["a.name", "Ada"],
      ["a.name", "Lovelace"],
      ["a.email", "ada@example.com"],
    ];
    expect((await post("/form", fields, api)).status).toBe(200);
    expect(sent[0]?.input).toMatchObject({ answers: { name: "Ada Lovelace" } });
    const again = await post("/form", fields, api);
    expect(again.status).toBe(200);
    expect(await again.text()).toContain("Your answers were sent");
    // The same answers under the same key: what the host answers from its store.
    expect(sent).toHaveLength(2);
    expect(sent[1]).toEqual(sent[0]);
    // A link used some other way (the host refuses this send too): the plain answer.
    const other: FormPageClient = {
      async call() {
        throw Object.assign(new Error("This link cannot be used"), {
          code: "tool_failed",
          details: { code: "not_found", details: { rule: "personal_link" } },
        });
      },
    };
    const refused = await post("/form", fields, other);
    expect(refused.status).toBe(404);
    expect(await refused.text()).toContain("This link cannot be used");
  });
});
