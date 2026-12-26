// A chat's messages on the phone: kept with no signal, sent once, dropped at sign-out, and only a
// real web address opens.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  CHAT_RETRY_MS,
  chatKey,
  chatPieces,
  createChatOutbox,
  forgetChats,
  keepSending,
  memoryStorage,
} from "../src/chats.ts";
import { ApiError, NetworkError } from "../src/index.ts";

describe("messages kept until they are sent", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  const message = { chat: "grp_run", words: "I'm in" };

  it("waits with no signal, and sends once under one name when it is back", async () => {
    let signal = false;
    const sent: unknown[] = [];
    const outbox = createChatOutbox({
      person: "per_priya",
      send: {
        group: async (one) => {
          if (!signal) throw new NetworkError("offline");
          sent.push(one);
        },
      },
    });
    const stop = keepSending(outbox);
    await outbox.ready();
    const key = chatKey();
    await outbox.add("group", message, key);
    await vi.advanceTimersByTimeAsync(CHAT_RETRY_MS * 2);
    expect(sent).toEqual([]);
    expect(outbox.entries()).toHaveLength(1);
    signal = true;
    await vi.advanceTimersByTimeAsync(CHAT_RETRY_MS * 3);
    expect(sent).toEqual([{ ...message, key }]);
    expect(outbox.entries()).toEqual([]);
    stop();
  });

  it("keeps a refused one with why, and tries it no more by itself", async () => {
    const send = vi.fn(async () => {
      throw new ApiError("invalid_input", "Change this before you send it", 422);
    });
    const outbox = createChatOutbox({ person: "per_priya", send: { group: send } });
    const stop = keepSending(outbox);
    await outbox.ready();
    await outbox.add("group", message, chatKey());
    await vi.advanceTimersByTimeAsync(CHAT_RETRY_MS * 4);
    expect(send).toHaveBeenCalledTimes(1);
    expect(outbox.entries()[0]?.refusal).toBeTruthy();
    stop();
  });

  it("belongs to one person, and goes from the phone when they sign out", async () => {
    const storage = memoryStorage();
    const none = {
      group: async () => {
        throw new NetworkError("offline");
      },
    };
    const priya = createChatOutbox({ person: "per_priya", storage, send: none });
    await priya.ready();
    await priya.add("group", message, chatKey());
    const dana = createChatOutbox({ person: "per_dana", storage, send: none });
    await dana.ready();
    expect(dana.entries()).toEqual([]);
    await forgetChats(priya);
    const again = createChatOutbox({ person: "per_priya", storage, send: none });
    await again.ready();
    expect(again.entries()).toEqual([]);
  });
});

it("chatPieces opens web addresses, without the sentence's full stop, and nothing else", () => {
  expect(chatPieces("Here: https://kestrel.example/run.")).toEqual([
    { words: "Here: " },
    { words: "https://kestrel.example/run", url: "https://kestrel.example/run" },
    { words: "." },
  ]);
  for (const said of ["javascript:alert(1)", "file:///etc/hosts", "tel:000", "http://localhost"]) {
    expect(chatPieces(said)).toEqual([{ words: said }]);
  }
});
