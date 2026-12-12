import type { TimerArgs } from "@composable-os/pack-signage/client";
import {
  HomeView,
  IdleView,
  MessageView,
  SlidesView,
  TimerView,
} from "../../../packs/signage/blocks/signage-views/views.tsx";
import { SCREENS, SLIDES, useWallUnit, WALL, WallShot } from "./data/signage.tsx";

// Five views at 600 by 337.5: two to a row.
const UNIT = 6;
export const width = 1264;

const timer = (SCREENS[0]?.showing?.args ?? { mode: "intervals" }) as TimerArgs;

export default function Preview() {
  useWallUnit(UNIT);
  return (
    <div className="grid grid-cols-2 gap-4">
      <WallShot name="home">
        <HomeView {...WALL} data={{}} args={{}} />
      </WallShot>
      <WallShot name="timer">
        <TimerView {...WALL} data={timer} args={timer} />
      </WallShot>
      <WallShot name="message">
        <MessageView
          {...WALL}
          data={{ headline: "Showers closed until 11", sub: "Use the ones by the studio." }}
          args={{}}
        />
      </WallShot>
      <WallShot name="slides">
        <SlidesView {...WALL} data={{ slides: SLIDES.filter((s) => s.enabled) }} args={{}} />
      </WallShot>
      <WallShot name="idle">
        <IdleView {...WALL} data={{}} args={{}} />
      </WallShot>
    </div>
  );
}
