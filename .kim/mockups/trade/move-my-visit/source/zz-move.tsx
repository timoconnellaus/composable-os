// MOCK-UP ONLY (the source of the pictures, not part of the app): a tradie moves their own visit from the phone.
import { formatDayTime } from "@composable-os/client";
import {
  createJobsHooks,
  JOBS_HOOKS_CALL,
  type JobsOperations,
} from "@composable-os/pack-jobs/client";
import { type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { View } from "react-native";
import { Button } from "../../../../blocks/native-base/button.tsx";
import { DatePickerField } from "../../../../blocks/native-base/date-picker.tsx";
import { Field } from "../../../../blocks/native-base/field.tsx";
import { Banner, NoticeBar } from "../../../../blocks/native-base/notice.tsx";
import { Scrim, SheetPanel } from "../../../../blocks/native-base/sheet.tsx";
import { Text } from "../../../../blocks/native-base/text.tsx";
import { MyDayScreen } from "../../../../packs/jobs/blocks/jobs-native-my-day/my-day.tsx";
import { fakeClient, react } from "../../src/fake.ts";

const zone = "Australia/Sydney";
const today = new Intl.DateTimeFormat("en-CA", { timeZone: zone }).format(new Date());
const at = (time: string) => `${today}T${time}:00+11:00`;
export const NEW_TIME = "2026-03-04T13:00:00+11:00";

const visit = (id: string, starts: string, ends: string, title: string, address: string, name: string, phone: string) => ({
  id,
  title,
  visitType: "visit",
  starts: at(starts),
  ends: at(ends),
  zone,
  arrivalWindow: null,
  state: "booked" as const,
  placeId: `p${id}`,
  lead: true,
  crewNotes: null,
  job: { id: `j${id}`, title, urgent: false },
  site: { id: `s${id}`, name: null, address, hazards: null },
  client: { as: "customer" as const, name, phone },
});
const FIRST = visit("1", "07:30", "08:30", "Two power points in the garage", "12 Example Street, Tarrow Bend", "Mira Tannock", "0491 570 156");
const SECOND = visit("2", "10:00", "11:00", "Safety check before sale", "4 Sample Road, Fig Hollow", "Oskar Lind", "0491 570 157");

const hooks = (visits: unknown[]) =>
  createJobsHooks(
    react,
    fakeClient<JobsOperations>(JOBS_HOOKS_CALL, {
      "x.jobs.myVisits": { visits, truncated: false } as never,
    }),
  );
const THIRD = visit("3", "13:00", "14:30", "Lights out in the stairwell", "88 Placeholder Parade, Tarrow Bend", "Pell Quarrie", "0491 570 158");
const BOTH = hooks([FIRST, SECOND, THIRD]);
const AFTER = hooks([SECOND, THIRD]);
const when = (iso: string) => formatDayTime(iso, { zone, weekday: true, year: false });

/** The day with "Move visit" under its main button. */
function Day({ moved }: { moved?: boolean }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const id = setInterval(() => {
      const start = [...document.querySelectorAll('[role="button"]')].find((b) =>
        (b.textContent ?? "").startsWith("Start driving"),
      );
      const holder = start?.parentElement;
      if (!holder?.parentElement) return;
      clearInterval(id);
      const div = document.createElement("div");
      div.style.alignSelf = "stretch";
      holder.parentElement.insertBefore(div, holder.nextSibling);
      setSlot(div);
    }, 30);
    return () => clearInterval(id);
  }, []);
  return (
    <>
      <MyDayScreen jobs={moved ? AFTER : BOTH} />
      {slot && createPortal(<Button quiet label="Move visit" onPress={() => {}} />, slot)}
    </>
  );
}

function Over({ children }: { children: ReactNode }) {
  return (
    <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}>
      <Scrim onPress={() => {}} />
      {children}
    </View>
  );
}

function MoveSheet({ refused }: { refused?: boolean }) {
  return (
    <SheetPanel title="Move visit">
      <View style={{ gap: 2 }}>
        <Text weight="600">12 Example Street, Tarrow Bend</Text>
        <Text tone="muted">Two power points in the garage</Text>
        <Text tone="muted">{`Booked for ${when(FIRST.starts)}`}</Text>
      </View>
      {refused && (
        <Banner
          tone="attention"
          message="Dale Nguyen has another visit then: Wed 4 Mar, 12:30 pm to 2:00 pm."
        />
      )}
      <DatePickerField
        mode="datetime"
        label="New time"
        caption="New time"
        zone={zone}
        value={NEW_TIME}
        minuteStep={15}
        onSave={() => {}}
      />
      <Field label="Reason" need="optional" value={refused ? "" : "Customer asked for Wednesday"} onChangeText={() => {}} />
      <Button label="Move visit" size="large" onPress={() => {}} />
    </SheetPanel>
  );
}

export function Mock({ step }: { step: 1 | 2 | 3 | 4 }) {
  if (step === 1) return <Day />;
  if (step === 4)
    return (
      <>
        <Day moved />
        <View style={{ position: "absolute", left: 0, right: 0, top: 48 }}>
          <NoticeBar action="Undo" message={`Visit moved to ${when(NEW_TIME)}`} />
        </View>
      </>
    );
  return (
    <>
      <Day />
      <Over>
        <MoveSheet refused={step === 3} />
      </Over>
    </>
  );
}
