// The crew's phone app (agreed mock-up: .kim/mockups/trade/crew-app-first-version/
// the-crew-app.html): the tabs a trade's crew gets on the shared app shell (native-app). My day,
// Van stock when the app has the Stock screens, and Account, where an iPhone's maps app is
// changed. The app signs staff in (`staffSession`), makes the hooks and starts the shell:
//
//   const tabs = useMemo(() => crewTabs({ jobs, vanStock: <MyStockScreen … />, storage }), […]);
//   <AppShell session={staff} tabs={tabs} email={kept} onSignedIn={keep} onSignedOut={clear} />
import type { JobsHooks } from "@composable-os/pack-jobs/client";
import { CalendarDays, Truck, UserRound } from "lucide-react-native";
import { type ReactNode, useEffect, useRef, useState } from "react";
import {
  asksWhichMaps,
  MAPS_APPS,
  type MapsApp,
  type MapsChoice,
} from "../jobs-native-my-day/directions.ts";
import { MyDayScreen } from "../jobs-native-my-day/my-day.tsx";
import type { AddPart, PartsHooks } from "../jobs-native-my-day/parts.tsx";
import type { PhotosHooks, PhotosOnAVisit } from "../jobs-native-my-day/photos.tsx";
import type { AppTab } from "../native-app/app-shell.tsx";
import { StaffAccount } from "../native-app/staff-account.tsx";
import { Button } from "../native-base/button.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { PickRow } from "../native-base/pick-row.tsx";
import { Sheet } from "../native-base/sheet.tsx";
import { Text } from "../native-base/text.tsx";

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
  addPart,
  camera,
  vanStock,
  storage,
  business,
  name,
}: {
  /** With the parts hooks too, a visit shows the parts used on its job. */
  jobs: Parameters<typeof MyDayScreen>[0]["jobs"] &
    Pick<JobsHooks, "useMyVisits"> &
    Partial<PartsHooks> &
    Partial<PhotosHooks>;
  /** The Stock pack's picker of a part from the van (`UsePartScreen`), when the business has Stock. */
  addPart?: AddPart;
  /**
   * The phone's camera and photos, and the way a picture is sent to the host (the typed client's
   * `createFileUpload`). Without it a visit lists its photos and adds none.
   */
  camera?: Pick<PhotosOnAVisit, "take" | "choose" | "upload">;
  /** The Stock pack's screen for what the caller holds, when the business has Stock. */
  vanStock?: ReactNode;
  /** Where this phone keeps its maps app. Without it an iPhone asks each time. */
  storage?: PhoneStorage;
  business?: string | null;
  name?: string | null;
}): readonly [AppTab<CrewTab>, ...AppTab<CrewTab>[]] {
  const maps = storage ? mapsChoiceIn(storage) : undefined;
  const { useMyJob, useAddMaterial, useRemoveMaterial } = jobs;
  const parts =
    useMyJob && useAddMaterial && useRemoveMaterial
      ? { jobs: { useMyJob, useAddMaterial, useRemoveMaterial }, addPart }
      : undefined;
  const { useAddPhoto } = jobs;
  const photos =
    useMyJob && useAddPhoto ? { jobs: { useMyJob, useAddPhoto }, ...camera } : undefined;
  // Pictures on their way to a visit, for as long as these tabs are the app's: another tab
  // opened and My day opened again still owes them.
  const photosKept = new Map<string, { current: unknown }>();
  return [
    {
      key: "day",
      label: "My day",
      icon: CalendarDays,
      render: () => (
        <MyDayScreen
          jobs={jobs}
          maps={maps}
          parts={parts}
          photos={photos}
          photosKept={photosKept}
        />
      ),
    },
    ...(vanStock
      ? [
          {
            key: "stock" as const,
            label: "Van stock",
            icon: Truck,
            render: () => vanStock,
            // The Stock pack's screen draws its own.
            ownScreen: true,
          },
        ]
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
  const [failed, setFailed] = useState(false);
  // A choice made here wins over a read of the phone's storage that lands after it.
  const picked = useRef(false);
  useEffect(() => {
    let live = true;
    maps.get().then(
      (app) => live && !picked.current && setChosen(app),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [maps]);
  const choose = async (app: MapsApp) => {
    const before = chosen;
    picked.current = true;
    setOpen(false);
    setFailed(false);
    setChosen(app);
    try {
      await maps.set(app);
    } catch {
      setChosen(before);
      setFailed(true);
    }
  };
  return (
    <>
      <PickRow
        label="Directions open in"
        value={MAPS_APPS.find((app) => app.key === chosen)?.label ?? "Not chosen yet"}
        onPress={() => setOpen(true)}
        divider
      />
      {failed ? (
        <Text tone="danger" accessibilityRole="alert">
          We could not keep that on this phone. Try again.
        </Text>
      ) : null}
      <Sheet open={open} title="Directions open in" onClose={() => setOpen(false)}>
        {MAPS_APPS.map((app, index) => (
          <OptionRow
            key={app.key}
            title={app.label}
            selected={app.key === chosen}
            divider={index > 0}
            onPress={() => void choose(app.key)}
          />
        ))}
        <Button label="Cancel" quiet onPress={() => setOpen(false)} />
      </Sheet>
    </>
  );
}
