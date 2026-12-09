// A shift's card as the design draws it, its kind of work's colour down its edge.
import {
  ShiftCard,
  type ShiftCardProps,
} from "../../../packs/rostering/blocks/rostering-week/parts.tsx";

const KINDS = {
  default: "bg-sky-600",
  mine: "bg-emerald-600",
  uncovered: "bg-orange-600",
} as const;

export default function ShiftCardPreview({
  values,
  texts,
}: {
  values: Record<string, string>;
  texts: Record<string, string>;
}) {
  const state = (values.state ?? "default") as NonNullable<ShiftCardProps["state"]>;
  return (
    <ShiftCard
      state={state}
      kind={<div className={KINDS[state as keyof typeof KINDS] ?? "bg-sky-600"} />}
      time={texts.time ?? ""}
      title={texts.title ?? ""}
      hasPlace={values.hasPlace !== "false"}
      place={texts.place ?? ""}
      person={texts.person ?? ""}
      offered={values.offered === "true"}
      offerLabel="Offered"
      hasChecklist={values.hasChecklist === "true"}
      checklist={texts.checklist ?? ""}
      warningLabel="Nobody on it"
    />
  );
}
