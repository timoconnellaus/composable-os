// What the chats need of the phone (stage 159): somewhere to keep a message until the host has it,
// and sending what waits while the app is open.
//
// One list for the app: it signs in one person at a time, and App.tsx empties it when they sign out
// and before the next one's first read, so nobody sends another's words.
import {
  type ChatOutbox,
  createChatOutbox,
  forgetChats as forget,
  keepSending,
  type SendChat,
  sendPrivate,
} from "@composable-os/client";
import { File, Paths } from "expo-file-system";
import type { HostSession } from "./host.ts";

const FILE = "chats-not-sent";
const file = () => new File(Paths.document, `${FILE}.json`);

let kept: ChatOutbox | null = null;

/** The app's list of messages not sent yet, made once. `group`: how a pack's group takes one. */
export function chatOutbox(
  session: Pick<HostSession, "api">,
  { group }: { group: SendChat },
): ChatOutbox {
  if (kept) return kept;
  kept = createChatOutbox({
    person: "me",
    storage: {
      getItem: async () => (file().exists ? await file().text() : null),
      setItem: (_, value) => file().write(value),
    },
    send: { private: sendPrivate(session.api), group },
  });
  keepSending(kept);
  return kept;
}

/** Takes what was not sent off the phone. */
export async function forgetChats(): Promise<void> {
  if (kept) await forget(kept);
  if (file().exists) file().delete();
}
