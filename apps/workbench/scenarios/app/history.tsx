import type { HistoryEntry } from "#/components/record/adapters";
import { HistoryList } from "#/components/record/history";
import { OperationCallError } from "#/lib/operations";
import { toObjectDefinition } from "#/lib/schema";
import { definePart } from "../../src/define.ts";
import { BASE, MEMBERSHIP } from "./_records.ts";

const DEFINITION = toObjectDefinition(MEMBERSHIP);

const entry = (id: string, over: Partial<HistoryEntry>): HistoryEntry => ({
  id,
  at: "2026-03-01T22:10:00.000Z",
  action: "update",
  operation: "record.update",
  actor: "human",
  userName: "Grace Hopper",
  diff: {},
  ...over,
});

const EACH: HistoryEntry[] = [
  entry("h1", {
    diff: {
      status: { before: "paused", after: "active" },
      price: { before: 49, after: 54 },
      coach: { before: "user-katherine", after: "user-grace" },
    },
  }),
  entry("h2", {
    at: "2026-02-27T03:00:00.000Z",
    actor: "assistant",
    userName: "Ada Lovelace",
    diff: { goals: { before: ["strength"], after: ["strength", "handstand"] } },
  }),
  entry("h3", {
    at: "2026-02-20T00:00:00.000Z",
    actor: "automation",
    userName: null,
    diff: { sessionsLeft: { before: 13, after: 12 } },
  }),
  entry("h4", {
    at: "2026-02-18T00:00:00.000Z",
    actor: "mcp",
    userName: "Ada Lovelace",
    diff: { renewsAt: { before: "2026-03-02T07:00:00.000Z", after: "2026-03-09T07:00:00.000Z" } },
  }),
  entry("h5", {
    at: "2026-02-15T00:00:00.000Z",
    actor: "extension",
    userName: null,
    diff: { member: { before: null, after: "per-jordan" } },
  }),
  entry("h6", { at: "2026-02-10T00:00:00.000Z", action: "delete", operation: "record.delete" }),
  entry("h7", { at: "2026-02-11T00:00:00.000Z", action: "restore", operation: "record.restore" }),
  entry("h8", {
    at: "2026-01-12T00:00:00.000Z",
    action: "create",
    operation: "record.create",
    diff: {
      name: { before: null, after: "Unlimited classes" },
      status: { before: null, after: "active" },
    },
  }),
];

const LONG: HistoryEntry[] = [
  entry("l1", {
    diff: {
      notes: {
        before: "Left shoulder is tight overhead.",
        after:
          "Left shoulder is tight overhead after the surgery in 2024. Scale every press to landmine until the physio clears it, then build back with half-kneeling presses for two weeks before standing presses. Check in every Monday about sleep.",
      },
      website: {
        before: null,
        after:
          "https://example.com/referrals/2026/march/a-very-long-campaign-name-that-goes-on/and-on?utm_source=newsletter",
      },
      about: { before: { $truncated: true }, after: { $truncated: true } },
    },
  }),
];

const MANY = Array.from({ length: 50 }, (_, i) =>
  entry(`m${i}`, {
    at: new Date(Date.UTC(2026, 1, 28 - (i % 28), 9)).toISOString(),
    diff: { sessionsLeft: { before: 50 - i + 1, after: 50 - i } },
    actor: i % 3 === 0 ? "automation" : "human",
    userName: i % 3 === 0 ? null : "Grace Hopper",
  }),
);

const at = (node: React.ReactNode) => <div className="max-w-2xl p-4">{node}</div>;

export default definePart({
  name: "HistoryList",
  source: "apps/app/src/components/record/history.tsx",
  category: "Frames and record pages",
  scenarios: {
    "Each kind of change": {
      render: () => at(<HistoryList object={DEFINITION} info={MEMBERSHIP} entries={EACH} />),
      answers: BASE,
      note: 'Who reads "via MCP client" and "Extension".',
    },
    "Without the object's fields (values as text)": {
      render: () => at(<HistoryList object={DEFINITION} entries={EACH} />),
      answers: BASE,
    },
    "Long values": {
      render: () => at(<HistoryList object={DEFINITION} info={MEMBERSHIP} entries={LONG} />),
      answers: BASE,
    },
    "Fifty, loading more": {
      render: () =>
        at(
          <HistoryList
            object={DEFINITION}
            info={MEMBERSHIP}
            entries={MANY}
            hasMore
            onLoadMore={() => {}}
            isLoadingMore
          />,
        ),
      answers: BASE,
    },
    Empty: { render: () => at(<HistoryList object={DEFINITION} entries={[]} />), answers: BASE },
    Loading: {
      render: () => at(<HistoryList object={DEFINITION} entries={[]} isPending />),
      answers: BASE,
    },
    "Failed to load": {
      render: () =>
        at(
          <HistoryList
            object={DEFINITION}
            entries={[]}
            error={
              new OperationCallError({
                code: "forbidden",
                message: "You don't have permission to read the audit log.",
              })
            }
          />,
        ),
      answers: BASE,
    },
  },
});
