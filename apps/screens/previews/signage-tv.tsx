import type { ScreenViewComponent } from "@composable-os/pack-signage/client";
import { ScreenPage } from "../../../packs/signage/blocks/signage-tv/screen-page.tsx";
import { HomeView, TimerView } from "../../../packs/signage/blocks/signage-views/views.tsx";
import { SCREENS, VIEWS } from "./data/signage.tsx";

const showing = SCREENS[0]?.showing;

/** The host as the TV's page meets it: a paired screen showing a timer. */
async function call<T>(name: string, input?: unknown): Promise<{ data: T; live: null }> {
  const answer = (data: unknown) => ({ data: data as T, live: null });
  if (name === "screen.current") {
    return answer({
      name: "Main floor",
      showing: showing && {
        view: showing.view,
        label: showing.label,
        args: showing.args,
        setAt: showing.setAt,
        setBy: showing.setBy,
        block: "signage-views",
        export: "TimerView",
        read: "x.signage.timerView",
      },
      selectable: VIEWS.filter((v) => v.selfSelect).map(({ key, label, description }) => ({
        key,
        label,
        description,
      })),
      settings: { home: null, idle: null, intervalSeconds: 15 },
      business: "Northside Strength",
      zone: "Europe/London",
      now: new Date().toISOString(),
    });
  }
  if (name === "x.signage.timerView" || name === "x.signage.homeView") return answer(input ?? {});
  return answer({});
}

// As the app's views module hands them over: each view's component, whatever its data.
const views = {
  "signage.home": async () => HomeView as ScreenViewComponent,
  "signage.timer": async () => TimerView as ScreenViewComponent,
};

// The page fills the screen; here it fills a 1280 by 720 frame (a transform holds what is fixed).
export const width = 1280;

export default function Preview() {
  return (
    <div className="-m-6 h-[720px] w-[1280px] [transform:translateZ(0)]">
      <ScreenPage call={call} live={null} views={views} origin="http://localhost" />
    </div>
  );
}
