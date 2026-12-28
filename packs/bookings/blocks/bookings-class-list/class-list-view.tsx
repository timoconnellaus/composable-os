// "Health note" and the line under the name: .kim/mockups/gym/health-holds (letter-5).
import { t } from "@composable-os/pack-bookings/messages";
import type { ComponentProps } from "react";
import {
  CallButton,
  CareBadges,
  type CareMarks,
  hasCareBadges,
} from "../bookings-one-to-one-parts/class-care.tsx";
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import { Field, FieldDescription, FieldLabel } from "../ui-field/field.tsx";
import { PageBack, PageBackMark, PageHeader } from "../ui-page-layout/page-layout.tsx";
import { QueueGroup, WorkRow } from "../ui-queue/queue.tsx";

export interface ClassListViewWorkRow {
  id: string;
  fact1: string;
  /** Of a waiter: whether they were asked about a place, and what they said. */
  line?: string;
  title: string;
  divider: boolean;
  /** Their bookings are on hold: said beside the name, never why (stage 146). */
  onHold?: boolean;
  /** What the class needs that they do not have (any more): "Needs Reformer Intro" (stage 157). */
  missing?: string | null;
  /** Photos they said no to, and what is still to sign (stage 178). */
  care?: CareMarks;
  /** Opens whom to call for them. */
  onCall?: () => void;
  /** Said beside the name, with the line written for coaches under it, never an answer (stage 177). */
  healthNote?: boolean;
  healthLine?: string;
}

export interface ClassListViewQueueGroup {
  id: string;
  label: string;
  count: number;
  workRows: ClassListViewWorkRow[];
}

export interface ClassListViewField {
  id: string;
  checkboxCheckbox?: Partial<ComponentProps<typeof Checkbox>>;
  name: string;
  line: string;
  checked: boolean;
  onHold?: boolean;
  /** What the class needs that they do not have (any more): "Needs Reformer Intro" (stage 157). */
  missing?: string | null;
  /** Photos they said no to, and what is still to sign (stage 178). */
  care?: CareMarks;
  /** Opens whom to call for them. */
  onCall?: () => void;
  /** Said beside the name, with the line written for coaches under it, never an answer (stage 177). */
  healthNote?: boolean;
  healthLine?: string;
}

export interface ClassListViewProps {
  checkIn?: boolean;
  summary: string;
  title: string;
  label: string;
  count: number;
  bookSomeoneInPress?: Partial<ComponentProps<typeof Button>>;
  cancelClassPress?: Partial<ComponentProps<typeof Button>>;
  queueGroups: ClassListViewQueueGroup[];
  fields: ClassListViewField[];
  pageHeaderHref?: ComponentProps<typeof PageBack>["href"];
}

/** What staff see beside a name: on hold and never why, what they are missing, a health note, photos and what is to sign. */
function Marks({
  onHold,
  missing,
  healthNote,
  care,
}: Pick<ClassListViewField, "onHold" | "missing" | "healthNote" | "care">) {
  return (
    <>
      {onHold ? (
        <Badge className="phone:self-start" variant="warning">
          {t("gym.bookings.onHold")}
        </Badge>
      ) : null}
      {missing ? (
        <Badge className="phone:self-start" variant="warning">
          {missing}
        </Badge>
      ) : null}
      {healthNote ? (
        <Badge className="phone:self-start" variant="secondary" data-cos="part:booking.healthNote">
          {t("gym.bookings.healthNote")}
        </Badge>
      ) : null}
      <CareBadges care={care} />
    </>
  );
}

export function ClassListView({
  checkIn = false,
  summary,
  title,
  label,
  count,
  bookSomeoneInPress,
  cancelClassPress,
  queueGroups,
  fields,
  pageHeaderHref,
}: ClassListViewProps) {
  return (
    <div className="flex flex-col items-start">
      <PageHeader
        className="self-stretch"
        title={title}
        description={summary}
        count={false}
        back={
          <PageBack href={pageHeaderHref}>
            <PageBackMark />
            {t("gym.bookings.timetable")}
          </PageBack>
        }
      />
      <div className="flex flex-col items-start self-stretch overflow-hidden">
        <div className="flex flex-col gap-2 px-4 pt-3 pb-6 items-start self-stretch">
          {checkIn && (
            <QueueGroup
              className="self-stretch"
              tone="plain"
              hasNote={false}
              label={label}
              rows={
                <div className="flex flex-col gap-2 px-4 py-3 self-stretch">
                  {fields.map((field) => (
                    <Field key={field.id} className="self-stretch" orientation="horizontal">
                      {
                        <>
                          <div className="flex pt-0.5 items-start shrink-0 overflow-hidden">
                            <Checkbox
                              className="w-11 shrink-0 h-11"
                              size="touch"
                              defaultChecked={field.checked}
                              {...field.checkboxCheckbox}
                            />
                          </div>
                          <div className="flex flex-col gap-1.5 items-start min-w-0 flex-1 overflow-hidden">
                            <div className="flex flex-wrap gap-2 items-center">
                              <FieldLabel>{field.name}</FieldLabel>
                              <Marks {...field} />
                            </div>
                            <FieldDescription className="self-stretch">
                              {field.line}
                            </FieldDescription>
                            {field.healthLine && (
                              <FieldDescription className="self-stretch text-foreground">
                                {field.healthLine}
                              </FieldDescription>
                            )}
                          </div>
                          {field.onCall ? (
                            <CallButton name={field.name} onPress={field.onCall} />
                          ) : null}
                        </>
                      }
                    </Field>
                  ))}
                </div>
              }
              count={count}
            />
          )}
          {queueGroups
            // On the class's own day who is booked is the check-in, over this.
            .filter((queueGroup) => !checkIn || queueGroup.id !== "booked")
            .map((queueGroup) => (
              <QueueGroup
                key={queueGroup.id}
                className="self-stretch"
                tone="plain"
                hasNote={false}
                label={queueGroup.label}
                rows={queueGroup.workRows.map((workRow) => (
                  <WorkRow
                    key={workRow.id}
                    className="self-stretch"
                    state="default"
                    divider={workRow.divider}
                    fact1={workRow.fact1}
                    hasAction={Boolean(
                      workRow.onHold ||
                        workRow.missing ||
                        workRow.healthNote ||
                        hasCareBadges(workRow.care) ||
                        workRow.onCall,
                    )}
                    action={
                      <div className="flex flex-wrap gap-2 phone:self-start">
                        <Marks {...workRow} />
                        {workRow.onCall ? (
                          <CallButton name={workRow.title} onPress={workRow.onCall} />
                        ) : null}
                      </div>
                    }
                    hasAttention={false}
                    hasFact1
                    hasFact2={false}
                    hasFact3={false}
                    hasLine={Boolean(workRow.line)}
                    line={workRow.line}
                    hasName={false}
                    strongFact2={false}
                    title={workRow.title}
                  />
                ))}
                count={queueGroup.count}
              />
            ))}
          {!checkIn && (
            <Button
              className="h-11 self-stretch min-w-11 w-auto"
              variant="default"
              size="touch"
              {...bookSomeoneInPress}
            >
              {t("gym.bookings.bookSomeoneIn")}
            </Button>
          )}
          {!checkIn && (
            <Button
              className="h-11 self-stretch min-w-11 w-auto"
              variant="outline"
              size="touch"
              {...cancelClassPress}
            >
              {t("gym.bookings.cancelClass")}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
