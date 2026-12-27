// The demo gym's community: two groups and the gym's own posts. Members' posts stay off, as a gym
// starts; only a member writes one, so the demo has none. Run Club has its chat on (stage 159), so
// turning on "Chat in groups" in Settings opens one.
import {
  addDays,
  type DemoOptions,
  type DemoStep,
  imports,
  localInstant,
  ref,
} from "@composable-os/demo-data";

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

export function communitySteps(o: DemoOptions): DemoStep[] {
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
  ];
}
