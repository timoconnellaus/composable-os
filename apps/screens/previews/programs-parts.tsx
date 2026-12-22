import { PageBand } from "../../../packs/programs/blocks/programs-parts/page-band.tsx";
import { ProgramLine } from "../../../packs/programs/blocks/programs-parts/program-line.tsx";
import { SessionTitle } from "../../../packs/programs/blocks/programs-parts/session-title.tsx";
import { WeekBox } from "../../../packs/programs/blocks/programs-parts/week-box.tsx";

export const width = 1024;

export default function Preview() {
  return (
    <div className="flex flex-col">
      <PageBand
        className="self-stretch"
        content={
          <div className="flex gap-2">
            <WeekBox label="Week 1" load="12 sets" />
            <WeekBox label="Week 2" load="14 sets" selected />
            <WeekBox label="Week 3" load="16 sets" />
          </div>
        }
      />
      <ProgramLine
        title="Strength base"
        types="Strength, mobility"
        length="8 weeks, 3 sessions a week"
        who="12 clients"
        state="Published"
      />
      <ProgramLine
        tone="strong"
        title="Summer conditioning"
        types="Conditioning"
        length="6 weeks, 4 sessions a week"
        who="Nobody yet"
        state="Draft"
      />
      <SessionTitle when="Monday, week 2" title="Lower body" focus="Squat and hinge" />
    </div>
  );
}
