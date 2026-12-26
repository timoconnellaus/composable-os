// @vitest-environment happy-dom
// The app's feed and the staff's screens, pressed as a person presses them: a post shows with
// Undo, a report hides it and says where it went, a refusal keeps the words, someone under age is
// told and shown nothing to press, and posts are switched on only past the warning.
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { inputs } from "../../../blocks/test/react-native-shim.tsx";
import { ToCheckScreen, ToCheckToday } from "../blocks/community-check/check-screen.tsx";
import { CommunityFeed, UNDO_MS } from "../blocks/community-native-feed/feed-screen.tsx";
import { CommunitySettings } from "../blocks/community-settings/settings-screen.tsx";
import type { CommunityHooks, Feed, PhotoToCheck } from "../client/index.ts";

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
const draw = (node: ReactNode) => act(async () => root.render(node));
const words = () => document.body.textContent ?? "";
const pressable = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("rn-pressable, button")].find(
    (one) =>
      (one.dataset.label ?? one.getAttribute("aria-label") ?? one.textContent)?.trim() === name,
  );
async function press(name: string) {
  const target = pressable(name);
  expect(target, `"${name}" to press, in: ${words()}`).toBeTruthy();
  await act(async () => {
    target?.click();
    await vi.advanceTimersByTimeAsync(1);
  });
}
async function type(label: string, text: string) {
  const change = [...inputs].find(([name]) => name.startsWith(label))?.[1];
  expect(change, `"${label}" to type in, of ${[...inputs.keys()]}`).toBeTruthy();
  await act(async () => change?.(text));
}

const YOU: Feed["you"] = {
  on: true,
  refusal: null,
  pausedUntil: null,
  toEveryone: true,
  replies: true,
  houseRules: null,
  contact: "hello@example.com",
};
const post = (id: string, name: string, said: string, more = {}): Feed["posts"][number] => ({
  id,
  name,
  words: said,
  at: "2026-03-02T08:10:00Z",
  business: false,
  group: null,
  yours: false,
  likes: { count: 2, mine: false },
  comments: { count: 0, mine: false },
  ...more,
});

/** The pack's hooks over plain answers: each call made is kept, and may be refused. */
function hooksOf(
  answers: Record<string, unknown>,
  refuse: Record<string, unknown> = {},
): { hooks: CommunityHooks; made: [string, unknown][] } {
  const made: [string, unknown][] = [];
  const hooks = new Proxy(
    {},
    {
      get: (_target, name: string) => () => ({
        data: answers[name],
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
  ) as CommunityHooks;
  return { hooks, made };
}
const feedWith = (you: Partial<Feed["you"]> = {}, more: Partial<Feed> = {}): Feed => ({
  you: { ...YOU, ...you },
  posts: [post("pst_1", "Tom F", "Good session"), post("pst_2", "Dean H", "Too slow")],
  removed: [],
  nextCursor: null,
  ...more,
});
const inApp = (feed: Feed, refuse = {}) =>
  hooksOf(
    { useFeed: feed, useGroups: { groups: [] }, useBlocked: { people: [] }, useWrite: { id: "n" } },
    refuse,
  );

describe("the feed", () => {
  it("posts, and takes it back with Undo while it shows", async () => {
    const { hooks, made } = inApp(feedWith());
    await draw(<CommunityFeed community={hooks} zone="UTC" />);
    await press("Share something");
    await press("Post");
    expect(made).toEqual([]);
    expect(words()).toContain("Write something first");
    await type("Say something", "See you Thursday");
    await press("Post");
    expect(made).toEqual([["useWrite", { words: "See you Thursday" }]]);
    expect(words()).toContain("Posted");
    await act(async () => void (await vi.advanceTimersByTimeAsync(UNDO_MS - 100)));
    await press("Undo");
    expect(made.at(-1)).toEqual(["useTakeBack", { kind: "post", id: "n" }]);
    expect(words()).toContain("Your post is deleted");
  });

  it("drops Undo after ten seconds", async () => {
    const { hooks } = inApp(feedWith());
    await draw(<CommunityFeed community={hooks} />);
    await press("Share something");
    await type("Say something", "Hello");
    await press("Post");
    await act(async () => void (await vi.advanceTimersByTimeAsync(UNDO_MS + 10)));
    expect(pressable("Undo")).toBeUndefined();
  });

  it("keeps what was typed when a word is refused", async () => {
    const { hooks } = inApp(feedWith(), {
      useWrite: Object.assign(new Error("Change this before you post it"), {
        details: { details: { rule: "blocked_word" } },
      }),
    });
    await draw(<CommunityFeed community={hooks} />);
    await press("Share something");
    await type("Say something", "Rude thing");
    await press("Post");
    expect(words()).toContain("Change this before you post it");
    expect(words()).toContain("Rude thing");
  });

  it("shows the house rules before a first post", async () => {
    const { hooks, made } = inApp(feedWith({ houseRules: "Be kind.\nNo selling." }));
    await draw(<CommunityFeed community={hooks} />);
    await press("Share something");
    expect(words()).toContain("Be kind.");
    expect(pressable("Post")).toBeUndefined();
    await press("I'll stick to these");
    expect(made).toEqual([["useRulesRead", {}]]);
  });

  it("hides a reported post at once, and never says who reported it", async () => {
    const { hooks, made } = inApp(feedWith());
    await draw(<CommunityFeed community={hooks} />);
    const more = [...document.querySelectorAll<HTMLElement>("rn-pressable")].filter(
      (one) => one.dataset.label === "More about this post",
    );
    await act(async () => more[1]?.click());
    await press("Report this post");
    expect(words()).toContain("They won't say it was you.");
    await press("Unkind or bullying");
    expect(made).toEqual([["useReport", { kind: "post", id: "pst_2", reason: "unkind" }]]);
    expect(words()).not.toContain("Too slow");
    expect(words()).toContain("It's hidden for you.");
  });

  it("blocks someone by their post, and the business by none", async () => {
    const { hooks, made } = inApp(feedWith({}, { posts: [post("pst_2", "Dean H", "Too slow")] }));
    await draw(<CommunityFeed community={hooks} />);
    await press("More about this post");
    const option = [...document.querySelectorAll<HTMLElement>("rn-pressable")].find((one) =>
      one.textContent?.startsWith("Block Dean"),
    );
    await act(async () => option?.click());
    expect(made).toEqual([["useBlock", { of: "post", id: "pst_2" }]]);
    expect(words()).toContain("You won't see Dean's posts");
    const news = inApp(feedWith({}, { posts: [post("pst_3", "Gym", "Hi", { business: true })] }));
    await draw(<CommunityFeed key="news" community={news.hooks} />);
    await press("More about this post");
    expect(words()).toContain("Report this post");
    expect(words()).not.toContain("Block ");
  });

  it("likes at the press, and puts it back when the host says no", async () => {
    const { hooks, made } = inApp(feedWith({}, { posts: [post("pst_1", "Tom F", "Hi")] }), {
      useLike: { name: "NetworkError" },
    });
    await draw(<CommunityFeed community={hooks} />);
    await press("Like, 2 likes");
    expect(made).toEqual([["useLike", { postId: "pst_1", on: true }]]);
    expect(pressable("Like, 2 likes")).toBeTruthy();
    expect(words()).toContain("We couldn't reach");
  });

  it("gives someone under age nothing to read or press", async () => {
    const { hooks } = inApp(feedWith({ refusal: "age" }, { posts: [] }));
    await draw(<CommunityFeed community={hooks} />);
    expect(words()).toContain("Community isn't open to you yet");
    expect(pressable("Share something")).toBeUndefined();
    expect(pressable("News")).toBeUndefined();
  });

  it("tells someone paused until when, and someone whose post went, once", async () => {
    const { hooks, made } = inApp(
      feedWith(
        { pausedUntil: "2026-03-08T09:00:00Z" },
        { removed: [{ kind: "post", id: "pst_9", words: "Never listens", asked: "no" }] },
      ),
    );
    await draw(<CommunityFeed community={hooks} zone="UTC" />);
    expect(words()).toMatch(/post and comment again from Sun,? 8 Mar/);
    expect(pressable("Share something")).toBeUndefined();
    await press("Ask them to look again");
    expect(made).toEqual([["useAskAgain", { kind: "post", id: "pst_9" }]]);
  });
});

const ITEM = {
  kind: "comment",
  id: "cmt_1",
  words: "Too slow",
  author: { id: "per_dean", name: "Dean Harrow" },
  group: "Run Club",
  at: "2026-03-02T09:00:00Z",
  reports: [{ reason: "unkind", by: "Mei Zhou", at: "2026-03-02T09:10:00Z" }],
  askedAgainAt: null,
  since: "2026-03-02T09:10:00Z",
};

describe("To check", () => {
  const checking = () =>
    hooksOf({
      useToCheck: { items: [ITEM], more: false },
      usePhotosToCheck: { items: [] },
      useCheckItem: {
        item: ITEM,
        around: [{ id: "cmt_1", name: "Dean H", words: "Too slow", at: ITEM.at, this: true }],
        removedBefore: 1,
        pausedUntil: null,
      },
    });

  it("opens one from its address, says why and who, and pauses its author", async () => {
    const { hooks, made } = checking();
    await draw(<ToCheckScreen community={hooks} recordId="comment-cmt_1" />);
    expect(words()).toContain("Mei Zhou reported this: Unkind or bullying");
    expect(words()).toContain("1 removed before");
    await press("Remove and pause Dean");
    expect(made).toEqual([["useRemoveAndPause", { kind: "comment", id: "cmt_1" }]]);
    expect(words()).toContain("Dean is paused for 7 days");
    await press("Put it back");
    expect(made.at(-1)).toEqual(["usePutBack", { kind: "comment", id: "cmt_1" }]);
  });

  it("is on Today only while something waits", async () => {
    await draw(<ToCheckToday community={checking().hooks} />);
    expect(words()).toContain("Dean Harrow · Run Club · 20 minutes ago");
    const none = hooksOf({
      useToCheck: { items: [], more: false },
      usePhotosToCheck: { items: [] },
    });
    await draw(<ToCheckToday community={none.hooks} />);
    expect(words()).toBe("");
  });

  const PHOTO: PhotoToCheck = {
    id: "mfl_1",
    url: "/api/v1/photos/mfl_1?size=large",
    smallUrl: null,
    object: "community.post",
    record: "pst_1",
    askedAt: "2026-03-02T09:20:00Z",
    askedByName: "Ava Moreno",
    addedBy: { id: "per_tom", name: "Tom Ferreira" },
    hidden: true,
  };
  const withPhoto = (refuse = {}) =>
    hooksOf(
      { useToCheck: { items: [ITEM], more: false }, usePhotosToCheck: { items: [PHOTO] } },
      refuse,
    );

  it("lists a photo someone in it wants down, and puts it back", async () => {
    const { hooks, made } = withPhoto();
    await draw(<ToCheckScreen community={hooks} />);
    expect(words()).toContain("Tom Ferreira · 10 minutes ago");
    expect(words()).toContain("Dean Harrow");
    const row = [...document.querySelectorAll<HTMLElement>("button")].find((one) =>
      one.textContent?.includes("Someone in this photo wants it down"),
    );
    await act(async () => row?.click());
    expect(words()).toContain("Ava Moreno is in this photo and asked for it to come down");
    expect(document.querySelector("img")?.getAttribute("src")).toBe(PHOTO.url);
    await press("Put it back");
    expect(made).toEqual([["usePutPhotoBack", { id: "mfl_1" }]]);
    expect(words()).toContain("The photo is back");
  });

  it("deletes a photo only after saying it can't be undone", async () => {
    const { hooks, made } = withPhoto();
    await draw(<ToCheckScreen community={hooks} recordId="photo-mfl_1" />);
    await press("Delete photo");
    expect(made).toEqual([]);
    expect(document.body.textContent).toContain("you can't undo it");
    const sure = [...document.querySelectorAll<HTMLElement>("[role=dialog] button")].find(
      (one) => one.textContent === "Delete photo",
    );
    await act(async () => sure?.click());
    expect(made).toEqual([["useRemovePhoto", { id: "mfl_1" }]]);
    expect(words()).toContain("The photo is deleted.");
  });

  it("offers a photo that did not load again", async () => {
    await draw(<ToCheckScreen community={withPhoto().hooks} recordId="photo-mfl_1" />);
    await act(async () => void document.querySelector("img")?.dispatchEvent(new Event("error")));
    expect(document.querySelector("img")).toBeNull();
    await press("Load it again");
    expect(document.querySelector("img")).not.toBeNull();
  });

  it("shows the posts to someone who may not look at photos", async () => {
    const { hooks } = checking();
    const some = {
      ...hooks,
      useToCheck: hooks.useToCheck,
      usePhotosToCheck: () => ({
        data: undefined,
        isPending: false,
        error: Object.assign(new Error("No"), { code: "forbidden" }),
      }),
    } as unknown as CommunityHooks;
    await draw(<ToCheckToday community={some} />);
    expect(words()).toContain("Dean Harrow · Run Club · 20 minutes ago");
    expect(words()).not.toContain("No");
  });
});

describe("the settings", () => {
  it("switch posts on only past the lawyer's warning", async () => {
    const values = { on: false, likeAndComment: true, postToHome: true, holders: true };
    const { hooks, made } = hooksOf({
      useSettings: { items: [{ extension: "community", values }] },
      useSaveSettings: { extension: "community", values: { ...values, on: true } },
    });
    await draw(<CommunitySettings community={hooks} />);
    expect(words()).toContain("Have a lawyer look before you turn this on");
    const toggle = document.querySelector<HTMLElement>('[role="switch"]');
    await act(async () => toggle?.click());
    expect(made).toEqual([]);
    await press("Turn on");
    expect(made).toEqual([["useSaveSettings", { extension: "community", values: { on: true } }]]);
    expect(words()).not.toContain("who answers for what people post");
  });

  it("turns children's photos on beside the host's warning, for whoever may set it", async () => {
    const values = { on: true };
    const settings = { items: [{ extension: "community", values }] };
    const { hooks, made } = hooksOf({
      useSettings: settings,
      usePhotoSettings: { childrenMayShare: false, warning: "Ask a lawyer first." },
      useSavePhotoSettings: { childrenMayShare: true, warning: "Ask a lawyer first." },
    });
    await draw(<CommunitySettings community={hooks} />);
    expect(words()).toContain("Ask a lawyer first.");
    const toggle = [...document.querySelectorAll<HTMLElement>('[role="switch"]')].at(-1);
    expect(toggle?.getAttribute("aria-checked")).toBe("false");
    await act(async () => toggle?.click());
    expect(made).toEqual([["useSavePhotoSettings", { childrenMayShare: true }]]);
    expect(
      [...document.querySelectorAll('[role="switch"]')].at(-1)?.getAttribute("aria-checked"),
    ).toBe("true");
    await draw(<CommunitySettings key="no" community={hooksOf({ useSettings: settings }).hooks} />);
    expect(words()).not.toContain("Children can share photos");
  });
});
