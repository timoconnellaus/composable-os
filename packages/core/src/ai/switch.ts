// The AI switch (ADR 1800): COS_AI in the environment turns every AI feature off. It is the
// operator's, per client (`cos client setting set <id> COS_AI off`) or the deployment's: a live
// fleet is off unless a client's own setting says on. No operation changes it.
//
// Every call to an AI provider is decided in three places, and each asks `aiOff`: the model runner
// (client.ts), the judge (judge/jev.ts) and the app's speech providers.
//
// Free of Worker-only imports: judge/jev.ts is run in plain Node by the evals.

export interface AiSwitchEnv {
  /** "off": no AI here. "on" or none: AI as it is configured. Anything else counts as off. */
  COS_AI?: string | undefined;
}

/** What a request to an AI feature is answered with while the switch is off. */
export const AI_OFF_MESSAGE = "AI is turned off here";

/**
 * Whether the switch is off. A value that is neither "on" nor "off" counts as off, so a typo never
 * sends anything to a provider.
 */
export function aiOff(env: AiSwitchEnv): boolean {
  const value = env.COS_AI?.trim().toLowerCase();
  return Boolean(value) && value !== "on";
}
