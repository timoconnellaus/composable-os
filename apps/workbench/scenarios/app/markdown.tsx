import { useState } from "react";
import { Markdown, MarkdownEditor } from "#/components/markdown";
import { definePart } from "../../src/define.ts";
import { Act } from "../../src/fake/act.tsx";

const NOTE = `## Shoulder plan

Jordan's left shoulder is tight overhead. Until the physio clears it:

- Landmine press instead of strict press
- **No kipping**, no butterfly
- Half-kneeling press from week 3

1. Warm up with band dislocates
2. Then wall slides, 2 × 10

> Ask about sleep on Mondays: a bad week shows in grip strength first.

See the [physio's letter](https://example.com/letters/jordan) and \`programme v2\`.`;

const CODE = `The import failed on this row:

\`\`\`
{"given_name":"Jordan","family_name":"Lee","email":"jordan.lee@example.com","membership":"Unlimited classes plus open gym and the recovery suite","started":"2026-01-12T00:00:00.000Z","notes":null}
\`\`\`

and \`https://example.com/a/very/long/inline/code/span/that/does/not/break/anywhere/at/all\` too.`;

const LINKS = `Links: [booking page](https://example.com/book), a bare one https://example.com/referrals/2026/march/a-very-long-campaign-name-that-goes-on-and-on?utm_source=newsletter&utm_medium=email and an email <mailto:desk@example.com>.`;

const IMAGES = `Before and after the rings block:

![Jordan at the rings](/api/media/med-rings?w=320)

![Team photo](/api/media/med-team?w=320)`;

function Editor({ initial, preview }: { initial: string; preview?: boolean }) {
  const [value, setValue] = useState(initial);
  const editor = <MarkdownEditor label="Coach's notes" value={value} onChange={setValue} />;
  return (
    <div className="max-w-xl p-4">
      {preview ? <Act steps={[{ click: '[role="tab"]', text: "Preview" }]}>{editor}</Act> : editor}
    </div>
  );
}

const shown = (text: string, noImages?: boolean) => () => (
  <div className="max-w-xl p-4">
    <Markdown {...(noImages ? { noImages } : {})}>{text}</Markdown>
  </div>
);

export default definePart({
  name: "Markdown / MarkdownEditor",
  source: "apps/app/src/components/markdown.tsx",
  category: "Fields and editing",
  scenarios: {
    "Headings, lists, a quote": shown(NOTE),
    "Long code": shown(CODE),
    Links: shown(LINKS),
    Images: {
      render: shown(IMAGES),
      note: "Images load from wherever the text points.",
    },
    "Images dropped (a model's text)": shown(IMAGES, true),
    "Editor: empty": () => <Editor initial="" />,
    "Editor: writing": () => <Editor initial={NOTE} />,
    "Editor: preview": () => <Editor initial={NOTE} preview />,
    "Editor: preview of nothing": () => <Editor initial="" preview />,
  },
});
