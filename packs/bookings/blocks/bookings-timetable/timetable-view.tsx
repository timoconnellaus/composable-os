// The timetable on a gym's site (stage 154): a strip of days with a dot on those the member is
// booked on, what the list is filtered by, and the classes: stream colour, time and length, name,
// who takes it, places left, and what a press would do. A class opens beside the list, from the
// bottom on a phone, with the link of one joined online. A cancelled class stays, struck through
// and named so. Written by hand from the shared parts, to match the mock-ups the owner agreed
// (.kim/mockups/gym/classes, "book", "filter", "cancelled", "online"; ADR 1770). It holds no
// state: timetable.tsx gives it its data.
import type { ClassFact, ClassFilter, FilterChoice } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { ListFilterIcon, XIcon } from "lucide-react";
import { type ComponentProps, Fragment, type ReactNode } from "react";
import { Alert, AlertDescription } from "../ui-alert/alert.tsx";
import { Button } from "../ui-button/button.tsx";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { ItemSheet } from "../ui-item-sheet/item-sheet.tsx";
import { PageHeader } from "../ui-page-layout/page-layout.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { Pressable } from "../ui-pressable/pressable.tsx";
import { ToggleGroup, ToggleGroupItem } from "../ui-toggle-group/toggle-group.tsx";
import { cn } from "../ui-utils/utils.ts";

export interface TimetableViewDay {
  date: string;
  weekday: string;
  number: string;
  /** What a screen reader says: "Tue 2 Feb, you are booked". */
  said: string;
  /** Booked that day: a dot. */
  mine: boolean;
  empty: boolean;
}

/** Something to press, and what a screen reader says of it when its words are not enough. */
export interface TimetableViewAction {
  key: string;
  label: string;
  said?: string;
  variant?: ComponentProps<typeof Button>["variant"];
  /** Opens a page of somebody else's in a new tab: the class's link. */
  href?: string;
  disabled?: boolean;
  onPress?: () => void;
}

export interface TimetableViewRow {
  id: string;
  /** Its stream's colour; none for a class in no stream. */
  colour: string | null;
  /** "5:30 pm" and "1 h". */
  time: string;
  length: string;
  name: string;
  /** "Jonah Reyes · 4 places left". */
  line: string;
  /** What a screen reader says of the row, which opens the class. */
  said: string;
  /** Struck through, and named by `status`. */
  cancelled: boolean;
  onPress?: () => void;
  /** "Booked", "Cancelled", "2nd in line". */
  status?: string;
  /** Their own (booked, waiting): the status in the brand's colour. */
  mine?: boolean;
  actions: TimetableViewAction[];
}

/** One class, opened. */
export interface TimetableViewClass {
  name: string;
  /** "Mon 2 Mar, 6:30 pm–7:30 pm". */
  when: string;
  /** Over the facts: "Cancelled. Mia is away today.", "A place came free in Spin. Want it?" */
  notice?: { title: string; line?: string } | null;
  /** `href`: the page of what the value names, the coach's own. */
  facts: (ClassFact & { href?: string })[];
  /** With the actions: what it costs, or what a waitlist does. */
  line?: string | null;
  actions: TimetableViewAction[];
}

export interface TimetableViewProps {
  /** Whose timetable it is, under the title. */
  summary: string;
  /** Who is being booked for, when it can be more than one. */
  above?: ReactNode;
  days: TimetableViewDay[];
  picked: string;
  onDay?: (date: string) => void;
  /** What is chosen: pressing one takes it away. */
  chosen: { key: string; label: string; onPress?: () => void }[];
  onClear?: () => void;
  onFilter?: () => void;
  /** The day's classes, or with a filter each day's under its name. */
  groups: { id: string; label: string | null; rows: TimetableViewRow[] }[];
  loading?: boolean;
  /** The classes could not be read: what to say, and the way to try again. */
  failed?: { title: string; onAgain?: () => void } | null;
  empty?: { title: string; action: { label: string; onPress?: () => void } | null };
  /** Under the classes: the rest of a long list. */
  more?: { label: string; onPress?: () => void } | null;
  opened?: TimetableViewClass | null;
  /** Under the opened class's facts: what to bring to it. */
  openedMore?: ReactNode;
  onClose?: () => void;
  sheet?: {
    open: boolean;
    groups: { key: string; label: string; choices: FilterChoice[] }[];
    onChange?: (next: ClassFilter) => void;
    /** "Show 2 classes". */
    show: string;
    busy: boolean;
    onShow?: () => void;
    onClose?: () => void;
  };
}

export function TimetableView({
  summary,
  above,
  days,
  picked,
  onDay,
  chosen,
  onClear,
  onFilter,
  groups,
  loading = false,
  failed,
  empty,
  more,
  opened,
  openedMore,
  onClose,
  sheet,
}: TimetableViewProps) {
  return (
    <div className="flex flex-col gap-4 overflow-hidden px-4 pt-5 pb-8 md:px-40 md:pt-8 md:pb-12">
      <PageHeader
        className="px-0 sm:px-0"
        title={t("gym.website.timetable")}
        description={summary}
        count={false}
      />
      {above}
      <DayStrip days={days} picked={picked} onDay={onDay} />
      <div className="flex flex-wrap gap-2">
        <Chip onClick={onFilter}>
          <ListFilterIcon aria-hidden />
          {t("gym.classes.filter")}
        </Chip>
        {chosen.map((one) => (
          <Chip
            key={one.key}
            variant="default"
            aria-label={t("gym.classes.removeFilter", { name: one.label })}
            onClick={one.onPress}
          >
            {one.label}
            <XIcon aria-hidden />
          </Chip>
        ))}
        {chosen.length ? (
          <Chip onClick={onClear}>{t("gym.classes.clear")}</Chip>
        ) : (
          <>
            <Chip onClick={onFilter}>{t("gym.classes.anyCoach")}</Chip>
            <Chip onClick={onFilter}>{t("gym.classes.anyTime")}</Chip>
          </>
        )}
      </div>
      {failed ? (
        <EmptyState
          role="alert"
          title={failed.title}
          action={
            <Button variant="outline" size="touch" onClick={failed.onAgain}>
              {t("gym.classes.tryAgain")}
            </Button>
          }
        />
      ) : loading ? (
        <PageSkeleton shape="list" label={t("gym.website.timetable")} />
      ) : groups.length === 0 && empty ? (
        <EmptyState
          title={empty.title}
          action={
            empty.action ? (
              <Button variant="outline" size="touch" onClick={empty.action.onPress}>
                {empty.action.label}
              </Button>
            ) : undefined
          }
        />
      ) : (
        groups.map((group) => (
          <Fragment key={group.id}>
            {group.label ? (
              <h2 className="mt-2 font-heading text-base font-semibold">{group.label}</h2>
            ) : null}
            <ul className="divide-y overflow-hidden rounded-lg border">
              {group.rows.map((row) => (
                <ClassRow key={row.id} row={row} />
              ))}
            </ul>
          </Fragment>
        ))
      )}
      {more && !loading && !failed ? (
        <Button variant="outline" size="touch" className="self-start" onClick={more.onPress}>
          {more.label}
        </Button>
      ) : null}
      {opened ? (
        <OpenedClass opened={opened} onClose={onClose}>
          {openedMore}
        </OpenedClass>
      ) : null}
      {sheet ? <FilterSheet {...sheet} /> : null}
    </div>
  );
}

/** The days from today, a dot under those the member is booked on; the rest scroll into view. */
function DayStrip({ days, picked, onDay }: Pick<TimetableViewProps, "days" | "picked" | "onDay">) {
  return (
    <div className="-mx-4 overflow-x-auto px-4 py-1 md:mx-0 md:px-1">
      <ToggleGroup
        type="single"
        spacing={1}
        aria-label={t("gym.classes.days")}
        value={picked}
        onValueChange={(date) => {
          if (date) onDay?.(date);
        }}
      >
        {days.map((day) => (
          <ToggleGroupItem
            key={day.date}
            value={day.date}
            aria-label={day.said}
            className="group h-auto min-h-15 w-12 flex-col gap-0.5 rounded-lg px-0 py-2 data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
          >
            <span className="text-xs font-normal text-muted-foreground group-data-[state=on]:text-primary-foreground">
              {day.weekday}
            </span>
            <span
              className={cn(
                "text-base leading-5",
                day.empty &&
                  "font-normal text-muted-foreground group-data-[state=on]:text-primary-foreground",
              )}
            >
              {day.number}
            </span>
            <span
              className={cn(
                "size-1.5 rounded-full",
                day.mine && "bg-primary-ink group-data-[state=on]:bg-primary-foreground",
              )}
            />
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

/** A choice over the list: 44 high, round. */
function Chip({ className, ...props }: ComponentProps<typeof Button>) {
  return (
    <Button
      variant="outline"
      size="touch"
      className={cn("rounded-full font-normal", className)}
      {...props}
    />
  );
}

function ClassRow({ row }: { row: TimetableViewRow }) {
  return (
    <li className="relative flex min-h-17 items-center gap-3 pr-3">
      {row.colour ? (
        <span
          aria-hidden
          className="absolute inset-y-3 left-0 w-1 rounded-r-sm"
          style={{ backgroundColor: row.colour }}
        />
      ) : null}
      <Pressable
        press={{ onClick: row.onPress, "aria-label": row.said }}
        className="flex min-w-0 flex-1 gap-4 self-stretch py-3 pl-4 hover:bg-muted/50"
      >
        <span className="flex w-18 shrink-0 flex-col gap-0.5">
          <span className={cn("text-sm font-medium", row.cancelled && OFF)}>{row.time}</span>
          <span className="text-[13px] leading-4.5 text-muted-foreground">{row.length}</span>
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className={cn("text-sm font-medium", row.cancelled && OFF)}>{row.name}</span>
          {row.line ? (
            <span className="text-[13px] leading-4.5 text-muted-foreground">{row.line}</span>
          ) : null}
        </span>
      </Pressable>
      {row.status || row.actions.length ? (
        <span className="flex shrink-0 items-center gap-3 py-2 max-sm:max-w-40 max-sm:flex-col max-sm:items-end max-sm:gap-1.5">
          {row.status ? (
            <span
              className={cn(
                "text-[13px] leading-4.5 max-sm:max-w-24 max-sm:text-right",
                row.mine ? "font-semibold text-primary-ink" : "text-muted-foreground",
              )}
            >
              {row.status}
            </span>
          ) : null}
          {row.actions.map((action) => (
            <Press key={action.key} action={action} />
          ))}
        </span>
      ) : null}
    </li>
  );
}

const OFF = "text-muted-foreground line-through";

function Press({ action, className }: { action: TimetableViewAction; className?: string }) {
  const look = { variant: action.variant ?? "outline", size: "touch" as const, className };
  if (action.href) {
    return (
      <Button asChild {...look}>
        <a href={action.href} target="_blank" rel="noopener noreferrer">
          {action.label}
        </a>
      </Button>
    );
  }
  return (
    <Button {...look} aria-label={action.said} disabled={action.disabled} onClick={action.onPress}>
      {action.label}
    </Button>
  );
}

/** One class's own page: who, where, how many are left, its link, and what can be done. */
function OpenedClass({
  opened,
  onClose,
  children,
}: {
  opened: TimetableViewClass;
  children?: ReactNode;
  onClose?: (() => void) | undefined;
}) {
  return (
    <ItemSheet
      open
      onOpenChange={(open) => {
        if (!open) onClose?.();
      }}
      title={opened.name}
      description={opened.when}
      footer={
        opened.line || opened.actions.length ? (
          <>
            {opened.line ? <p className="text-sm text-muted-foreground">{opened.line}</p> : null}
            {opened.actions.map((action) => (
              <Press key={action.key} action={action} className="w-full" />
            ))}
          </>
        ) : undefined
      }
    >
      {opened.notice ? (
        <Alert>
          <AlertDescription>
            <p className="font-medium text-foreground">{opened.notice.title}</p>
            {opened.notice.line ? <p>{opened.notice.line}</p> : null}
          </AlertDescription>
        </Alert>
      ) : null}
      <dl className="divide-y rounded-lg border">
        {opened.facts.map((fact) => (
          <div key={fact.label} className="flex justify-between gap-4 px-4 py-3 text-sm">
            <dt className="text-muted-foreground">{fact.label}</dt>
            <dd className="text-right font-medium">
              {fact.href ? (
                <a href={fact.href} className="underline underline-offset-4">
                  {fact.value}
                </a>
              ) : (
                fact.value
              )}
            </dd>
          </div>
        ))}
      </dl>
      {children}
    </ItemSheet>
  );
}

/** What the list is filtered by, with the host's count before it closes. */
function FilterSheet({
  open,
  groups,
  onChange,
  show,
  busy,
  onShow,
  onClose,
}: NonNullable<TimetableViewProps["sheet"]>) {
  return (
    <ItemSheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose?.();
      }}
      title={t("gym.classes.filter")}
      footer={
        <Button size="touch" aria-busy={busy} onClick={onShow}>
          {show}
        </Button>
      }
    >
      {groups.map((group) => (
        <div key={group.key} className="flex flex-col gap-2">
          <h3 className="text-sm font-medium">{group.label}</h3>
          <ToggleGroup
            type="multiple"
            spacing={2}
            aria-label={group.label}
            className="flex-wrap"
            value={group.choices.filter((one) => one.chosen).map((one) => one.key)}
          >
            {group.choices.map((one) => (
              <ToggleGroupItem
                key={one.key}
                value={one.key}
                onClick={() => onChange?.(one.next)}
                className="h-11 rounded-full border px-4 font-normal data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
              >
                {one.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
      ))}
    </ItemSheet>
  );
}
