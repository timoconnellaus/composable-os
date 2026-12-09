import { WallEmpty, WallHeader, WallPage } from "../../../blocks/ui-wall/wall.tsx";
import { useWallUnit, WallShot } from "./data/signage.tsx";

export const width = 1248;

export default function Preview() {
  useWallUnit(12);
  return (
    <WallShot name="parts">
      <WallPage
        header={<WallHeader kicker="Monday 2 March" title="Today's classes" time="9:30 am" />}
        hints={[
          { keys: ["◀", "▶"], label: "Day" },
          { keys: ["Back"], label: "Menu" },
        ]}
      >
        <WallEmpty title="No classes today" sub="The timetable has nothing on this day." />
      </WallPage>
    </WallShot>
  );
}
