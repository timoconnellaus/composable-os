import { formatClock, formatDay } from "@composable-os/client";
import { t } from "@composable-os/pack-jobs/messages";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { EmptyState } from "../native-base/empty-state.tsx";
import { Fact } from "../native-base/fact.tsx";
import { List } from "../native-base/list.tsx";
import { MessageDraft } from "../native-base/message-draft.tsx";
import { Banner } from "../native-base/notice.tsx";
import { PullUpSheet } from "../native-base/pull-up-sheet.tsx";
import { DriveLeg, RunStop } from "../native-base/run-stop.tsx";
import { Text } from "../native-base/text.tsx";
import { NextVisit } from "./next-visit.tsx";
import { VisitHeading } from "./visit-heading.tsx";

export interface MyDayViewText {
  id: string;
  effect: string;
}

export interface MyDayViewProps {
  onTheWay?: boolean;
  arrived?: boolean;
  onSite?: boolean;
  done?: boolean;
  none?: boolean;
  noSignal?: boolean;
  pulledUp?: boolean;
  added?: boolean;
  late?: boolean;
  date: string;
  count: number;
  depot?: string;
  time?: string;
  timeZone: string | null;
  time2: string;
  address: string;
  job: string;
  window: string;
  role: string;
  clientName: string;
  clientPhone: string;
  phonePress?: Partial<ComponentProps<typeof Fact>>;
  address2: string;
  n: number;
  total: number;
  minutes: string;
  summary: string;
  message: string;
  name: string;
  phone: string;
  firstName: string;
  value: string;
  value2: string;
  crewNotes: string;
  day: string;
  day2: string;
  done2: number;
  detail: string;
  place: string;
  drive: string;
  detail2: string;
  number: ComponentProps<typeof RunStop>["number"];
  place2: string;
  status: string;
  time3: string;
  drive2: string;
  detail3: string;
  number2: ComponentProps<typeof RunStop>["number"];
  place3: string;
  time4: string;
  drive3: string;
  detail4: string;
  number3: ComponentProps<typeof RunStop>["number"];
  place4: string;
  window2: string;
  time5: string;
  drive4: string;
  detail5: string;
  number4: ComponentProps<typeof RunStop>["number"];
  place5: string;
  window3: string;
  time6: string;
  drive5: string;
  time7?: string;
  texts: MyDayViewText[];
  minutes2: number;
  minutes3: number;
  name2: string;
  startPress?: ComponentProps<typeof Button>["onPress"];
  nativePullUpSheetHandle: ComponentProps<typeof PullUpSheet>["onHandle"];
  nativePullUpSheetHandleLabel: ComponentProps<typeof PullUpSheet>["handleLabel"];
  sendPress: ComponentProps<typeof Button>["onPress"];
  finishPress?: ComponentProps<typeof Button>["onPress"];
  cancelPress: ComponentProps<typeof Button>["onPress"];
  donePress: ComponentProps<typeof RunStop>["onPress"];
  nativeRunStopPress: ComponentProps<typeof RunStop>["onPress"];
  nativeRunStopPress2: ComponentProps<typeof RunStop>["onPress"];
  nativeRunStopPress3: ComponentProps<typeof RunStop>["onPress"];
  nativeRunStopPress4: ComponentProps<typeof RunStop>["onPress"];
  showPress: ComponentProps<typeof Button>["onPress"];
}

export function MyDayView({
  onTheWay = false,
  arrived = false,
  onSite = false,
  done = false,
  none = false,
  noSignal = false,
  pulledUp = false,
  added = false,
  late = false,
  date,
  count,
  depot,
  time,
  timeZone,
  time2,
  address,
  job,
  window,
  role,
  clientName,
  clientPhone,
  phonePress,
  address2,
  n,
  total,
  minutes,
  summary,
  message,
  name,
  phone,
  firstName,
  value,
  value2,
  crewNotes,
  day,
  day2,
  done2,
  detail,
  place,
  drive,
  detail2,
  number,
  place2,
  status,
  time3,
  drive2,
  detail3,
  number2,
  place3,
  time4,
  drive3,
  detail4,
  number3,
  place4,
  window2,
  time5,
  drive4,
  detail5,
  number4,
  place5,
  window3,
  time6,
  drive5,
  time7,
  texts,
  minutes2,
  minutes3,
  name2,
  startPress,
  nativePullUpSheetHandle,
  nativePullUpSheetHandleLabel,
  sendPress,
  finishPress,
  cancelPress,
  donePress,
  nativeRunStopPress,
  nativeRunStopPress2,
  nativeRunStopPress3,
  nativeRunStopPress4,
  showPress,
}: MyDayViewProps) {
  return (
    <View style={styles.root}>
      <View style={styles.body}>
        {!onTheWay &&
        !arrived &&
        !onSite &&
        !done &&
        !none &&
        !noSignal &&
        !pulledUp &&
        !added &&
        !late ? (
          <View style={{ alignSelf: "stretch" }}>
            <PullUpSheet
              content={
                <>
                  <View style={styles.day}>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="small" tone="muted" weight="regular">
                        {formatDay(date, { weekday: "long", month: "long", year: false })}
                      </Text>
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="title" tone="default" weight="semibold">
                        {t("trade.myDay.visitsToday", { count })}
                      </Text>
                    </View>
                    {depot !== undefined && time !== undefined && (
                      <View style={{ alignSelf: "stretch" }}>
                        <Text size="body" tone="muted" weight="regular">
                          {t("trade.myDay.backAbout", { depot, time: formatClock(time, timeZone) })}
                        </Text>
                      </View>
                    )}
                  </View>
                  <View style={styles.visit}>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="small" tone="muted" weight="regular">
                        {t("trade.myDay.firstVisit", { time: formatClock(time2, timeZone) })}
                      </Text>
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="heading" tone="default" weight="semibold">
                        {address}
                      </Text>
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="body" tone="muted" weight="regular">
                        {job}
                      </Text>
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="body" tone="default" weight="regular">
                        {window}
                      </Text>
                    </View>
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <List>
                      {
                        <>
                          <View style={{ alignSelf: "stretch" }}>
                            <Fact label={role} value={clientName} divider={false} />
                          </View>
                          <Fact
                            label={t("trade.myDay.fact.phone")}
                            value={clientPhone}
                            divider
                            pressable
                            {...phonePress}
                          />
                        </>
                      }
                    </List>
                  </View>
                  {startPress !== undefined && (
                    <View style={{ alignSelf: "stretch" }}>
                      <Button
                        label={t("trade.myDay.drive.start", { address: address2 })}
                        size="large"
                        onPress={startPress}
                      />
                    </View>
                  )}
                </>
              }
              handleLabel={nativePullUpSheetHandleLabel}
              onHandle={nativePullUpSheetHandle}
            />
          </View>
        ) : onTheWay ? (
          <View style={{ alignSelf: "stretch" }}>
            <PullUpSheet
              content={
                <>
                  <View style={{ alignSelf: "stretch" }}>
                    <NextVisit
                      n={n}
                      total={total}
                      minutes={minutes}
                      time={time ?? ""}
                      timeZone={timeZone}
                    />
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <VisitHeading address={address} summary={summary} window={window} />
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <List>
                      {
                        <>
                          <View style={{ alignSelf: "stretch" }}>
                            <Fact label={role} value={clientName} divider={false} />
                          </View>
                          <Fact
                            label={t("trade.myDay.fact.phone")}
                            value={clientPhone}
                            divider
                            pressable
                            {...phonePress}
                          />
                        </>
                      }
                    </List>
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <MessageDraft to={t("trade.myDay.textTo", { name, phone })} message={message} />
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <Button
                      label={t("trade.myDay.text.send", { firstName })}
                      size="large"
                      onPress={sendPress}
                    />
                  </View>
                </>
              }
              handleLabel={nativePullUpSheetHandleLabel}
              onHandle={nativePullUpSheetHandle}
            />
          </View>
        ) : arrived ? (
          <View style={{ alignSelf: "stretch" }}>
            <PullUpSheet
              content={
                <>
                  <View style={styles.visit2}>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="small" tone="muted" weight="regular">
                        {t("trade.myDay.visitArrived", {
                          n,
                          total,
                          time: formatClock(time, timeZone),
                        })}
                      </Text>
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="title" tone="default" weight="semibold">
                        {address}
                      </Text>
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="body" tone="default" weight="regular">
                        {job}
                      </Text>
                    </View>
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <List>
                      {
                        <>
                          <View style={{ alignSelf: "stretch" }}>
                            <Fact label={role} value={clientName} divider={false} />
                          </View>
                          <Fact
                            label={t("trade.myDay.fact.phone")}
                            value={clientPhone}
                            divider
                            pressable
                            {...phonePress}
                          />
                          <View style={{ alignSelf: "stretch" }}>
                            <Fact label={t("trade.myDay.fact.window")} value={value} divider />
                          </View>
                          <View style={{ alignSelf: "stretch" }}>
                            <Fact label={t("trade.myDay.fact.workOrder")} value={value2} divider />
                          </View>
                        </>
                      }
                    </List>
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <Banner tone="attention" message={crewNotes} />
                  </View>
                  {startPress !== undefined && (
                    <View style={{ alignSelf: "stretch" }}>
                      <Button
                        label={t("trade.myDay.visit.start")}
                        size="large"
                        onPress={startPress}
                      />
                    </View>
                  )}
                </>
              }
              handleLabel={nativePullUpSheetHandleLabel}
              onHandle={nativePullUpSheetHandle}
            />
          </View>
        ) : onSite ? (
          <View style={{ alignSelf: "stretch" }}>
            <PullUpSheet
              content={
                <>
                  <View style={styles.visit3}>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="small" tone="muted" weight="regular">
                        {t("trade.myDay.visitArrived", {
                          n,
                          total,
                          time: formatClock(time, timeZone),
                        })}
                      </Text>
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="title" tone="default" weight="semibold">
                        {address}
                      </Text>
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="body" tone="default" weight="regular">
                        {job}
                      </Text>
                    </View>
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <List>
                      {
                        <>
                          <View style={{ alignSelf: "stretch" }}>
                            <Fact label={role} value={clientName} divider={false} />
                          </View>
                          <Fact
                            label={t("trade.myDay.fact.phone")}
                            value={clientPhone}
                            divider
                            pressable
                            {...phonePress}
                          />
                          <View style={{ alignSelf: "stretch" }}>
                            <Fact label={t("trade.myDay.fact.window")} value={value} divider />
                          </View>
                          <View style={{ alignSelf: "stretch" }}>
                            <Fact label={t("trade.myDay.fact.workOrder")} value={value2} divider />
                          </View>
                        </>
                      }
                    </List>
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <Banner tone="attention" message={crewNotes} />
                  </View>
                  {finishPress !== undefined && (
                    <View style={{ alignSelf: "stretch" }}>
                      <Button
                        label={t("trade.myDay.visit.finish")}
                        size="large"
                        onPress={finishPress}
                      />
                    </View>
                  )}
                </>
              }
              handleLabel={nativePullUpSheetHandleLabel}
              onHandle={nativePullUpSheetHandle}
            />
          </View>
        ) : done ? (
          <View style={{ alignSelf: "stretch" }}>
            <PullUpSheet
              content={
                <>
                  <View style={styles.day2}>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="small" tone="muted" weight="regular">
                        {formatDay(date, { weekday: "long", month: "long", year: false })}
                      </Text>
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="title" tone="default" weight="semibold">
                        {t("trade.myDay.allDone", { count })}
                      </Text>
                    </View>
                    {depot !== undefined && time !== undefined && (
                      <View style={{ alignSelf: "stretch" }}>
                        <Text size="body" tone="muted" weight="regular">
                          {t("trade.myDay.backAt", { depot, time: formatClock(time, timeZone) })}
                        </Text>
                      </View>
                    )}
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <List>
                      {
                        <>
                          <View style={{ alignSelf: "stretch" }}>
                            <Fact
                              label={t("trade.myDay.done.driving")}
                              value={value}
                              divider={false}
                            />
                          </View>
                          <View style={{ alignSelf: "stretch" }}>
                            <Fact label={t("trade.myDay.done.onSite")} value={value2} divider />
                          </View>
                        </>
                      }
                    </List>
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <Text size="body" tone="muted" weight="regular">
                      {t("trade.myDay.runNotSent", { day })}
                    </Text>
                  </View>
                </>
              }
              handleLabel={nativePullUpSheetHandleLabel}
              onHandle={nativePullUpSheetHandle}
            />
          </View>
        ) : none ? (
          <View style={{ alignSelf: "stretch" }}>
            <PullUpSheet
              content={
                <View style={{ alignSelf: "stretch" }}>
                  <EmptyState
                    title={t("trade.myDay.empty.title")}
                    line={t("trade.myDay.empty.line", {
                      day: formatDay(day2, { weekday: "long", month: "long", year: false }),
                    })}
                  />
                </View>
              }
              handleLabel={nativePullUpSheetHandleLabel}
              onHandle={nativePullUpSheetHandle}
            />
          </View>
        ) : noSignal ? (
          <View style={{ alignSelf: "stretch" }}>
            <PullUpSheet
              content={
                <>
                  <View style={{ alignSelf: "stretch" }}>
                    <Banner
                      tone="quiet"
                      message={t("trade.myDay.noSignal.runAsAt", {
                        time: formatClock(time, timeZone),
                      })}
                    />
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <NextVisit
                      n={n}
                      total={total}
                      minutes={minutes}
                      time={time2}
                      timeZone={timeZone}
                    />
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <VisitHeading address={address} summary={summary} window={window} />
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <List>
                      {
                        <>
                          <View style={{ alignSelf: "stretch" }}>
                            <Fact label={role} value={clientName} divider={false} />
                          </View>
                          <Fact
                            label={t("trade.myDay.fact.phone")}
                            value={clientPhone}
                            divider
                            pressable
                            {...phonePress}
                          />
                        </>
                      }
                    </List>
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <MessageDraft to={t("trade.myDay.textTo", { name, phone })} message={message} />
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <Text size="body" tone="danger" weight="regular">
                      {t("trade.myDay.noSignal.textNotSent")}
                    </Text>
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <Button
                      label={t("trade.myDay.text.cancel", { firstName })}
                      quiet
                      size="large"
                      onPress={cancelPress}
                    />
                  </View>
                </>
              }
              handleLabel={nativePullUpSheetHandleLabel}
              onHandle={nativePullUpSheetHandle}
            />
          </View>
        ) : pulledUp ? (
          <View style={{ alignSelf: "stretch" }}>
            <PullUpSheet
              content={
                <>
                  <View style={styles.day3}>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="small" tone="muted" weight="regular">
                        {formatDay(date, { weekday: "long", month: "long", year: false })}
                      </Text>
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="title" tone="default" weight="semibold">
                        {t("trade.myDay.visitsDone", { count, done: done2 })}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.run}>
                    <View style={{ alignSelf: "stretch" }}>
                      <RunStop
                        state="done"
                        place={place}
                        time={formatClock(time2, timeZone)}
                        detail={detail}
                        status={t("trade.myDay.stop.done", { time: formatClock(time, timeZone) })}
                        onPress={donePress}
                      />
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <DriveLeg drive={drive} />
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <RunStop
                        state="next"
                        number={number}
                        place={place2}
                        time={formatClock(time3, timeZone)}
                        detail={detail2}
                        status={status}
                        onPress={nativeRunStopPress}
                      />
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <DriveLeg drive={drive2} />
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <RunStop
                        state="later"
                        number={number2}
                        place={place3}
                        time={formatClock(time4, timeZone)}
                        detail={detail3}
                        status={window}
                        onPress={nativeRunStopPress2}
                      />
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <DriveLeg drive={drive3} />
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <RunStop
                        state="later"
                        number={number3}
                        place={place4}
                        time={formatClock(time5, timeZone)}
                        detail={detail4}
                        status={window2}
                        onPress={nativeRunStopPress3}
                      />
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <DriveLeg drive={drive4} />
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <RunStop
                        state="later"
                        number={number4}
                        place={place5}
                        time={formatClock(time6, timeZone)}
                        detail={detail5}
                        status={window3}
                        onPress={nativeRunStopPress4}
                      />
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <DriveLeg drive={drive5} />
                    </View>
                  </View>
                </>
              }
              handleLabel={nativePullUpSheetHandleLabel}
              onHandle={nativePullUpSheetHandle}
            />
          </View>
        ) : added ? (
          <View style={{ alignSelf: "stretch" }}>
            <PullUpSheet
              content={
                <>
                  <View style={styles.change}>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="small" tone="muted" weight="regular">
                        {t("trade.myDay.runChanged", { name, time: formatClock(time, timeZone) })}
                      </Text>
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="title" tone="default" weight="semibold">
                        {t("trade.myDay.visitAdded", { time: formatClock(time2, timeZone) })}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.visit4}>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="heading" tone="default" weight="semibold">
                        {address}
                      </Text>
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="body" tone="muted" weight="regular">
                        {job}
                      </Text>
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="body" tone="default" weight="regular">
                        {window}
                      </Text>
                    </View>
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <List>
                      {
                        <>
                          <View style={{ alignSelf: "stretch" }}>
                            <Fact label={role} value={clientName} divider={false} />
                          </View>
                          <Fact
                            label={t("trade.myDay.fact.phone")}
                            value={clientPhone}
                            divider
                            pressable
                            {...phonePress}
                          />
                        </>
                      }
                    </List>
                  </View>
                  <View style={styles.effects}>
                    {texts.map((text) => (
                      <View key={text.id} style={{ alignSelf: "stretch" }}>
                        <Text size="body" tone="default" weight="regular">
                          {text.effect}
                        </Text>
                      </View>
                    ))}
                    {depot !== undefined && time7 !== undefined && (
                      <View style={{ alignSelf: "stretch" }}>
                        <Text size="body" tone="default" weight="regular">
                          {t("trade.myDay.backAbout", { depot, time: time7 })}
                        </Text>
                      </View>
                    )}
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <Text size="small" tone="muted" weight="regular">
                      {t("trade.myDay.nextVisit", { address: address2, minutes: minutes2 })}
                    </Text>
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <Button label={t("trade.myDay.run.show")} size="large" onPress={showPress} />
                  </View>
                </>
              }
              handleLabel={nativePullUpSheetHandleLabel}
              onHandle={nativePullUpSheetHandle}
            />
          </View>
        ) : (
          <View style={{ alignSelf: "stretch" }}>
            <PullUpSheet
              content={
                <>
                  <View style={styles.eta}>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="small" tone="muted" weight="regular">
                        {t("trade.myDay.visitOf", { n, total })}
                      </Text>
                    </View>
                    <View style={styles.etaRow}>
                      <Text size="title" tone="default" weight="semibold">
                        {t("trade.myDay.minAway", { minutes: minutes2 })}
                      </Text>
                      <Text size="body" tone="muted" weight="regular">
                        {t("trade.myDay.arriving", { time: formatClock(time, timeZone) })}
                      </Text>
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="body" tone="danger" weight="semibold">
                        {t("trade.myDay.lateBy", { minutes: minutes3 })}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.visit5}>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="heading" tone="default" weight="semibold">
                        {address}
                      </Text>
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="body" tone="muted" weight="regular">
                        {job}
                      </Text>
                    </View>
                    <View style={{ alignSelf: "stretch" }}>
                      <Text size="body" tone="default" weight="regular">
                        {window}
                      </Text>
                    </View>
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <List>
                      {
                        <>
                          <View style={{ alignSelf: "stretch" }}>
                            <Fact label={role} value={clientName} divider={false} />
                          </View>
                          <Fact
                            label={t("trade.myDay.fact.phone")}
                            value={clientPhone}
                            divider
                            pressable
                            {...phonePress}
                          />
                        </>
                      }
                    </List>
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <MessageDraft to={t("trade.myDay.textTo", { name, phone })} message={message} />
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <Button
                      label={t("trade.myDay.text.send", { firstName })}
                      size="large"
                      onPress={sendPress}
                    />
                  </View>
                  <View style={{ alignSelf: "stretch" }}>
                    <Banner
                      tone="quiet"
                      message={t("trade.myDay.late.officeTold", {
                        name: name2,
                        time: formatClock(time2, timeZone),
                      })}
                    />
                  </View>
                </>
              }
              handleLabel={nativePullUpSheetHandleLabel}
              onHandle={nativePullUpSheetHandle}
            />
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: "column", alignItems: "stretch", flex: 1, overflow: "hidden" },
  body: {
    flexDirection: "column",
    justifyContent: "flex-end",
    alignItems: "flex-start",
    flex: 1,
    minHeight: 0,
    alignSelf: "stretch",
  },
  day: { flexDirection: "column", gap: 2, alignItems: "flex-start", alignSelf: "stretch" },
  visit: { flexDirection: "column", gap: 3, alignItems: "flex-start", alignSelf: "stretch" },
  visit2: { flexDirection: "column", gap: 2, alignItems: "flex-start", alignSelf: "stretch" },
  visit3: { flexDirection: "column", gap: 2, alignItems: "flex-start", alignSelf: "stretch" },
  day2: { flexDirection: "column", gap: 2, alignItems: "flex-start", alignSelf: "stretch" },
  day3: { flexDirection: "column", gap: 2, alignItems: "flex-start", alignSelf: "stretch" },
  run: { flexDirection: "column", alignItems: "flex-start", alignSelf: "stretch" },
  change: { flexDirection: "column", gap: 2, alignItems: "flex-start", alignSelf: "stretch" },
  visit4: { flexDirection: "column", gap: 3, alignItems: "flex-start", alignSelf: "stretch" },
  effects: { flexDirection: "column", gap: 3, alignItems: "flex-start", alignSelf: "stretch" },
  eta: { flexDirection: "column", gap: 2, alignItems: "flex-start", alignSelf: "stretch" },
  etaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    alignSelf: "stretch",
  },
  visit5: { flexDirection: "column", gap: 3, alignItems: "flex-start", alignSelf: "stretch" },
});
