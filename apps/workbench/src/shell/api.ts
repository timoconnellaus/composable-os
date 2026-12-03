// The shell's calls to the workbench's API (server/api.ts).
export interface Target {
  selector: string;
  tag: string;
  text: string;
  rect: { x: number; y: number; width: number; height: number };
}

export interface Message {
  by: "owner" | "agent";
  at: string;
  text: string;
}

export interface Thread {
  id: string;
  part: string;
  scenario: string | null;
  width: number | null;
  look: string | null;
  target: Target | null;
  state: "open" | "seen" | "fixed" | "closed";
  createdAt: string;
  updatedAt: string;
  messages: Message[];
}

export interface PartStatus {
  id: string;
  layer: "ui" | "native" | "app";
  name: string;
  source: string | null;
  category: string;
  fingerprint: string;
  state: "approved" | "stale" | "unapproved";
  approval: { fingerprint: string; at: string; commit: string | null; words: string } | null;
  open: number;
  comments: number;
}

export interface Review {
  reviewId: string;
  url: string;
  sessionId: string | null;
  said?: { at: string; text: string }[];
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: { "content-type": "application/json", ...init?.headers },
  });
  const body = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(body.error ?? res.statusText);
  return body;
}

export interface ConversationMessage {
  by: "owner" | "agent";
  at: string;
  text: string;
  /** An owner's message: whether the agent has taken it yet. */
  delivered: boolean;
}

export const api = {
  conversation: () =>
    call<{ review: Review | null; messages: ConversationMessage[] }>("/api/conversation"),
  status: () => call<{ parts: PartStatus[]; review: Review | null }>("/api/status"),
  threads: (part: string) =>
    call<{ threads: Thread[] }>(`/api/threads?part=${encodeURIComponent(part)}`),
  comment: (
    part: string,
    input: {
      scenario: string | null;
      width: number | null;
      look: string | null;
      target: Target | null;
      text: string;
    },
  ) =>
    call<{ thread: Thread }>(`/api/threads?part=${encodeURIComponent(part)}`, {
      method: "POST",
      body: JSON.stringify(input),
    }),
  reply: (thread: string, text: string) =>
    call(`/api/messages?thread=${encodeURIComponent(thread)}`, {
      method: "POST",
      body: JSON.stringify({ text }),
    }),
  say: (text: string) => call("/api/messages", { method: "POST", body: JSON.stringify({ text }) }),
  state: (thread: string, state: "open" | "closed") =>
    call(`/api/state?thread=${encodeURIComponent(thread)}`, {
      method: "POST",
      body: JSON.stringify({ state }),
    }),
};
