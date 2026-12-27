import { expect } from "vitest";
import { create, get, type Journey, list, person } from "./journey.ts";

/**
 * The business posts to everyone, to one group and for later, puts someone in the group and talks in
 * its chat, and nothing waits to be looked at. And it runs a challenge of its own: a number people
 * log needs no other pack (stage 184).
 */
export const community: Journey = async ({ admin }) => {
  const group = await create(admin, "community.group", { name: "Regulars" });
  const news = await admin.call<{ id: string }>("x.community.gymPost", { words: "Open late" });
  const theirs = await admin.call<{ id: string }>("x.community.gymPost", {
    words: "Regulars only",
    group: group.id,
  });
  expect((await list(admin, "community.post")).map((post) => post.id)).toEqual(
    expect.arrayContaining([news.id, theirs.id]),
  );
  expect((await get(admin, "community.post", theirs.id)).values).toMatchObject({
    group: group.id,
    kind: "business",
    state: "shown",
  });
  // One for later, on top until a day, changed and then taken down.
  const later = await admin.call<{ id: string }>("x.community.gymPost", {
    words: "Closed for the holiday",
    at: "2099-01-01T00:00:00Z",
    pinUntil: "2099-01-02",
  });
  await admin.call("x.community.changeGymPost", {
    postId: later.id,
    words: "Closed on the holiday",
    pinUntil: null,
  });
  type Ours = { posts: { id: string; words: string; waiting: boolean; pinnedUntil: null }[] };
  const ours = await admin.call<Ours>("x.community.gymPosts", {});
  expect(ours.posts[0]).toMatchObject({
    id: later.id,
    words: "Closed on the holiday",
    waiting: true,
    pinnedUntil: null,
  });
  await admin.call("x.community.takeDownGymPost", { postId: later.id });
  const left = await admin.call<Ours>("x.community.gymPosts", {});
  expect(left.posts.map((post) => post.id).sort()).toEqual([news.id, theirs.id].sort());
  // Customers' own posts are off until the business turns them on.
  const { items } = await admin.call<{ items: { extension: string; values: object }[] }>(
    "extensionSettings.list",
    { extension: "community" },
  );
  expect(items[0]?.values).toMatchObject({ on: false });
  expect(await admin.call("x.community.toCheck", {})).toEqual({ items: [], more: false });

  // A group's chat (stage 159): closed until the business turns chats on, then said once.
  const personId = await person(admin, "Robin");
  const at = { groupId: group.id };
  await admin.call("x.community.addPerson", { ...at, personId });
  expect(await admin.call("x.community.groupPeople", at)).toMatchObject({
    people: [{ personId, name: "Robin Journey", forChild: null }],
  });
  await admin.call("record.update", {
    object: "community.group",
    id: group.id,
    values: { chat: true },
  });
  const say = { chatId: group.id, key: "module-journey-1", words: "Open at six on Monday" };
  await expect(admin.call("x.community.staffSay", say)).rejects.toThrow(/closed/);
  await admin.call("extensionSettings.update", {
    extension: "community",
    values: { chats: true },
  });
  await admin.call("x.community.staffSay", say);
  await admin.call("x.community.staffSay", say);
  expect(await admin.call("x.community.staffChatOpen", { chatId: group.id })).toMatchObject({
    chat: { name: "Regulars", people: 1, parents: false },
    messages: [{ words: "Open at six on Monday", staff: true, likes: { count: 0 } }],
  });

  type Saved = { id: string; onHome: boolean };
  type List = { challenges: { id: string; phase: string; people: number }[]; ways: string[] };
  const { ways } = await admin.call<List>("x.community.challengeList", {});
  expect(ways).toEqual(expect.arrayContaining(["visits", "log"]));
  const walk = await admin.call<Saved>("x.community.saveChallenge", {
    name: "Walk 50 km",
    counts: "log",
    unit: "km",
    target: 50,
    from: "2020-01-01",
    until: "2099-01-31",
    onHome: true,
  });
  const { entryId } = await admin.call<{ entryId: string }>("x.community.addToChallenge", {
    challengeId: walk.id,
    personId: await person(admin, "Priya"),
  });
  await admin.call("x.community.putCountRight", { entryId, amount: 50, note: "On paper" });
  const inIt = await admin.call<{ people: { value: number; made: boolean }[] }>(
    "x.community.challengePeople",
    { challengeId: walk.id },
  );
  expect(inIt.people).toMatchObject([{ value: 50, made: true }]);
  await admin.call("x.community.callOffChallenge", { challengeId: walk.id });
};
