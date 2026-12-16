// Every class's programming across the weeks (the click-through): its blocks one after another, and
// the weeks with none.
import { PlusIcon } from "lucide-react";
import { hexOf, inkOn } from "./looks.ts";
import { addDays, DAYS, dateLine, endOf, type Gym, mondayOf } from "./model.ts";

export function PlanView({
  gym,
  from,
  weeks,
  onOpen,
}: {
  gym: Gym;
  from: string;
  weeks: number;
  /** `gap`: it was opened from weeks with no block. */
  onOpen: (cls: string, gap?: boolean) => void;
}) {
  const monday = mondayOf(from);
  const until = addDays(monday, 7 * weeks);
  const at = (date: string) => {
    const days = (Date.parse(date) - Date.parse(monday)) / 86_400_000;
    return Math.min(100, Math.max(0, (days / (7 * weeks)) * 100));
  };
  const heads = Array.from({ length: Math.ceil(weeks / 4) }, (_, i) => addDays(monday, i * 28));
  return (
    <div className="flex flex-col">
      <div className="grid grid-cols-[11rem_minmax(0,1fr)] max-md:grid-cols-1">
        <span className="border-b max-md:hidden" />
        <div
          className="grid border-b"
          style={{ gridTemplateColumns: `repeat(${heads.length}, minmax(0, 1fr))` }}
        >
          {heads.map((d) => (
            <span key={d} className="border-l px-2 py-2 text-sm font-medium">
              {dateLine(d)}
            </span>
          ))}
        </div>
      </div>
      {gym.classes.map((c) => {
        const hex = hexOf(c);
        const bars = c.blocks
          .map((r, i) => ({ r, end: endOf(c.blocks, i) }))
          .filter((b) => b.r.from < until && (!b.end || b.end > monday));
        const ends = c.blocks.map((_, i) => endOf(c.blocks, i));
        const gaps = ends
          .map((end, i) => ({ from: end, to: c.blocks[i + 1]?.from ?? until }))
          .filter((g): g is { from: string; to: string } =>
            Boolean(g.from && g.from < g.to && g.to > monday && g.from < until),
          );
        return (
          <div
            key={c.id}
            className="grid grid-cols-[11rem_minmax(0,1fr)] border-b max-md:grid-cols-1 max-md:pt-2"
          >
            <button
              type="button"
              className="flex min-w-0 cursor-pointer flex-col justify-center py-2 pr-3 text-left text-sm hover:underline max-md:py-0"
              onClick={() => onOpen(c.id)}
            >
              <span className="truncate font-medium">{c.name}</span>
              <span className="truncate text-muted-foreground">
                {c.days.map((d) => DAYS[d.day]).join(", ")}
              </span>
            </button>
            <div
              className="relative h-14"
              style={{
                backgroundImage: "linear-gradient(to right, var(--border) 1px, transparent 1px)",
                backgroundSize: `${100 / heads.length}% 100%`,
              }}
            >
              {bars.map(({ r, end }) => {
                const left = at(r.from);
                return (
                  <button
                    key={r.from}
                    type="button"
                    title={`${r.name}, ${dateLine(r.from)}${end ? ` to ${dateLine(addDays(end, -1))}` : ", no end date"}`}
                    className="absolute top-2 flex h-10 cursor-pointer flex-col justify-center overflow-hidden rounded-sm px-2 text-left text-xs leading-tight outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    style={{
                      left: `calc(${left}% + 2px)`,
                      width: `calc(${(end ? at(end) : 100) - left}% - 4px)`,
                      backgroundColor: hex,
                      color: inkOn(hex),
                    }}
                    onClick={() => onOpen(c.id)}
                  >
                    <span className="w-full truncate font-semibold">{r.name}</span>
                    <span className="w-full truncate">
                      {r.weeks ? `${r.weeks} weeks` : "No end date"}
                    </span>
                  </button>
                );
              })}
              {gaps.map((g) => (
                <button
                  key={g.from}
                  type="button"
                  aria-label={`Plan ${c.name} from ${dateLine(g.from)}`}
                  className="absolute top-2 flex h-10 cursor-pointer items-center gap-1 overflow-hidden rounded-sm border border-dashed border-destructive px-2 text-xs font-medium text-destructive outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                  style={{
                    left: `calc(${at(g.from)}% + 2px)`,
                    width: `calc(${at(g.to) - at(g.from)}% - 4px)`,
                  }}
                  onClick={() => onOpen(c.id, true)}
                >
                  <PlusIcon className="size-3.5 shrink-0" />
                  <span className="truncate">No programming</span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
