import { ContentsGroup, ContentsRow } from "../../../blocks/ui-contents/contents.tsx";

export const width = 240;

export default function Preview() {
  return (
    <div className="flex flex-col gap-2 p-2">
      <ContentsGroup
        label="Base"
        rows={
          <>
            <ContentsRow title="Week 1" state="open" />
            <ContentsRow
              level="inner"
              hasDetail
              detail="Monday"
              title="Lower body"
              state="current"
            />
            <ContentsRow level="inner" hasDetail detail="Thursday" title="Upper body" />
            <ContentsRow title="Week 2" />
          </>
        }
      />
      <ContentsGroup label="Build" rows={<ContentsRow title="Week 3" />} />
    </div>
  );
}
