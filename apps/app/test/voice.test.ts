// Voice (ADR 0349): the settings, with the stand-in speech providers (AI_FAKE_VOICE). The call
// itself is off between stage 72 step 3 and step 6 (voice.ts, VOICE_CALLS): it reports off and a
// call socket is refused.
import type { Principal } from "@composable-os/auth";
import { invokeByName, resolveActingUser, type VoicePrefs } from "@composable-os/core";
import { env } from "@composable-os/db/testing/env";
import { describe, expect, it, vi } from "vitest";
import { aiContextFor } from "../src/server/ai.ts";
import type { AssistantHttpEnv } from "../src/server/assistant/http.ts";
import { THREAD_CLOSE } from "../src/server/assistant/hub.ts";
import { speechProviders, VOICE_CALLS, voiceContextFor } from "../src/server/assistant/voice.ts";
import { openWindow } from "./assistant-helpers.ts";

const appEnv = env as unknown as AssistantHttpEnv;
const db = env.DB;

let n = 0;
async function member() {
  n += 1;
  const principal: Principal = {
    userId: `voice-${Date.now()}-${n}`,
    email: `voice-${Date.now()}-${n}@example.com`,
    name: `Voice tester ${n}`,
    roles: [],
  };
  const user = await resolveActingUser(db, principal);
  return { principal, user };
}

type User = Awaited<ReturnType<typeof member>>["user"];

function as(user: User) {
  return {
    actor: "human" as const,
    user,
    origin: { surface: "ui" as const },
    db,
    ...voiceContextFor(appEnv as never, db),
  };
}

describe("voice calls", () => {
  // Stage 72 step 3: the thread left its Durable Object, whose voice mixin took the call; step 6
  // brings the call back on Node, with the cases this file had for it (a spoken turn in the one
  // thread, what was heard, usage, erase, call limits, dictation).
  it("reports off and refuses a call socket until a host takes calls", async () => {
    const { principal, user } = await member();
    expect(VOICE_CALLS).toBe(false);
    const ops = { actor: "human" as const, user, origin: { surface: "ui" as const }, db };
    const prefs = (await invokeByName(
      "voice.prefs.get",
      { deviceId: "desk-device-1" },
      { ...ops, ...aiContextFor(appEnv as never, db) },
    )) as VoicePrefs;
    expect(prefs.available).toBe(false);
    const call = await openWindow(principal, { path: "/api/assistant/socket?call=talk" });
    await vi.waitFor(() => expect(call.closed?.code).toBe(THREAD_CLOSE.refused));
  });
});

describe("voice settings", () => {
  const desk = "desk-device-1";
  const phone = "phone-device-1";
  const prefs = (user: User, deviceId: string) =>
    invokeByName("voice.prefs.get", { deviceId }, as(user)) as Promise<VoicePrefs>;

  it("needs a voice and mode at first setup", async () => {
    const { user } = await member();
    await expect(
      invokeByName("voice.prefs.update", { deviceId: desk, deviceLabel: "Mac" }, as(user)),
    ).rejects.toThrow("First setup");
  });

  it("seeds every device from first setup; a later change sticks to its device", async () => {
    const { user } = await member();
    expect((await prefs(user, desk)).configured).toBe(false);
    const voiceId = (await prefs(user, desk)).voices[0]?.id as string;
    await invokeByName(
      "voice.prefs.update",
      { deviceId: desk, deviceLabel: "Mac", voiceId, mode: "hands_free" },
      as(user),
    );
    expect(await prefs(user, phone)).toMatchObject({ configured: true, mode: "hands_free" });
    await invokeByName(
      "voice.prefs.update",
      { deviceId: phone, deviceLabel: "iPhone", mode: "push_to_talk" },
      as(user),
    );
    expect((await prefs(user, phone)).mode).toBe("push_to_talk");
    const desktop = await prefs(user, desk);
    expect(desktop.mode).toBe("hands_free");
    expect(desktop.defaultMode).toBe("hands_free");
    expect(desktop.devices.map((d) => [d.label, d.mode, d.thisDevice]).sort()).toEqual([
      ["Mac", "hands_free", true],
      ["iPhone", "push_to_talk", false],
    ]);
    expect((await prefs(user, "new-device-9")).mode).toBe("hands_free");
  });

  it("refuses a speed the provider cannot do, and says so in its capability flag", async () => {
    const { user } = await member();
    const before = await prefs(user, desk);
    expect(before.supportsSpeed).toBe(false);
    await expect(
      invokeByName(
        "voice.prefs.update",
        { deviceId: desk, deviceLabel: "Mac", speed: 1.2 },
        as(user),
      ),
    ).rejects.toThrow("no speed");
  });

  it("is off until AI_KEY_ASSEMBLYAI is set", async () => {
    expect(speechProviders({})).toBeNull();
    expect(voiceContextFor({}, db)).toEqual({});
    expect(speechProviders({ AI_KEY_ASSEMBLYAI: "k" })).not.toBeNull();
    const { user } = await member();
    const off = { ...as(user), voice: undefined };
    expect(
      ((await invokeByName("voice.prefs.get", { deviceId: desk }, off)) as VoicePrefs).available,
    ).toBe(false);
    await expect(
      invokeByName("voice.prefs.update", { deviceId: desk, deviceLabel: "Mac" }, off),
    ).rejects.toThrow("not switched on");
  });

  it("previews a voice as a WAV file", async () => {
    const { user } = await member();
    const voiceId = (await prefs(user, desk)).voices[0]?.id as string;
    const out = (await invokeByName("voice.preview", { voiceId }, as(user))) as { audio: string };
    expect(atob(out.audio).startsWith("RIFF")).toBe(true);
  });
});
