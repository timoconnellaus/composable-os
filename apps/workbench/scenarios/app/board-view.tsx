import { type BoardSpec, BoardView } from "#/components/views/board-view";
import { definePart } from "../../src/define.ts";
import { Act } from "../../src/fake/act.tsx";
import { OperationError, pending } from "../../src/fake/call-operation.ts";
import { PageBox } from "../../src/fake/lists.tsx";
import {
  dealInfo,
  type FakeRecord,
  makeDeals,
  recordGroups,
  recordList,
  SETTINGS,
  USER_LIST,
} from "./_lists.ts";

const SPEC: BoardSpec = {
  groupBy: "stage",
  sumField: "amount",
  cardFields: ["amount", "closeDate", "ownerId"],
};

function Board({ spec = SPEC, height }: { spec?: BoardSpec; height?: number }) {
  return (
    <PageBox {...(height ? { height } : {})}>
      <BoardView info={dealInfo} spec={spec} />
    </PageBox>
  );
}

/** The answers a board of `deals` reads. */
function over(deals: readonly FakeRecord[]) {
  return {
    "settings.get": SETTINGS,
    "user.list": USER_LIST,
    "record.groups": recordGroups(deals),
    "record.list": recordList(deals),
  };
}

const DEALS = makeDeals(36);
const MANY = [
  ...makeDeals(500, ["lead"], 5),
  ...makeDeals(30, ["qualified", "proposal", "won", "lost"], 6).map((d) => ({
    ...d,
    id: `${d.id}b`,
  })),
];
const LONG_TITLE =
  "Illawarra Shoalhaven Local Health District: night-shift staff strength and conditioning programme, 2026 to 2027";
const LONG: FakeRecord[] = [
  {
    id: "deal_long",
    title: LONG_TITLE,
    values: {
      title: LONG_TITLE,
      stage: "qualified",
      amount: 184_500,
      closeDate: "2026-06-30",
      ownerId: "user-priya",
    },
    createdAt: "2026-02-01T00:00:00.000Z",
    updatedAt: "2026-02-01T00:00:00.000Z",
  },
  ...makeDeals(6, ["lead", "won"], 9),
];
const NO_STAGE = [
  ...makeDeals(12, ["lead", "qualified", "won"], 4),
  ...makeDeals(4, ["lead"], 8).map((d) => ({
    ...d,
    id: `${d.id}n`,
    values: { ...d.values, stage: null },
  })),
];

export default definePart({
  name: "BoardView",
  source: "apps/app/src/components/views/board-view.tsx",
  category: "Lists and views",
  scenarios: {
    "Deals by stage, with sums": {
      note: "Each column's count and the sum of its amounts (in the base currency, AUD).",
      render: () => <Board />,
      answers: over(DEALS),
    },
    "Without sums": {
      render: () => <Board spec={{ ...SPEC, sumField: undefined }} />,
      answers: over(DEALS),
    },
    "Empty columns": {
      note: "Nothing in Proposal sent or Lost yet.",
      render: () => <Board />,
      answers: over(makeDeals(9, ["lead", "qualified", "won"], 2)),
    },
    "Empty board": {
      note: "No deals at all: every column says Drop cards here, nothing says the board is empty.",
      render: () => <Board />,
      answers: over([]),
    },
    "500 cards in one column": {
      note: "Lead holds 500: its cards are virtualised and paged in 50 at a time.",
      render: () => <Board height={640} />,
      answers: over(MANY),
    },
    "Records with no stage": {
      note: "A last column for deals without a stage.",
      render: () => <Board />,
      answers: over(NO_STAGE),
    },
    "Long title and a large sum": {
      render: () => <Board />,
      answers: over(LONG),
    },
    Loading: {
      render: () => <Board />,
      answers: {
        "settings.get": SETTINGS,
        "user.list": USER_LIST,
        "record.groups": pending(),
        "record.list": pending(),
      },
    },
    "Failed to load": {
      note: "Both reads failed: the board shows empty columns that say Drop cards here.",
      render: () => <Board />,
      answers: {
        "settings.get": SETTINGS,
        "user.list": USER_LIST,
        "record.groups": new OperationError("internal", "D1_ERROR: no such table: x_crm_deal"),
        "record.list": new OperationError("internal", "D1_ERROR: no such table: x_crm_deal"),
      },
    },
    "A card's Move to menu open": {
      note: "The keyboard and touch way to move a card (its button is 24px).",
      height: 560,
      render: () => (
        <Act steps={[{ click: 'button[aria-label^="Move "]' }]}>
          <Board />
        </Act>
      ),
      answers: over(DEALS),
    },
  },
});
