// Code asks for a model role ("fast", "deep"), never a model (ADR 0009): a client's admin chooses
// which model a role is, and a model that is retired is changed in one place.
import ts from "typescript";

export const why =
  "Ask for a model role: the ids are in packages/core/src/ai/roles.ts, where an admin's choice is read (ADR 0009).";

const CODE =
  /^(?:packages|apps)\/[\w-]+\/(?:src|node)\/|^(?:packs|blocks|products|hosts|templates)\//;
const NOT_READ =
  /(?:^|\/)(?:test|tests|testing|e2e|generated)\/|\.(?:test|spec|gen|d)\.[cm]?[jt]sx?$/;
/** Where a model is named on purpose. */
const NAMED = [
  "packages/core/src/ai/roles.ts", // the roles themselves
  "packages/core/src/judge/", // the judge is one pinned model, calibrated (ADR 0230)
  "packages/agent-voice/src/", // the speech provider's own adapter
];

/** A vendor's id for a model, whole: "gpt-5", "openai/gpt-5", "@cf/meta/…", "us.anthropic.…". */
export const MODEL_ID = new RegExp(
  `^(?:${[
    "@cf\\/\\S+",
    // A name of its own, alone or behind its vendor's ("openai/gpt-5").
    "(?:[a-z-]+\\/)?(?:gpt-(?:\\d|oss)|o\\d(?:-|$)|claude-(?:[a-z]+-)?\\d|claude-(?:opus|sonnet|haiku|instant)|gemini-(?:\\d|flash|pro)|grok-\\d|kimi-|glm-\\d|command-(?:a|r)(?:-|$)|codestral-|whisper-\\d|deepseek-(?:chat|flash|pro|reasoner|r\\d|v\\d)|llama-?\\d|mistral-(?:large|small|medium|\\d)|qwen-?\\d)\\S*",
    // A Bedrock id: the vendor's, then the model's, then a version ("us.amazon.nova-pro-v1:0").
    "(?:[a-z]+\\.)?(?:anthropic|amazon|meta|cohere|deepseek|mistral|moonshotai|openai|qwen|zai)\\.(?:[\\w.-]*(?:v\\d|\\d+b)[\\w.:-]*|claude-\\S+|ergo-\\S+|nova-\\S+|titan-\\S+|gpt-\\S+|glm-\\S+|kimi-\\S+)",
    "text-embedding-\\S+",
    "universal-streaming\\S*",
    "assemblyai-tts\\S*",
  ].join("|")})$`,
);

const MAYBE =
  /@cf\/|gpt-|["'`/]o\d|claude-|gemini-|deepseek|llama|mistral|qwen|grok-|kimi-|glm-|command-|codestral-|whisper-|anthropic\.|amazon\.|meta\.|cohere\.|openai\.|text-embedding|universal-streaming|assemblyai-tts/;

export function modelIdsIn(file, source) {
  if (!MAYBE.test(source)) return [];
  const tree = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const found = [];
  const visit = (node) => {
    // A template's start, with a version where its first value goes: `gpt-${version}`.
    const id = ts.isStringLiteralLike(node)
      ? node.text
      : ts.isTemplateExpression(node)
        ? `${node.head.text}0`
        : null;
    if (id !== null && MODEL_ID.test(id))
      found.push({
        line: tree.getLineAndCharacterOfPosition(node.getStart()).line + 1,
        say: `names the model ${node.getText()}`,
      });
    ts.forEachChild(node, visit);
  };
  visit(tree);
  return found;
}

export function find({ files, read }) {
  return files
    .filter(
      (file) =>
        /\.[cm]?[jt]sx?$/.test(file) &&
        CODE.test(file) &&
        !NOT_READ.test(file) &&
        !NAMED.some((place) => file.startsWith(place)),
    )
    .flatMap((file) => modelIdsIn(file, read(file)).map((one) => ({ file, ...one })));
}
