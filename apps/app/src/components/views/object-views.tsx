// The view-type switcher (Table, Board, Calendar, Gallery) for any object's list page, its
// settings (group by, sum, card fields, image), and the body that renders the chosen non-table
// view. The table itself stays the page's own DataTable. It offers only the types the object's
// declarations support (ADR 1051, `info.layouts`): a board by its state, stage or a field
// declaring `board`; a calendar by the date it declares; a gallery by an image field. A view of
// another type (a saved one, a link) shows as a table, and says so.
import type { ObjectViewType } from "@composable-os/core/client";
import { Button } from "@composable-os/ui/components/button";
import { Checkbox } from "@composable-os/ui/components/checkbox";
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import { Popover, PopoverContent, PopoverTrigger } from "@composable-os/ui/components/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@composable-os/ui/components/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "@composable-os/ui/components/tooltip";
import { cn } from "@composable-os/ui/lib/utils";
import {
  CalendarIcon,
  KanbanIcon,
  LayoutGridIcon,
  type LucideIcon,
  Settings2Icon,
  TableIcon,
} from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import type { FieldInfo, ObjectInfo } from "#/lib/schema";
import { BoardView } from "./board-view.tsx";
import { type CalendarMode, CalendarView } from "./calendar-view.tsx";
import { GalleryView } from "./gallery-view.tsx";
import type { LayoutConfig, ViewStateApi } from "./view-state.ts";

const byName = (info: ObjectInfo, names: readonly string[]) =>
  names.flatMap((name) => info.fields.filter((f) => f.name === name));
/** The fields a board groups by: the state, the stage, or a field declaring `board` (ADR 1051). */
export const groupableFields = (info: ObjectInfo) => byName(info, info.layouts.board);
export const summableFields = (info: ObjectInfo) =>
  info.fields.filter((f) => f.type === "number" && !f.multi && f.sortable);
/** The image fields a gallery shows (ADR 1051). */
const imageFields = (info: ObjectInfo) => byName(info, info.layouts.gallery);
const cardCandidates = (info: ObjectInfo) =>
  info.fields.filter(
    (f) => f.name !== "id" && f.name !== info.titleField && !f.multi && f.type !== "json",
  );

const TYPES: { type: ObjectViewType; label: string; icon: LucideIcon }[] = [
  { type: "table", label: "Table", icon: TableIcon },
  { type: "board", label: "Board", icon: KanbanIcon },
  { type: "calendar", label: "Calendar", icon: CalendarIcon },
  { type: "gallery", label: "Gallery", icon: LayoutGridIcon },
];

/** Settings for a type the object supports, or null when it cannot show that type. */
export function defaultLayout(
  info: ObjectInfo,
  type: ObjectViewType,
  current: LayoutConfig,
  columns: readonly string[],
): LayoutConfig | null {
  const cards = (current.cardFields ?? columns.filter((c) => c !== info.titleField)).slice(0, 4);
  switch (type) {
    case "board": {
      const group =
        groupableFields(info).find((f) => f.name === current.groupBy) ?? groupableFields(info)[0];
      if (!group) return null;
      return {
        groupBy: group.name,
        ...(current.sumField ? { sumField: current.sumField } : {}),
        cardFields: cards.filter((c) => c !== group.name),
      };
    }
    case "calendar": {
      // The date the object says its records are about, never another.
      const date = info.layouts.calendar?.date;
      if (!date) return null;
      return { dateField: date, mode: current.mode ?? "month", cardFields: cards.slice(0, 2) };
    }
    case "gallery": {
      const images = imageFields(info);
      const image = images.find((f) => f.name === current.imageField) ?? images[0];
      if (!image) return null;
      return { imageField: image.name, cardFields: cards };
    }
    default:
      return {};
  }
}

/** Whether the view state can be shown as it is: its type, and its group, date or image. */
export function viewFits(info: ObjectInfo, type: ObjectViewType, layout: LayoutConfig): boolean {
  switch (type) {
    case "board":
      return Boolean(layout.groupBy && info.layouts.board.includes(layout.groupBy));
    case "calendar":
      return Boolean(info.layouts.calendar && layout.dateField === info.layouts.calendar.date);
    case "gallery":
      return (
        info.layouts.gallery.length > 0 &&
        (!layout.imageField || info.layouts.gallery.includes(layout.imageField))
      );
    default:
      return true;
  }
}

const TYPE_WORDS: Record<ObjectViewType, string> = {
  table: "a table",
  board: "a board",
  calendar: "a calendar",
  gallery: "a gallery",
};

/**
 * The type a list asked for and could not be, by object, kept outside the switcher: changing the
 * URL to a table may draw the page's toolbar anew, and the line must stay until a type is picked.
 */
const askedFor = new Map<string, ObjectViewType>();

export function ViewTypeSwitcher({ info, view }: { info: ObjectInfo; view: ViewStateApi }) {
  const current = view.state.type;
  const [, redraw] = useState(0);
  const shownAsTable = askedFor.get(info.name) ?? null;
  // A view this object cannot be (a saved one from before ADR 1051, a link): its own settings
  // when the type fits with another group or date, else a table, and a line saying so.
  useEffect(() => {
    if (viewFits(info, current, view.state.layout)) return;
    const layout = defaultLayout(info, current, view.state.layout, view.state.columns);
    if (layout) {
      view.setLayout(layout);
    } else {
      askedFor.set(info.name, current);
      redraw((n) => n + 1);
      view.setType("table", {});
    }
  }, [info, current, view]);
  const offered = TYPES.filter(
    ({ type }) =>
      type === "table" || defaultLayout(info, type, view.state.layout, view.state.columns) !== null,
  );
  return (
    <div className="flex items-center gap-1">
      {shownAsTable && current === "table" && (
        <p role="status" className="text-xs text-muted-foreground" data-testid="view-type-fallback">
          Shown as a table: this list cannot be {TYPE_WORDS[shownAsTable]}.
        </p>
      )}
      {offered.length > 1 && (
        <div
          className="flex items-center rounded-md border p-0.5"
          role="radiogroup"
          aria-label="View type"
        >
          {offered.map(({ type, label, icon: Icon }) => {
            const layout = defaultLayout(info, type, view.state.layout, view.state.columns);
            return (
              <Tooltip key={type}>
                <TooltipTrigger asChild>
                  <span>
                    <Button
                      variant={current === type ? "secondary" : "ghost"}
                      size="sm"
                      className="h-7 px-2"
                      role="radio"
                      aria-checked={current === type}
                      aria-label={label}
                      data-testid={`view-type-${type}`}
                      onClick={() => {
                        askedFor.delete(info.name);
                        if (layout) view.setType(type, type === "table" ? {} : layout);
                      }}
                    >
                      <Icon />
                      <span className="max-lg:sr-only">{label}</span>
                    </Button>
                  </span>
                </TooltipTrigger>
                <TooltipContent>{label}</TooltipContent>
              </Tooltip>
            );
          })}
        </div>
      )}
      {current !== "table" && <LayoutSettings info={info} view={view} />}
    </div>
  );
}

function FieldSelect({
  label,
  fields,
  value,
  onChange,
  allowNone,
  testId,
}: {
  label: string;
  fields: FieldInfo[];
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  allowNone?: boolean;
  testId?: string;
}) {
  const NONE = "__none__";
  return (
    <Field className="grid gap-1.5">
      <FieldLabel>{label}</FieldLabel>
      <Select value={value ?? NONE} onValueChange={(v) => onChange(v === NONE ? undefined : v)}>
        <SelectTrigger size="sm" aria-label={label} data-testid={testId}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {allowNone && <SelectItem value={NONE}>None</SelectItem>}
          {fields.map((f) => (
            <SelectItem key={f.name} value={f.name}>
              {f.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

function LayoutSettings({ info, view }: { info: ObjectInfo; view: ViewStateApi }) {
  const { type, layout } = view.state;
  const set = (patch: Partial<LayoutConfig>) => {
    const next = { ...layout, ...patch };
    for (const key of Object.keys(next) as (keyof LayoutConfig)[]) {
      if (next[key] === undefined) delete next[key];
    }
    view.setLayout(next);
  };
  const cards = layout.cardFields ?? [];
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="sm" className="h-7" data-testid="view-settings">
          <Settings2Icon />
          <span className="max-sm:sr-only">Settings</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="grid w-72 gap-3">
        {type === "board" && (
          <>
            <FieldSelect
              label="Group by"
              fields={groupableFields(info)}
              value={layout.groupBy}
              onChange={(groupBy) => set({ groupBy, columnOrder: undefined })}
              testId="board-group-by"
            />
            <FieldSelect
              label="Sum"
              fields={summableFields(info)}
              value={layout.sumField}
              onChange={(sumField) => set({ sumField })}
              allowNone
              testId="board-sum"
            />
          </>
        )}
        {type === "gallery" && (
          <FieldSelect
            label="Image"
            fields={imageFields(info)}
            value={layout.imageField}
            onChange={(imageField) => set({ imageField })}
          />
        )}
        <fieldset className="grid gap-1.5">
          <legend className="mb-1 text-sm font-medium">Fields on cards</legend>
          <div className="grid max-h-48 gap-1 overflow-y-auto pr-1">
            {cardCandidates(info).map((field) => (
              <FieldLabel key={field.name} className={cn("flex items-center gap-2 font-normal")}>
                <Checkbox
                  checked={cards.includes(field.name)}
                  onCheckedChange={(checked) =>
                    set({
                      cardFields:
                        checked === true
                          ? [...cards, field.name].slice(0, 8)
                          : cards.filter((c) => c !== field.name),
                    })
                  }
                />
                {field.label}
              </FieldLabel>
            ))}
          </div>
        </fieldset>
      </PopoverContent>
    </Popover>
  );
}

/** The non-table body of a list page: board, calendar or gallery of the view state. */
export function ObjectViewBody({
  info,
  view,
  empty,
}: {
  info: ObjectInfo;
  view: ViewStateApi;
  /** The list page's empty state (its "New …" action), for a gallery with none and no filter. */
  empty?: ReactNode;
}) {
  const { type, layout, filter, sort } = view.state;
  const cardFields = layout.cardFields ?? [];
  if (type === "board") {
    return (
      <BoardView
        info={info}
        spec={{
          groupBy: layout.groupBy ?? groupableFields(info)[0]?.name ?? "",
          sumField: layout.sumField,
          columnOrder: layout.columnOrder,
          cardFields,
          filter,
          sort,
        }}
      />
    );
  }
  if (type === "calendar") {
    return (
      <CalendarView
        info={info}
        spec={{
          dateField: info.layouts.calendar?.date ?? layout.dateField ?? "",
          mode: layout.mode ?? "month",
          cardFields,
          filter,
        }}
        onModeChange={(mode: CalendarMode) => view.setLayout({ ...layout, mode })}
      />
    );
  }
  return (
    <GalleryView
      info={info}
      spec={{ imageField: layout.imageField, cardFields, filter, sort }}
      empty={empty}
    />
  );
}

/** How the page body scrolls for a view type: boards scroll per column. */
export function scrollFor(type: ObjectViewType): "body" | "none" {
  return type === "board" || type === "table" ? "none" : "body";
}
