// "Health note" and the line under the name: .kim/mockups/gym/health-holds (letter-5). The list on
// the class's own day, its count, who is not here yet and a place given away:
// .kim/mockups/gym/classes (desk.js, "roll" to "roll-5").
import { t } from "@composable-os/pack-bookings/messages";
import { PlusIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import {
  CallButton,
  CareBadges,
  type CareMarks,
  hasCareBadges,
} from "../bookings-one-to-one-parts/class-care.tsx";
import { Alert, AlertDescription } from "../ui-alert/alert.tsx";
import { Avatar, AvatarFallback, AvatarImage } from "../ui-avatar/avatar.tsx";
import { Badge } from "../ui-badge/badge.tsx";
import { Button } from "../ui-button/button.tsx";
import { Checkbox } from "../ui-checkbox/checkbox.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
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
  /** Their picture; without one, their initials. */
  photo?: string | null;
  /** What staff want to know as somebody walks in (stage 173). */
  firstTime?: boolean;
  birthday?: boolean;
  /** The milestone this visit is: "100th visit". */
  visits?: string | null;
  owes?: boolean;
  /** Their group or lane, for this class. */
  group?: string | null;
}

/** Somebody whose place was given away because they had not come (stage 173). */
export interface ClassListViewAway {
  id: string;
  name: string;
  photo?: string | null;
  line: string;
  letInPress?: Partial<ComponentProps<typeof Button>>;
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
  /** How many are here, as the drawing says it: "4 of 6 here". */
  hereCount?: string;
  /** Adds someone who is here and not on the list; without it nobody may. */
  addPress?: Partial<ComponentProps<typeof Button>> & { label: string };
  /** Sorts who is here into groups or lanes. */
  groupsPress?: Partial<ComponentProps<typeof Button>>;
  /** What stands over the list: ticks not sent yet, too many for the class. */
  notes?: { id: string; words: string }[];
  /** What the list says while nobody is on it. */
  emptyList?: { title: string; line: string };
  away?: ClassListViewAway[];
  /** Drawn over the list while people are sorted into groups. */
  sorting?: ReactNode;
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

function Face({ name, photo }: { name: string; photo?: string | null | undefined }) {
  return (
    <Avatar size="lg" aria-hidden="true">
      {photo ? <AvatarImage src={photo} alt="" className="object-cover" /> : null}
      <AvatarFallback>{initials(name)}</AvatarFallback>
    </Avatar>
  );
}

/** The people of one group under each other, or everyone where there are no groups. */
function byGroup(fields: ClassListViewField[]): { group: string | null; list: typeof fields }[] {
  const names = [...new Set(fields.flatMap((field) => (field.group ? [field.group] : [])))].sort(
    (a, b) => a.localeCompare(b, undefined, { numeric: true }),
  );
  if (!names.length) return [{ group: null, list: fields }];
  const none = fields.filter((field) => !field.group);
  return [
    ...names.map((group) => ({ group, list: fields.filter((field) => field.group === group) })),
    ...(none.length ? [{ group: t("gym.roll.noGroup"), list: none }] : []),
  ];
}

/** What staff see beside a name: on hold and never why, what they are missing, a health note, photos and what is to sign. */
function Marks({
  onHold,
  missing,
  healthNote,
  care,
  firstTime,
  birthday,
  visits,
  owes,
}: Pick<
  ClassListViewField,
  "onHold" | "missing" | "healthNote" | "care" | "firstTime" | "birthday" | "visits" | "owes"
>) {
  return (
    <>
      {firstTime ? (
        <Badge className="phone:self-start" variant="secondary">
          {t("gym.roll.firstTime")}
        </Badge>
      ) : null}
      {birthday ? (
        <Badge className="phone:self-start" variant="secondary">
          {t("gym.roll.birthday")}
        </Badge>
      ) : null}
      {visits ? (
        <Badge className="phone:self-start" variant="secondary">
          {visits}
        </Badge>
      ) : null}
      {owes ? (
        <Badge className="phone:self-start" variant="warning">
          {t("gym.roll.owes")}
        </Badge>
      ) : null}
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
  hereCount,
  addPress,
  groupsPress,
  notes = [],
  emptyList,
  away = [],
  sorting,
}: ClassListViewProps) {
  const { label: addLabel, ...addButton } = addPress ?? { label: "" };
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
            <section className="flex flex-col gap-2 self-stretch" aria-label={label}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-base font-semibold">{hereCount ?? `${label} ${count}`}</h2>
                <div className="flex flex-wrap gap-2">
                  {groupsPress ? (
                    <Button variant="ghost" size="touch" {...groupsPress}>
                      {t("gym.roll.groups")}
                    </Button>
                  ) : null}
                  {addPress ? (
                    <Button variant="outline" size="touch" {...addButton}>
                      <PlusIcon />
                      {addLabel}
                    </Button>
                  ) : null}
                </div>
              </div>
              {notes.map((note) => (
                <Alert key={note.id} role="status" variant="warning">
                  <AlertDescription className="text-current">{note.words}</AlertDescription>
                </Alert>
              ))}
              {sorting}
              {fields.length === 0 && emptyList ? (
                <EmptyState title={emptyList.title} description={emptyList.line} />
              ) : null}
              {byGroup(fields).map(({ group, list }) =>
                list.length ? (
                  <div key={group ?? ""} className="flex flex-col gap-1.5 self-stretch">
                    {group ? <h3 className="pt-1 text-sm font-medium">{group}</h3> : null}
                    <div className="flex flex-col self-stretch overflow-hidden rounded-md border border-border bg-card">
                      {list.map((field) => (
                        <Field
                          key={field.id}
                          orientation="horizontal"
                          className="items-center gap-3 border-b border-border py-1.5 pr-1.5 pl-3 last:border-b-0"
                        >
                          <FieldLabel
                            htmlFor={`came-${field.id}`}
                            className="min-w-0 flex-1 cursor-pointer items-center gap-3 font-normal"
                          >
                            <Face name={field.name} photo={field.photo} />
                            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className="font-medium">{field.name}</span>
                                <Marks {...field} />
                              </span>
                              <span className="text-sm text-muted-foreground">{field.line}</span>
                              {field.healthLine ? (
                                <span className="text-sm">{field.healthLine}</span>
                              ) : null}
                            </span>
                          </FieldLabel>
                          {field.onCall ? (
                            <CallButton name={field.name} onPress={field.onCall} />
                          ) : null}
                          <Checkbox
                            id={`came-${field.id}`}
                            size="touch"
                            {...(field.checkboxCheckbox ?? { defaultChecked: field.checked })}
                          />
                        </Field>
                      ))}
                    </div>
                  </div>
                ) : null,
              )}
            </section>
          )}
          {checkIn && away.length ? (
            <section className="flex flex-col gap-2 self-stretch pt-2">
              <h2 className="text-base font-semibold">{t("gym.roll.away")}</h2>
              <div className="flex flex-col self-stretch overflow-hidden rounded-md border border-border bg-card">
                {away.map((one) => (
                  <div
                    key={one.id}
                    className="flex items-center gap-3 border-b border-border px-3 py-2 last:border-b-0"
                  >
                    <Face name={one.name} photo={one.photo} />
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span className="text-sm font-medium">{one.name}</span>
                      <FieldDescription>{one.line}</FieldDescription>
                    </div>
                    {one.letInPress ? (
                      <Button variant="outline" size="touch" {...one.letInPress}>
                        {t("gym.roll.letIn")}
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            </section>
          ) : null}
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
