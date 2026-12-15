// The residency statement (ADR 1310 decision 10; stages 70 and 71): what we store stays in
// Sydney, and this names every outside service that is on for a client, where it runs and what
// passes through it. "On" is read from the client's own settings: a role resolved to a model whose
// provider is ready, a key the operator set, a widget's secret, a video provider configured.
// Nothing here is stored; `residency.get` builds it on every call.
import { type AiEnv, bedrockOn, providerStatus } from "./ai/client.ts";
import {
  MODEL_ROLES,
  type ModelRef,
  type ModelRole,
  PROVIDER_INFO,
  PROVIDERS,
  type ProviderId,
  type ResolvedRole,
  routeOf,
} from "./ai/roles.ts";

/** Where everything the host stores is kept: the box, its backups and the files bucket. */
export const STORED_IN = "Sydney (ap-southeast-2)";

/** One outside service that is on. */
export interface OutsideService {
  /** Its name: "Amazon Bedrock, US profile", "AssemblyAI", "Cloudflare Turnstile". */
  service: string;
  /** Where it runs, in words. */
  where: string;
  /** What passes through it, or is kept there. */
  carries: string;
  /** Why it is on: the roles that use it, or the setting that turns it on. */
  because: string;
}

export interface ResidencyInput {
  /** The client's roles, resolved (shipped defaults, deploy config, admin overrides). */
  roles: Record<ModelRole, ResolvedRole>;
  /** The AI part of the environment, with "set" for each key (`aiEnvView`). */
  aiEnv: AiEnv;
  /** Whether a real video provider (Cloudflare Stream) is configured, not the fake. */
  video: boolean;
}

/** The models a role may call: its model and its fallback. */
function refsOf(role: ResolvedRole): ModelRef[] {
  return role.fallback ? [role, role.fallback] : [role];
}

/** Whether a provider answers here: Bedrock on (not the stand-ins), or a key the operator set. */
function providerOn(env: AiEnv, provider: ProviderId): boolean {
  if (provider === "bedrock") return bedrockOn(env);
  return providerStatus(env, provider).ready;
}

function rolesText(roles: readonly ModelRole[]): string {
  return roles.length === 1 ? `the ${roles[0]} role` : `the ${roles.join(", ")} roles`;
}

/** Every outside service that is on, in a fixed order: models, speech, the judge, the rest. */
export function outsideServices(input: ResidencyInput): OutsideService[] {
  const { roles, aiEnv } = input;
  const out: OutsideService[] = [];
  const usedBy = new Map<string, ModelRole[]>();
  const use = (key: string, role: ModelRole) => {
    const list = usedBy.get(key) ?? [];
    if (!list.includes(role)) list.push(role);
    usedBy.set(key, list);
  };
  for (const role of MODEL_ROLES) {
    for (const ref of refsOf(roles[role])) {
      if (!providerOn(aiEnv, ref.provider)) continue;
      if (ref.provider === "bedrock") {
        // The Australian profile and the model in Sydney stay in Australia; only the US leaves.
        if (routeOf(ref)?.profile === "US") use("bedrock-us", role);
      } else {
        use(ref.provider, role);
      }
    }
  }
  const bedrockUs = usedBy.get("bedrock-us");
  if (bedrockUs) {
    out.push({
      service: "Amazon Bedrock, US profile",
      where: "the United States",
      carries: "the prompts and replies of each call; Bedrock keeps neither",
      because: `${rolesText(bedrockUs)} use a model Bedrock offers only through its US profile`,
    });
  }
  for (const provider of PROVIDERS) {
    if (provider === "bedrock" || !providerOn(aiEnv, provider)) continue;
    const info = PROVIDER_INFO[provider];
    const roleList = usedBy.get(provider);
    const speech = provider === "assemblyai";
    out.push({
      service: info.label,
      where: speech ? "the United States" : "where the provider runs it, outside Australia",
      carries: speech
        ? "the audio of a voice conversation and the words spoken back"
        : "the prompts and replies of each call, as the provider's terms allow",
      because: roleList
        ? `the operator set its key (${info.secretName}), and ${rolesText(roleList)} use it`
        : `the operator set its key (${info.secretName}); no role uses it yet`,
    });
  }
  if (aiEnv.TYPESAFE_API_KEY) {
    out.push({
      service: "TypeSafe (the judge)",
      where: "the United States",
      carries: "the questions the judge is asked, with the record content its placements send",
      because: "the operator set its key (TYPESAFE_API_KEY)",
    });
  }
  if (aiEnv.TURNSTILE_SECRET_KEY) {
    out.push({
      service: "Cloudflare Turnstile",
      where: "Cloudflare's network",
      carries: "a visitor's address and browser, when they send a public form; it keeps no record",
      because: "the client's Turnstile keys are set, so public forms are open",
    });
  }
  if (input.video) {
    out.push({
      service: "Cloudflare Stream",
      where: "Cloudflare's network",
      carries: "the videos and captions uploaded, kept there until deleted",
      because: "video is set up here",
    });
  }
  return out;
}
