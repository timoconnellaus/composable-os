import {
  InlineEdit,
  InsertPoint,
  StatusText,
} from "../../../blocks/ui-inline-edit/inline-edit.tsx";

export const width = 480;

export default function Preview() {
  return (
    <div className="flex flex-col gap-3 p-4">
      <InlineEdit size="title" label="Program name" value="Strength, six weeks" />
      <InlineEdit size="text" label="Focus" value="Heavy lifts, then accessories" />
      <StatusText text="Draft · saved 2:08 pm" />
      <InsertPoint label="Week" />
    </div>
  );
}
