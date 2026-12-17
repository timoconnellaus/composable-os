// Planning classes as one click-through, for the owner to try before the screens are built (stage 99
// steps 6 to 8 wait for it; the plan is .kim/plans/2026-12-16-designing-from-the-users-objects-*.md).
// Two views of the same classes: the plan, streams and classes across the year, and the calendar, a
// day or a week by the hour. A stream and a class open in a panel beside them, which narrows them
// to make room (a sheet over them where there is none), and one date of a class in a small card.
// Everything is held in memory (model.ts).
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@composable-os/ui/components/dropdown-menu";
import { SideDock } from "@composable-os/ui/components/side-dock";
import { toast } from "@composable-os/ui/components/sonner";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { weeklyTimesProblem } from "@composable-os/ui/components/weekly-times";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronLeftIcon, ChevronRightIcon, SmartphoneIcon } from "lucide-react";
import { useState } from "react";
import { Calendar } from "./calendar.tsx";
import { firstLook, hexOf } from "./looks.ts";
import {
  addBlock,
  addDays,
  type Block,
  blockOn,
  changeBlock,
  changeFrom,
  changeOne,
  classOf,
  clock,
  coachOne,
  DAYS,
  dateLine,
  daysOn,
  FIRST_WEEK,
  firstOn,
  type Gym,
  type GymClass,
  heldOf,
  keyOfDay,
  LONG,
  lookOf,
  mondayOf,
  needsBlock,
  newId,
  type Occurrence,
  onDate,
  rowsOf,
  type Stream,
  singlesOf,
  spread,
  streamOf,
  syncDays,
  TODAY,
  timesIn,
  trainingOf,
  type WeeklyTime,
  weekdayOf,
  weeksBetween,
  whenOf,
} from "./model.ts";
import { ClassIcon, Preview } from "./parts.tsx";
import { Plan } from "./plan.tsx";
import { ClassSheet, DateCard, type Draft, type Move, MoveCard, StreamSheet } from "./sheets.tsx";
import { Writing } from "./writing.tsx";

type View = "day" | "week" | "list";

/** What is open beside the plan or the calendar. */
type Panel =
  | { card: "class"; draft: Draft; focus?: string; touched: boolean }
  | { card: "stream"; stream: Stream; isNew: boolean; touched: boolean };

/** What is open over them. */
type Open =
  | { card: "date"; occ: string; on: string }
  | { card: "move"; move: Move }
  | { card: "members" }
  /** An empty time pressed: which stream a class there is added to. */
  | { card: "slot"; day: number; starts: string; x: number; y: number };

const outside = (what: string) => toast(`${what} isn't part of this click-through`);

const withClass = (gym: Gym, cls: GymClass): Gym => ({
  ...gym,
  classes: gym.classes.some((c) => c.id === cls.id)
    ? gym.classes.map((c) => (c.id === cls.id ? cls : c))
    : [...gym.classes, cls],
});

/** The gym with a class as its sheet has it. A time half typed waits. */
function drafted(gym: Gym, d: Draft): Gym {
  const held = classOf(gym, d.id);
  const made = d.newStream?.trim();
  const stream = made ? `${d.id}-stream` : d.stream;
  const days = daysOn(d.days);
  const to: Gym = {
    ...withClass(gym, {
      id: d.id,
      name: d.name.trim() || (held?.name ?? ""),
      ...(stream ? { stream } : {}),
      days,
      blocks: d.blocks,
    }),
    streams: made
      ? [...gym.streams, { ...firstLook(gym.streams), id: stream, name: made }]
      : gym.streams,
  };
  const place = { area: d.area, capacity: d.capacity };
  const ready = !weeklyTimesProblem(d.rows) && Number(d.capacity) > 0;
  if (!ready)
    return held ? { ...to, classes: withClass(to, { ...held, days: held.days }).classes } : to;
  if (held && !d.once)
    return changeFrom(to, d.id, spread(d.rows, timesIn(gym, d.id, d.seen)), days, place, d.from);
  const was = gym.times.find((t) => t.cls === d.id);
  const times = spread(d.rows, []).map(
    (r): WeeklyTime => ({
      booked: 0,
      coach: "",
      ...was,
      ...place,
      id: r.id,
      cls: d.id,
      key: days.find((x) => x.day === r.day)?.key ?? "",
      day: r.day,
      starts: r.starts,
      length: r.length,
      from: d.once ? d.from : firstOn(d.from, r.day),
      once: d.once,
    }),
  );
  return { ...to, times: [...to.times.filter((t) => t.cls !== d.id), ...times] };
}

const withBlocks = (gym: Gym, id: string, blocks: Block[]): Gym => {
  const cls = classOf(gym, id);
  return cls ? withClass(gym, { ...cls, blocks }) : gym;
};

const withStream = (gym: Gym, stream: Stream): Gym => ({
  ...gym,
  streams: gym.streams.some((s) => s.id === stream.id)
    ? gym.streams.map((s) => (s.id === stream.id ? stream : s))
    : [...gym.streams, stream],
});

export function SetUpAClass({ start }: { start: Gym }) {
  const [gym, setGym] = useState(start);
  const [date, setDate] = useState(FIRST_WEEK);
  const phone = innerWidth < 768;
  const [planning, setPlanning] = useState(true);
  const [view, setView] = useState<View>(phone ? "day" : "week");
  const [far, setFar] = useState(false);
  const [yearFrom, setYearFrom] = useState(FIRST_WEEK);
  const [open, show] = useState<Open | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [writing, setWriting] = useState<{
    cls: string;
    block: string;
    day: string;
    week: number;
  } | null>(null);
  const week = mondayOf(date);
  const weeks = phone ? 13 : far ? 52 : 26;

  const goTo = (to: string) => {
    setDate(to);
    const monday = mondayOf(to);
    if (monday < yearFrom || monday >= addDays(yearFrom, 7 * weeks)) setYearFrom(monday);
  };

  /** An open class as it is in another gym: changed by its card, or put back by Undo. */
  const classPanel = (to: Gym, id: string): Panel | null => {
    const cls = classOf(to, id);
    const all = to.times.filter((t) => t.cls === id);
    const once = all.find((t) => t.once);
    const seen = planning ? TODAY : week;
    const now = timesIn(to, id, seen);
    const last = all.at(-1);
    const at = now.length || !last ? seen : last.from;
    const times = once ? [once] : now.length ? now : timesIn(to, id, at);
    const first = times[0];
    if (!cls || !first) return null;
    return {
      card: "class",
      touched: false,
      draft: {
        id,
        isNew: false,
        name: cls.name,
        stream: cls.stream ?? "",
        newStream: null,
        rows: rowsOf(times),
        days: cls.days,
        base: cls.days,
        seen: at,
        once: Boolean(once),
        from: once ? once.from : ([at, TODAY].sort()[1] ?? TODAY),
        area: first.area,
        capacity: first.capacity,
        blocks: cls.blocks,
      },
    };
  };
  const streamPanel = (to: Gym, id: string): Panel | null => {
    const stream = to.streams.find((x) => x.id === id);
    return stream ? { card: "stream", stream, isNew: false, touched: false } : null;
  };
  const again = (p: Panel | null, to: Gym) =>
    p?.card === "class"
      ? p.draft.isNew && !classOf(to, p.draft.id)
        ? p
        : classPanel(to, p.draft.id)
      : p &&
        (p.isNew && !to.streams.some((x) => x.id === p.stream.id)
          ? p
          : streamPanel(to, p.stream.id));

  const change = (after: Gym, words: string, beside: Panel | null = again(panel, after)) => {
    const before = gym;
    setGym(after);
    show(null);
    setPanel(beside);
    toast.dismiss();
    toast.success(words, {
      action: {
        label: "Undo",
        onClick: () => {
          setGym(before);
          show(null);
          setPanel((p) => {
            const id = p?.card === "class" ? p.draft.id : p?.stream.id;
            const there = [...before.classes, ...before.streams].some((x) => x.id === id);
            return there ? again(p, before) : null;
          });
        },
      },
    });
  };

  /** The gym with the open panel's changes in it, or as it was when there is nothing to keep. */
  const kept = (): Gym => {
    if (panel?.card === "class" && panel.touched && (!panel.draft.isNew || panel.draft.name.trim()))
      return drafted(gym, panel.draft);
    if (panel?.card === "stream" && panel.touched && panel.stream.name.trim())
      return withStream(gym, { ...panel.stream, name: panel.stream.name.trim() });
    return gym;
  };
  const now = kept();
  const keptWords = () => {
    if (panel?.card === "stream")
      return `${panel.stream.name.trim()} ${panel.isNew ? "added" : "saved"}`;
    const draft = panel?.draft;
    if (!draft) return "";
    const name = draft.name.trim() || classOf(gym, draft.id)?.name;
    return draft.isNew ? `${name} added, ${whenOf(heldOf(draft.rows))}` : `${name} saved`;
  };
  /** What was changed in the panel kept, and something else opened beside: another, or nothing. */
  const beside = (next: Panel | null) => {
    if (now !== gym) return change(now, keptWords(), next);
    show(null);
    setPanel(next);
  };
  const close = () => beside(null);
  /** A card over the calendar; the panel stays, with what was changed in it kept. */
  const over = (next: Open) => {
    if (now !== gym) change(now, keptWords());
    show(next);
  };

  // What is being changed is drawn as it will be.
  const shown =
    panel?.card === "class" && panel.touched
      ? drafted(gym, panel.draft)
      : panel?.card === "class" && panel.draft.isNew
        ? drafted(gym, panel.draft)
        : open?.card === "move"
          ? changeOne(gym, open.move.occ.id, open.move.occ.original, {
              date: open.move.date,
              starts: open.move.starts,
              length: open.move.occ.length,
              area: open.move.occ.area,
              capacity: open.move.occ.capacity,
            })
          : panel?.card === "stream"
            ? withStream(gym, panel.stream)
            : gym;

  const days = DAYS.map((name, i) => {
    const on = addDays(week, i);
    return { name, i, date: on, times: onDate(shown, on) };
  });
  const all = days.flatMap((d) => d.times);
  const one = days[weekdayOf(date)];

  /** A new class, in a stream if it was added there. */
  const addClass = (day: number, starts: string, stream = "") => {
    const on = addDays(week, day);
    // Another place pressed before it has a name: that is where it goes.
    if (panel?.card === "class" && panel.draft.isNew && !panel.draft.name.trim() && !stream) {
      const { draft } = panel;
      const [row] = draft.rows;
      if (row && draft.rows.length === 1 && !draft.once) {
        const days = syncDays(draft.base, [day]);
        show(null);
        setPanel({
          ...panel,
          draft: { ...draft, days, rows: [{ ...row, days: [keyOfDay(day)], starts }] },
        });
        return;
      }
    }
    const days = syncDays([], [day]);
    beside({
      card: "class",
      touched: false,
      draft: {
        id: newId(),
        isNew: true,
        name: "",
        stream,
        newStream: null,
        rows: [{ id: newId(), days: [keyOfDay(day)], starts, length: "60" }],
        days,
        base: days,
        seen: week,
        once: false,
        from: on < TODAY || week < TODAY ? TODAY : week,
        area: now.times[0]?.area ?? "The floor",
        capacity: now.times[0]?.capacity ?? "14",
        blocks: [],
      },
    });
  };
  /** A class's panel, at some of its weeks or with new ones started. */
  const openClass = (id: string, at: { block?: string; start?: string } = {}) => {
    const next = classPanel(now, id);
    if (next?.card !== "class") return;
    if (!at.start) return beside({ ...next, ...(at.block ? { focus: at.block } : {}) });
    const begun: Block = { id: newId(), name: "", from: at.start, weeks: 8, work: {} };
    beside({
      ...next,
      touched: true,
      focus: begun.id,
      draft: { ...next.draft, blocks: addBlock(next.draft.blocks, begun) },
    });
  };
  const endClass = (draft: Draft) =>
    change(
      {
        ...gym,
        times: gym.times.flatMap((t) =>
          t.cls !== draft.id || (t.until && t.until <= draft.from)
            ? [t]
            : t.from >= draft.from
              ? []
              : [{ ...t, until: draft.from }],
        ),
      },
      `${draft.name} ends from ${dateLine(draft.from)}`,
      null,
    );

  /** An empty time on the calendar: the stream comes first, where there is more than one. */
  const addAt = (day: number, starts: string, at: { x: number; y: number }) => {
    const placing = panel?.card === "class" && panel.draft.isNew && !panel.draft.name.trim();
    if (placing || now.streams.length < 2) addClass(day, starts, placing ? "" : now.streams[0]?.id);
    else over({ card: "slot", day, starts, ...at });
  };

  const openStream = (id: string) => beside(streamPanel(now, id));
  const addStream = () =>
    beside({
      card: "stream",
      stream: { ...firstLook(now.streams), id: newId(), name: "" },
      isNew: true,
      touched: false,
    });

  /** Every week from a date, with that one time moved. Its name and training go with it. */
  const moveEvery = ({ occ, date: to, starts }: Move) => {
    const cls = classOf(gym, occ.cls);
    if (!cls) return;
    const day = weekdayOf(to);
    const rows = singlesOf(timesIn(gym, occ.cls, occ.original)).map((r) =>
      r.time === occ.id ? { ...r, day, starts } : r,
    );
    const days = daysOn(
      syncDays(
        cls.days,
        rows.map((r) => r.day),
      ),
    );
    const from = to < occ.original && to >= TODAY ? to : occ.original;
    // Moved onto a day it already has: that day takes the training if it has none of its own.
    const key = days.find((d) => d.day === day)?.key ?? "";
    const blocks =
      key === occ.key || rows.some((r) => r.day === weekdayOf(occ.original))
        ? cls.blocks
        : cls.blocks.map((b) => {
            const held = trainingOf(b, occ.key);
            return held.cols.length && !trainingOf(b, key).cols.length
              ? { ...b, work: { ...b.work, [key]: held } }
              : b;
          });
    change(
      changeFrom(
        withClass(gym, { ...cls, days, blocks }),
        occ.cls,
        rows,
        days,
        { area: occ.area, capacity: occ.capacity },
        from,
      ),
      `${cls.name} is every ${LONG[day]} at ${clock(starts)} from ${dateLine(firstOn(from, day))}`,
    );
  };

  /** Opens a date's training to write. A class with nothing planned then starts it there, with no end. */
  const write = (occ: Occurrence, on: string) => {
    const cls = classOf(gym, occ.cls);
    if (!cls) return;
    show(null);
    setPanel(null);
    const running = blockOn(cls.blocks, on);
    if (running) {
      setWriting({ cls: cls.id, block: running.block.id, day: occ.key, week: running.week });
      return;
    }
    const monday = mondayOf(on);
    const block: Block = { id: newId(), name: "", from: monday, weeks: null, work: {} };
    setGym(withBlocks(gym, cls.id, addBlock(cls.blocks, block)));
    setWriting({ cls: cls.id, block: block.id, day: occ.key, week: 1 });
  };

  /** A class on the calendar (a place with a height) or in the list. Pressed, its card opens. */
  const block = (t: Occurrence, on: string, place: { height: number; narrow: boolean } | "row") => {
    const cls = classOf(shown, t.cls);
    if (!cls) return null;
    const look = lookOf(shown, cls);
    const name = cls.name || "New class";
    const running = blockOn(cls.blocks, on);
    const missing = needsBlock(cls, on);
    const doing = running
      ? `${running.block.name || "Training"}, week ${running.week}`
      : missing
        ? "Nothing planned"
        : "";
    const coach = t.coach ? "text-muted-foreground" : "font-medium text-destructive";
    const mine =
      (panel?.card === "class" && panel.draft.id === t.cls) ||
      (open?.card === "move" && open.move.occ.at === t.at) ||
      (open?.card === "date" && open.occ === t.at);
    const fresh = panel?.card === "class" && panel.draft.isNew && panel.draft.id === t.cls;
    const press = () => (fresh ? undefined : over({ card: "date", occ: t.at, on }));
    const red = missing ? "font-medium text-destructive" : "text-muted-foreground";
    return place === "row" ? (
      <button
        key={t.at}
        type="button"
        data-at={t.at}
        className="grid w-full cursor-pointer grid-cols-[4.5rem_auto_minmax(0,1fr)_auto] items-center gap-x-3 border-b py-2 text-left text-sm outline-none hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring"
        onClick={press}
      >
        <span className="text-muted-foreground tabular-nums">{clock(t.starts)}</span>
        <ClassIcon look={look} className="size-8 [&_svg]:size-5" />
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{name}</span>
          {doing ? <span className={cn("truncate", red)}>{doing}</span> : null}
          <span className={cn("truncate", coach)}>{t.coach || "No coach"}</span>
        </span>
        <span className="text-right tabular-nums">
          {t.booked} of {t.capacity}
        </span>
      </button>
    ) : (
      <button
        key={t.at}
        type="button"
        data-at={t.at}
        title={[
          name,
          streamOf(shown, cls)?.name,
          clock(t.starts),
          doing,
          t.coach || "No coach",
          `${t.booked} of ${t.capacity} booked`,
          t.moved ? "Moved on this date only" : "",
        ]
          .filter(Boolean)
          .join("\n")}
        className={cn(
          "@container flex h-full w-full min-w-0 cursor-pointer flex-col overflow-hidden rounded-sm border border-l-4 bg-card px-1.5 text-left text-xs leading-[15px] outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
          mine && "ring-2 ring-foreground",
          panel && "md:border-l-3 md:px-1",
          place.narrow && "md:border-l-3 md:px-0.5",
        )}
        style={{ borderLeftColor: hexOf(look) }}
        onClick={press}
      >
        {/* In a day narrowed by the panel the name takes two lines, and the hours beside say the
            time. A short class has room for three lines: its coach goes beside its count. */}
        <span
          className={cn(
            "line-clamp-1 w-full shrink-0 font-semibold break-all",
            ((place.height >= 58 && !place.narrow) || t.coach) &&
              "@max-[5rem]:line-clamp-2 @max-[5rem]:break-normal @max-[5rem]:wrap-break-word",
          )}
        >
          {name}
        </span>
        <span className="flex w-full shrink-0 justify-between gap-1 text-muted-foreground tabular-nums">
          {place.narrow ? null : (
            <span className="truncate @max-[5rem]:hidden">{clock(t.starts)}</span>
          )}
          <span className="shrink-0">
            {t.booked}/{t.capacity}
          </span>
          {place.height < 58 && t.coach ? (
            <span className="hidden min-w-0 flex-1 truncate @max-[5rem]:block">
              {t.coach.split(" ")[0]}
            </span>
          ) : null}
        </span>
        <span
          className={cn(
            "w-full shrink-0",
            // Two lines beside another class: no coach is never cut off.
            place.narrow && !t.coach ? "leading-[14px]" : "truncate",
            place.height < 58 && t.coach && "@max-[5rem]:hidden",
            coach,
          )}
        >
          {t.coach ? (
            <>
              {t.coach.split(" ")[0]}
              <span className="@max-[5rem]:hidden"> {t.coach.split(" ").slice(1).join(" ")}</span>
            </>
          ) : (
            "No coach"
          )}
        </span>
        {doing && place.height >= 58 ? (
          <span className={cn("w-full shrink-0 truncate", red)}>{doing}</span>
        ) : null}
      </button>
    );
  };

  const toWrite = writing ? classOf(gym, writing.cls) : undefined;
  const stretch = toWrite?.blocks.find((b) => b.id === writing?.block);
  if (writing && toWrite && stretch) {
    return (
      <Writing
        cls={toWrite}
        block={stretch}
        day={writing.day}
        week={writing.week}
        onPlace={(to) => setWriting({ cls: writing.cls, ...to })}
        onBlock={(b) =>
          setGym(
            withBlocks(
              gym,
              writing.cls,
              toWrite.blocks.map((x) => (x.id === b.id ? b : x)),
            ),
          )
        }
        onDone={() => setWriting(null)}
      />
    );
  }

  const onlyDay = view === "day";
  const step = planning ? 28 : onlyDay ? 1 : 7;
  const turn = (way: 1 | -1) => {
    if (planning) setYearFrom(addDays(yearFrom, way * step));
    else goTo(addDays(date, way * step));
  };
  const opensAt = (times: Occurrence[]) => times.map((t) => t.starts).sort()[0] ?? "06:00";
  const pressed =
    open?.card === "date" ? onDate(gym, open.on).find((t) => t.at === open.occ) : undefined;
  const calendar = {
    all,
    block,
    snug: panel !== null,
    onAdd: addAt,
    ...(panel?.card === "class" && panel.draft.isNew && panel.draft.rows[0]?.starts
      ? { keep: panel.draft.rows[0].starts }
      : {}),
    onDrag: (occ: Occurrence, on: string, to: string, starts: string) =>
      over({ card: "move", move: { occ, on, date: to, starts } }),
  };

  return (
    <SideDock
      className="h-full"
      pageClassName={cn(
        "flex h-full flex-col gap-3 px-6 pt-3 max-md:px-4",
        // Beside a panel the days take what the page's margins give up.
        panel && "md:px-3",
      )}
    >
      <div className="flex shrink-0 items-center gap-2">
        <ToggleGroup
          type="single"
          variant="outline"
          aria-label="Plan or calendar"
          className="mr-auto"
          value={planning ? "plan" : "calendar"}
          onValueChange={(v) => v && setPlanning(v === "plan")}
        >
          <ToggleGroupItem value="plan" className="px-4">
            Plan
          </ToggleGroupItem>
          <ToggleGroupItem value="calendar" className="px-4">
            Calendar
          </ToggleGroupItem>
        </ToggleGroup>
        <Button
          className="h-9 max-md:size-9 max-md:p-0"
          variant="outline"
          aria-label="See it as a member"
          onClick={() => over({ card: "members" })}
        >
          {phone ? <SmartphoneIcon /> : "See it as a member"}
        </Button>
        {/* A class is added in its stream; with no stream yet, here. */}
        {now.streams.length ? null : (
          <Button className="h-9" onClick={() => addClass(planning ? 0 : weekdayOf(date), "06:00")}>
            Add class
          </Button>
        )}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <h1
          className={cn("mr-auto text-xl font-bold max-md:text-lg", !planning && "max-md:w-full")}
        >
          {planning
            ? [yearFrom, addDays(yearFrom, 7 * weeks - 1)]
                .map((d) => `${dateLine(d)}${weeks > 30 ? ` ${d.slice(0, 4)}` : ""}`)
                .join(" to ")
            : onlyDay
              ? `${LONG[weekdayOf(date)]} ${dateLine(date)}`
              : `Week of ${dateLine(week)}`}
        </h1>
        {planning ? (
          phone ? null : (
            <ToggleGroup
              type="single"
              variant="outline"
              aria-label="How far ahead"
              value={far ? "year" : "half"}
              onValueChange={(v) => v && setFar(v === "year")}
            >
              <ToggleGroupItem value="half">6 months</ToggleGroupItem>
              <ToggleGroupItem value="year">Year</ToggleGroupItem>
            </ToggleGroup>
          )
        ) : (
          <ToggleGroup
            type="single"
            variant="outline"
            aria-label="View"
            value={view}
            onValueChange={(v) => v && setView(v as View)}
          >
            <ToggleGroupItem value="day">Day</ToggleGroupItem>
            {phone ? null : <ToggleGroupItem value="week">Week</ToggleGroupItem>}
            <ToggleGroupItem value="list">List</ToggleGroupItem>
          </ToggleGroup>
        )}
        <Button
          className="h-9"
          variant="outline"
          onClick={() => {
            setDate(TODAY);
            setYearFrom(mondayOf(TODAY));
          }}
        >
          Today
        </Button>
        <Button
          className="size-9"
          size="icon"
          variant="outline"
          aria-label={planning ? "Earlier" : `Previous ${onlyDay ? "day" : "week"}`}
          onClick={() => turn(-1)}
        >
          <ChevronLeftIcon />
        </Button>
        <Button
          className="size-9"
          size="icon"
          variant="outline"
          aria-label={planning ? "Later" : `Next ${onlyDay ? "day" : "week"}`}
          onClick={() => turn(1)}
        >
          <ChevronRightIcon />
        </Button>
      </div>
      {planning ? (
        <Plan
          gym={shown}
          from={yearFrom}
          weeks={weeks}
          current={
            panel?.card === "class"
              ? panel.draft.id
              : panel?.card === "stream"
                ? panel.stream.id
                : ""
          }
          onWeek={(m) => {
            goTo(m);
            setPlanning(false);
          }}
          onStream={openStream}
          onClass={(id, b) => openClass(id, b ? { block: b } : {})}
          onAddStream={addStream}
          onAddClass={(stream) => addClass(0, "06:00", stream)}
          onStart={(id, m) => openClass(id, { start: m })}
          onLength={(id, b, n) => {
            const blocks = classOf(now, id)?.blocks ?? [];
            const i = blocks.findIndex((x) => x.id === b);
            change(
              withBlocks(now, id, changeBlock(blocks, i, { weeks: n })),
              `${blocks[i]?.name || "Training"} is ${n} ${n === 1 ? "week" : "weeks"}`,
            );
          }}
        />
      ) : view === "week" ? (
        <Calendar
          {...calendar}
          days={days}
          opensAt={opensAt(gym.times.map((t) => ({ ...t, at: "", original: "", moved: false })))}
          onDay={(d) => {
            setDate(d);
            setView("day");
          }}
        />
      ) : onlyDay && one ? (
        <>
          <ToggleGroup
            type="single"
            variant="outline"
            spacing={1}
            aria-label="Day"
            className="shrink-0 max-md:w-full"
            value={String(weekdayOf(date))}
            onValueChange={(v) => v && setDate(addDays(week, Number(v)))}
          >
            {DAYS.map((d, i) => (
              <ToggleGroupItem
                key={d}
                value={String(i)}
                className="max-md:min-w-0 max-md:flex-1 max-md:px-0"
              >
                {d}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
          <Calendar key={one.date} {...calendar} days={[one]} opensAt={opensAt(one.times)} />
        </>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto pb-8">
          {days.map((d) => (
            <section key={d.name} className="flex flex-col">
              <h2 className="sticky top-0 border-b bg-background pt-3 pb-2 text-sm font-semibold">
                {LONG[d.i]} {dateLine(d.date)}
              </h2>
              {d.times.length ? (
                d.times.map((t) => block(t, d.date, "row"))
              ) : (
                <span className="py-2.5 text-sm text-muted-foreground">No classes</span>
              )}
            </section>
          ))}
        </div>
      )}
      {open?.card === "slot" ? (
        <DropdownMenu open onOpenChange={(o) => (o ? null : show(null))}>
          <DropdownMenuTrigger asChild>
            <span aria-hidden="true" style={{ position: "fixed", left: open.x, top: open.y }} />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>
              Add a class on {LONG[open.day]} at {clock(open.starts)}
            </DropdownMenuLabel>
            {now.streams.map((s) => (
              <DropdownMenuItem key={s.id} onSelect={() => addClass(open.day, open.starts, s.id)}>
                <ClassIcon look={s} className="size-5 [&_svg]:size-3.5" />
                {s.name}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
      {panel?.card === "class" ? (
        <ClassSheet
          key={panel.draft.id}
          gym={gym}
          draft={panel.draft}
          {...(panel.focus ? { focus: panel.focus } : {})}
          onDraft={(draft) => setPanel({ ...panel, draft, touched: true })}
          onWrite={(b) => {
            const cls = classOf(now, panel.draft.id);
            setGym(now);
            show(null);
            setPanel(null);
            const at = cls?.blocks.find((x) => x.id === b);
            const weekNow = at && at.from < TODAY ? weeksBetween(at.from, TODAY) + 1 : 1;
            setWriting({
              cls: panel.draft.id,
              block: b,
              day: daysOn(cls?.days ?? [])[0]?.key ?? "",
              week: at?.weeks ? Math.min(at.weeks, weekNow) : weekNow,
            });
          }}
          onEnd={() => endClass(panel.draft)}
          onClose={close}
        />
      ) : null}
      {panel?.card === "stream" ? (
        <StreamSheet
          key={panel.stream.id}
          gym={gym}
          stream={panel.stream}
          isNew={panel.isNew}
          week={TODAY}
          onStream={(stream) => setPanel({ ...panel, stream, touched: true })}
          onClass={(id) => openClass(id)}
          onAddClass={() => addClass(0, "06:00", panel.stream.id)}
          onRemove={() =>
            change(
              {
                ...gym,
                streams: gym.streams.filter((x) => x.id !== panel.stream.id),
                classes: gym.classes.map(({ stream, ...c }) =>
                  stream && stream !== panel.stream.id ? { ...c, stream } : c,
                ),
              },
              `${panel.stream.name} removed, its classes are still on`,
              null,
            )
          }
          onClose={close}
        />
      ) : null}
      {open?.card === "date" && pressed ? (
        <DateCard
          key={pressed.at}
          gym={gym}
          occ={pressed}
          on={open.on}
          onCoach={(c) => setGym(coachOne(gym, pressed.id, pressed.original, c))}
          onBooked={() => outside("Who is booked")}
          onWrite={() => write(pressed, open.on)}
          onMove={() =>
            over({
              card: "move",
              move: { occ: pressed, on: open.on, date: open.on, starts: pressed.starts },
            })
          }
          onBack={() =>
            change(
              changeOne(gym, pressed.id, pressed.original, undefined),
              `${classOf(gym, pressed.cls)?.name} is back at its usual time`,
            )
          }
          onCancel={() =>
            change(
              changeOne(gym, pressed.id, pressed.original, null),
              `${classOf(gym, pressed.cls)?.name} on ${dateLine(open.on)} cancelled`,
            )
          }
          onClass={() => openClass(pressed.cls)}
          onClose={() => show(null)}
        />
      ) : null}
      {open?.card === "move" ? (
        <MoveCard
          key={open.move.occ.at + open.move.date}
          name={classOf(gym, open.move.occ.cls)?.name ?? ""}
          move={open.move}
          onMove={(move) => show({ card: "move", move })}
          onOne={() => {
            const { occ, date: to, starts } = open.move;
            change(
              shown,
              `${classOf(gym, occ.cls)?.name} is ${LONG[weekdayOf(to)]} ${dateLine(to)} at ${clock(starts)}, that week only`,
            );
          }}
          onEvery={() => moveEvery(open.move)}
          onClose={() => show(null)}
        />
      ) : null}
      {open?.card === "members" ? (
        <Dialog open onOpenChange={(o) => !o && show(null)}>
          <DialogContent className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>What members see</DialogTitle>
              <DialogDescription className="sr-only">
                The timetable on a member's phone
              </DialogDescription>
            </DialogHeader>
            <Preview gym={gym} date={date} />
          </DialogContent>
        </Dialog>
      ) : null}
    </SideDock>
  );
}
