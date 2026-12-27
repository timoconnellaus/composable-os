// @vitest-environment happy-dom
// The chats, pressed as a person presses them: in the app a message shows at once and waits with no
// signal, a reported or blocked one hides, a child has nothing to press; for staff, what is typed
// stays when it is refused, and Remove is only for whoever checks reports.
import { type ChatOutbox, createChatOutbox, memoryStorage } from "@composable-os/client";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inputs } from "../../../blocks/test/react-native-shim.tsx";
import { GroupChats } from "../blocks/community-chats/chats-screen.tsx";
import { ChatsScreen } from "../blocks/community-native-chats/chats-screen.tsx";
import { GroupPeople } from "../blocks/community-people/group-people.tsx";
import type { GroupMessage } from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let el: HTMLElement;
beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-03-02T09:30:00Z") });
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
  inputs.clear();
});
afterEach(() => {
  act(() => root.unmount());
  document.body.innerHTML = "";
  vi.useRealTimers();
});
const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(5)));
const draw = async (node: ReactNode) => {
  await act(async () => root.render(node));
  await settle();
};
const words = () => document.body.textContent ?? "";
const pressable = (name: string | RegExp) =>
  [...document.querySelectorAll<HTMLElement>("rn-pressable, button")].find((one) => {
    const label = (
      one.dataset.label ??
      one.getAttribute("aria-label") ??
      one.textContent ??
      ""
    ).trim();
    return typeof name === "string" ? label === name : name.test(label);
  });
async function press(name: string | RegExp) {
  const target = pressable(name);
  expect(target, `"${name}" to press, in: ${words()}`).toBeTruthy();
  await act(async () => target?.click());
  await settle();
}
async function type(label: string, text: string) {
  const change = [...inputs].find(([name]) => name.startsWith(label))?.[1];
  expect(change, `"${label}" to type in, of ${[...inputs.keys()]}`).toBeTruthy();
  await act(async () => change?.(text));
}

const message = (id: string, name: string, said: string, more: Partial<GroupMessage> = {}) =>
  ({
    id,
    key: null,
    name,
    words: said,
    photo: null,
    staff: false,
    yours: false,
    gone: false,
    removed: false,
    answers: null,
    likes: { count: 0, mine: false },
    at: "2026-03-02T09:00:00Z",
    ...more,
  }) satisfies GroupMessage;
const you = { on: true, refusal: null, pausedUntil: null, houseRules: null, contact: null };
const run = {
  id: "grp_run",
  name: "Run Club",
  lead: null,
  people: 24,
  forChild: null,
  parents: false,
  youWrite: true,
  photos: true,
  youMayLeave: true,
  alerts: "all",
  unread: 2,
  last: null,
};

function hooksOf(answers: Record<string, unknown>, refuse: Record<string, unknown> = {}) {
  const made: [string, unknown][] = [];
  const hooks = new Proxy(
    {},
    {
      get:
        (_target, name: string) =>
        (...given: unknown[]) => ({
          data: given[0] === null ? undefined : answers[name],
          isPending: false,
          error: null,
          refetch: () => undefined,
          mutateAsync: async (input: unknown) => {
            made.push([name, input]);
            if (refuse[name]) throw refuse[name];
            return answers[name] ?? {};
          },
        }),
    },
  );
  return { hooks: hooks as never, made };
}

describe("in the app", () => {
  const app = (
    over: Record<string, unknown> = {},
    send: () => Promise<unknown> = async () => ({}),
  ) => {
    const outbox: ChatOutbox = createChatOutbox({
      person: "per_priya",
      storage: memoryStorage(),
      send: { private: send, group: send },
    });
    const { hooks, made } = hooksOf({
      useMyChats: { refusal: null, business: null, people: [] },
      useGroupChats: { you, chats: [run] },
      useGroupChat: {
        you,
        chat: run,
        messages: [message("msg_2", "Dean H", "Too slow"), message("msg_1", "Mei Z", "Saturday?")],
        nextCursor: null,
      },
      useReadGroupChat: { read: true },
      ...over,
    });
    const screen = (
      <ChatsScreen back="Home" onBack={() => undefined} chats={hooks} own={hooks} outbox={outbox} />
    );
    return { screen, made, outbox };
  };

  it("shows a message at once, keeps it with no signal, and sends it once", async () => {
    let signal = false;
    const sent: unknown[] = [];
    const send = async (...given: unknown[]) => {
      if (!signal) throw new TypeError("Network request failed");
      sent.push(given[0]);
      return {};
    };
    const { screen, outbox } = app({}, send);
    await draw(screen);
    await press(/^Run Club/);
    await type("Message", "I'm in");
    await press("Send");
    expect(words()).toContain("I'm in");
    expect(sent).toEqual([]);
    signal = true;
    await act(async () => void (await outbox.flush()));
    await act(async () => void (await outbox.flush()));
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ chat: "grp_run", words: "I'm in" });
  });

  it("hides a reported message, and says nothing of who reported it", async () => {
    const { screen, made } = app();
    await draw(screen);
    await press(/^Run Club/);
    await press(/Too slow/);
    await press(/^Report to/);
    await press(/[Uu]nkind/);
    expect(made.find(([name]) => name === "useReport")?.[1]).toMatchObject({
      kind: "message",
      id: "msg_2",
    });
    expect(words()).not.toContain("Too slow");
    expect(words()).toContain("Saturday?");
  });

  it("gives someone under age no chat, and nobody to message", async () => {
    const { screen } = app({
      useMyChats: { refusal: "age", business: null, people: [] },
      useGroupChats: { you: { ...you, refusal: "age" }, chats: [] },
    });
    await draw(screen);
    expect(pressable(/^Run Club/)).toBeUndefined();
    expect(pressable(/^Message/)).toBeUndefined();
  });

  it("says at the top of a children's class's chat who is in it", async () => {
    const kids = { ...run, name: "Little Movers", parents: true, forChild: "Leo", photos: false };
    const { screen } = app({
      useGroupChats: { you, chats: [kids] },
      useGroupChat: { you, chat: kids, messages: [], nextCursor: null },
    });
    await draw(screen);
    await press(/^Little Movers/);
    expect(words()).toContain("Children aren't");
    expect(words()).toContain("Leo");
    expect(pressable("Add a photo")).toBeUndefined();
  });
});

describe("for staff", () => {
  const staff = {
    useStaffGroupChats: { on: true, chats: [{ ...run, peopleWrite: true }] },
    useStaffGroupChat: {
      chat: { ...run, peopleWrite: true },
      messages: [message("msg_1", "Mei Z", "Saturday?")],
      nextCursor: null,
    },
    useStaffChats: { chats: [] },
    useStaffChatPhotos: new Map(),
  };
  const went: string[] = [];
  const links = {
    screen: (key: string, record?: string) => `/${key}?record=${record}`,
    record: (object: string, id: string) => `/${object}/${id}`,
    list: (object: string) => `/${object}`,
    go: (href: string) => void went.push(href),
  };

  it("offers Remove to whoever checks reports, and to nobody else", async () => {
    const draws = async (more: Record<string, unknown>) => {
      const { hooks } = hooksOf({ ...staff, ...more });
      await draw(<GroupChats community={hooks} links={links} recordId="group-grp_run" />);
    };
    await draws({});
    expect(words()).toContain("Saturday?");
    expect(pressable(/^Remove/)).toBeUndefined();
    await draws({ useToCheck: { items: [], more: false } });
    await press(/^Remove/);
    expect(went.at(-1)).toBe("/check?record=message-msg_1");
  });

  it("adds a child's parent for them, and takes someone out with Undo", async () => {
    const { hooks, made } = hooksOf({
      useGroupPeople: {
        everyone: false,
        people: [
          {
            memberId: "mem_1",
            personId: "per_tom",
            name: "Tom Ferreira",
            forChild: null,
            childIds: [],
          },
        ],
        nextCursor: null,
      },
      useFindPeople: {
        people: [
          { personId: "per_dana", name: "Dana Whitlock", child: { id: "kid_leo", name: "Leo" } },
        ],
        noParent: ["Max Cole"],
      },
    });
    await draw(<GroupPeople community={hooks} groupId="grp_kids" />);
    await press("Take Tom Ferreira out");
    expect(made).toEqual([["useTakeOut", { memberId: "mem_1" }]]);
    await press("Undo");
    expect(made.at(-1)).toEqual(["useAddPerson", { groupId: "grp_kids", personId: "per_tom" }]);
    expect(pressable("Undo")).toBeUndefined();
    await press("Add someone");
    const box = document.querySelector<HTMLInputElement>('input[type="search"]');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(box, "leo");
      box?.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await settle();
    expect(words()).toContain("Here for Leo");
    expect(words()).toContain("Max Cole is a child with no parent on file");
    await press("Add Dana Whitlock");
    expect(made.at(-1)).toEqual([
      "useAddPerson",
      { groupId: "grp_kids", personId: "per_dana", childIds: ["kid_leo"] },
    ]);
  });
});
