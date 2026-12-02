import { useState } from "react";
import { Badge } from "../../../blocks/ui-badge/badge.tsx";
import {
  LibraryFilter,
  LibraryGrid,
  LibraryRow,
  LibraryRows,
  LibrarySearch,
  LibraryTile,
  LibraryToolbar,
} from "../../../blocks/ui-library/library.tsx";

export const width = 760;

const EXERCISES = [
  { id: "ex_1", name: "Goblet squat", line: "Legs · Beginner · Kettlebell", picture: "ex-goblet" },
  { id: "ex_2", name: "Hollow body hold", line: "Core · Beginner · No equipment", picture: null },
  { id: "ex_3", name: "Ring row", line: "Pull · Beginner · Rings", picture: "ex-ring-row" },
  {
    id: "ex_4",
    name: "Pistol squat",
    line: "Legs · Advanced · No equipment",
    picture: "ex-pistol",
  },
  { id: "ex_5", name: "Strict pull-up", line: "Pull · Intermediate · Bar", picture: "ex-pull-up" },
];

const THEMES = [
  { value: "legs", label: "Legs", count: 24 },
  { value: "pull", label: "Pull", count: 18 },
  { value: "push", label: "Push", count: 16 },
  { value: "core", label: "Core", count: 11 },
  { value: "", label: "No theme", count: 2 },
];

const LEVELS = [
  { value: "beginner", label: "Beginner", count: 31 },
  { value: "intermediate", label: "Intermediate", count: 27 },
  { value: "advanced", label: "Advanced", count: 13 },
];

const SHOP = [
  { id: "it_1", name: "Club tee", line: "$45.00", picture: "shop-tee" },
  { id: "it_2", name: "Gym bag", line: "$79.00", picture: "shop-bag", flag: "2 left" },
  { id: "it_3", name: "Chalk bag", line: "$28.00", picture: "shop-chalk" },
  { id: "it_4", name: "Lifting straps", line: "$22.00", picture: null, flag: "Draft" },
];

const thumb = (id: string | null, w: number) => (id ? `/api/media/${id}?w=${w}` : null);

export default function Preview() {
  const [search, setSearch] = useState("");
  const [themes, setThemes] = useState<string[]>([]);
  const [levels, setLevels] = useState<string[]>(["beginner"]);
  const [open, setOpen] = useState("ex_3");
  const [item, setItem] = useState("it_1");
  return (
    <div className="grid gap-8">
      {/* A library: search, a filter for each attribute with counts, rows with a thumbnail. */}
      <div className="grid gap-3">
        <LibraryToolbar
          search={
            <LibrarySearch value={search} onValueChange={setSearch} label="Search exercises" />
          }
        >
          <LibraryFilter label="Theme" options={THEMES} chosen={themes} onChange={setThemes} />
          <LibraryFilter
            label={levels.length ? `Level · ${levels.length}` : "Level"}
            options={LEVELS}
            chosen={levels}
            onChange={setLevels}
          />
        </LibraryToolbar>
        <LibraryRows aria-label="Exercises">
          {EXERCISES.filter((e) => e.name.toLowerCase().includes(search.toLowerCase())).map(
            (exercise) => (
              <LibraryRow
                key={exercise.id}
                title={exercise.name}
                line={exercise.line}
                picture={thumb(exercise.picture, 96)}
                selected={open === exercise.id}
                onOpen={() => setOpen(exercise.id)}
              />
            ),
          )}
        </LibraryRows>
      </div>

      {/* A catalogue: the same library as tiles, the picture first, then the name and price. */}
      <LibraryGrid aria-label="Shop items">
        {SHOP.map((thing) => (
          <LibraryTile
            key={thing.id}
            title={thing.name}
            line={thing.line}
            flag={thing.flag ? <Badge variant="secondary">{thing.flag}</Badge> : undefined}
            picture={thumb(thing.picture, 480)}
            selected={item === thing.id}
            onOpen={() => setItem(thing.id)}
          />
        ))}
      </LibraryGrid>
    </div>
  );
}
