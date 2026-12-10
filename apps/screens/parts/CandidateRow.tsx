// Someone who could take a shift, as the design draws them: free, with a warning, or blocked.
import { CandidateRow } from "../../../packs/rostering/blocks/rostering-week/parts.tsx";

const KINDS = { free: "free", warning: "warning", blocked: "blocked" } as const;

export default function CandidateRowPreview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  return (
    <CandidateRow
      kind={KINDS[values.kind as keyof typeof KINDS] ?? "free"}
      name={texts.name ?? "Sam Rivera"}
      putOnLabel="Put on"
      tag="Away"
      reason="On Call-outs, 5:00 pm–9:00 pm"
    />
  );
}
