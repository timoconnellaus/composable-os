// What a page, or a block that is a page's main part, shows while it loads: the shape of what is
// coming, never waiting words (docs/ui-rules.md, U54; ADR 2900). One component and a few shapes, so
// every page of a kind waits the same way:
//
//   if (board.isPending) return <PageSkeleton shape="board" />;
//
// The page it stands in gives it its padding, so it brings none.
//
// It is a status for a screen reader ("Loading Enquiries"), its blocks are hidden from one, and
// they hold still for a person who asks for less motion.
import { Skeleton } from "@composable-os/ui/components/skeleton";
import { cn } from "@composable-os/ui/lib/utils";
import type { ComponentProps } from "react";

/**
 * The shapes, by the page's kind (docs/screen-standards.md): `board` columns of cards; `table` rows
 * under a head; `calendar` a timetable, a roster or days of a plan; `form` fields or settings;
 * `record` one record's summary and sections; `cards` a dashboard or a grid;
 * `stack` cards one under another; `list` lines or a feed.
 */
export const SKELETON_SHAPES = [
  "board",
  "table",
  "calendar",
  "form",
  "record",
  "cards",
  "stack",
  "list",
] as const;
export type SkeletonShape = (typeof SKELETON_SHAPES)[number];

const times = (n: number) => Array.from({ length: n }, (_, i) => i);

/** `inPage`: drawn inside another page, so with fewer lines. */
type Drawn = { inPage: boolean };

function Board({ inPage }: Drawn) {
  return (
    <div className="flex items-start gap-3 overflow-hidden">
      {(inPage ? [2, 1, 2, 1, 1] : [4, 3, 5, 2, 3]).map((cards, column) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed drawing, never reordered.
          key={column}
          className="flex w-[78%] shrink-0 flex-col gap-2 rounded-lg bg-muted p-2 md:w-auto md:min-w-44 md:flex-1"
        >
          <Skeleton className="mx-1 mt-1 mb-0.5 h-4.5 w-20" />
          {times(cards).map((card) => (
            <div key={card} className="grid gap-1.5 rounded-md border bg-card p-3 shadow-xs">
              <Skeleton className="h-5 w-3/4" />
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

function Rows({ rows }: { rows: number }) {
  return (
    <div className="overflow-hidden rounded-md border">
      <div className="flex h-10 items-center gap-6 border-b px-3">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="ml-auto h-4 w-16" />
        <Skeleton className="hidden h-4 w-20 sm:block" />
      </div>
      {times(rows).map((row) => (
        <div key={row} className="flex h-11 items-center gap-6 border-b px-3 last:border-b-0">
          <Skeleton className={cn("h-4", row % 3 === 1 ? "w-1/4" : "w-1/3")} />
          <Skeleton className="ml-auto h-4 w-16" />
          <Skeleton className="hidden h-4 w-20 sm:block" />
        </div>
      ))}
    </div>
  );
}

function Table({ inPage }: Drawn) {
  return (
    <div className="grid gap-4">
      {inPage ? null : <Skeleton className="h-9 w-56 max-w-full" />}
      <Rows rows={inPage ? 3 : 10} />
    </div>
  );
}

function Calendar({ inPage }: Drawn) {
  return (
    <div className="grid gap-4">
      <div className="flex gap-2">
        <Skeleton className="h-9 w-24" />
        <Skeleton className="h-9 w-40" />
      </div>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-7">
        {times(7).map((day) => (
          <div key={day} className={cn("grid content-start gap-2", day > 1 && "max-md:hidden")}>
            <Skeleton className="h-5 w-16" />
            {times(inPage ? 1 : 3 + (day % 3)).map((entry) => (
              <Skeleton key={entry} className="h-16 w-full" />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function Fields({ inPage }: Drawn) {
  return (
    <div className="grid gap-6">
      {times(inPage ? 3 : 6).map((field) => (
        <div key={field} className="grid gap-2">
          <Skeleton className="h-4 w-32" />
          <Skeleton className="h-9 w-full" />
        </div>
      ))}
    </div>
  );
}

function List({ inPage }: Drawn) {
  return (
    <div className="grid divide-y">
      {times(inPage ? 3 : 8).map((line) => (
        <div key={line} className="flex items-center gap-3 py-3">
          <Skeleton className="size-9 shrink-0 rounded-full" />
          <div className="grid flex-1 gap-1.5">
            <Skeleton className="h-4 w-1/3" />
            <Skeleton className="h-3.5 w-2/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

function RecordPage({ inPage }: Drawn) {
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 rounded-lg border p-4">
        <Skeleton className="h-5 w-40" />
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {times(4).map((fact) => (
            <div key={fact} className="grid gap-1.5">
              <Skeleton className="h-3.5 w-16" />
              <Skeleton className="h-5 w-24" />
            </div>
          ))}
        </div>
      </div>
      {inPage ? null : <Rows rows={5} />}
    </div>
  );
}

function Cards({ inPage }: Drawn) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {times(inPage ? 3 : 6).map((card) => (
        <div key={card} className="grid content-start gap-3 rounded-lg border p-4">
          <Skeleton className="h-5 w-1/2" />
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ))}
    </div>
  );
}

function Stack({ inPage }: Drawn) {
  return (
    <div className="grid gap-4">
      {times(inPage ? 2 : 4).map((card) => (
        <div key={card} className="grid justify-items-start gap-6 rounded-xl border bg-card p-6">
          <div className="grid w-full gap-2">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-5 w-2/3" />
          </div>
          <Skeleton className="h-9 w-28" />
        </div>
      ))}
    </div>
  );
}

const SHAPES: Readonly<Record<SkeletonShape, (props: Drawn) => React.ReactNode>> = {
  board: Board,
  table: Table,
  calendar: Calendar,
  form: Fields,
  record: RecordPage,
  cards: Cards,
  stack: Stack,
  list: List,
};

export function PageSkeleton({
  shape,
  label,
  inPage = false,
  className,
  ...props
}: Omit<ComponentProps<"div">, "children"> & {
  shape: SkeletonShape;
  /** What is coming, for a screen reader: "Enquiries". */
  label?: string;
  /** Drawn inside another page (a card on Today, a record's tab), so shorter. */
  inPage?: boolean;
}) {
  const Shape = SHAPES[shape];
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label ? `Loading ${label}` : "Loading"}
      data-slot="page-skeleton"
      data-shape={shape}
      data-in-page={inPage || undefined}
      className={cn("w-full min-w-0", className)}
      {...props}
    >
      <div aria-hidden="true">
        <Shape inPage={inPage} />
      </div>
    </div>
  );
}
