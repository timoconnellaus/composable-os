// The parts checks' drawing of PostcodeInput (stage 95): empty with its example, filled, and a problem.
import { PostcodeInput } from "@composable-os/ui/components/place-inputs";

export default function PostcodeInputPreview({ values }: { values: Record<string, string> }) {
  const state = values.state ?? "empty";
  return (
    <div className="w-80">
      <PostcodeInput
        digits
        example="2000"
        value={{ empty: null, filled: "2010", problem: "20100" }[state] ?? null}
        problem={
          state === "problem" ? "A postcode in Australia is four digits, like 2000" : undefined
        }
        onValueChange={() => {}}
      />
    </div>
  );
}
