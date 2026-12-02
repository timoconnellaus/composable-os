import { useState } from "react";
import { Button } from "../../../blocks/ui-button/button.tsx";
import { Tick } from "../../../blocks/ui-tick/tick.tsx";
import {
  WorkFlag,
  WorkGroup,
  WorkList,
  WorkRow,
  WorkSummary,
} from "../../../blocks/ui-work-row/work-row.tsx";

export const width = 720;

const time = (clock: string) => (
  <span className="w-[4.25rem] text-sm text-muted-foreground tabular-nums">{clock}</span>
);

function Step({ title, on = false }: { title: string; on?: boolean }) {
  const [checked, setChecked] = useState(on);
  return (
    <WorkRow
      control={<Tick checked={checked} label={title} onCheckedChange={setChecked} />}
      title={title}
      struck={checked}
    />
  );
}

// A day's work in rows: a summary with its one action, groups in the order a person needs them,
// a row that opens, a row with its action at the end, tickable rows, and what is over drawn quiet.
export default function Preview() {
  return (
    <div className="rounded-xl border">
      <WorkSummary
        title="4 classes today"
        detail="3 still to come"
        action={
          <Button variant="outline" size="sm">
            Book someone in
          </Button>
        }
        className="border-b"
      />
      <WorkGroup title="Now" count={1}>
        <WorkList>
          <WorkRow
            leading={time("9:30 am")}
            title="Strength Foundations"
            detail={
              <>
                Sam Rivera · Studio 1 · <WorkFlag>2 waiting</WorkFlag>
              </>
            }
            meta="8 / 8"
            onOpen={() => {}}
          />
        </WorkList>
      </WorkGroup>
      <WorkGroup title="Next" count={2}>
        <WorkList>
          <WorkRow
            leading={time("12:15 pm")}
            title="Lunchtime Yoga"
            detail="Priya Shah · Studio 2"
            meta="14 / 20"
            onOpen={() => {}}
          />
          <WorkRow
            leading={time("2:00 pm")}
            title="Front desk"
            detail="2:00 pm–5:00 pm · Reception"
            action={
              <Button variant="ghost" size="sm">
                Swap
              </Button>
            }
          />
        </WorkList>
      </WorkGroup>
      <WorkGroup title="Opening checklist" count="1 of 3">
        <WorkList>
          <Step title="Unlock the front door and turn the lights on" on />
          <Step title="Check the first aid kit is stocked" />
          <Step title="Wipe down the bikes" />
        </WorkList>
      </WorkGroup>
      <WorkGroup title="Earlier" count={1} quiet>
        <WorkList>
          <WorkRow
            leading={time("6:30 am")}
            title="Morning HIIT"
            detail="Alex Chen · Studio 1"
            meta="14 / 16"
            quiet
            onOpen={() => {}}
          />
        </WorkList>
      </WorkGroup>
    </div>
  );
}
