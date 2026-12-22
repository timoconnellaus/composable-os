// My day in the crew's app (stage 96 step 4, drawn by MyDayView): the crew's visits today from
// myVisits, the one they are on or going to next first. A booked visit is driven to (Start driving:
// markOnTheWay); once on the way, Start visit says they are there (markOnSite).
//
// Partly wired (stage 96 Status): the run (its stops, drives and the time back at the depot) waits on
// runs; the text on the way waits on texting from the crew's phone; the client's name and phone
// (the owner, 2026-12-10: the crew's own visits only) fill the client's row, named for their role
// (Tenant or Customer), and the Phone row, pressed to call or text them; the work order waits with
// the trade fields; the crew sees no prices, so no spending limit. On site, Finish visit says the work is done
// (markDone). The day done's driving and on-site totals wait on runs.
import { dateIn, formatClockRange, viewerTimeZone } from "@composable-os/client";
import { type JobsHooks, myDayOf } from "@composable-os/pack-jobs/client";
import { useState } from "react";
import { Alert, Linking, Platform } from "react-native";
import { MyDayView, type MyDayViewProps } from "../jobs-native-parts/my-day-view.tsx";
import { Text } from "../native-base/text.tsx";

type Hooks = Pick<JobsHooks, "useMyVisits" | "useMarkOnTheWay" | "useMarkOnSite" | "useMarkDone">;

/** A press in a state this screen does not draw yet (texting, the run): never shown. */
const idle = () => {};

/** The data the screen leaves out until its stage gives it: drawn empty in the states not shown. */
const NOT_YET = {
  time: "",
  time2: "",
  address: "",
  job: "",
  window: "",
  address2: "",
  summary: "",
  message: "",
  name: "",
  phone: "",
  n: 0,
  total: 0,
  value: "",
  value2: "",
  role: "",
  clientName: "",
  clientPhone: "",
  phonePress: undefined,
  crewNotes: "",
  day: "",
  day2: "",
  done2: 0,
  detail: "",
  place: "",
  drive: "",
  detail2: "",
  place2: "",
  status: "",
  time3: "",
  drive2: "",
  detail3: "",
  place3: "",
  time4: "",
  drive3: "",
  detail4: "",
  number: "",
  place4: "",
  window2: "",
  time5: "",
  drive4: "",
  detail5: "",
  number2: "",
  place5: "",
  window3: "",
  time6: "",
  drive5: "",
  time7: "",
  texts: [],
  minutes: "",
  minutes2: 0,
  minutes3: 0,
  firstName: "",
  name2: "",
  number3: "",
  number4: "",
  startPress: undefined,
  finishPress: undefined,
  nativePullUpSheetHandle: undefined,
  nativePullUpSheetHandleLabel: undefined,
  sendPress: idle,
  cancelPress: idle,
  donePress: idle,
  nativeRunStopPress: idle,
  nativeRunStopPress2: idle,
  nativeRunStopPress3: idle,
  nativeRunStopPress4: idle,
  showPress: idle,
  timeZone: null,
} satisfies Omit<MyDayViewProps, "date" | "count">;

/**
 * Calls or texts the client: the phone asks which (a browser has no such choice: it calls).
 * The number is dialled as written, its spaces left out.
 */
export function reach(phone: string) {
  const number = phone.replace(/[^\d+]/g, "");
  const open = (scheme: "tel" | "sms") => void Linking.openURL(`${scheme}:${number}`);
  if (Platform.OS === "web") return open("tel");
  Alert.alert(phone, undefined, [
    { text: "Call", onPress: () => open("tel") },
    { text: "Text", onPress: () => open("sms") },
    { text: "Cancel", style: "cancel" },
  ]);
}

/** The crew's day, from their visits. */
export function MyDayScreen({ jobs }: { jobs: Hooks }) {
  const visits = jobs.useMyVisits(1);
  const onTheWay = jobs.useMarkOnTheWay();
  const onSite = jobs.useMarkOnSite();
  const finish = jobs.useMarkDone();
  const [refusal, setRefusal] = useState<string | null>(null);
  if (visits.isPending) return <Text>Loading your day…</Text>;
  if (visits.error || !visits.data) return <Text>We could not load your day. Try again.</Text>;
  const items = visits.data.visits;
  const zone = items.find((v) => v.zone)?.zone ?? viewerTimeZone();
  const today = dateIn(new Date().toISOString(), zone);
  const day = myDayOf(items, today, zone);
  const current = day.current;
  const at = current ? day.visits.indexOf(current) + 1 : 0;
  const mark = async (act: typeof onTheWay, visitId: string) => {
    setRefusal(null);
    try {
      await act.mutateAsync({ visitId });
      await visits.refetch?.();
    } catch (error) {
      setRefusal(error instanceof Error ? error.message : String(error));
    }
  };
  const window =
    current?.arrivalWindow ??
    (current?.starts && current.ends ? formatClockRange(current.starts, current.ends, zone) : "");
  const base: MyDayViewProps = {
    ...NOT_YET,
    date: today,
    count: day.visits.length,
    day2: today,
    // The day's clock is read in its visits' zone, never the phone's.
    timeZone: zone,
    done2: day.done,
  };
  if (!current) {
    return day.visits.length === 0 ? <MyDayView {...base} none /> : <MyDayView {...base} done />;
  }
  const client = current.client;
  const visit = {
    address: current.site?.address ?? current.site?.name ?? "",
    job: current.job?.title ?? current.title ?? "",
    crewNotes: current.crewNotes ?? "",
    name: client?.name ?? "",
    phone: client?.phone ?? "",
    role: client ? (client.as === "tenant" ? "Tenant" : "Customer") : "",
    clientName: client?.name ?? "",
    clientPhone: client?.phone ?? "",
    phonePress: client?.phone ? { onPress: () => reach(client.phone ?? "") } : undefined,
    value: window,
  };
  return (
    <>
      {refusal && <Text tone="danger">{refusal}</Text>}
      {current.state === "booked" ? (
        <MyDayView
          {...base}
          {...visit}
          time2={current.starts ?? ""}
          window={window}
          address2={visit.address}
          startPress={() => void mark(onTheWay, current.id)}
        />
      ) : current.state === "on_site" ? (
        <MyDayView
          {...base}
          {...visit}
          onSite
          n={at}
          total={day.visits.length}
          // When they got there is not kept yet: the visit's start stands in.
          time={current.starts ?? ""}
          finishPress={() => void mark(finish, current.id)}
        />
      ) : (
        <MyDayView
          {...base}
          {...visit}
          arrived
          n={at}
          total={day.visits.length}
          // When they got there is not kept yet: the visit's start stands in.
          time={current.starts ?? ""}
          startPress={() => void mark(onSite, current.id)}
        />
      )}
    </>
  );
}
