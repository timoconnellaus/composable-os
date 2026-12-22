// The server side of a call (stage 72 step 6): the wire the browser's VoiceClient expects, with the
// stand-in providers and a host that answers every spoken message with one sentence.
import { describe, expect, it } from "vitest";
import { fakeSpeechProviders } from "../src/fake.ts";
import { type VoiceCallPlan, VoiceCalls, type VoiceHost, type VoiceSocket } from "../src/index.ts";

interface Frame {
  type: string;
  status?: string;
  text?: string;
  turn?: number;
}

function line(id = "s1") {
  const frames: Frame[] = [];
  let audio = 0;
  const socket: VoiceSocket = {
    id,
    send: (text) => frames.push(JSON.parse(text) as Frame),
    sendBinary: (data) => {
      audio += data.byteLength;
    },
  };
  const until = async (test: (f: Frame) => boolean) => {
    for (let i = 0; i < 500; i++) {
      const found = frames.find(test);
      if (found) return found;
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    throw new Error(`timed out: ${JSON.stringify(frames.slice(-5))}`);
  };
  return { socket, frames, until, audio: () => audio };
}

function host(plan: VoiceCallPlan | null) {
  const said: string[] = [];
  const played: number[] = [];
  const voiceHost: VoiceHost = {
    planVoiceCall: async () => plan,
    async startSpokenTurn(_socket, text) {
      said.push(text);
      async function* reply() {
        yield "Sure, I can do that for you. ";
        yield "It is done now.";
      }
      return { turn: said.length, text: reply() };
    },
    stopSpokenTurn() {},
    recordPlayout: (turn) => {
      played.push(turn);
    },
    recordVoiceUsage() {},
  };
  return { voiceHost, said, played };
}

const plan = (): VoiceCallPlan => ({ providers: fakeSpeechProviders(), voiceId: "fake-ada" });
const send = (calls: VoiceCalls, socket: VoiceSocket, frame: unknown) =>
  calls.message(socket, JSON.stringify(frame));

describe("a voice call on the host's socket", () => {
  it("greets, starts, speaks a reply and says which turn the audio is for", async () => {
    const calls = new VoiceCalls();
    const s = line();
    const h = host(plan());
    calls.open(s.socket, "talk", h.voiceHost);
    expect(s.frames.slice(0, 2)).toEqual([
      { type: "welcome", protocol_version: 1 },
      { type: "status", status: "idle" },
    ]);
    send(calls, s.socket, { type: "start_call" });
    await s.until((f) => f.type === "audio_config");
    await s.until((f) => f.status === "listening");
    send(calls, s.socket, { type: "voice.facts", canSeeCards: false });
    send(calls, s.socket, { type: "voice.fake_say", text: "do the thing" });
    expect((await s.until((f) => f.type === "voice.reply")).turn).toBe(1);
    await s.until((f) => f.type === "transcript_end");
    expect(h.said).toEqual(["do the thing"]);
    expect(s.audio()).toBeGreaterThan(0);
    send(calls, s.socket, { type: "voice.played", turn: 1, playedMs: 100_000 });
    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(h.played).toEqual([1]);
    calls.close(s.socket);
    expect(calls.size).toBe(0);
  });

  it("refuses a call the host has no plan for, and goes back to idle", async () => {
    const calls = new VoiceCalls();
    const s = line();
    calls.open(s.socket, "talk", host(null).voiceHost);
    send(calls, s.socket, { type: "start_call" });
    await s.until((f) => f.type === "error");
    expect(s.frames.at(-1)).toEqual({ type: "status", status: "idle" });
  });

  it("lets the newest device take over the talking", async () => {
    const calls = new VoiceCalls();
    const desk = line("desk");
    const phone = line("phone");
    calls.open(desk.socket, "talk", host(plan()).voiceHost);
    calls.open(phone.socket, "talk", host(plan()).voiceHost);
    send(calls, desk.socket, { type: "start_call" });
    await desk.until((f) => f.status === "listening");
    const before = desk.frames.length;
    send(calls, phone.socket, { type: "start_call" });
    await phone.until((f) => f.status === "listening");
    expect(desk.frames.slice(before)).toContainEqual({ type: "status", status: "idle" });
  });
});
