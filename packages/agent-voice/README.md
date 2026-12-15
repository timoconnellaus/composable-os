# @composable-os/agent-voice

Voice for an assistant, as [ADR 0349](../../docs/adr/0349-voice-on-agents-voice.md) describes:

- `.`: `VoiceCalls`, the server side of a call on the host's own socket (stage 72 step 6): it
  relays the browser's audio to speech-to-text, puts the host's own turn engine in the middle,
  speaks the reply a sentence at a time, and works out what was heard; speech-to-text and
  text-to-speech provider interfaces; the AssemblyAI providers; playout truth (what was actually
  heard); choosing what gets said.
- `./client` and `./react`: the browser's call, with barge-in and played milliseconds, and the
  `useVoiceChat` and `useDictation` hooks.
- `./text`: the pure text helpers, without any audio code.
- `./fake`: stand-in providers for tests and local e2e.

The wire is the Agents SDK's voice protocol (`agents` 0.33.0), unchanged. The SDK itself was
removed in stage 72 step 6: its browser `VoiceClient` and the protocol's types are vendored in
`src/vendor` (MIT, see `src/vendor/LICENSE` and `UPSTREAMS.md`), and its sentence chunking is
ported in `src/sentences.ts`.

Part of the assistant packages described in
[ADR 0350](../../docs/adr/0350-agent-package-boundary.md). MIT licensed (see `LICENSE`), unlike the
rest of the repository. It may import only other `@composable-os/agent-*` packages, `zod`, `ai`
and React (as a peer); `pnpm lint` checks this.
