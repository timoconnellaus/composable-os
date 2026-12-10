// The parts checks' preview of SpendingLimit (design/tools/parts-styles.mjs, parts-pictures.mjs): the part
// with what its design's variant holds.
import { Button } from "../../../packages/ui/src/components/button.tsx";
import { SpendingLimit } from "../../../packages/ui/src/components/spending-limit.tsx";

type State = "within" | "over" | "asked" | "approved";

const WORDS: Record<
  State,
  {
    cost: string;
    costLabel: string;
    diff: string;
    diffLabel: string;
    limit: string;
    message: string;
  }
> = {
  within: {
    cost: "$214.50",
    costLabel: "Spent so far",
    diff: "$285.50",
    diffLabel: "Left to spend",
    limit: "$500",
    message: "Inside the limit. No need to ask.",
  },
  over: {
    cost: "$1,840",
    costLabel: "Quoted to fix",
    diff: "$1,340",
    diffLabel: "Over by",
    limit: "$500",
    message: "The fix costs more than Inner West Property Co allows. Stop and ask Marcus Reid.",
  },
  asked: {
    cost: "$1,840",
    costLabel: "Quoted to fix",
    diff: "$1,340",
    diffLabel: "Over by",
    limit: "$500",
    message: "Asked Marcus Reid on Mon 7 Dec, 2:15 pm. No answer yet.",
  },
  approved: {
    cost: "$1,840",
    costLabel: "Quoted to fix",
    diff: "$0",
    diffLabel: "Left to spend",
    limit: "$1,840",
    message: "Marcus Reid approved $1,840 on Tue 8 Dec, 9:40 am.",
  },
};

export default function Preview({ values }: { values: Record<string, string> }) {
  const state = values.state as State;
  return (
    <SpendingLimit
      state={state}
      limitLabel="Spending limit"
      {...WORDS[state]}
      action={<Button size="sm">Ask to go over the limit</Button>}
    />
  );
}
