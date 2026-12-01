// Server-sent events from a turn's response (the assistant's and the builder's chats): each
// frame's `data:` line, parsed, handed to `onEvent` in order.
import type { AssistantEvent } from "@composable-os/core/client";

/** Reads server-sent events from a response body, calling `onEvent` for each. */
export async function readStream(response: Response, onEvent: (event: AssistantEvent) => void) {
  const reader = response.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let index = buffer.indexOf("\n\n");
    while (index >= 0) {
      const frame = buffer.slice(0, index);
      buffer = buffer.slice(index + 2);
      const data = frame.split("\n").find((l) => l.startsWith("data: "));
      if (data) onEvent(JSON.parse(data.slice(6)) as AssistantEvent);
      index = buffer.indexOf("\n\n");
    }
  }
}

/** A refused request's message, from its `{ error: { message } }` body. */
export async function problemOf(response: Response, who: string): Promise<string> {
  try {
    const body = (await response.json()) as { error?: { message?: string } };
    return body.error?.message ?? `${who} answered ${response.status}`;
  } catch {
    return `${who} answered ${response.status}`;
  }
}
