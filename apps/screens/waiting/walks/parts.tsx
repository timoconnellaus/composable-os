// Pieces the click-through's cards share: a class's icon, its colour, icon and picture, and the week
// on a member's phone.
import { Button } from "@composable-os/ui/components/button";
import { Field, FieldLabel } from "@composable-os/ui/components/field";
import { ToggleGroup, ToggleGroupItem } from "@composable-os/ui/components/toggle-group";
import { cn } from "@composable-os/ui/lib/utils";
import { ImagePlusIcon } from "lucide-react";
import { useState } from "react";
import { COLOURS, hexOf, ICONS, iconOf, inkOn } from "./looks.ts";
import { type MemberClass, MemberClassPage, MemberWeek } from "./member-view.tsx";
import {
  addDays,
  classOf,
  clock,
  DAYS,
  dateLine,
  type Gym,
  LONG,
  type Look,
  mondayOf,
  type Occurrence,
  onDate,
  weekdayOf,
} from "./model.ts";

export function ClassIcon({ look, className }: { look: Look; className?: string }) {
  const Glyph = iconOf(look);
  const hex = hexOf(look);
  return (
    <span
      className={cn("grid size-6 shrink-0 place-items-center rounded-sm", className)}
      style={{ backgroundColor: hex }}
    >
      <Glyph className="size-4" style={{ color: inkOn(hex) }} />
    </span>
  );
}

/** The week on a member's phone, opening on the day of the class being set up. */
export function Preview({ gym, date }: { gym: Gym; date: string }) {
  const [view, setView] = useState<"week" | "class">("week");
  const [picked, setPicked] = useState<string>();
  const monday = mondayOf(date);
  const toMember = (t: Occurrence): MemberClass => {
    const held = classOf(gym, t.cls);
    const look: Look = held ?? { colour: "grey", icon: "weight" };
    const capacity = Number(t.capacity) || 0;
    const colour = hexOf(look);
    return {
      id: t.at,
      cls: t.cls,
      name: held?.name ?? "",
      title: held?.days.find((d) => d.key === t.key)?.title ?? "",
      starts: t.starts,
      time: clock(t.starts),
      length: t.length,
      coach: t.coach,
      area: t.area,
      left: Math.max(0, capacity - t.booked),
      capacity,
      colour,
      ink: inkOn(colour),
      icon: iconOf(look),
      ...(look.picture ? { picture: look.picture } : {}),
    };
  };
  const days = DAYS.map((name, i) => {
    const on = addDays(monday, i);
    return {
      name,
      date: String(Number(on.slice(8))),
      classes: onDate(gym, on).map(toMember),
    };
  });
  const classes = days.flatMap((d) => d.classes);
  const open =
    classes.find((c) => c.id === picked) ?? days[weekdayOf(date)]?.classes[0] ?? classes[0];
  const openDay = days.findIndex((d) => d.classes.some((c) => c.id === open?.id));
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex w-full max-w-80 items-center justify-between gap-2">
        <ToggleGroup
          type="single"
          variant="outline"
          size="sm"
          value={view}
          onValueChange={(v) => {
            if (!v) return;
            setPicked(undefined);
            setView(v as "week" | "class");
          }}
        >
          <ToggleGroupItem value="week">Timetable</ToggleGroupItem>
          <ToggleGroupItem value="class">Class</ToggleGroupItem>
        </ToggleGroup>
      </div>
      <div className="flex h-145 w-full max-w-80 flex-col overflow-hidden rounded-4xl border-8 border-foreground bg-foreground">
        {view === "class" && open ? (
          <MemberClassPage
            c={open}
            day={`${LONG[openDay]} ${dateLine(addDays(monday, openDay))}`}
            onBack={() => setView("week")}
          />
        ) : (
          <MemberWeek
            days={days}
            at={weekdayOf(date)}
            focus={open?.starts ?? "06:00"}
            onOpen={(id) => {
              setPicked(id);
              setView("class");
            }}
          />
        )}
      </div>
    </div>
  );
}

/** Colour, icon and picture. */
export function LookFields({ look, onLook }: { look: Look; onLook: (look: Look) => void }) {
  const choice =
    "grid size-9 cursor-pointer place-items-center rounded-md border outline-none focus-visible:ring-2 focus-visible:ring-ring";
  return (
    <>
      <Field className="grid gap-1.5">
        <FieldLabel>Colour</FieldLabel>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(COLOURS).map(([key, c]) => (
            <button
              key={key}
              type="button"
              aria-label={c.name}
              aria-pressed={look.colour === key}
              title={c.name}
              className={cn(
                choice,
                "border-transparent",
                look.colour === key && "border-foreground",
              )}
              onClick={() => onLook({ ...look, colour: key })}
            >
              <span className="size-6 rounded-full" style={{ backgroundColor: c.hex }} />
            </button>
          ))}
        </div>
      </Field>
      <Field className="grid gap-1.5">
        <FieldLabel>Icon</FieldLabel>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(ICONS).map(([key, { name, icon: Glyph }]) => (
            <button
              key={key}
              type="button"
              aria-label={name}
              aria-pressed={look.icon === key}
              title={name}
              className={cn(
                choice,
                look.icon === key ? "border-foreground" : "text-muted-foreground",
              )}
              onClick={() => onLook({ ...look, icon: key })}
            >
              <Glyph className="size-5" />
            </button>
          ))}
        </div>
      </Field>
      <Field className="grid gap-1.5">
        <FieldLabel htmlFor="picture">Picture</FieldLabel>
        <div className="flex items-center gap-2">
          {look.picture ? (
            <img src={look.picture} alt="" className="h-9 w-16 rounded-sm object-cover" />
          ) : null}
          <Button className="relative h-9" variant="outline" asChild>
            <label>
              <ImagePlusIcon />
              {look.picture ? "Change picture" : "Add a picture"}
              <input
                id="picture"
                type="file"
                accept="image/*"
                className="absolute inset-0 cursor-pointer opacity-0"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => onLook({ ...look, picture: String(reader.result) });
                  reader.readAsDataURL(file);
                }}
              />
            </label>
          </Button>
          {look.picture ? (
            <Button
              className="h-9"
              variant="ghost"
              onClick={() => onLook({ colour: look.colour, icon: look.icon })}
            >
              Remove
            </Button>
          ) : null}
        </div>
      </Field>
    </>
  );
}
