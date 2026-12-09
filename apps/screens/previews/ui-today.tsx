import { Button } from "../../../blocks/ui-button/button.tsx";
import { TileRow, TodaySection, TodayTile } from "../../../blocks/ui-today/today.tsx";

export const width = 640;

export default function Preview() {
  return (
    <TodaySection
      className="self-stretch"
      title="Today"
      countLabel="3"
      action={
        <Button variant="ghost" size="sm">
          See all
        </Button>
      }
      content={
        <TileRow
          className="self-stretch"
          tiles={
            <>
              <li className="min-w-0 flex-1 flex">
                <TodayTile className="flex-1" label="Visits" value="12" detail="3 still to start" />
              </li>
              <li className="min-w-0 flex-1 flex">
                <TodayTile
                  className="flex-1"
                  label="Time to approve"
                  value="5"
                  detail="Last week"
                  attention
                  attentionLabel="Overdue"
                />
              </li>
              <li className="min-w-0 flex-1 flex">
                <TodayTile
                  className="flex-1"
                  label="Away"
                  value="2"
                  hasCompare
                  compare="1 more than last week"
                  rootPress={{ onClick: () => {} }}
                />
              </li>
            </>
          }
        />
      }
    />
  );
}
