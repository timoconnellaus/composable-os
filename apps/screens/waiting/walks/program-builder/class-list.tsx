// The classes somebody writes for, and how far each is planned. What runs out first is at the top.
import { cn } from "@composable-os/ui/lib/utils";
import { ChevronRightIcon } from "lucide-react";
import { ClassIcon } from "../parts.tsx";
import { type GymClass, isPressing, missingIn, plannedTo, whenText } from "./class-plan.ts";
import { TODAY } from "./when.ts";

const day = (date: string) =>
  new Date(date)
    .toLocaleDateString("en-AU", {
      weekday: "short",
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    })
    .replace(",", "");

/** What to do first: a day missing this week, then how soon it runs out. */
const order = (c: GymClass) => {
  const [first] = missingIn(c);
  return first && isPressing(first) ? first : (plannedTo(c) ?? "9999");
};

export function ClassList({
  classes,
  onOpen,
}: {
  classes: GymClass[];
  onOpen: (c: GymClass) => void;
}) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col">
      <h1 className="mb-4 text-xl font-semibold">Classes</h1>
      <ul className="divide-y divide-border border-y border-border">
        {classes
          .toSorted((a, b) => order(a).localeCompare(order(b)))
          .map((c) => (
            <li
              key={c.id}
              className="relative flex items-center gap-4 py-4 hover:bg-accent phone:gap-3"
            >
              <ClassIcon look={c.look} className="size-9 rounded-md" />
              <div className="flex min-w-0 flex-1 items-center gap-x-4 phone:flex-col phone:items-start">
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    className="cursor-pointer text-left font-semibold outline-none after:absolute after:inset-0 focus-visible:after:ring-2 focus-visible:after:ring-ring focus-visible:after:ring-inset"
                    onClick={() => onOpen(c)}
                  >
                    {c.name}
                  </button>
                  <p className="text-sm text-muted-foreground">{whenText(c)}</p>
                </div>
                <Planned c={c} />
              </div>
              <ChevronRightIcon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
            </li>
          ))}
      </ul>
    </div>
  );
}

function Planned({ c }: { c: GymClass }) {
  const last = plannedTo(c);
  const missing = missingIn(c);
  const [first] = missing;
  if (!last || last < TODAY)
    return <p className="text-sm text-muted-foreground">Nothing planned yet</p>;
  return (
    <div className="text-right text-sm phone:mt-1 phone:text-left">
      <p className={cn(isPressing(last) && "font-medium text-destructive")}>
        Planned to {day(last)}
      </p>
      {first ? (
        <p className={isPressing(first) ? "font-medium text-destructive" : "text-muted-foreground"}>
          {missing.length === 1 ? `${day(first)} missing` : `${missing.length} days missing`}
        </p>
      ) : null}
    </div>
  );
}
