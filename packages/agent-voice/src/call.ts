// Voice calls on the host's own sockets (ADR 0349; stage 72 step 6, ADR 1310): the server side of
// the voice protocol the browser's `VoiceClient` speaks (src/vendor/client.ts), in place of the
// Agents SDK's `withVoice` mixin, which needed an `Agent` under it. The host holds the socket and
// hands its messages here; this relays the audio to the speech providers (AssemblyAI, ADR 0349),
// starts the host's own turn for what was said, picks what of the reply is said, speaks it a
// sentence at a time, works out what was heard from the browser's report, and counts usage.
// Dictation is a call that types instead of talks. Nothing is stored here: the thread is the
// record.
//
// The wire is the SDK's, unchanged, so the browser code does not change: the client sends `hello`,
// `start_call`, `end_call`, `interrupt` and its audio as binary frames, plus this package's
// `voice.*` frames (protocol.ts); the server sends `welcome`, `status`, `audio_config`,
// `transcript*`, `playback_interrupt`, `error`, the reply's audio as binary frames, and
// `voice.reply` and `dictation.final`.
import { type Playout, playoutFor, type SpokenSegment } from "./playout.ts";
import type { CallKind, VoiceClientFrame, VoiceFacts, VoiceServerFrame } from "./protocol.ts";
import type {
  SpeechProviders,
  SpeechSession,
  SpeechToTextSession,
  SpeechUsage,
} from "./providers.ts";
import { SentenceChunker } from "./sentences.ts";
import { type SpeechMode, SpeechPicker, toSpeech } from "./speech-text.ts";
import { VOICE_PROTOCOL_VERSION, type VoiceServerMessage } from "./vendor/types.ts";

/** How one call runs, decided by the host when it starts. */
export interface VoiceCallPlan {
  providers: SpeechProviders;
  voiceId: string;
  speed?: number | undefined;
  /** When set, overrides the display fact: a stated preference for how much to read out. */
  readOut?: SpeechMode | undefined;
}

/** A turn the host started for a spoken message. */
export interface SpokenTurn {
  turn: number;
  /** The reply's text as it streams. Ends when the turn does. */
  text: AsyncIterable<string>;
}

/** The little of a server-side socket a call uses. */
export interface VoiceSocket {
  /** Unique among the sockets of one `VoiceCalls`. */
  readonly id: string;
  send(text: string): void;
  sendBinary(data: ArrayBuffer): void;
}

/** The hooks the host implements, for the socket's person and thread. */
export interface VoiceHost {
  /** Who may call, and how. Null refuses the call. */
  planVoiceCall(socket: VoiceSocket, kind: CallKind): Promise<VoiceCallPlan | null>;
  /** Runs the person's spoken words through the normal turn engine. */
  startSpokenTurn(
    socket: VoiceSocket,
    text: string,
    facts: VoiceFacts,
    mode: SpeechMode,
  ): Promise<SpokenTurn>;
  /** The person spoke over a reply that is still being written. */
  stopSpokenTurn(turn: number): void;
  /** What was heard of a turn's reply. */
  recordPlayout(turn: number, playout: Playout): void | Promise<void>;
  /** Logs usage (ADR 0349): the host counts the providers' use itself. */
  recordVoiceUsage(socket: VoiceSocket, usage: SpeechUsage): void | Promise<void>;
}

/**
 * AssemblyAI bills a stream for as long as its socket is open, heard or not, so an abandoned tab
 * must not hold a call open. Nothing said for this long ends the call.
 */
export const SILENCE_LIMIT_MS = 5 * 60_000;
/** The longest one call runs, however much is said. */
export const CALL_LIMIT_MS = 60 * 60_000;

/** The audio the browser is told to expect: what AssemblyAI-TTS-1 sends, unchanged. */
const OUTPUT = { format: "pcm16", sampleRate: 24_000 } as const;
/** Audio kept while a call starts (the SDK's limit: 30 s of 16 kHz 16-bit mono). */
const MAX_EARLY_AUDIO_BYTES = 960_000;

interface Reply {
  turn: number;
  picker: SpeechPicker;
  segments: SpokenSegment[];
  firstAudioAt: number | null;
}

interface Call {
  kind: CallKind;
  plan: VoiceCallPlan;
  transcriber: SpeechToTextSession | null;
  speech: SpeechSession | null;
  reply: Reply | null;
  /** The spoken turn in progress: aborted by barge-in, a new utterance or the call ending. */
  pipeline: AbortController | null;
  callLimit: ReturnType<typeof setTimeout> | null;
  silenceLimit: ReturnType<typeof setTimeout> | null;
}

/** One voice socket. */
interface Line {
  socket: VoiceSocket;
  kind: CallKind;
  host: VoiceHost;
  /** The latest display fact: it can arrive before the call has started. */
  facts: VoiceFacts | null;
  /** Set while the call is being started. */
  starting: symbol | null;
  call: Call | null;
  /** Audio that came while the call was starting. */
  early: ArrayBuffer[];
  earlyBytes: number;
}

async function* spoken(source: AsyncIterable<string>, picker: SpeechPicker) {
  for await (const delta of source) {
    const out = picker.push(delta);
    if (out) yield out;
  }
  const rest = picker.end();
  if (rest) yield rest;
}

/** Starts a sentence's speech at once, so the next is ready when the one before has played. */
function eager<T>(source: AsyncIterable<T>): AsyncIterable<T> {
  const items: T[] = [];
  let done = false;
  let failed: { error: unknown } | null = null;
  let wake: (() => void) | null = null;
  const notify = () => {
    const resolve = wake;
    wake = null;
    resolve?.();
  };
  (async () => {
    try {
      for await (const item of source) {
        items.push(item);
        notify();
      }
    } catch (error) {
      failed = { error };
    } finally {
      done = true;
      notify();
    }
  })();
  return {
    async *[Symbol.asyncIterator]() {
      let at = 0;
      for (;;) {
        if (at < items.length) {
          yield items[at++] as T;
          continue;
        }
        if (failed) throw (failed as { error: unknown }).error;
        if (done) return;
        await new Promise<void>((resolve) => {
          wake = resolve;
        });
      }
    },
  };
}

/** The voice calls of one person's thread in this process. */
export class VoiceCalls {
  readonly #lines = new Map<string, Line>();
  /** The call that is talking: speech has one voice at a time, across the person's devices. */
  #talking: Line | null = null;
  /** How long a call may run, and how long it may stay silent. */
  limits = { callMs: CALL_LIMIT_MS, silenceMs: SILENCE_LIMIT_MS };

  /** A voice socket opened. */
  open(socket: VoiceSocket, kind: CallKind, host: VoiceHost): void {
    this.#lines.set(socket.id, {
      socket,
      kind,
      host,
      facts: null,
      starting: null,
      call: null,
      early: [],
      earlyBytes: 0,
    });
    this.#send(socket, { type: "welcome", protocol_version: VOICE_PROTOCOL_VERSION });
    this.#send(socket, { type: "status", status: "idle" });
  }

  /** A message on a voice socket: audio, or a frame. */
  message(socket: VoiceSocket, data: string | ArrayBuffer): void {
    const line = this.#lines.get(socket.id);
    if (!line) return;
    if (typeof data !== "string") {
      this.#audio(line, data);
      return;
    }
    let frame: { type?: unknown } & Record<string, unknown>;
    try {
      frame = JSON.parse(data) as typeof frame;
    } catch {
      return;
    }
    switch (frame.type) {
      case "start_call":
        this.#start(line).catch((error: unknown) => {
          console.error("voice: a call could not start", error);
          this.#fail(line, "Voice call failed to start");
        });
        return;
      case "end_call":
        this.#end(line, true);
        return;
      case "interrupt":
        line.call?.pipeline?.abort();
        line.early = [];
        line.earlyBytes = 0;
        this.#send(socket, { type: "status", status: "listening" });
        return;
      default:
        if (typeof frame.type === "string" && frame.type.startsWith("voice.")) {
          this.#voiceFrame(line, frame as unknown as VoiceClientFrame);
        }
    }
  }

  /** The socket closed: the call ends, what was heard is worked out, usage is counted. */
  close(socket: VoiceSocket): void {
    const line = this.#lines.get(socket.id);
    if (!line) return;
    this.#end(line, false);
    this.#lines.delete(socket.id);
  }

  /** Calls open now (tests). */
  get size(): number {
    return this.#lines.size;
  }

  #send(socket: VoiceSocket, frame: VoiceServerMessage | VoiceServerFrame) {
    try {
      socket.send(JSON.stringify(frame));
    } catch {
      // The socket closed under us.
    }
  }

  #audio(line: Line, chunk: ArrayBuffer) {
    const transcriber = line.call?.transcriber;
    if (transcriber) {
      transcriber.feed(chunk);
      return;
    }
    if (!line.starting) return;
    line.early.push(chunk);
    line.earlyBytes += chunk.byteLength;
    while (line.earlyBytes > MAX_EARLY_AUDIO_BYTES && line.early.length > 1) {
      line.earlyBytes -= line.early.shift()?.byteLength ?? 0;
    }
  }

  async #start(line: Line) {
    if (line.call || line.starting) return;
    const token = Symbol(line.socket.id);
    line.starting = token;
    const plan = await line.host.planVoiceCall(line.socket, line.kind);
    if (line.starting !== token) return;
    if (!plan) {
      this.#fail(line, "Voice call was rejected");
      return;
    }
    const call: Call = {
      kind: line.kind,
      plan,
      transcriber: null,
      speech: null,
      reply: null,
      pipeline: null,
      callLimit: null,
      silenceLimit: null,
    };
    line.call = call;
    call.callLimit = setTimeout(() => this.#end(line, true), this.limits.callMs);
    this.#heard(line, call);
    if (line.kind === "talk") {
      // The newest device takes over.
      const talking = this.#talking;
      if (talking && talking !== line) this.#end(talking, true);
      this.#talking = line;
      call.speech = plan.providers.textToSpeech.open({
        voiceId: plan.voiceId,
        speed: plan.speed,
        onSegment: (segment) => {
          if (!call.reply) return;
          call.reply.firstAudioAt ??= Date.now();
          call.reply.segments.push(segment);
        },
      });
    }
    this.#send(line.socket, { type: "audio_config", ...OUTPUT });
    const current = () => line.call === call;
    const transcriber = plan.providers.speechToText.createSession({
      onInterim: (text) => {
        if (current()) this.#send(line.socket, { type: "transcript_interim", text });
      },
      // Barge-in is the first transcribed word (ADR 0349, decision 7).
      onSpeechStart: () => {
        if (!current() || !call.pipeline) return;
        call.pipeline.abort();
        call.pipeline = null;
        this.#send(line.socket, { type: "playback_interrupt" });
        this.#send(line.socket, { type: "status", status: "listening" });
      },
      onUtterance: (transcript) => {
        if (!current()) return;
        this.#send(line.socket, { type: "transcript_interim", text: "" });
        this.#utterance(line, call, transcript).catch((error: unknown) =>
          console.error("voice: a spoken turn failed", error),
        );
      },
      onFatalError: () => {
        if (!current()) return;
        this.#send(line.socket, {
          type: "error",
          message: "Speech recognition connection was lost",
          code: "stt_connection_lost",
          stage: "stt",
          retryable: true,
        });
        this.#end(line, true);
      },
    });
    call.transcriber = transcriber;
    for (const chunk of line.early) transcriber.feed(chunk);
    line.early = [];
    line.earlyBytes = 0;
    line.starting = null;
    try {
      await transcriber.waitUntilReady?.();
    } catch {
      if (!current()) return;
      this.#send(line.socket, {
        type: "error",
        message: "Speech recognition failed to start",
        code: "stt_startup_failed",
        stage: "stt",
        retryable: false,
      });
      this.#end(line, true);
      return;
    }
    if (current()) this.#send(line.socket, { type: "status", status: "listening" });
  }

  /** The call could not start: the browser is told and goes back to idle. */
  #fail(line: Line, message: string) {
    line.starting = null;
    line.early = [];
    line.earlyBytes = 0;
    this.#send(line.socket, { type: "error", message });
    this.#send(line.socket, { type: "status", status: "idle" });
  }

  /** Restarts the silence limit. */
  #heard(line: Line, call: Call) {
    if (call.silenceLimit) clearTimeout(call.silenceLimit);
    call.silenceLimit = setTimeout(() => this.#end(line, true), this.limits.silenceMs);
  }

  /** A finished stretch of speech: dictation goes back to the box; talk starts a turn. */
  async #utterance(line: Line, call: Call, transcript: string) {
    this.#heard(line, call);
    if (call.kind === "dictation") {
      this.#send(line.socket, { type: "dictation.final", text: transcript });
      this.#send(line.socket, { type: "status", status: "listening" });
      return;
    }
    call.pipeline?.abort();
    const controller = new AbortController();
    call.pipeline = controller;
    const { signal } = controller;
    try {
      this.#send(line.socket, { type: "transcript", role: "user", text: transcript });
      this.#send(line.socket, { type: "status", status: "thinking" });
      await this.#settleReply(line, call);
      const facts = line.facts ?? { canSeeCards: true };
      const mode: SpeechMode = call.plan.readOut ?? (facts.canSeeCards ? "short" : "full");
      const picker = new SpeechPicker(mode);
      const turn = await line.host.startSpokenTurn(line.socket, transcript, facts, mode);
      call.reply = { turn: turn.turn, picker, segments: [], firstAudioAt: null };
      this.#send(line.socket, { type: "voice.reply", turn: turn.turn });
      // The person may already have spoken again while the turn was starting.
      if (signal.aborted) line.host.stopSpokenTurn(turn.turn);
      else {
        signal.addEventListener("abort", () => line.host.stopSpokenTurn(turn.turn), {
          once: true,
        });
      }
      await this.#speak(line, call, spoken(turn.text, picker), signal);
      if (!signal.aborted && line.call === call) {
        this.#send(line.socket, { type: "status", status: "listening" });
      }
    } catch (error) {
      if (signal.aborted || line.call !== call) return;
      this.#send(line.socket, {
        type: "error",
        message: error instanceof Error ? error.message.slice(0, 300) : "Voice turn failed",
      });
      this.#send(line.socket, { type: "status", status: "listening" });
    } finally {
      if (call.pipeline === controller) call.pipeline = null;
    }
  }

  /** Streams the reply's words to the browser and speaks them, a sentence at a time. */
  async #speak(line: Line, call: Call, text: AsyncIterable<string>, signal: AbortSignal) {
    const socket = line.socket;
    const chunker = new SentenceChunker();
    let full = "";
    let started = false;
    let pending = "";
    let speaking = false;
    let drained: Promise<void> = Promise.resolve();
    const enqueue = (sentence: string) => {
      const words = toSpeech(sentence);
      const speech = call.speech;
      if (!words || !speech || signal.aborted) return;
      const audio = eager(speech.synthesizeStream(words, signal));
      drained = drained.then(async () => {
        try {
          for await (const chunk of audio) {
            if (signal.aborted) return;
            if (!speaking) {
              speaking = true;
              this.#send(socket, { type: "status", status: "speaking" });
            }
            try {
              socket.sendBinary(chunk);
            } catch {
              // The socket closed under us.
            }
          }
        } catch (error) {
          if (signal.aborted) return;
          console.warn("voice: a sentence could not be spoken", error);
          this.#send(socket, { type: "error", message: "Speech failed for a sentence" });
        }
      });
    };
    for await (const delta of text) {
      if (signal.aborted) break;
      full += delta;
      let out = delta;
      if (!started) {
        pending += delta;
        if (!pending.trim()) continue;
        this.#send(socket, { type: "transcript_start", role: "assistant" });
        started = true;
        out = pending;
        pending = "";
      }
      this.#send(socket, { type: "transcript_delta", text: out });
      for (const sentence of chunker.add(delta)) enqueue(sentence);
    }
    if (!signal.aborted) for (const sentence of chunker.flush()) enqueue(sentence);
    if (started) this.#send(socket, { type: "transcript_end", text: full });
    await drained;
  }

  #voiceFrame(line: Line, frame: VoiceClientFrame) {
    const call = line.call;
    switch (frame.type) {
      case "voice.facts":
        line.facts = { canSeeCards: frame.canSeeCards === true, context: frame.context };
        return;
      case "voice.played":
        if (call?.reply?.turn === frame.turn && Number.isFinite(frame.playedMs)) {
          this.#settleReply(line, call, Math.max(0, frame.playedMs)).catch((error: unknown) =>
            console.error("voice: could not store the playout", error),
          );
        }
        return;
      case "voice.release":
        call?.transcriber?.endTurn?.();
        return;
      case "voice.fake_say":
        call?.transcriber?.say?.(String(frame.text));
        return;
      default:
        return;
    }
  }

  /** Works out what was heard of the reply and stores it. */
  async #settleReply(line: Line, call: Call, playedMs?: number) {
    const reply = call.reply;
    if (!reply) return;
    call.reply = null;
    const intended = toSpeech(reply.picker.picked);
    if (!intended) return;
    // No report (the socket went): assume it played from the first audio until now.
    const played = playedMs ?? (reply.firstAudioAt === null ? 0 : Date.now() - reply.firstAudioAt);
    await line.host.recordPlayout(reply.turn, playoutFor(reply.segments, played, intended));
    await this.#flushUsage(line, call);
  }

  async #flushUsage(line: Line, call: Call) {
    const heard = call.transcriber?.takeUsage();
    const said = call.speech?.takeUsage();
    const usage: SpeechUsage = {
      audioSeconds: heard?.audioSeconds ?? 0,
      characters: said?.characters ?? 0,
    };
    if (usage.audioSeconds > 0 || usage.characters > 0) {
      await line.host.recordVoiceUsage(line.socket, usage);
    }
  }

  /** Ends the line's call; `tell` sends the browser back to idle (not when the socket went). */
  #end(line: Line, tell: boolean) {
    line.starting = null;
    line.early = [];
    line.earlyBytes = 0;
    const call = line.call;
    if (!call) return;
    line.call = null;
    if (call.callLimit) clearTimeout(call.callLimit);
    if (call.silenceLimit) clearTimeout(call.silenceLimit);
    call.pipeline?.abort();
    call.pipeline = null;
    if (this.#talking === line) this.#talking = null;
    if (tell) this.#send(line.socket, { type: "status", status: "idle" });
    (async () => {
      try {
        await this.#settleReply(line, call);
        await this.#flushUsage(line, call);
      } finally {
        call.transcriber?.close();
        call.speech?.close();
      }
    })().catch((error: unknown) => console.error("voice: could not finish the call", error));
  }
}
