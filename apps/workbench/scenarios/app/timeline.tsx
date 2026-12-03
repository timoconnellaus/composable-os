import { useState } from "react";
import type { ActivityType, TimelineItem } from "#/components/record/adapters";
import { ActivityComposer, Timeline, TimelineFilter } from "#/components/record/timeline";
import { OperationCallError } from "#/lib/operations";
import { definePart } from "../../src/define.ts";
import { Act } from "../../src/fake/act.tsx";
import { pending } from "../../src/fake/call-operation.ts";
import { BASE } from "./_records.ts";

const item = (id: string, over: Partial<TimelineItem>): TimelineItem => ({
  id,
  type: "note",
  subject: null,
  body: null,
  occurredAt: "2026-03-01T22:10:00.000Z",
  authorName: "Grace Hopper",
  authorActor: "human",
  payload: {},
  links: [],
  authorUserId: "user-grace",
  synced: false,
  private: false,
  disclosure: null,
  hasFullBody: false,
  threadKey: null,
  level: "staff",
  locked: false,
  kind: null,
  ...over,
});

const EACH: TimelineItem[] = [
  item("act-note", {
    body: "Shoulder felt better today. Moved from landmine to **half-kneeling press**, 3 × 8 at 12 kg.",
  }),
  item("act-session", {
    occurredAt: "2026-02-28T21:00:00.000Z",
    kind: { id: "nkd_session", name: "Session note" },
    level: "coaches",
    body: "Handstand: 25 s chest-to-wall hold. Wrists still the limit.",
  }),
  item("act-sensitive", {
    occurredAt: "2026-02-27T03:00:00.000Z",
    level: "sensitive",
    locked: true,
    authorName: "Katherine Johnson",
  }),
  item("act-email", {
    type: "email",
    subject: "Your membership renews on Monday",
    occurredAt: "2026-02-26T23:00:00.000Z",
    authorName: "Ada Lovelace",
    authorUserId: "user-ada",
    synced: true,
    disclosure: "full",
    hasFullBody: true,
    payload: {
      direction: "outbound",
      from: { email: "desk@example.com" },
      to: [{ email: "jordan.lee@example.com", name: "Jordan Lee" }],
    },
    body: "Hi Jordan, a reminder that your Unlimited classes membership renews on Monday 9 March at $54.00 a week…",
  }),
  item("act-email-private", {
    type: "email",
    subject: "Re: pausing over Easter",
    occurredAt: "2026-02-25T05:30:00.000Z",
    authorName: "Grace Hopper",
    synced: true,
    private: true,
    disclosure: "metadata",
    payload: {
      direction: "inbound",
      from: { email: "jordan.lee@example.com" },
      to: [{ email: "grace@example.com" }],
    },
  }),
  item("act-call", {
    type: "call",
    subject: "Pause over Easter",
    occurredAt: "2026-02-24T01:15:00.000Z",
    payload: {
      direction: "inbound",
      outcome: "connected",
      durationSeconds: 420,
      phoneNumber: "+61 412 555 019",
    },
    body: "Wants to pause 3–17 April. Told them a pause needs a week's notice.",
  }),
  item("act-meeting", {
    type: "meeting",
    subject: "Goal-setting session",
    occurredAt: "2026-02-20T22:00:00.000Z",
    payload: {
      startsAt: "2026-02-20T22:00:00.000Z",
      location: "Studio 2",
      url: "https://meet.example.com/abc",
    },
  }),
  item("act-change", {
    type: "system",
    subject: "Membership changed",
    occurredAt: "2026-02-18T00:00:00.000Z",
    authorName: null,
    authorActor: "automation",
    payload: {
      kind: "field_change",
      changes: [
        {
          field: "status",
          label: "Status",
          before: "paused",
          after: "active",
          beforeLabel: "Paused",
          afterLabel: "Active",
        },
        { field: "price", label: "Price a week", before: 49, after: 54 },
      ],
    },
  }),
  item("act-job", {
    type: "system",
    subject: "New job",
    occurredAt: "2026-02-10T00:00:00.000Z",
    authorName: null,
    payload: {
      kind: "job_change",
      from: { organisationName: "Illawarra Rowing Club", title: "Coach" },
      to: { organisationName: "Fairy Meadow Physio", title: "Receptionist" },
    },
  }),
];

const LONG_BODY = `${"Jordan came in early to talk through the next block. ".repeat(6)}

- Keep the landmine press for two more weeks
- Add ring rows on Wednesdays
- Book a check-in with the physio

The full plan is in the programme. https://example.com/programmes/jordan-lee/autumn-2026/handstand-block-revised-after-physio-review`;

const MANY = Array.from({ length: 50 }, (_, i) =>
  item(`act-${i}`, {
    type: (["note", "call", "email", "meeting", "system"] as const)[i % 5],
    subject: i % 5 === 0 ? null : `Check-in ${50 - i}`,
    body: i % 5 === 4 ? null : `Check-in number ${50 - i}: all on track.`,
    occurredAt: new Date(Date.UTC(2026, 1, 28 - (i % 28), 9 - (i % 9))).toISOString(),
  }),
);

const at = (node: React.ReactNode) => <div className="max-w-2xl p-4 pl-10">{node}</div>;

function Filtered() {
  const [types, setTypes] = useState<ActivityType[]>(["note", "call"]);
  return at(
    <div className="grid gap-3">
      <TimelineFilter value={types} onChange={setTypes} />
      <Timeline items={EACH.filter((i) => types.includes(i.type))} emptyTitle="No notes or calls" />
    </div>,
  );
}

const PERSON = { object: "person", id: "per-jordan" } as const;
const KINDS = {
  items: [
    {
      id: "nkd_note",
      key: "note",
      name: "Note",
      defaultLevel: "staff",
      lowestLevel: "staff",
      levels: ["staff", "coaches", "sensitive"],
      sections: [],
      active: true,
    },
    {
      id: "nkd_session",
      key: "session",
      name: "Session note",
      defaultLevel: "coaches",
      lowestLevel: "staff",
      levels: ["staff", "coaches"],
      sections: [
        { key: "did", label: "What they did", hint: "Sets, reps, holds", required: true },
        { key: "next", label: "Next time", hint: null, required: false },
      ],
      active: true,
    },
  ],
};

export default definePart({
  name: "Timeline",
  source: "apps/app/src/components/record/timeline.tsx",
  category: "Frames and record pages",
  scenarios: {
    "Each kind of activity": { render: () => at(<Timeline items={EACH} />), answers: BASE },
    "A long body": {
      render: () => at(<Timeline items={[item("act-long", { body: LONG_BODY })]} />),
      answers: BASE,
    },
    "Fifty, loading more": {
      render: () => at(<Timeline items={MANY} hasMore onLoadMore={() => {}} isLoadingMore />),
      answers: BASE,
    },
    "Fifty, more failed": {
      render: () => at(<Timeline items={MANY} hasMore onLoadMore={() => {}} loadMoreFailed />),
      answers: BASE,
    },
    "Overview: the latest three": {
      render: () => at(<Timeline items={EACH} limit={3} />),
      answers: BASE,
    },
    "On the activity feed (with links)": {
      render: () =>
        at(
          <Timeline
            showLinks
            items={EACH.slice(0, 4).map((i) => ({
              ...i,
              links: [
                { object: "person", id: "per-jordan", title: "Jordan Lee" },
                { object: "organisation", id: "org-physio", title: "Fairy Meadow Physio" },
              ],
            }))}
          />,
        ),
      answers: BASE,
    },
    Empty: { render: () => at(<Timeline items={[]} />), answers: BASE },
    "Empty with a filter on": { render: () => <Filtered />, answers: BASE },
    Loading: { render: () => at(<Timeline items={[]} isPending />), answers: BASE },
    "Failed to load": {
      render: () =>
        at(
          <Timeline
            items={[]}
            error={
              new OperationCallError({
                code: "internal",
                message: "D1_ERROR: too many SQL variables",
              })
            }
          />,
        ),
      answers: BASE,
      note: "No way to try again.",
    },
    "Composer: a note": {
      render: () =>
        at(
          <ActivityComposer
            on={PERSON}
            alsoOn={{ object: "organisation", id: "org-physio", title: "Fairy Meadow Physio" }}
            onSubmit={async () => {}}
          />,
        ),
      answers: { ...BASE, "note.kinds.list": KINDS },
    },
    "Composer: choosing a note's kind": {
      render: () => (
        <Act steps={[{ click: "#composer-kind" }]}>
          {at(<ActivityComposer on={PERSON} onSubmit={async () => {}} />)}
        </Act>
      ),
      answers: { ...BASE, "note.kinds.list": KINDS },
      height: 520,
    },
    "Composer: read-only": {
      render: () => at(<ActivityComposer on={PERSON} onSubmit={null} />),
      answers: BASE,
    },
    "Composer: kinds still loading": {
      render: () => at(<ActivityComposer on={PERSON} onSubmit={async () => {}} />),
      answers: { ...BASE, "note.kinds.list": pending() },
    },
  },
});
