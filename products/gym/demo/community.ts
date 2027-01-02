// The demo gym's community: two groups and the gym's own posts. Members' posts stay off, as a gym
// starts; only a member writes one, so the demo has none. Run Club has its chat on (stage 159), so
// turning on "Chat in groups" in Settings opens one. And a challenge half way through (stage 184):
// what its people have counted is the classes the demo ticked them into.
import {
  addDays,
  type DemoOptions,
  type DemoStep,
  imports,
  localInstant,
  ref,
} from "@composable-os/demo-data";
import type { Member } from "./members.ts";

const POSTS: {
  key: string;
  days: number;
  time: string;
  words: string;
  group?: string;
  pinned?: number;
}[] = [
  {
    key: "track",
    days: -1,
    time: "08:10",
    words: "Track night is back. Thursdays, 6:30 pm, all paces.",
    pinned: 5,
  },
  {
    key: "run",
    days: -2,
    time: "17:05",
    words: "Saturday's run starts at the front door at 7:00 am. Easy 5 km, then coffee.",
    group: "run",
  },
  {
    key: "handstands",
    days: -4,
    time: "12:20",
    words: "The handstand class moves to the rig room this week.",
    group: "handstands",
  },
  {
    key: "racks",
    days: -6,
    time: "09:45",
    words: "Two new racks are in. Ask a coach to show you how the arms adjust.",
  },
];

/** Twenty classes in eight weeks, five of them gone, with members who come often in it. */
const CHALLENGE_PEOPLE = 24;
function challengeSteps(o: DemoOptions, people: readonly Member[]): DemoStep[] {
  const at = localInstant(addDays(o.anchor, -35), "09:00", o.timeZone);
  const regulars = people.filter(
    (m) =>
      m.habit === "regular" &&
      m.joined > 60 &&
      m.holding?.kind === "membership" &&
      m.holding.status === "active",
  );
  return [
    {
      key: "community:challenge",
      op: "x.community.saveChallenge",
      input: {
        name: "20 classes in 8 weeks",
        about: "Come when you can. Any class counts.",
        counts: "classes",
        target: 20,
        from: addDays(o.anchor, -35),
        until: addDays(o.anchor, 20),
        prize: "product",
        prizeText: "a gym mug",
        shoutOut: true,
        onHome: true,
      },
      at,
      makes: { object: "community.challenge", idField: "id" },
    },
    ...regulars.slice(0, CHALLENGE_PEOPLE).map((m) => ({
      key: `community:challenge:${m.n}`,
      op: "x.community.addToChallenge",
      input: { challengeId: ref("community:challenge"), personId: ref(m.key) },
      at,
      makes: { object: "community.entry", idField: "entryId" },
      together: "challenge",
    })),
  ];
}

export function communitySteps(o: DemoOptions, people: readonly Member[]): DemoStep[] {
  const at = (days: number, time: string) =>
    localInstant(addDays(o.anchor, days), time, o.timeZone);
  return [
    ...imports(
      "community.group",
      [
        {
          key: "community:run",
          values: { name: "Run Club", lead: "Mei", people: "join", chat: true },
        },
        {
          key: "community:handstands",
          values: { name: "Handstands", lead: "Dana", people: "join" },
        },
      ],
      { at: at(-30, "10:00") },
    ),
    ...[...POSTS].reverse().map((post) => ({
      key: `community:post:${post.key}`,
      op: "x.community.gymPost",
      input: {
        words: post.words,
        at: at(post.days, post.time),
        ...(post.pinned ? { pinUntil: addDays(o.anchor, post.pinned) } : {}),
        ...(post.group ? { group: ref(`community:${post.group}`) } : {}),
      },
      at: at(post.days, post.time),
      makes: { object: "community.post", idField: "id" },
    })),
    ...challengeSteps(o, people),
  ];
}
