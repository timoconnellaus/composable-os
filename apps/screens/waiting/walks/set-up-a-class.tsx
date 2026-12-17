// Planning classes as one click-through, for the owner to try before the screens are built (stage 99
// steps 6 to 8 wait for it; the plan is .kim/plans/2026-12-16-designing-from-the-users-objects-*.md):
// the months ahead above, the week below, on one page. There is no form to fill in first: pressing an
// empty time adds a class, pressing an empty week plans what comes next, and what was pressed opens a
// small card. Everything is held in memory (model.ts).
import { Button } from "@composable-os/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@composable-os/ui/components/dialog";
import { toast } from "@composable-os/ui/components/sonner";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronLeftIcon, ChevronRightIcon, SmartphoneIcon } from "lucide-react";
import { useState } from "react";
import { Calendar } from "./calendar.tsx";
import {
  ClassCard,
  DateCard,
  type Draft,
  type Move,
  MoveCard,
  type Source,
  StretchCard,
} from "./cards.tsx";
import { firstLook, hexOf } from "./looks.ts";
import {
  addDays,
  type Block,
  blockOn,
  type ClassDay,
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
  LONG,
  listed,
  mondayOf,
  needsBlock,
  newId,
  type Occurrence,
  onDate,
  rowsOf,
  syncDays,
  TODAY,
  timesIn,
  trainingOf,
  type WeeklyTime,
  weekdayOf,
  weeksBetween,
  workFrom,
} from "./model.ts";
import { ClassIcon, Preview } from "./parts.tsx";
import { Writing } from "./writing.tsx";
import { Year } from "./year.tsx";

type View = "day" | "week" | "list" | "year";

interface Stretch {
  cls: string;
  block: Block;
  isNew: boolean;
  pressed: string;
  source: Source;
}

type Open =
  | { card: "class"; draft: Draft; at: string }
  | { card: "date"; occ: string; on: string }
  | { card: "move"; move: Move }
  | { card: "stretch"; stretch: Stretch }
  | { card: "members" };

const outside = (what: string) => toast(`${what} isn't part of this click-through`);

const withClass = (gym: Gym, cls: GymClass): Gym => ({
  ...gym,
  classes: gym.classes.some((c) => c.id === cls.id)
    ? gym.classes.map((c) => (c.id === cls.id ? cls : c))
    : [...gym.classes, cls],
});

/** The gym with a class as its card has it. */
function drafted(gym: Gym, d: Draft): Gym {
  const held = classOf(gym, d.id);
  const days: ClassDay[] = daysOn(
    syncDays(
      held?.days ?? [],
      d.rows.map((r) => r.day),
    ),
  ).map(({ key, day }) => ({ key, day, title: d.titles[day]?.trim() ?? "" }));
  const to = withClass(gym, {
    id: d.id,
    name: d.name.trim(),
    colour: d.look.colour,
    icon: d.look.icon,
    ...(d.look.picture ? { picture: d.look.picture } : {}),
    days,
    blocks: held?.blocks ?? [],
  });
  const place = { area: d.area, capacity: d.capacity };
  if (!d.isNew && !d.once) return changeFrom(to, d.id, d.rows, days, place, d.from);
  const was = gym.times.find((t) => t.cls === d.id);
  const times = d.rows.map(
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
      from: d.from,
      once: d.once,
    }),
  );
  return { ...to, times: [...to.times.filter((t) => t.cls !== d.id), ...times] };
}

const withBlocks = (gym: Gym, id: string, blocks: Block[]): Gym => {
  const cls = classOf(gym, id);
  return cls ? withClass(gym, { ...cls, blocks }) : gym;
};

/** The gym with a stretch as its card has it: a new one is put in where it starts. */
function stretched(gym: Gym, s: Stretch): Gym {
  const blocks = classOf(gym, s.cls)?.blocks ?? [];
  const i = blocks.findIndex((b) => b.id === s.block.id);
  return withBlocks(
    gym,
    s.cls,
    i < 0
      ? [...blocks, s.block].sort((a, b) => a.from.localeCompare(b.from))
      : changeBlock(blocks, i, s.block),
  );
}

export function SetUpAClass({ start }: { start: Gym }) {
  const [gym, setGym] = useState(start);
  const [date, setDate] = useState(FIRST_WEEK);
  const phone = innerWidth < 768;
  const [view, setView] = useState<View>(phone ? "day" : "week");
  const [far, setFar] = useState(false);
  const [yearFrom, setYearFrom] = useState(FIRST_WEEK);
  const [open, show] = useState<Open | null>(null);
  const [writing, setWriting] = useState<{
    cls: string;
    block: string;
    day: string;
    week: number;
  } | null>(null);
  const week = mondayOf(date);
  const weeks = phone ? 13 : far ? 52 : 26;

  const close = () => show(null);
  const setOpen = (next: Open) => {
    toast.dismiss();
    show(next);
  };
  const goTo = (to: string) => {
    setDate(to);
    const monday = mondayOf(to);
    if (monday < yearFrom) setYearFrom(monday);
    else if (monday >= addDays(yearFrom, 7 * weeks)) setYearFrom(addDays(monday, -7 * 4));
  };
  const change = (after: Gym, words: string) => {
    const before = gym;
    setGym(after);
    close();
    toast.dismiss();
    toast.success(words, { action: { label: "Undo", onClick: () => setGym(before) } });
  };

  // What is being changed is drawn as it will be.
  const shown =
    open?.card === "class"
      ? drafted(gym, open.draft)
      : open?.card === "move"
        ? changeOne(gym, open.move.occ.id, open.move.occ.original, {
            date: open.move.date,
            starts: open.move.starts,
            length: open.move.occ.length,
            area: open.move.occ.area,
            capacity: open.move.occ.capacity,
          })
        : open?.card === "stretch"
          ? stretched(gym, open.stretch)
          : gym;

  const days = DAYS.map((name, i) => {
    const on = addDays(week, i);
    return { name, i, date: on, times: onDate(shown, on) };
  });
  const all = days.flatMap((d) => d.times);
  const one = days[weekdayOf(date)];

  const addClass = (day: number, starts: string, at?: string) => {
    const id = newId();
    const row = newId();
    const on = addDays(week, day);
    const from = on < TODAY ? firstOn(TODAY, day) : ([week, TODAY].sort()[1] ?? TODAY);
    setOpen({
      card: "class",
      at: at ?? `${row}|${addDays(week, day)}`,
      draft: {
        id,
        isNew: true,
        name: "",
        look: firstLook(gym.classes),
        titles: {},
        rows: [{ id: row, day, starts, length: "60" }],
        once: false,
        from,
        area: gym.times[0]?.area ?? "The floor",
        capacity: gym.times[0]?.capacity ?? "14",
      },
    });
  };
  const openClass = (id: string, at: string) => {
    const cls = classOf(gym, id);
    const once = gym.times.find((t) => t.cls === id && t.once);
    const times = once ? [once] : timesIn(gym, id, date);
    const first = times[0];
    if (!cls || !first) {
      toast(`${cls?.name} isn't on this week`);
      return;
    }
    setOpen({
      card: "class",
      at,
      draft: {
        id,
        isNew: false,
        name: cls.name,
        look: cls,
        titles: Object.fromEntries(cls.days.map((d) => [d.day, d.title])),
        rows: rowsOf(times),
        once: Boolean(once),
        from: once ? once.from : week,
        area: first.area,
        capacity: first.capacity,
      },
    });
  };
  /** An empty time pressed: another day of the class being added, or a new class. */
  const pressTime = (day: number, starts: string) => {
    if (open?.card !== "class" || open.draft.once) {
      addClass(day, starts);
      return;
    }
    const { draft } = open;
    const length = draft.rows.at(-1)?.length ?? "60";
    show({
      ...open,
      draft: { ...draft, rows: [...draft.rows, { id: newId(), day, starts, length }] },
    });
  };
  const doneClass = (draft: Draft) => {
    const times = listed(draft.rows.map((r) => `${DAYS[r.day]} ${clock(r.starts)}`));
    change(
      drafted(gym, draft),
      draft.isNew ? `${draft.name.trim()} added, ${times}` : `${draft.name.trim()} saved`,
    );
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
    );

  /** Every week from a date, with that one time moved. Its name and training go with it. */
  const moveEvery = ({ occ, date: to, starts }: Move) => {
    const cls = classOf(gym, occ.cls);
    if (!cls) return;
    const day = weekdayOf(to);
    const rows = rowsOf(timesIn(gym, occ.cls, occ.original)).map((r) =>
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

  const startStretch = (id: string, monday: string, to = gym) => {
    const cls = classOf(to, id);
    if (!cls) return;
    const next = cls.blocks.find((b) => b.from > monday);
    setOpen({
      card: "stretch",
      stretch: {
        cls: id,
        isNew: true,
        pressed: monday,
        source: "empty",
        block: {
          id: newId(),
          name: "",
          from: monday,
          weeks: next ? Math.min(8, weeksBetween(monday, next.from)) : 8,
          work: {},
        },
      },
    });
  };
  const setStretch = (s: Stretch, to: Partial<Stretch>) =>
    show({ card: "stretch", stretch: { ...s, ...to } });
  /** The stretch before a new one, which it can be again. */
  const before = (s: Stretch) => classOf(gym, s.cls)?.blocks.findLast((b) => b.from < s.block.from);
  const pickSource = (s: Stretch, source: Source) => {
    const program = gym.copies.find((p) => p.id === source);
    const last = source === "last" ? before(s) : undefined;
    const from = program ?? last;
    setStretch(s, {
      source,
      block: {
        ...s.block,
        name: s.block.name || from?.name || "",
        weeks: from?.weeks ?? s.block.weeks,
        work: program
          ? workFrom(program, daysOn(classOf(gym, s.cls)?.days ?? []))
          : (last?.work ?? {}),
      },
    });
  };
  const doneStretch = (s: Stretch) =>
    change(
      stretched(gym, s),
      `${classOf(gym, s.cls)?.name}: ${s.block.name || "training"} from ${dateLine(s.block.from)}`,
    );

  /** Opens a date's training to write. A class with nothing planned then starts it there, with no end. */
  const write = (occ: Occurrence, on: string) => {
    const cls = classOf(gym, occ.cls);
    if (!cls) return;
    close();
    const running = blockOn(cls.blocks, on);
    if (running) {
      setWriting({ cls: cls.id, block: running.block.id, day: occ.key, week: running.week });
      return;
    }
    const monday = mondayOf(on);
    const block: Block = { id: newId(), name: "", from: monday, weeks: null, work: {} };
    setGym(stretched(gym, { cls: cls.id, block, isNew: true, pressed: monday, source: "empty" }));
    setWriting({ cls: cls.id, block: block.id, day: occ.key, week: 1 });
  };

  /** A class on the calendar (a place with a height) or in the list. Pressed, its card opens. */
  const block = (t: Occurrence, on: string, place: { height: number; narrow: boolean } | "row") => {
    const cls = classOf(shown, t.cls);
    if (!cls) return null;
    const title = cls.days.find((d) => d.key === t.key)?.title;
    const name = title || cls.name || "New class";
    const running = blockOn(cls.blocks, on);
    const missing = needsBlock(cls, on);
    const doing = running
      ? `${running.block.name || "Training"}, week ${running.week}`
      : missing
        ? "Nothing planned"
        : "";
    const coach = t.coach ? "text-muted-foreground" : "font-medium text-destructive";
    const mine =
      (open?.card === "class" && open.draft.id === t.cls) ||
      (open?.card === "move" && open.move.occ.at === t.at) ||
      (open?.card === "date" && open.occ === t.at);
    const press = () => {
      if (open?.card === "class" && open.draft.id === t.cls) return;
      setOpen({ card: "date", occ: t.at, on });
    };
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
        <ClassIcon look={cls} className="size-8 [&_svg]:size-5" />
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
          title ? cls.name : "",
          clock(t.starts),
          doing,
          t.coach || "No coach",
          `${t.booked} of ${t.capacity} booked`,
          t.moved ? "Moved on this date only" : "",
        ]
          .filter(Boolean)
          .join("\n")}
        className={cn(
          "flex h-full w-full min-w-0 cursor-pointer flex-col overflow-hidden rounded-sm border border-l-4 bg-card px-1.5 text-left text-xs leading-[15px] outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring",
          mine && "ring-2 ring-foreground",
        )}
        style={{ borderLeftColor: hexOf(cls) }}
        onClick={press}
      >
        <span className="w-full shrink-0 truncate font-semibold">{name}</span>
        <span className="flex w-full shrink-0 justify-between gap-1 text-muted-foreground tabular-nums">
          {place.narrow ? null : <span className="truncate">{clock(t.starts)}</span>}
          <span className="shrink-0">
            {t.booked}/{t.capacity}
          </span>
        </span>
        <span className={cn("w-full shrink-0 truncate", coach)}>{t.coach || "No coach"}</span>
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
  const step = onlyDay ? 1 : 7;
  const turn = (way: 1 | -1) => {
    if (view !== "year") {
      goTo(addDays(date, way * step));
      return;
    }
    setYearFrom(addDays(yearFrom, way * 28));
    setDate(addDays(week, way * 28));
  };
  const opensAt = (times: Occurrence[]) => times.map((t) => t.starts).sort()[0] ?? "06:00";
  const ghost =
    open?.card === "class" && !open.draft.once && open.draft.rows[0]
      ? {
          starts: open.draft.rows[0].starts,
          length: open.draft.rows[0].length,
          days: [0, 1, 2, 3, 4, 5, 6].filter((d) => !open.draft.rows.some((r) => r.day === d)),
        }
      : undefined;
  const pressed =
    open?.card === "date" ? onDate(gym, open.on).find((t) => t.at === open.occ) : undefined;
  const changing = open?.card === "stretch" ? open.stretch : null;
  const last = changing ? before(changing) : undefined;
  const calendar = {
    all,
    block,
    onAdd: pressTime,
    ...(ghost ? { ghost } : {}),
    ...(open?.card === "class" && open.draft.isNew && open.draft.rows[0]?.starts
      ? { keep: open.draft.rows[0].starts }
      : {}),
    ...(open?.card === "class"
      ? {}
      : {
          onDrag: (occ: Occurrence, on: string, to: string, starts: string) =>
            setOpen({ card: "move", move: { occ, on, date: to, starts } }),
        }),
  };
  const year = (
    <Year
      gym={shown}
      from={yearFrom}
      weeks={weeks}
      week={week}
      {...(changing ? { current: changing.block.id } : {})}
      onWeek={(m) => {
        goTo(m);
        if (phone) setView("day");
      }}
      onClass={(id) => openClass(id, `class-${id}`)}
      onStart={startStretch}
      onStretch={(id, b, at) => {
        const held = classOf(gym, id)?.blocks.find((x) => x.id === b);
        if (!held) return;
        setOpen({
          card: "stretch",
          stretch: { cls: id, block: held, isNew: false, pressed: at, source: "empty" },
        });
      }}
      onLength={(id, b, n) => {
        if (changing?.block.id === b) {
          setStretch(changing, { block: { ...changing.block, weeks: n } });
          return;
        }
        const blocks = classOf(gym, id)?.blocks ?? [];
        const i = blocks.findIndex((x) => x.id === b);
        change(
          withBlocks(gym, id, changeBlock(blocks, i, { weeks: n })),
          `${blocks[i]?.name || "Training"} is ${n} ${n === 1 ? "week" : "weeks"}`,
        );
      }}
    />
  );

  return (
    <div className="flex h-full flex-col gap-2 px-6 pt-3 max-md:px-4">
      {phone ? null : year}
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <h1 className="mr-auto text-xl font-bold max-md:order-first max-md:text-lg">
          {view === "year"
            ? `${dateLine(yearFrom)} to ${dateLine(addDays(yearFrom, 7 * weeks - 1))}`
            : onlyDay
              ? `${LONG[weekdayOf(date)]} ${dateLine(date)}`
              : `Week of ${dateLine(week)}`}
        </h1>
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
          {phone ? <ToggleGroupItem value="year">Months</ToggleGroupItem> : null}
        </ToggleGroup>
        {phone ? null : (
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
        )}
        <Button className="h-9" variant="outline" onClick={() => goTo(TODAY)}>
          Today
        </Button>
        <Button
          className="size-9"
          size="icon"
          variant="outline"
          aria-label={`Previous ${onlyDay ? "day" : "week"}`}
          onClick={() => turn(-1)}
        >
          <ChevronLeftIcon />
        </Button>
        <Button
          className="size-9"
          size="icon"
          variant="outline"
          aria-label={`Next ${onlyDay ? "day" : "week"}`}
          onClick={() => turn(1)}
        >
          <ChevronRightIcon />
        </Button>
        <Button
          className="h-9 max-md:order-first max-md:size-9 max-md:p-0"
          variant="outline"
          aria-label="See it as a member"
          onClick={() => setOpen({ card: "members" })}
        >
          {phone ? <SmartphoneIcon /> : "See it as a member"}
        </Button>
        <Button
          className="h-9 max-md:order-first"
          data-at="add"
          onClick={() => addClass(weekdayOf(date), "06:00", "add")}
        >
          Add class
        </Button>
        <span className="order-first hidden h-0 w-full max-md:block" />
      </div>
      {view === "year" ? (
        <div className="min-h-0 flex-1 overflow-y-auto pb-8">{year}</div>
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
      {open?.card === "class" ? (
        <ClassCard
          key={open.draft.id}
          gym={gym}
          draft={open.draft}
          at={open.at}
          onDraft={(draft) => show({ ...open, draft })}
          onDone={() => doneClass(open.draft)}
          onPlan={() => {
            const to = drafted(gym, open.draft);
            setGym(to);
            if (phone) setView("year");
            startStretch(open.draft.id, mondayOf(open.draft.from), to);
          }}
          onEnd={() => endClass(open.draft)}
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
            setOpen({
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
          onClass={() => openClass(pressed.cls, pressed.at)}
          onClose={close}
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
          onClose={close}
        />
      ) : null}
      {changing && classOf(gym, changing.cls) ? (
        <StretchCard
          key={changing.block.id}
          cls={classOf(gym, changing.cls) as GymClass}
          block={changing.block}
          isNew={changing.isNew}
          pressed={changing.pressed}
          {...(last ? { last } : {})}
          programs={gym.copies}
          source={changing.source}
          onSource={(source) => pickSource(changing, source)}
          onBlock={(b) => setStretch(changing, { block: { ...changing.block, ...b } })}
          onDone={() => doneStretch(changing)}
          onWrite={() => {
            setGym(stretched(gym, changing));
            close();
            const day = daysOn(classOf(gym, changing.cls)?.days ?? [])[0]?.key ?? "";
            const at = weeksBetween(changing.block.from, changing.pressed) + 1;
            setWriting({ cls: changing.cls, block: changing.block.id, day, week: at });
          }}
          onSplit={() => startStretch(changing.cls, changing.pressed)}
          onRemove={() =>
            change(
              withBlocks(
                gym,
                changing.cls,
                (classOf(gym, changing.cls)?.blocks ?? []).filter(
                  (b) => b.id !== changing.block.id,
                ),
              ),
              `${changing.block.name || "Training"} removed`,
            )
          }
          onClose={close}
        />
      ) : null}
      {open?.card === "members" ? (
        <Dialog open onOpenChange={(o) => !o && close()}>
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
    </div>
  );
}
