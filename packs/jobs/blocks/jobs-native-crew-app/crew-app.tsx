// The crew's phone app (agreed mock-up: .kim/mockups/trade/crew-app-first-version/
// the-crew-app.html): the tabs a trade's crew gets on the shared app shell (native-app). My day,
// Van stock when the app has the Stock screens, and Account, where an iPhone's maps app is
// changed. The app signs staff in (`staffSession`), makes the hooks and starts the shell:
//
//   <AppShell session={staff} tabs={crewTabs({ jobs, vanStock: <MyStockScreen … />, storage })} />
import type { JobsHooks } from "@composable-os/pack-jobs/client";
import { CalendarDays, Truck, UserRound } from "lucide-react-native";
import { type ReactNode, useEffect, useState } from "react";
import {
  asksWhichMaps,
  MAPS_APPS,
  type MapsApp,
  type MapsChoice,
} from "../jobs-native-my-day/directions.ts";
import { MyDayScreen } from "../jobs-native-my-day/my-day.tsx";
import type { AppTab } from "../native-app/app-shell.tsx";
import { StaffAccount } from "../native-app/staff-account.tsx";
import { Button } from "../native-base/button.tsx";
import { Fact } from "../native-base/fact.tsx";
import { Sheet } from "../native-base/sheet.tsx";

/** Somewhere on the phone to keep a few words (AsyncStorage, or anything shaped like it). */
export interface PhoneStorage {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
}

const MAPS_KEY = "jobs.crew.maps";
const isMapsApp = (value: unknown): value is MapsApp => MAPS_APPS.some((app) => app.key === value);

/** The maps app chosen on this phone, kept in the app's storage. It is the phone's, not the person's. */
export function mapsChoiceIn(storage: PhoneStorage): MapsChoice {
  return {
    async get() {
      const kept = await storage.getItem(MAPS_KEY);
      return isMapsApp(kept) ? kept : null;
    },
    async set(app) {
      await storage.setItem(MAPS_KEY, app);
    },
  };
}

type CrewTab = "day" | "stock" | "account";

export function crewTabs({
  jobs,
  vanStock,
  storage,
  business,
  name,
}: {
  jobs: Parameters<typeof MyDayScreen>[0]["jobs"] & Pick<JobsHooks, "useMyVisits">;
  /** The Stock pack's screen for what the caller holds, when the business has Stock. */
  vanStock?: ReactNode;
  /** Where this phone keeps its maps app. Without it an iPhone asks each time. */
  storage?: PhoneStorage;
  business?: string | null;
  name?: string | null;
}): readonly [AppTab<CrewTab>, ...AppTab<CrewTab>[]] {
  const maps = storage ? mapsChoiceIn(storage) : undefined;
  return [
    {
      key: "day",
      label: "My day",
      icon: CalendarDays,
      render: () => (maps ? <MyDayScreen jobs={jobs} maps={maps} /> : <MyDayScreen jobs={jobs} />),
    },
    ...(vanStock
      ? [{ key: "stock" as const, label: "Van stock", icon: Truck, render: () => vanStock }]
      : []),
    {
      key: "account",
      label: "Account",
      icon: UserRound,
      render: ({ email, signOut }) => (
        <StaffAccount name={name} email={email} business={business} onSignOut={signOut}>
          {maps && asksWhichMaps() ? <DirectionsRow maps={maps} /> : null}
        </StaffAccount>
      ),
    },
  ];
}

/** Account's "Directions open in": which maps app this iPhone opens, and the way to change it. */
export function DirectionsRow({ maps }: { maps: MapsChoice }) {
  const [chosen, setChosen] = useState<MapsApp | null>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    let live = true;
    maps.get().then(
      (app) => live && setChosen(app),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [maps]);
  const choose = async (app: MapsApp) => {
    setOpen(false);
    setChosen(app);
    await maps.set(app).catch(() => undefined);
  };
  return (
    <>
      <Fact
        label="Directions open in"
        value={MAPS_APPS.find((app) => app.key === chosen)?.label ?? "Not chosen yet"}
        pressable
        onPress={() => setOpen(true)}
        divider
      />
      <Sheet open={open} title="Directions open in" onClose={() => setOpen(false)}>
        {MAPS_APPS.map((app) => (
          <Button key={app.key} label={app.label} quiet onPress={() => void choose(app.key)} />
        ))}
        <Button label="Cancel" quiet onPress={() => setOpen(false)} />
      </Sheet>
    </>
  );
}
